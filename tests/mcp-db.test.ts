// Migration 33: keys, switches, counts and answers of the telephone assistant's lookups, over MCP against the real SQL.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { allOpen } from '../lib/commerce/controls.ts';
import { policies } from '../lib/policies/index.ts';
import type { Open } from '../lib/mcp/server.ts';
import type { Opened } from '../lib/mcp/tools.ts';
import { admin, fails, fixture, google, reader } from './support/database.ts';
import { allOn, connect, testKey } from './support/mcp.ts';

const hash = (key: string) => createHash('sha256').update(key).digest('hex'), key2 = `coco_${'U'.repeat(43)}`;
type Fixture = Awaited<ReturnType<typeof fixture>>;
const opened = (f: Fixture): Open => (keyHash, tool, slug, locale) => f.one<Opened>(null, `select public.mcp_open($1, $2, $3, $4)`, [keyHash, tool, slug, locale]);
const save = `select public.studio_mcp_save($1, $2, $3, $4, $5)`, add = `select public.studio_mcp_key_add($1, $2)`;
async function ready() {
  const f = await fixture(), boss = await f.operator();
  await f.one(boss, save, [0, JSON.stringify(allOn), null, null, true]); const id = await f.one<number>(boss, add, [hash(testKey), '시험']);
  return { f, boss, id };
}

test('MCP-DB-01: off and closed to begin with; only the operator with the second factor sets anything; no table is open', async () => {
  const f = await fixture(), open = opened(f);
  assert.equal((await open(hash(testKey), 'connect', null, null)).state, 'denied');
  for (const caller of [null, google(reader), google(admin)]) for (const [sql, args] of [[save, [0, JSON.stringify(allOn), null, null, true]], [add, [hash(testKey), 'x']], [`select public.studio_mcp()`, []], [`select public.studio_mcp_key_revoke(1)`, []], [`select public.studio_mcp_check_save('[]')`, []], [`select public.studio_mcp_preview('search_products', null, null, true)`, []]] as [string, unknown[]][])
    await assert.rejects(f.one(caller, sql, args), /permission denied|CN_/);
  for (const table of ['mcp_settings', 'mcp_keys', 'mcp_minutes', 'mcp_days', 'mcp_refusals', 'mcp_price_checks']) for (const caller of [null, google(reader)]) await assert.rejects(f.one(caller, `select count(*) from private.${table}`), /permission denied/);
  await assert.rejects(f.one(null, `select private.mcp_answer('search_products', null, null, '{"enabled":true,"products":true}')`), /permission denied/);
  const boss = await f.operator(); await f.one(boss, add, [hash(testKey), '시험']);
  assert.equal((await open(hash(testKey), 'connect', null, null)).state, 'ok'); assert.equal((await open(hash(testKey), 'search_products', null, null)).state, 'off', 'a key alone opens nothing');
});

test('MCP-DB-02: switches: each closes its own lookups at the next question; stale and wrong forms change nothing; history stays', async () => {
  const { f, boss } = await ready(), open = opened(f), of = { products: 'search_products', prices: 'get_product_price', sale: 'get_purchase_info', support: 'get_support_info', policies: 'get_policy' } as const;
  let revision = 1;
  for (const [flag, tool] of Object.entries(of)) {
    revision = await f.one(boss, save, [revision, JSON.stringify({ ...allOn, [flag]: false }), null, null, true]);
    for (const [other, name] of Object.entries(of)) assert.equal((await open(hash(testKey), name, 'terms', 'ko')).state, other === flag ? 'off' : 'ok', `${flag} / ${name}`);
    assert.ok(tool);
  }
  revision = await f.one(boss, save, [revision, JSON.stringify({ ...allOn, enabled: false }), null, null, true]);
  for (const name of Object.values(of)) assert.equal((await open(hash(testKey), name, 'terms', 'ko')).state, 'off');
  await fails(f.one(boss, save, [0, JSON.stringify(allOn), null, null, true]), 'CN_MCP_STALE'); await fails(f.one(boss, save, [revision, JSON.stringify(allOn), null, null, false]), 'CN_MCP_CONFIRM');
  for (const bad of [{ ...allOn, prices: 'true' }, { enabled: true }, { ...allOn, extra: true }]) await fails(f.one(boss, save, [revision, JSON.stringify(bad), null, null, true]), 'CN_MCP_INVALID');
  await f.one(boss, save, [revision, null, null, 1, true]); assert.equal((await open(hash(testKey), 'get_product_price', null, null)).state, 'ok');
  for (const sql of [`update private.mcp_settings set note = 'x'`, `delete from private.mcp_settings`]) await fails(f.db.query(sql), 'CN_MCP_HISTORY');
});

