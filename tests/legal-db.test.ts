// 特定商取引法に基づく表記 in Studio, the Japanese spellings and the state of the report (migration 30).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { japanLegalText } from '../lib/policies/japan.ts';
import { policyLocales, policySlugs } from '../lib/policies/types.ts';
import { fails, fixture, google, reader } from './support/database.ts';

const details = { business_name: 'Synthetic', representative: 'Synthetic Person', business_number: '000-00-00000', address: 'TEST ONLY', support_email: 'help@example.test', privacy_officer: 'Synthetic Person', privacy_email: 'help@example.test' };
const lacking = ['support_phone', 'mail_order_number', 'business_name_en', 'representative_en', 'address_en'];
type Legal = { visible: boolean; footer: boolean; in_force: string | null; missing: { required: string[]; acceptable: string[] }; open: { document: string; revision: number; sha256: string } | null; rows: { id: string; version: number | null }[] };

async function studio(saved: Record<string, string> = details) {
  const f = await fixture(), staff = await f.operator();
  const call = <T,>(sql: string, params: unknown[] = []) => f.one<T>(staff, sql, params);
  const keys = Object.keys(saved);
  await f.db.query(`insert into private.seller_settings (id, ${keys.join()}) values (true, ${keys.map((_, n) => `$${n + 1}`).join()}) on conflict (id) do update set ${keys.map((key) => `${key} = excluded.${key}`).join()}`, Object.values(saved));
  const today = (await f.db.query<{ d: string }>(`select private.seoul_day(now())::text d`)).rows[0].d;
  const start = (content: unknown = japanLegalText, from: string | null = null) => call<string>(`select public.studio_policy_start('legal', 'ja', $1, $2)`, [from, content && JSON.stringify(content)]);
  const publish = async (id: string, revision = 1) => { await call(`select public.studio_policy_save($1, $2, $3, '初版', 'none', $4, null)`, [id, revision, JSON.stringify(japanLegalText), today]); return call(`select public.studio_policy_publish($1, $2, null, true)`, [id, revision + 1]); };
  const legal = () => call<Legal>(`select public.studio_legal()`);
  const show = (visible: boolean, footer: boolean, accepted: string[] = ['support_phone']) => call(`select public.studio_legal_display($1, $2, $3)`, [visible, footer, accepted]);
  const status = () => f.one<{ visible: boolean; footer: boolean }>(null, `select public.legal_status()`);
  const page = () => f.one<{ current: { version: number } | null; versions: unknown[] }>(null, `select public.policy_page('legal', 'ja')`);
  return { ...f, staff, call, today, start, publish, legal, show, status, page };
}

test('LEGAL-DB-01: a published text stays hidden until it is shown; hiding always works', async () => {
  const s = await studio(), off = { visible: false, footer: false };
  assert.deepEqual(await s.status(), off);
  await fails(s.show(true, true), 'CN_LEGAL_NOT_PUBLISHED');
  await s.publish(await s.start());
  assert.deepEqual(await s.status(), off);
  assert.deepEqual(await s.page(), { current: null, upcoming: null, chosen: null, versions: [] });
  assert.equal((await s.as(null, `select * from public.policy_index()`)).length, 0);
  await fails(s.show(true, true, []), 'CN_LEGAL_ACCEPT');
  await fails(s.show(false, true), 'CN_LEGAL_INVALID');
  await s.show(true, false);
  assert.deepEqual(await s.status(), { visible: true, footer: false });
  assert.equal((await s.page()).current!.version, 1);
  await s.show(true, true);
  assert.deepEqual(await s.status(), { visible: true, footer: true });
  await s.show(false, false, []);
  assert.deepEqual(await s.status(), off);
  assert.equal((await s.page()).current, null);
  await s.db.close();
});

test('LEGAL-DB-02: versions and restoring work as for the policies; Japanese only; details must be saved', async () => {
  const s = await studio({ business_name: 'Synthetic', support_email: 'help@example.test' });
  await fails(s.call(`select public.studio_policy_start('legal', 'ko', null, $1)`, [JSON.stringify(japanLegalText)]), 'CN_POLICY_INVALID');
  await fails(s.db.query(`insert into private.policy_documents (slug, locale, content, created_by, updated_by) values ('legal', 'en', $1, gen_random_uuid(), gen_random_uuid())`, [JSON.stringify(japanLegalText)]), 'policy_documents_slug_check');
  const first = await s.start();
  await fails(s.start(), 'CN_POLICY_OPEN');
  await s.publish(first);
  await fails(s.show(true, true), 'CN_LEGAL_SELLER');
  assert.deepEqual((await s.legal()).missing, { required: ['representative', 'address'], acceptable: ['support_phone'] });
  const again = await s.start(null, first);
  assert.equal((await s.legal()).open!.document, again);
  await s.publish(again);
  assert.deepEqual((await s.legal()).rows.map((row) => row.version), [2, 1]);
  await s.db.close();
});

