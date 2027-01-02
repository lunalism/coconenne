// What an answer of the telephone assistant's lookups may hold: the kind of product, each switch for itself, nothing of what is not
// public, and products registered in Studio as soon as they are public. Invented products only.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { builtInListings, listingIds } from '../lib/commerce/listings.ts';
import { emptySeller } from '../lib/commerce/seller.ts';
import { staticCatalogue } from '../lib/commerce/static-catalogue.ts';
import { readGoods } from '../lib/mcp/goods.ts';
import { topicsOf, volumeNumber } from '../lib/mcp/query.ts';
import { answer, argsFor, type Answer, type Opened, type ToolName } from '../lib/mcp/tools.ts';
import type { Open } from '../lib/mcp/server.ts';
import { policies } from '../lib/policies/index.ts';
import { fixture } from './support/database.ts';
import { allOn, ask, connect, details, site, testKey, type Change } from './support/mcp.ts';

const url = (name: string) => `https://coconennestudio.gumroad.com/l/${name}`, row = (key: string, content: object) => ({ key, shown: true, version: 1, published_at: '2027-01-01T00:00:00Z', content, sort: null, on_home: false, on_list: true });
type Edition = { price?: number | null; state?: string; link?: string; pages?: number };
const edition = (key: string, { price = 499, state = 'on_sale', link = key, pages = 72 }: Edition = {}) => row(key, { shared: { pages, paper: 'A4', price_minor: price, currency: 'USD', sale_url: url(link), sale_state: state, sale_ok: true }, ko: {}, en: {}, ja: {} });
const numbers = Array.from({ length: 10 }, (_, n) => n + 1), two = (n: number) => String(n).padStart(2, '0');
/** 합성 주방 한국어 1–10, explained in English; 합성 회화; a free grammar leaf; an invented diary. */
const shop = (change: { pdf?: (rows: ReturnType<typeof edition>[]) => unknown[]; item?: (rows: ReturnType<typeof row>[]) => unknown[] } = {}) => {
  const item = [...numbers.map((n) => row(`kitchen-ko-en-${two(n)}`, { shared: { collection: 'kitchen-ko-en', volume: n }, ko: {}, en: { title: `Kitchen Korean ${n}`, summary: `Synthetic approved line ${n}.` } })),
    row('talk-ja-ko-01', { shared: { category: 'conversation', learning: 'ja', explanation: 'ko' }, ko: { title: '합성 일본어 회화', summary: '승인된 합성 소개.' } }), row('leaf-grammar', { shared: { category: 'other', learning: 'ko', explanation: 'en', free: true }, ko: {}, en: { title: 'Synthetic grammar leaf' } }),
    row('pocket-planner', { shared: { category: 'planner' }, ko: { title: '합성 포켓 플래너' }, en: { title: 'Synthetic pocket planner' } })];
  const pdf = [...numbers.map((n) => edition(`kitchen-ko-en-${two(n)}--en`, { price: 500 + n })), edition('talk-ja-ko-01--ko', { price: 700 }), edition('talk-ja-ko-01--ja', { price: 800, pages: 64 }), edition('leaf-grammar--en', { price: 0 }), edition('pocket-planner--ko', { price: 350 })];
  return { category: [row('business', { shared: { shelf: 'books', sort: 40 }, ko: { title: '주방 교재' }, en: { title: 'Kitchen language' }, ja: { title: 'キッチン教材' } })], collection: [row('kitchen-ko-en', { shared: { category: 'business', learning: 'ko', explanation: 'en', volumes: 10, bundle1_url: url('kitchen-all'), bundle1_price: 3999, bundle1_count: 10 }, ko: { title: '주방 한국어' }, en: { title: 'Kitchen Korean', goal: 'Synthetic goal.' }, ja: { title: 'キッチン韓国語' } })],
    item: change.item?.(item) ?? item, pdf: change.pdf?.(pdf) ?? pdf };
};
const whats = (out: Answer) => JSON.stringify([out.what, out.versions, out.products, out.appliesTo]);

