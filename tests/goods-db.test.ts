// Goods registered in Studio alone (migration 37): what must be right before they show, what visitors can read, bulk publishing,
// language editions beside the diaries that exist, permissions, and the way back.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fails, fixture, google, reader, root } from './support/database.ts';

type Version = { id: string; state: string; version: number | null; revision: number };
type Public = { key: string; shown: boolean; content?: { ko?: Record<string, unknown>; en?: Record<string, unknown>; shared: Record<string, unknown> } };
const url = 'https://coconennestudio.gumroad.com/l/synthetic';

async function studio() {
  const f = await fixture(), staff = await f.operator();
  const seen = (kind: string) => f.one<Public[]>(null, `select public.content_public($1)`, [kind]);
  const add = (kind: string, key: string, content: object) => f.one<Version>(staff, `select public.studio_goods_new($1, $2, $3)`, [kind, key, JSON.stringify(content)]);
  const start = (kind: string, key: string, content: object | null, from: string | null = null) => f.one<Version>(staff, `select public.studio_content_start($1, $2, false, $3, $4)`, [kind, key, content && JSON.stringify(content), from]);
  const publish = (v: Version, at: string | null = null) => f.one<Version>(staff, `select public.studio_content_publish($1, $2, $3)`, [v.id, v.revision, at]);
  const show = (kind: string, key: string, to: string) => f.db.query<{ revision: number }>(`select revision from private.content_items where kind = $1 and key = $2`, [kind, key])
    .then(({ rows }) => f.one(staff, `select public.studio_content_show($1, $2, false, $3, $4)`, [kind, key, rows[0].revision, to]));
  const many = (rows: Version[], expected = rows.length) => f.one<number>(staff, `select public.studio_goods_publish($1, $2)`, [JSON.stringify(rows.map(({ id, revision }) => ({ id, revision }))), expected]);
  const picture = async (name = 'page.webp') => {
    const id = randomUUID();
    await f.one(staff, `select public.studio_media_add($1, 'image', $2, 'image/webp', 1000, 1200, 1600, $3, '{"ko": "", "en": ""}')`, [id, name, JSON.stringify({ original: `${id}/original.webp`, 480: `${id}/480.webp` })]);
    return id;
  };
  const media = (id: string) => f.one<unknown[]>(null, `select public.media_public($1)`, [id]).then((list) => (list ?? []).length);
  return { ...f, staff, seen, add, start, publish, show, many, picture, media };
}
const series = (explanation = 'en', shared: object = {}) => ({ shared: { category: 'conversation', learning: 'ko', explanation, ...shared }, ko: { title: '합성 시리즈' }, en: { title: 'Synthetic series' }, ja: { title: '合成シリーズ' } });
const book = (cover: string, shared: object = {}, text: object = { en: { title: 'Synthetic book', summary: 'One line.' } }) => ({ shared: { collection: 'talk-en', volume: 1, cover_media: cover, ...shared }, ko: {}, ...text });
const file = (page: string, shared: object = {}) => ({ shared: { pages: 72, paper: 'A4', page_media: [page], page_numbers: ['5'], price_minor: 399, currency: 'USD', sale_url: url, sale_state: 'on_sale', sale_ok: true, original_ok: true, licence_ok: true,
  source_name: 'Secret_original_file.pdf', source_sha256: 'f'.repeat(64), memo: 'not for visitors', ...shared }, ko: {}, en: { page_text: ['Dialogue|Two friends talk.'] } });

