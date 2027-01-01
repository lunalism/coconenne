// Migration 39: what visitors may know of, and which pictures go with it, found once for all goods. Every answer must be the one of
// migrations 37 and 38 in every state goods can be in, with the same permissions, and the way back must give the old functions again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fixture, google, reader, root } from './support/database.ts';

const file = (folder: string, name: string) => readFileSync(join(root, `supabase/${folder}/${name}.sql`), 'utf8'), name = '20270118000000_goods_speed';
const id = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
/** The functions as they were, beside the new ones: taken from their files and not written again here. */
const before = ([['20270116000000_studio_goods', 'public.content_public'], ['20270116000000_studio_goods', 'private.media_used'], ['20270117000000_shop_pictures', 'public.media_public'], ['20270117000000_shop_pictures', 'public.media_share_plan']] as const)
  .map(([from, called]) => new RegExp(`create or replace function ${called.replace('.', '\\.')}\\([\\s\\S]*?\\n\\$\\$;`).exec(file('migrations', from))![0].replace(called, `${called}_before`).replaceAll('private.media_used(', 'private.media_used_before(')).join('\n');
/** Mulberry32: the same states in every run. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

async function shelf() {
  const f = await fixture(), run = (sql: string, args: unknown[] = []) => f.db.query<Record<string, unknown>>(sql, args).then(({ rows }) => rows);
  await f.db.exec(before);
  await f.db.exec('set session_replication_role = replica'); // states are written as they are, past the checks of a publication
  const picture = (n: number, shared: boolean, kind = 'image') => run(`insert into private.media_files (id, kind, name, mime, bytes, width, height, paths, shared_at) values ($1, $2, 'p', $3, 1000, 800, 1100, $4, $5)`,
    [id(n), kind, kind === 'image' ? 'image/webp' : 'video/mp4', JSON.stringify({ original: `${id(n)}/original.webp` }), shared ? new Date() : null]);
  /** `versions`: from the first to the last. A draft or a planned one is not what visitors see; a planned one whose time has come (due) is. */
  const entry = async (kind: string, key: string, shown: string, versions: { state: string; content: object }[]) => {
    await run(`insert into private.content_items (kind, key, shown) values ($1, $2, $3)`, [kind, key, shown]);
    for (const [at, { state, content }] of versions.entries()) await run(`insert into private.content_versions (kind, key, version, state, content, publish_at) values ($1, $2, $3, $4, $5, $6)`,
      [kind, key, state === 'draft' ? null : at + 1, state === 'planned' || state === 'due' ? 'scheduled' : state, JSON.stringify(content), state === 'draft' ? null : new Date(Date.now() + (state === 'planned' ? 86_400_000 : -86_400_000)).toISOString()]);
  };
  const plans = async (limit: number | null) => (await run(`select public.media_share_plan_before($1) as old, public.media_share_plan($1) as new`, [limit]))[0];
  return { ...f, run, picture, entry, plans };
}