test('MCP-KIND-01: a product is what its page sells, never what its language suggests; all eleven pages, three languages', () => {
  for (const siteLanguage of ['ko', 'en', 'ja']) for (const id of listingIds) {
    const out = ask('get_product_details', { siteLanguage, productId: id }), text = JSON.stringify(out), wanted = id.startsWith('diary-sample') ? 'diary_sample' : id.startsWith('diary') ? 'diary' : id === 'conjugation-ko' ? 'conjugation_table' : 'handwriting';
    assert.equal(out.productType, wanted, id); assert.equal(out.storeTitle, builtInListings[id].title);
    assert.equal(/handwriting, explained/.test(whats(out)), wanted === 'handwriting', `${id}: ${whats(out)}`);
    if (wanted === 'conjugation_table') { assert.match(text, /Japanese conjugation table, explained in Korean/); assert.doesNotMatch(text, /handwriting/); }
  }
});

test('MCP-KIND-02: words for a subject find that subject or nothing', () => {
  const found = (query: string, change: Change = {}, siteLanguage = 'ko') => { const out = ask('search_products', { siteLanguage, query }, change); return [out.status, ...new Set(((out.products ?? []) as { productId: string }[]).map((item) => item.productId))]; };
  assert.deepEqual(found('일본어 활용표'), ['ok', 'conjugation-ko']); assert.deepEqual(found('活用表', {}, 'ja'), ['ok', 'conjugation-ko']); assert.deepEqual(found('활용표 3탄'), ['not_found']);
  for (const query of ['비즈니스 표현 교재', '회화 교재', 'grammar workbook', '文法の教材']) assert.deepEqual(found(query), ['not_found'], query);
  assert.ok(!found('일본어 손글씨 교재').includes('conjugation-ko'));
  assert.deepEqual(topicsOf('비즈니스 회화').length, 2); assert.deepEqual(['3권', 'vol. 3', '第3巻', '3월호', '3년'].map(volumeNumber), [3, 3, 3, null, null]);
});

test('MCP-NEW-01: products registered in Studio: ten volumes, each edition by itself, a free one, a diary, with the words published there', () => {
  const goods = shop();
  for (const n of numbers) assert.equal(ask('get_product_price', { siteLanguage: 'en', query: `Kitchen Korean volume ${n}` }, { goods }).priceMinor, 500 + n, `volume ${n}`);
  assert.equal(ask('get_product_price', { siteLanguage: 'ko', query: '주방 한국어 3권' }, { goods }).priceMinor, 503); assert.equal(ask('get_product_price', { siteLanguage: 'ja', query: 'キッチン韓国語 第6巻' }, { goods }).priceMinor, 506);
  assert.equal(ask('get_product_price', { siteLanguage: 'en', productId: 'kitchen-ko-en', option: 'set-1-10' }, { goods }).priceMinor, 3999);
  const one = ask('get_product_details', { siteLanguage: 'en', productId: 'kitchen-ko-en-01' }, { goods });
  assert.equal(one.productType, 'Kitchen language'); assert.equal(one.description, 'Synthetic approved line 1.'); assert.equal(one.explainedIn, 'en'); assert.equal(one.officialPage, 'https://site.example/en/products/kitchen-ko-en-01'); assert.doesNotMatch(JSON.stringify(one), /handwriting/i);
  // Two languages of one book are two editions with their own price, pages and address.
  const ja = (option: string) => ask('get_product_price', { siteLanguage: 'ko', productId: 'talk-ja-ko-01', option }, { goods }).priceMinor; assert.deepEqual([ja('ko'), ja('ja')], [700, 800]);
  assert.match(String(ask('get_purchase_info', { siteLanguage: 'ko', productId: 'talk-ja-ko-01', option: 'ja' }, { goods }).address), /talk-ja-ko-01--ja/);
  assert.deepEqual((ask('search_products', { siteLanguage: 'ko', query: '회화 교재' }, { goods }).products as { productId: string }[]).map((item) => item.productId), ['talk-ja-ko-01', 'talk-ja-ko-01']);
  const free = ask('get_product_price', { siteLanguage: 'en', productId: 'leaf-grammar' }, { goods }); assert.equal(free.priceMode, 'free');
  assert.ok((ask('search_products', { siteLanguage: 'en', kind: 'free' }, { goods }).products as { productId: string }[]).some((item) => item.productId === 'leaf-grammar'));
  assert.equal(ask('get_product_price', { siteLanguage: 'ko', query: '포켓 플래너' }, { goods }).priceMinor, 350);
  // Nothing of what was there before is mixed up with it.
  for (const [args, minor] of [[{ siteLanguage: 'ko', query: '5년 다이어리' }, 2099], [{ siteLanguage: 'ko', query: '일본어 손글씨 교재 전권' }, 2599], [{ siteLanguage: 'en', query: 'Korean handwriting workbook March', fileLanguage: 'en' }, 399]] as const) { const out = ask('get_product_price', args, { goods }); assert.equal(out.status, 'ok', JSON.stringify(out).slice(0, 400)); assert.equal(out.priceMinor, minor); }
});