test('GOODS-DB-01: a product shows only with its series and an edition; the file name, its fingerprint and the memo are never sent', async () => {
  const s = await studio(), cover = await s.picture('cover.webp'), page = await s.picture();
  const [a, b, c] = [await s.add('collection', 'talk-en', series()), await s.add('item', 'talk-en-01', book(cover)), await s.add('pdf', 'talk-en-01--ko', file(page))];
  assert.deepEqual([await s.seen('collection'), await s.seen('item'), await s.seen('pdf'), await s.media(cover), await s.media(page)], [[], [], [], 0, 0]);
  await fails(s.publish(b), 'CN_GOODS_INCOMPLETE');
  await s.publish(a);
  await s.publish(b);
  assert.deepEqual([await s.seen('item'), await s.media(cover)], [[], 0], 'a product without an edition is not known to visitors');
  await s.publish(c);
  assert.deepEqual([(await s.seen('item'))[0].key, await s.media(cover), await s.media(page)], ['talk-en-01', 1, 1]);
  const [sold] = await s.seen('pdf'), all = JSON.stringify([sold, await s.seen('item'), await s.seen('collection')]);
  assert.equal(sold.content!.shared.price_minor, 399);
  for (const secret of ['Secret_original_file', 'f'.repeat(64), 'not for visitors']) assert.ok(!all.includes(secret), secret);
  // The series taken back: its products and their pictures go with it, and return with it.
  await s.show('collection', 'talk-en', 'hidden');
  assert.deepEqual([await s.seen('collection'), await s.seen('item'), await s.seen('pdf'), await s.media(cover), await s.media(page)], [[], [], [], 0, 0]);
  await s.show('collection', 'talk-en', 'shown');
  assert.equal((await s.seen('pdf')).length, 1);
  await s.show('pdf', 'talk-en-01--ko', 'hidden');
  assert.deepEqual([(await s.seen('item')).length, await s.media(page)], [0, 0]);
  await s.db.close();
});

test('GOODS-DB-02: what is missing stops every way to the public, a plan included, and is named', async () => {
  const s = await studio(), cover = await s.picture(), page = await s.picture();
  await s.publish(await s.add('collection', 'talk-en', series()));
  await s.publish(await s.add('item', 'talk-en-01', book(cover)));
  const missing = async (kind: string, key: string, content: object) => (await s.db.query<{ list: string[] }>(`select private.goods_missing($1, $2, $3) as list`, [kind, key, JSON.stringify(content)])).rows[0].list;
  const pdf = (shared: object) => missing('pdf', 'talk-en-01--ko', file(page, shared));
  assert.deepEqual(await pdf({}), []);
  for (const [shared, codes] of [
    [{ pages: 0 }, ['pages', 'page_numbers']], [{ page_media: [], page_numbers: [] }, ['preview']], [{ page_numbers: ['99'] }, ['page_numbers']], [{ page_numbers: ['5', '6'] }, ['page_numbers']], [{ page_numbers: ['표지'] }, ['page_numbers']],
    [{ original_ok: false }, ['original']], [{ licence_ok: null }, ['licence']], [{ sale_url: 'https://example.com/l/x' }, ['sale_url']], [{ price_minor: null }, ['price']], [{ sale_ok: false }, ['sale_ok']], [{ sale_state: 'preparing' }, ['sale_state']],
    [{ price_minor: 0 }, []], [{ sale_state: 'stopped', sale_url: null, price_minor: null, sale_ok: false }, []], [{ pages: 'many' }, ['number']],
  ] as const) assert.deepEqual(await pdf(shared), codes, JSON.stringify(shared));
  assert.deepEqual(await missing('pdf', 'nowhere--ko', file(page)), ['item']);
  assert.deepEqual(await missing('pdf', 'no-language', file(page)), ['key']);
  assert.deepEqual(await missing('pdf', '5year-dated-2027-2031--ja', file(page)), []);
  assert.deepEqual(await missing('item', 'planner', { shared: { cover_media: cover, category: 'planner' }, ko: { title: 'a', summary: 'b' }, en: { title: 'a', summary: 'b' } }), ['text'], 'without an explanation language it needs all three');
  assert.deepEqual(await missing('item', 'talk-en-02', book(cover, { collection: 'nowhere' })), ['collection', 'text']);
  for (const key of ['diary-000099', 'bimoji-monthly-13', 'korean-handwriting-13', 'free-thing', '1year-undated', 'test-workbook', 'a--ko']) assert.ok((await missing('item', key, book(cover))).includes('key'), key);
  assert.deepEqual(await missing('collection', 'x', series('ja', { bundle1_url: url, bundle1_count: 6, bundle1_price: 1599, bundle2_url: url, bundle2_count: 1 })), ['bundle2']);
  assert.deepEqual(await missing('category', 'x', { shared: { shelf: 'shop' }, ko: {} }), ['title', 'shelf']);
  const draft = await s.add('pdf', 'talk-en-01--ko', file(page, { licence_ok: false }));
  await fails(s.publish(draft), 'CN_GOODS_INCOMPLETE');
  await fails(s.publish(draft, new Date(Date.now() + 60_000).toISOString()), 'CN_GOODS_INCOMPLETE');
  await fails(s.many([draft]), 'CN_GOODS_INCOMPLETE');
  assert.deepEqual(await s.seen('pdf'), []);
  await s.db.close();
});