// The old function reads every product for every picture, so a few small shelves say more than a large one.
for (const seed of [1, 2, 3, 4]) test(`SPEED-DB-01.${seed}: the same answer as before for products of every state, with shared pictures, earlier and planned versions, diaries and texts of the site`, async () => {
  const s = await shelf(), roll = dice(seed), one = <T>(list: readonly T[]) => list[Math.floor(roll() * list.length)], shown = () => one(['shown', 'shown', 'shown', 'hidden', 'archived']);
  const pool = 90, some = (n: number) => Array.from({ length: n }, () => id(1 + Math.floor(roll() * pool)));
  for (let n = 1; n <= pool; n += 1) await s.picture(n, roll() < 0.5, n % 30 === 0 ? 'video' : 'image');
  const versions = (make: () => object) => [...Array.from({ length: Math.floor(roll() * 3) }, () => 'published'), ...one([[], [], ['draft'], ['planned'], ['due']])].map((state) => ({ state, content: make() }));
  const series = Array.from({ length: 5 }, (_, n) => `series-${n}`);
  for (const key of series) await s.entry('collection', key, shown(), versions(() => ({ shared: { category: 'conversation', cover_media: some(1)[0] }, ko: { title: key } })));
  for (const key of ['shelf-a', 'shelf-b']) await s.entry('category', key, shown(), versions(() => ({ shared: { shelf: 'books', cover_media: some(1)[0] }, ko: { title: key } })));
  for (let n = 0; n < 24; n += 1) {
    const key = `book-${n}`, collection = one([...series, '', null, 'nowhere']);
    if (roll() < 0.93) await s.entry('item', key, shown(), versions(() => ({ shared: { ...(collection === null ? {} : { collection }), cover_media: some(1)[0] }, ko: { title: key, summary: `see /api/media/${some(1)[0]}/original.` } })));
    for (const language of ['ko', 'en', 'ja']) if (roll() < 0.45) await s.entry('pdf', `${key}--${language}`, shown(), versions(() => ({ shared: { page_media: some(3), pages: 9 }, ko: {} })));
  }
  for (const [key, state] of [['5year-dated-2027-2031--ja', 'shown'], ['1year-undated--ja', 'hidden'], ['6month-undated--en', 'shown'], ['9year-undated--ja', 'shown'], ['no-language', 'shown']]) await s.entry('pdf', key, state, [{ state: 'published', content: { shared: { page_media: some(3) }, ko: {} } }]);
  // Pictures of projects and of the home page are no goods: they keep their own address.
  await s.entry('project', 'mellow', 'shown', [{ state: 'published', content: { shared: { cover_media: id(1) }, ko: {} } }]);
  for (const limit of [200, 7, null]) { const { old, new: now } = await s.plans(limit); assert.deepEqual(now, old, `limit ${limit}`); }
  const { left, rows } = (await s.plans(200)).new as { left: number; rows: { open: boolean }[] };
  assert.ok(left === rows.length && rows.some((row) => !row.open) && rows.some((row) => row.open), 'both directions are in the comparison');
  // What visitors read, kind by kind, and what a page asks about its pictures.
  for (const kind of ['item', 'pdf', 'collection', 'category', 'project', 'home']) { const [{ old, now }] = await s.run(`select public.content_public_before($1) as old, public.content_public($1) as now`, [kind]); assert.deepEqual(now, old, kind); }
  const ids = Array.from({ length: pool }, (_, n) => id(n + 1)).join(','), [{ old, now }] = await s.run(`select public.media_public_before($1) as old, public.media_public($1) as now`, [ids]);
  assert.deepEqual(now, old); assert.ok((now as unknown[]).length > 5 && (now as unknown[]).length < pool, String((now as unknown[]).length));
  assert.deepEqual(await s.run(`select m.id from private.media_files m where private.media_used(m.id) is distinct from private.media_used_before(m.id) or private.goods_picture(m.id) is distinct from exists (select 1 from private.pictures_named(true) n where n.id = m.id)`), []);
  // Studio's list of files, without the question who asks (SPEED-DB-03 has that): the same uses, also of drafts and planned texts.
  for (const [name, from] of [['before', '20270104000000_studio_content'], ['after', '20270118000000_goods_speed']]) await s.db.exec(/create or replace function public\.studio_media\(\)[\s\S]*?\nend \$\$;/.exec(file('migrations', from))![0].replace('public.studio_media()', `public.studio_media_${name}()`).replace('perform private.require_admin();', '').replace('order by m.created_at desc', 'order by m.id'));
  const [media] = await s.run('select public.studio_media_before() as old, public.studio_media_after() as now') as unknown as { old: { used: { state: string }[] }[]; now: unknown }[];
  assert.deepEqual(media.now, media.old); assert.equal(media.old.length, pool); assert.deepEqual([...new Set(media.old.flatMap(({ used }) => used.map(({ state }) => state)))].includes('public'), true);
  await s.db.close();
});