test('MCP-NEW-02: paused, sold again, without one edition, hidden, another price and address: the next question knows', () => {
  const at = (key: string, change: Edition) => shop({ pdf: (rows) => rows.map((entry) => (entry.key === key ? edition(key, change) : entry)) }), one = { siteLanguage: 'en', productId: 'kitchen-ko-en-01' };
  for (const [state, sale] of [['stopped', 'paused'], ['ended', 'ended']]) { const out = ask('get_purchase_info', one, { goods: at('kitchen-ko-en-01--en', { state }) }); assert.equal(out.saleStatus, sale); assert.doesNotMatch(JSON.stringify(out), /gumroad\.com|\$\d/); }
  assert.equal(ask('get_sale_status', one, { goods: at('kitchen-ko-en-01--en', { state: 'on_sale' }) }).saleStatus, 'on_sale');
  const moved = at('kitchen-ko-en-01--en', { price: 650, link: 'moved' }); assert.equal(ask('get_product_price', one, { goods: moved }).priceMinor, 650); assert.equal(ask('get_purchase_info', one, { goods: moved }).address, url('moved'));
  assert.equal(ask('get_product_price', { siteLanguage: 'en', productId: 'kitchen-ko-en', option: 'set-1-10' }, { goods: at('kitchen-ko-en-04--en', { state: 'stopped' }) }).status, 'not_found', 'a set is there only while every volume is on sale');
  const less = shop({ pdf: (rows) => rows.filter((entry) => entry.key !== 'talk-ja-ko-01--ja') }); assert.equal(ask('get_product_price', { siteLanguage: 'ko', productId: 'talk-ja-ko-01', option: 'ja' }, { goods: less }).status, 'not_found');
  const gone = shop({ item: (rows) => rows.filter((entry) => entry.key !== 'kitchen-ko-en-02') }), missing = ask('get_product_details', { ...one, productId: 'kitchen-ko-en-02' }, { goods: gone }), never = ask('get_product_details', { ...one, productId: 'never-there' }, { goods: gone });
  assert.deepEqual(missing, never, 'a hidden product is answered like one that never was');
  const closed = ask('get_product_price', one, { goods: shop(), controls: { en: false } }); assert.equal(closed.reason, 'language_sales_off'); assert.doesNotMatch(JSON.stringify(closed), /\$\d/);
  // Could not be read: the products known anyway are answered, and nobody is told that a product does not exist.
  assert.equal(ask('get_product_price', one, { goods: null }).status, 'temporarily_unavailable'); assert.equal(ask('get_product_price', { siteLanguage: 'ko', productId: 'diary-ko', option: '60-undated' }, { goods: null }).priceMinor, 2099);
});