test('MCP-DB-03: keys: only a hash is kept, two at most, and a stopped key is refused at once', async () => {
  const { f, boss, id } = await ready(), open = opened(f);
  await f.one(boss, add, [hash(key2), '새 키']); await fails(f.one(boss, add, [hash('third'), 'x']), 'CN_MCP_KEYS');
  await f.one(boss, `select public.studio_mcp_key_revoke($1)`, [id]);
  assert.equal((await open(hash(testKey), 'search_products', null, null)).state, 'denied'); assert.equal((await open(hash(key2), 'search_products', null, null)).state, 'ok');
  for (const [value, label] of [[testKey, 'x'], [hash('a'), ''], [hash('a'), '<b>'], [hash(testKey), 'again'], [null, 'x']]) await fails(f.one(boss, add, [value, label]), 'CN_MCP_INVALID');
  const everything = JSON.stringify((await f.db.query(`select (select jsonb_agg(k) from private.mcp_keys k) k, (select jsonb_agg(a) from public.audit_events a) a`)).rows) + JSON.stringify(await f.one(boss, `select public.studio_mcp()`));
  assert.ok(!everything.includes(testKey)); assert.ok(!JSON.stringify(await f.one(boss, `select public.studio_mcp()`)).includes(hash(testKey)), 'Studio does not show the hash either');
});

test('MCP-DB-07: a key with a last day: works until then, is refused after it like any wrong key, and makes room for the next one', async () => {
  const { f, boss } = await ready(), open = opened(f), dated = `select public.studio_mcp_key_add($1, $2, $3)`, state = async (key: string) => (await open(hash(key), 'get_product_price', null, null)).state;
  const id = await f.one<number>(boss, dated, [hash(key2), '14일', 14]);
  assert.equal(await state(key2), 'ok');
  const row = (await f.one<{ keys: { id: number; expires_at: string | null }[] }>(boss, `select public.studio_mcp()`)).keys; assert.equal(Math.round((new Date(row.find((key) => key.id === id)!.expires_at!).getTime() - Date.now()) / 86_400_000), 14); assert.equal(row.find((key) => key.id !== id)!.expires_at, null);
  await fails(f.one(boss, dated, [hash('third'), 'x', null]), 'CN_MCP_KEYS');
  await f.db.query(`update private.mcp_keys set created_at = now() - interval '15 days', expires_at = now() - interval '1 second' where id = $1`, [id]);
  assert.deepEqual(await open(hash(key2), 'get_product_price', null, null), await open(hash('never made'), 'get_product_price', null, null)); assert.equal((await open(hash(key2), 'connect', null, null)).state, 'denied');
  assert.equal(await state(testKey), 'ok', 'the other key goes on');
  await f.one(boss, dated, [hash('third'), '다음 키', 30]); assert.equal(await state('third'), 'ok');
  for (const days of [0, -1, 401]) await fails(f.one(boss, dated, [hash('x'), 'x', days]), 'CN_MCP_INVALID');
});

test('MCP-DB-04: counts only the tool and the day; 120 a minute; refusals do not pile up', async () => {
  const { f } = await ready(), open = opened(f);
  const states: string[] = []; for (let n = 0; n < 125; n += 1) states.push((await open(hash(testKey), 'connect', null, null)).state);
  const limited = states.filter((state) => state === 'limited').length; assert.ok(limited === 5 || new Date().getSeconds() < 10, String(limited));
  for (let n = 0; n < 20; n += 1) await open(hash('wrong'), 'connect', null, null);
  const refusals = (await f.db.query<{ kind: string; n: number }>(`select kind, n from private.mcp_refusals`)).rows; assert.ok(refusals.length <= 2); assert.ok(refusals.find((row) => row.kind === 'denied')!.n <= 3);
  const columns = (await f.db.query<{ c: string }>(`select string_agg(column_name, ',' order by column_name) c from information_schema.columns where table_schema = 'private' and table_name = 'mcp_days'`)).rows[0].c; assert.equal(columns, 'day,n,tool');
});