test('SPEED-DB-02: a picture two products use leaves the public storage only with the last of them; empty tables answer too', async () => {
  const s = await shelf();
  assert.deepEqual((await s.plans(200)).new, { left: 0, rows: [] });
  for (const n of [1, 2, 3]) await s.picture(n, true);
  await s.entry('collection', 'a', 'shown', [{ state: 'published', content: { shared: {}, ko: {} } }]);
  for (const [n, key] of [[1, 'one'], [2, 'two']] as const) { await s.entry('item', key, 'shown', [{ state: 'published', content: { shared: { collection: 'a', cover_media: id(n) }, ko: {} } }]); await s.entry('pdf', `${key}--ko`, 'shown', [{ state: 'published', content: { shared: { page_media: [id(3)] }, ko: {} } }]); }
  const out = async () => ((await s.plans(200)).new as { rows: { id: string; open: boolean }[] }).rows.map((row) => [row.id, row.open]);
  const hide = (key: string) => s.run(`update private.content_items set shown = 'hidden' where key = $1`, [key]);
  assert.deepEqual(await out(), []);
  await hide('one'); assert.deepEqual(await out(), [[id(1), false]], 'the shared page stays');
  await hide('two'); assert.deepEqual(await out(), [[id(1), false], [id(2), false], [id(3), false]]);
  const { old, new: now } = await s.plans(200); assert.deepEqual(now, old);
  await s.db.close();
});

test('SPEED-DB-03: permissions, row security and every row stay as they were; undone and applied again', async () => {
  const s = await shelf();
  const facts = async () => ({
    changed: await s.run(`select oid::regprocedure::text as f, proacl::text as acl, prosecdef, provolatile, proconfig::text as config, proowner::regrole::text as owner, prorettype::regtype::text as answer from pg_proc where proname in ('content_public', 'media_used', 'media_public', 'media_share_plan', 'studio_media') order by 1`),
    tables: await s.run(`select relname, relrowsecurity, relacl::text as acl from pg_class where relname in ('media_files', 'content_items', 'content_versions') order by 1`),
    policies: await s.run(`select schemaname, tablename, policyname, qual from pg_policies order by 1, 2, 3`), buckets: await s.run(`select id, public from storage.buckets order by 1`),
    others: await s.run(`select p.oid::regprocedure::text as f, proacl::text as acl, md5(prosrc) as body from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private') and p.proname not in ('content_public', 'media_used', 'media_public', 'media_share_plan', 'studio_media', 'goods_open_items', 'pictures_named') order by 1`) });
  const now = await facts();
  await s.db.exec(file('rollback', name)); assert.deepEqual(await facts(), now, 'the way back');
  const [body] = await s.run(`select count(*)::int as same, to_regprocedure('private.pictures_named(boolean)') is null and to_regprocedure('private.goods_open_items()') is null as gone from pg_proc a join pg_proc b on b.proname = a.proname || '_before' and replace(b.prosrc, 'media_used_before', 'media_used') = a.prosrc`);
  assert.deepEqual(body, { same: 4, gone: true });
  await s.db.exec(file('migrations', name)); assert.deepEqual(await facts(), now, 'and forward again');
  for (const who of [null, google(reader), await s.operator()]) { await assert.rejects(s.as(who, `select public.media_share_plan(1)`), /permission denied/); await assert.rejects(s.as(who, `select * from private.pictures_named(false)`), /permission denied/); }
  for (const who of [null, google(reader)]) await assert.rejects(s.as(who, `select public.studio_media()`)); await s.as(await s.operator(), `select public.studio_media()`);
  await assert.rejects(s.service(`select * from private.pictures_named(false)`), /permission denied/); await s.service(`select public.media_share_plan(1)`);
  await s.db.close();
});