test('MCP-NEW-03: a diary edition entered in Studio takes the place of the record of its language, and adds a new language', () => {
  const goods = { category: [], collection: [], item: [], pdf: [edition('5year-undated--ko', { price: 1999, link: 'five-ko' }), edition('5year-undated--ja', { price: 1899, link: 'five-ja' })] }, price = (productId: string) => ask('get_product_price', { siteLanguage: 'ja', productId, option: '60-undated' }, { goods }).priceMinor;
  assert.deepEqual(['diary-ko', 'diary-en', 'diary-ja'].map(price), [1999, 2099, 1899]);
  assert.match(whats(ask('search_products', { siteLanguage: 'ja', kind: 'diary', fileLanguage: 'ja' }, { goods })), /Japanese edition, 5 years, undated/);
  assert.equal(ask('get_product_price', { siteLanguage: 'ja', productId: 'diary-ja', option: '60-undated' }, { goods, hidden: staticCatalogue.map((item) => item.slug) }).status, 'not_found');
});

const text = policies.privacy[0].text.ko!, contactText = { ...text, clauses: [...text.clauses, { id: 'made-contact', title: '합성 연락처', body: ['문의 {{support.email}} 또는 made@example.test, 02-000-0000, 000-00-00000'] }] };
const stored = { current: { version: 2, effective_on: '2027-01-02', published_at: '2027-01-01T00:00:00Z', identity: { values: {} }, content: contactText }, upcoming: null, chosen: null, versions: [{ version: 2, effective_on: '2027-01-02', change_note: '' }] };
const values = { ...emptySeller(), business_name: '합성상점', support_email: 'mail@example.test', support_phone: '02-000-0001' };
const everything: [ToolName, Record<string, unknown>][] = [['search_products', { siteLanguage: 'ko', query: '5년 다이어리' }], ['search_products', { siteLanguage: 'en', query: 'Kitchen Korean' }], ['get_product_details', { siteLanguage: 'ko', productId: 'diary-ko' }], ['get_product_details', { siteLanguage: 'en', productId: 'kitchen-ko-en-01' }], ['get_product_details', { siteLanguage: 'ko', productId: 'conjugation-ko' }],
  ['get_product_price', { siteLanguage: 'ko', productId: 'diary-ko' }], ['get_product_price', { siteLanguage: 'en', productId: 'kitchen-ko-en-01' }], ['get_sale_status', { siteLanguage: 'ko' }], ['get_sale_status', { siteLanguage: 'en', productId: 'kitchen-ko-en-01' }], ['get_purchase_info', { siteLanguage: 'ko', productId: 'diary-ko', option: '60-undated' }],
  ['get_purchase_info', { siteLanguage: 'en', productId: 'kitchen-ko-en-01' }], ['get_policy', { policy: 'privacy', language: 'ko', topic: '합성 연락처' }], ['get_support_info', { siteLanguage: 'ko' }], ['get_support_info', { siteLanguage: 'ko', about: 'business' }]];
const run = (tool: ToolName, args: Record<string, unknown>, flags: typeof allOn, change: Change = {}) => answer(tool, argsFor(tool, args)!, { ...details({ goods: shop(), ...change, flags }), policy: stored, seller: { values }, legal: null, assistant: null } as Opened, site, new Date('2027-01-15T03:00:00Z'));