test('GOODS-DB-03: ten volumes at once, whatever their order, all or none; nothing registered before is replaced', async () => {
  const s = await studio(), cover = await s.picture(), page = await s.picture(), rows: Version[] = [];
  for (let n = 10; n >= 1; n -= 1) {
    const key = `talk-en-${String(n).padStart(2, '0')}`;
    rows.push(await s.add('pdf', `${key}--ko`, file(page)), await s.add('item', key, book(cover, { volume: n })));
  }
  rows.push(await s.add('collection', 'talk-en', series()));
  await fails(s.many(rows, 20), 'CN_CONTENT_INVALID');
  await fails(s.many([...rows.slice(1), rows[1]]), 'CN_CONTENT_INVALID');
  await fails(s.many(rows.map((row, at) => (at === 3 ? { ...row, revision: 9 } : row))), 'CN_CONTENT_STALE');
  assert.deepEqual([await s.seen('collection'), await s.seen('item')], [[], []]);
  assert.equal(await s.many(rows), 21);
  assert.deepEqual([(await s.seen('item')).length, (await s.seen('pdf')).length], [10, 10]);
  for (const [kind, key] of [['item', 'talk-en-01'], ['pdf', 'talk-en-01--ko'], ['item', 'test-workbook']]) await fails(s.add(kind, key, book(cover)), 'CN_GOODS_TAKEN');
  await fails(s.add('product', 'x', book(cover)), 'CN_CONTENT_INVALID');
  await s.db.close();
});

test('GOODS-DB-04: a Japanese edition stands beside the diaries that exist; no product row is added, and it can be corrected, taken back and restored', async () => {
  const s = await studio(), right = await s.picture(), wrong = await s.picture(), key = '5year-dated-2027-2031--ja';
  const count = async () => (await s.db.query<{ n: number }>(`select count(*)::integer as n from public.products`)).rows[0].n, before = await count();
  const first = await s.publish(await s.add('pdf', key, file(right, { all_colours: true })));
  assert.deepEqual([(await s.seen('pdf'))[0].key, await count()], [key, before]);
  await s.publish(await s.start('pdf', key, file(wrong, { price_minor: 1 })));
  assert.deepEqual([(await s.seen('pdf'))[0].content!.shared.price_minor, await s.media(right), await s.media(wrong)], [1, 0, 1]);
  await s.show('pdf', key, 'hidden');
  assert.deepEqual([await s.seen('pdf'), await s.media(wrong)], [[], 0]);
  await s.publish(await s.start('pdf', key, null, first.id));
  await s.show('pdf', key, 'shown');
  assert.deepEqual([(await s.seen('pdf'))[0].content!.shared.price_minor, await s.media(right), await s.media(wrong)], [399, 1, 0]);
  await s.db.close();
});

test('GOODS-DB-05: only an operator registers, publishes or takes back; the checks themselves cannot be called from outside', async () => {
  const s = await studio(), cover = await s.picture(), customer = google(reader), draft = await s.add('collection', 'talk-en', series());
  for (const who of [null, customer]) {
    await assert.rejects(s.as(who, `select public.studio_goods_new('item', 'x', $1)`, [JSON.stringify(book(cover))]));
    await assert.rejects(s.as(who, `select public.studio_goods_publish($1, 1)`, [JSON.stringify([{ id: draft.id, revision: draft.revision }])]));
    for (const call of [`private.goods_missing('item', 'x', '{}')`, `private.goods_open('item', 'x')`, `private.content_shown('item', 'x')`]) await assert.rejects(s.as(who, `select ${call}`), /permission denied/);
  }
  await assert.rejects(s.service(`select public.studio_goods_new('item', 'x', '{}')`), /permission denied/);
  assert.deepEqual(await s.seen('collection'), []);
  await s.db.close();
});