test('MCP-DB-05: over MCP: price, pause, price check and support details follow the database at the next question', async () => {
  const { f, boss } = await ready(), { call } = await connect(opened(f)), workbook = { siteLanguage: 'ko', productId: 'bimoji-ko', option: '03' };
  assert.equal((await call('get_product_price', workbook)).answer.priceMinor, 399);
  const korean = (on: boolean) => f.db.query(`insert into private.sale_controls (data) values ($1)`, [JSON.stringify({ ...allOpen, ko: on })]);
  await korean(false);
  const paused = await call('get_purchase_info', workbook); assert.equal(paused.answer.reason, 'language_sales_off'); assert.ok(!JSON.stringify(paused).includes('gumroad.com'));
  await korean(true);
  await f.one(boss, `select public.studio_mcp_check_save($1)`, [JSON.stringify([{ listing: 'bimoji-ko', option: '03', site: 399, store: 499, result: 'different' }])]);
  assert.equal((await call('get_product_price', workbook)).answer.status, 'price_unconfirmed');
  for (const bad of ['[]', '{}', '[{"listing":"x y","result":"same"}]', '[{"listing":"x","result":"good"}]', '[{"listing":"x","result":"same","site":"1"}]']) await fails(f.one(boss, `select public.studio_mcp_check_save($1)`, [bad]), 'CN_MCP_INVALID');
  await f.db.query(`insert into private.ai_support (data) values ($1)`, [JSON.stringify({ visible: true, phone: '070-1234-5678', name_ko: '가', name_en: 'a', name_ja: 'あ', hours_ko: null, hours_en: null, hours_ja: null, notice_ko: '안내', notice_en: 'notice', notice_ja: '案内' })]);
  const support = JSON.stringify((await call('get_support_info', { siteLanguage: 'ko' })).answer); assert.ok(!support.includes('070-1234-5678')); assert.ok(support.includes('안내'));
});

test('MCP-DB-06: policies: only what is in force; a draft, a planned and a future version stay unsaid', async () => {
  const { f } = await ready(), { call } = await connect(opened(f)), ask = async (policy: string, language: string, topic?: string) => (await call('get_policy', { policy, language, ...(topic && { topic }) })).answer;
  assert.equal((await ask('refund', 'ko')).status, 'unavailable'); assert.equal((await ask('japan_disclosure', 'ja')).status, 'unavailable'); assert.equal((await ask('japan_disclosure', 'ko')).status, 'needs_clarification');
  const text = (slug: 'refund', locale: 'ko', title: string) => JSON.stringify({ ...policies[slug][0].text[locale]!, title });
  const put = (version: number | null, state: string, title: string, publish: string | null, effective: string | null) => f.db.query(`insert into private.policy_documents (slug, locale, version, state, content, change_note, publish_at, published_at, effective_on, identity)
    values ('refund', 'ko', $1, $2, $3, '시험', ${publish ?? 'null'}, ${state === 'published' ? publish : 'null'}, ${effective ?? 'null'}, ${version ? `'{"values": {}}'` : 'null'})`, [version, state, text('refund', 'ko', title)]);
  await put(null, 'draft', '초안 제목', null, null);
  assert.equal((await ask('refund', 'ko')).status, 'unavailable');
  await put(1, 'published', '첫 정책', `now() - interval '2 days'`, `private.seoul_day(now()) - 1`);
  const now = await ask('refund', 'ko'); assert.equal(now.status, 'ok'); assert.equal(now.title, '첫 정책'); assert.equal(now.version, '1'); assert.ok(Array.isArray(now.summary));
  await f.db.query(`update private.policy_documents set state = 'scheduled', version = 2, publish_at = now() + interval '1 day', effective_on = private.seoul_day(now()) + 2, identity = '{"values": {}}', content = $1 where state = 'draft'`, [text('refund', 'ko', '예약 정책')]);
  await put(3, 'published', '미래 시행', `now() - interval '1 hour'`, `private.seoul_day(now()) + 8`);
  const still = JSON.stringify(await ask('refund', 'ko', '환불 가능한 경우')); assert.ok(still.includes('첫 정책')); assert.doesNotMatch(still, /초안 제목|예약 정책|미래 시행/);
});