test('MCP-FLAGS-01: all 32 settings: what is switched off is in no answer, whichever lookup is asked', () => {
  const own: Record<ToolName, keyof typeof allOn> = { search_products: 'products', get_product_details: 'products', get_product_price: 'prices', get_sale_status: 'sale', get_purchase_info: 'sale', get_policy: 'policies', get_support_info: 'support' };
  const signs = { prices: /"priceMinor"|"displayPrice"|\$\d/, sale: /saleStatus|notOnSaleNow|"reason":"(?:product_not|language_sales|site_sales|not_ready)|gumroad\.com|officialPage":"[^"]*\/(?:products|books|diaries)|purchasePlatform|freeSample|paused|ended/, support: /@example\.test|02-000-000|000-00-00000|합성상점/, policies: /"clauses"/, products: /"description"|"colours"|"pages"|"productType"|diaryFacts/ };
  const names = ['products', 'prices', 'sale', 'policies', 'support'] as const, paused: Change[] = [{}, { controls: { all: false } }, { check: { at: '2027-01-14T00:00:00Z', rows: [{ listing: 'diary-ko', option: '60-undated', site: 2099, store: 1, result: 'different' }] } }];
  let seen = 0;
  for (let bits = 0; bits < 32; bits += 1) for (const change of paused) {
    const flags = { ...allOn, ...Object.fromEntries(names.map((name, n) => [name, (bits & (1 << n)) > 0])) };
    for (const [tool, args] of everything) {
      const out = run(tool, args, flags, change), said = JSON.stringify(out), where = `${tool} ${JSON.stringify(args)} ${bits}`; seen += 1;
      if (!flags[own[tool]]) { assert.equal(out.reason, 'switched_off', where); assert.ok(said.length < 400, where); continue; }
      assert.notEqual(out.reason, 'switched_off', where);
      for (const name of names) if (!flags[name]) assert.doesNotMatch(said, signs[name], `${where}: ${name}`);
    }
  }
  assert.equal(seen, 32 * 3 * everything.length);
  const full = run('get_product_details', { siteLanguage: 'en', productId: 'kitchen-ko-en-01' }, allOn); assert.match(JSON.stringify(full), /saleStatus/);
  assert.match(JSON.stringify(run('get_policy', { policy: 'privacy', language: 'ko', topic: '합성 연락처' }, allOn)), /mail@example\.test.*made@example\.test/);
});