test('GOODS-DB-06: the way back keeps every row, hides all of it, and gives the functions of before; the migration can be applied again', async () => {
  const s = await studio(), cover = await s.picture(), page = await s.picture();
  await s.publish(await s.add('collection', 'talk-en', series()));
  await s.publish(await s.add('item', 'talk-en-01', book(cover)));
  await s.publish(await s.add('pdf', 'talk-en-01--ko', file(page)));
  const versions = async () => (await s.db.query<{ n: number }>(`select count(*)::integer as n from private.content_versions`)).rows[0].n, before = await versions();
  for (const name of ['20270118000000_goods_speed', '20270116000000_studio_goods']) await s.db.exec(readFileSync(join(root, `supabase/rollback/${name}.sql`), 'utf8')); // the later one first
  assert.deepEqual([await versions(), await s.media(cover), await s.media(page)], [before, 0, 0]);
  const kinds = (await s.db.query<{ kinds: string[] }>(`select private.content_kinds() as kinds`)).rows[0].kinds;
  assert.deepEqual(kinds, ['home', 'site', 'project', 'product', 'series', 'edition', 'colour']);
  await assert.rejects(s.add('item', 'other', book(cover)), /does not exist/);
  await s.db.exec(readFileSync(join(root, 'supabase/migrations/20270116000000_studio_goods.sql'), 'utf8'));
  assert.deepEqual(await s.seen('item'), []);
  for (const [kind, key] of [['collection', 'talk-en'], ['item', 'talk-en-01'], ['pdf', 'talk-en-01--ko']]) await s.show(kind, key, 'shown');
  assert.equal((await s.seen('item')).length, 1);
  await s.db.close();
});

test('GOODS-DB-07 (migration 38): the storage gets exactly the pictures of what is public, asked with the server\'s key alone; three sets, none twice; and the way back', async () => {
  const f = await studio(), first = async <T>(sql: string, args: unknown[]) => Object.values((await f.service(sql, args))[0] as object)[0] as T;
  const plan = () => first<{ left: number; rows: { id: string; open: boolean; paths: object }[] }>(`select public.media_share_plan(200)`, []), done = (ids: string[], shared: boolean) => first<number>(`select public.media_shared($1, $2)`, [ids, shared]);
  const cover = await f.picture(), unused = await f.picture(), page = await f.picture();
  const series = (more: object = {}) => ({ shared: { category: 'conversation', learning: 'ko', explanation: 'en', ...more }, ko: { title: 'x' }, en: { title: 'x' } });
  const set = (n: number, from: number, count: number, name = `s${n}`) => ({ [`bundle${n}_url`]: `${url}?variant=${name}`, [`bundle${n}_from`]: from, [`bundle${n}_count`]: count, [`bundle${n}_price`]: 1999 });
  const missing = (more: object) => f.db.query<{ m: string[] }>(`select private.goods_missing('collection', 'x', $1) as m`, [JSON.stringify(series(more))]).then(({ rows }) => rows[0].m);
  assert.deepEqual(await missing({ ...set(1, 1, 5), ...set(2, 6, 5), ...set(3, 1, 10) }), []);
  assert.deepEqual(await missing({ ...set(1, 1, 5), ...set(2, 6, 5), ...set(3, 1, 5) }), ['bundle3'], 'the same volumes twice');
  assert.deepEqual(await missing({ ...set(1, 1, 5, 'same'), ...set(2, 6, 5, 'same') }), ['bundle2'], 'one address for two sets');
  await f.publish(await f.add('collection', 'share', series()));
  const item = await f.publish(await f.add('item', 'share-01', { shared: { collection: 'share', volume: 1, cover_media: cover }, ko: {}, en: { title: 'x', summary: 'x' } }));
  assert.ok(item); assert.equal((await plan()).left, 0, 'a product without a public edition has nothing public');
  await f.publish(await f.add('pdf', 'share-01--en', { shared: { pages: 9, page_media: [page], page_numbers: ['3'], original_ok: true, licence_ok: true, sale_ok: true, sale_state: 'on_sale', sale_url: url, price_minor: 499, currency: 'USD' }, ko: {} }));
  assert.deepEqual((await plan()).rows.map((row) => [row.id, row.open]).sort(), [[cover, true], [page, true]].sort());
  assert.equal(await done([cover, page], true), 2); assert.equal((await plan()).left, 0); assert.equal(await done([cover], true), 0);
  assert.equal((await f.one<{ shared: boolean }[]>(null, `select public.media_public($1)`, [cover]))[0].shared, true);
  await f.show('item', 'share-01', 'hidden');
  assert.deepEqual((await plan()).rows.map((row) => row.open), [false, false], 'taken back');
  assert.ok(!(await plan()).rows.some((row) => row.id === unused));
  for (const who of [null, f.staff]) { await assert.rejects(f.one(who, `select public.media_share_plan(1)`), /permission denied/); await assert.rejects(f.one(who, `select public.media_shared($1, true)`, [[cover]]), /permission denied/); }
  await f.db.exec(readFileSync(join(root, 'supabase/rollback/20270117000000_shop_pictures.sql'), 'utf8'));
  assert.equal((await f.db.query<{ public: boolean }>(`select public from storage.buckets where id = 'shop-pictures'`)).rows[0].public, false);
  assert.equal((await f.db.query<{ n: number }>(`select count(*)::int as n from private.media_files`)).rows[0].n, 3, 'nothing is deleted');
  await f.show('item', 'share-01', 'shown'); assert.equal(await f.media(cover), 1);
  await f.db.exec(readFileSync(join(root, 'supabase/migrations/20270117000000_shop_pictures.sql'), 'utf8'));
  assert.equal((await plan()).left, 2, 'applied again: copied again');
});