test('LEGAL-DB-03: published with the twelve in one step, or none of the thirteen', async () => {
  const s = await studio();
  const plain = { title: 'T', description: 'About', summary: ['One'], clauses: [{ id: 'purpose', title: 'Purpose', body: ['TEST ONLY text'] }] };
  for (const slug of policySlugs) for (const locale of policyLocales) await s.call(`select public.studio_policy_start($1, $2, null, $3)`, [slug, locale, JSON.stringify(plain)]);
  const legal = await s.start(), before = await s.legal();
  const { candidates } = await s.call<{ candidates: { document: string; sha256: string }[] }>(`select public.studio_policy_release()`);
  assert.equal(candidates.length, 12); // the disclosure is not one of the twelve
  const release = await s.call<string>(`select public.studio_policy_release_approve($1)`, [JSON.stringify(candidates.map(({ document, sha256 }) => ({ document, sha256 })))]);
  const go = (sha256: string, accepted = lacking, document: string | null = legal) => s.call(`select public.studio_policy_release_publish_with_legal($1, $2, $3, true, $4, $5)`, [release, s.today, accepted, document, sha256]);
  await fails(go('0'.repeat(64)), 'CN_POLICY_RELEASE_CHANGED');
  await fails(go(before.open!.sha256, lacking, null), 'CN_POLICY_STATE');
  await fails(go(before.open!.sha256, lacking.slice(1)), 'CN_POLICY_RELEASE_ACCEPT');
  assert.equal((await s.db.query<{ n: number }>(`select count(*)::int n from private.policy_documents where version is not null`)).rows[0].n, 0);
  assert.equal((await s.status()).visible, false);
  await go(before.open!.sha256);
  assert.equal((await s.as(null, `select * from public.policy_index()`)).length, 13);
  assert.deepEqual(await s.status(), { visible: true, footer: true });
  assert.equal((await s.db.query<{ n: number }>(`select count(distinct (effective_on, publish_at))::int n from private.policy_documents`)).rows[0].n, 1);
  await s.db.close();
});

test('LEGAL-DB-04: Japanese spellings are saved, an older site version keeps them, and Hangul is refused', async () => {
  const s = await studio();
  const base = Object.fromEntries(['business_name', 'representative', 'business_number', 'address', 'mail_order_number', 'registration_authority', 'support_phone', 'support_email', 'support_hours', 'confirmation_timing'].map((key) => [key, (details as Record<string, string>)[key] ?? null]));
  const save = (values: object, revision: number) => s.call<{ revision: number; changed: string[] }>(`select public.studio_seller_settings_save($1, $2)`, [JSON.stringify({ ...base, ...values }), revision]);
  const { revision } = (await s.db.query<{ revision: number }>(`select revision from private.seller_settings`)).rows[0];
  const next = await save({ representative_ja: 'テスト代表', address_ja: 'テスト住所1' }, revision);
  assert.deepEqual(next.changed, ['representative_ja', 'address_ja']);
  await fails(save({ business_name_ja: '합성' }, next.revision), 'CN_SELLER_INVALID');
  assert.deepEqual((await save({ support_hours: 'TEST' }, next.revision)).changed, ['support_hours']); // the three keys left out
  assert.equal((await s.db.query<{ v: string }>(`select representative_ja v from private.seller_settings`)).rows[0].v, 'テスト代表');
  await s.db.close();
});

test('LEGAL-DB-05: the state of the report is for operators only and never public', async () => {
  const s = await studio();
  assert.equal(await s.call(`select public.studio_seller_filing()`), null);
  await fails(s.call(`select public.studio_seller_filing_save('done', null)`), 'CN_FILING_INVALID');
  await fails(s.call(`select public.studio_seller_filing_save('processing', $1::date + 1)`, [s.today]), 'CN_FILING_INVALID');
  await s.call(`select public.studio_seller_filing_save('processing', $1)`, [s.today]);
  const filing = await s.call<Record<string, unknown>>(`select public.studio_seller_filing()`);
  assert.deepEqual([filing.status, filing.submitted_on, Object.keys(filing).sort()], ['processing', s.today, ['status', 'submitted_on', 'updated_at']]);
  assert.doesNotMatch(JSON.stringify(await s.one(null, `select public.seller_public()`)), /processing|filing/);
  for (const sql of [`select public.studio_seller_filing()`, `select public.studio_seller_filing_save('accepted', null)`, `select public.studio_legal()`, `select public.studio_legal_display(false, false, '{}')`,
    `select public.studio_policy_release_publish_with_legal(gen_random_uuid(), current_date, '{}', true, gen_random_uuid(), 'x')`]) {
    await fails(s.as(null, sql), 'permission denied');
    await fails(s.as(google(reader), sql), 'CN_ADMIN_REQUIRED');
  }
  await fails(s.as(null, `select * from private.seller_filing`), 'permission denied');
  await s.db.close();
});