test('MCP-PRIVATE-01: what is not public is neither named nor counted, and its reason stays with us', () => {
  const colours = staticCatalogue.filter((item) => item.duration_months === 60).map((item) => item.slug);
  for (const change of [{ hidden: colours }, { catalog: staticCatalogue.filter((item) => item.duration_months !== 60) }] as Change[]) for (const [tool, args] of everything) {
    const out = JSON.stringify(run(tool, args, allOn, change)); assert.doesNotMatch(out, /notPublic|not_public|"hidden"|siteWideSwitch|no_offer|link_not_checked|60-undated"|60-dated/, tool);
  }
  const whole = ask('get_sale_status', { siteLanguage: 'ko' }), less = ask('get_sale_status', { siteLanguage: 'ko' }, { hidden: colours });
  assert.deepEqual(Object.keys(whole.paidVersions as object), ['onSale', 'paused', 'ended', 'preparing']); assert.equal((whole.paidVersions as { onSale: number }).onSale, 64); assert.equal((less.paidVersions as { onSale: number; preparing: number }).preparing, 0);
  assert.equal(ask('get_product_details', { siteLanguage: 'ko', productId: 'diary-ko', option: '60-undated' }, { hidden: colours }).reason, 'not_available_here');
});

test('MCP-NEW-DB-01: over MCP against the real SQL: a draft and a planned product are unknown, public is known at the next question, hidden is unknown again', async () => {
  const f = await fixture(), boss = await f.operator(), hash = createHash('sha256').update(testKey).digest('hex');
  await f.one(boss, `select public.studio_mcp_save(0, $1, null, null, true)`, [JSON.stringify(allOn)]); await f.one(boss, `select public.studio_mcp_key_add($1, '시험')`, [hash]);
  const open: Open = async (key, tool, slug, locale) => { const opened = await f.one<Opened>(null, `select public.mcp_open($1, $2, $3, $4)`, [key, tool, slug, locale]); return opened.state === 'ok' ? { ...opened, goods: await readGoods((kind) => f.one(null, `select public.content_public($1)`, [kind])) } : opened; };
  type Row = { id: string; revision: number }; const picture = async () => { const id = randomUUID(); await f.one(boss, `select public.studio_media_add($1, 'image', 'secret-name.webp', 'image/webp', 1000, 1200, 1600, $2, '{"ko": "", "en": ""}')`, [id, JSON.stringify({ original: `${id}/original.webp`, 480: `${id}/480.webp` })]); return id; };
  const add = (kind: string, key: string, content: object) => f.one<Row>(boss, `select public.studio_goods_new($1, $2, $3)`, [kind, key, JSON.stringify(content)]), publish = (v: Row, at: string | null = null) => f.one(boss, `select public.studio_content_publish($1, $2, $3)`, [v.id, v.revision, at]);
  const cover = await picture(), page = await picture(), series = await add('collection', 'kitchen-en', { shared: { category: 'conversation', learning: 'ko', explanation: 'en' }, ko: { title: '합성 비즈니스' }, en: { title: 'Synthetic business series' }, ja: { title: '合成' } });
  const book = (n: number) => add('item', `kitchen-en-${two(n)}`, { shared: { collection: 'kitchen-en', volume: n, cover_media: cover }, ko: {}, en: { title: `Synthetic business ${n}`, summary: 'One approved line.' } });
  const file = (n: number) => add('pdf', `kitchen-en-${two(n)}--en`, { shared: { pages: 72, paper: 'A4', page_media: [page], page_numbers: ['5'], price_minor: 399 + n, currency: 'USD', sale_url: url('synthetic'), sale_state: 'on_sale', sale_ok: true, original_ok: true, licence_ok: true, source_name: 'Secret_original_file.pdf', source_sha256: 'f'.repeat(64), memo: 'not for callers' }, ko: {}, en: { page_text: ['Dialogue|Two friends talk.'] } });
  const [b1, p1, b2, p2] = [await book(1), await file(1), await book(2), await file(2)], { call } = await connect(open), of = async (n: number) => (await call('get_product_price', { siteLanguage: 'ko', productId: `kitchen-en-${two(n)}` })).answer;
  assert.equal((await of(1)).status, 'not_found', 'a draft');
  await publish(series); await f.one(boss, `select public.studio_goods_publish($1, 2)`, [JSON.stringify([b1, p1].map(({ id, revision }) => ({ id, revision })))]);
  const now = await of(1); assert.equal(now.priceMinor, 400, JSON.stringify(now)); assert.equal((await of(2)).status, 'not_found', 'its second volume is still a draft');
  for (const [name, args] of [['get_product_details', { productId: 'kitchen-en-01' }], ['get_purchase_info', { productId: 'kitchen-en-01' }], ['search_products', { query: 'kitchen Korean' }], ['get_sale_status', {}]] as const) assert.doesNotMatch(JSON.stringify((await call(name, { siteLanguage: 'ko', ...args })).answer), /Secret_original|ffffff|not for callers|secret-name|original\.webp|kitchen-en-02|Synthetic business 2/, name);
  const hide = async (kind: string, key: string, to: string) => { const { rows } = await f.db.query<{ revision: number }>(`select revision from private.content_items where kind = $1 and key = $2`, [kind, key]); await f.one(boss, `select public.studio_content_show($1, $2, false, $3, $4)`, [kind, key, rows[0].revision, to]); };
  await hide('pdf', 'kitchen-en-01--en', 'hidden'); assert.equal((await of(1)).status, 'not_found', 'only its edition was hidden'); await hide('pdf', 'kitchen-en-01--en', 'shown'); assert.equal((await of(1)).status, 'ok');
  await hide('item', 'kitchen-en-01', 'hidden'); assert.equal((await of(1)).status, 'not_found'); await hide('item', 'kitchen-en-01', 'shown'); assert.equal((await of(1)).priceMinor, 400);
  await publish(b2, new Date(Date.now() + 10 * 86_400_000).toISOString()); void p2; assert.equal((await of(2)).status, 'not_found', 'planned for later');
});