test('GOODS-DB-08 (migrations 36 to 39): taken back one after another nothing of the shop changes and no row is lost; applied again in order they work, closed', async () => {
  const s = await studio(), names = ['20270115000000_search_settings', '20270116000000_studio_goods', '20270117000000_shop_pictures', '20270118000000_goods_speed'];
  const sql = (folder: string, name: string) => s.db.exec(readFileSync(join(root, `supabase/${folder}/${name}.sql`), 'utf8'));
  const kept = async () => { const out: Record<string, string> = {}; for (const table of ['public.products', 'public.orders', 'public.profiles', 'private.content_items', 'private.content_versions', 'private.media_files']) out[table] = (await s.db.query<{ h: string }>(`select count(*) || ':' || coalesce(md5(string_agg((to_jsonb(t) - 'shared_at' - 'shown' - 'revision' - 'updated_at')::text, ',' order by t::text)), '') as h from ${table} t`)).rows[0].h; return out; };
  const data = { indexing: false, ai_search: true, ai_training: false, google_extended: false, faq: true, verify_google: null, verify_naver: null, verify_bing: null };
  assert.equal(await s.one(s.staff, `select public.studio_search_save(0, $1, null, null)`, [JSON.stringify(data)]), 1);
  await s.publish(await s.add('collection', 'talk-en', series())); await s.picture(); const before = await kept();
  for (const name of [...names].reverse()) await sql('rollback', name);
  assert.deepEqual(await kept(), before);
  assert.equal((await s.db.query<{ n: number }>(`select count(*)::int as n from private.search_settings_put_aside where data ->> 'faq' = 'true'`)).rows[0].n, 1);
  await assert.rejects(s.one(null, `select public.search_settings()`), /does not exist/); await assert.rejects(s.one(s.staff, `select * from private.search_settings_put_aside`), /permission denied/);
  for (const name of names) await sql('migrations', name);
  assert.equal(await s.one(null, `select public.search_settings()`), null, 'closed'); assert.deepEqual(await kept(), before); assert.deepEqual(await s.seen('collection'), []);
  assert.equal(await s.one(s.staff, `select public.studio_search_save(0, $1, null, null)`, [JSON.stringify(data)]), 1);
  await s.db.close();
});
