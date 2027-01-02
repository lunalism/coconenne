// 변경 기록: what an entry says, what is kept back, and what counts as done. Invented values only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditBundles, auditGroup, auditGroups, auditKinds, auditLines, auditResult, auditResultQuery, auditTarget, auditValue, auditWho, kindsOf, maskText, type AuditGroup } from '../lib/admin/audit.ts';

test('AUDIT-01 every kind belongs to one group, and the groups together are all of them', () => {
  const all = (Object.keys(auditGroups) as AuditGroup[]).flatMap(kindsOf);
  assert.deepEqual([...all].sort(), [...auditKinds].sort());
  for (const [kind, group] of [['studio_mfa_locked', 'access'], ['admin_grant_insert', 'access'], ['content_published', 'product'], ['product_price', 'product'], ['legal_display_updated', 'policy'], ['sale_controls_saved', 'sale'], ['mcp_key_added', 'assistant'], ['seller_filing_updated', 'seller'], ['refund_completed', 'order'], ['site_switch', 'site'], ['app_document_published', 'app'], ['media_added', 'media']]) assert.equal(auditGroup(kind), group, kind);
});

test('AUDIT-02 a result is only said where the entry holds it', () => {
  assert.equal(auditResult('content_published', {}), 'ok');
  assert.equal(auditResult('external_offer_checked', { ok: false }), 'fail'); assert.equal(auditResult('external_offer_checked', { ok: true }), 'ok'); assert.equal(auditResult('external_listing_checked', {}), 'unknown');
  assert.equal(auditResult('studio_mfa_attempt', { attempt: 2 }), 'unknown'); assert.equal(auditResult('studio_mfa_locked', {}), 'fail');
  assert.equal(auditResult('import_batch_close', { state: 'stopped' }), 'part'); assert.equal(auditResult('import_batch_close', { state: 'finished' }), 'ok');
  assert.equal(auditResult('something_new', {}), 'unknown');
  for (const result of ['ok', 'fail', 'part', 'unknown'] as const) assert.doesNotMatch(auditResultQuery(result), /\s|\(\)/);
});

test('AUDIT-03 before and after stand only where both were kept', () => {
  assert.deepEqual(auditLines({ slug: 'demo-01', from: 12000, to: 15000 }).change, { before: '12,000', after: '15,000' });
  assert.deepEqual(auditLines({ locale: 'ja', before: false, after: true }).change, { before: '아니오', after: '예' });
  assert.deepEqual(auditLines({ kind: 'item', key: 'demo', from: 'shown', to: 'hidden' }).change, { before: '보임', after: '숨김' });
  assert.equal(auditLines({ kind: 'item', key: 'demo', to: 'discarded' }).change, null, 'only the new one is known');
  assert.equal(auditLines({ fields: ['address'] }).change, null); assert.equal(auditLines(null).lines.length, 0);
});

test('AUDIT-04 mail, telephone, keys and the tail of an address are kept back; dates and amounts are not', () => {
  const text = maskText('write to someone@example.test or 010-0000-0000, +82 10-0000-0000, https://shop.example.test/l/demo?key=abc#x');
  assert.doesNotMatch(text, /someone|0000-0000|key=abc/); assert.match(text, /https:\/\/shop\.example\.test\/l\/demo\?…/);
  assert.equal(maskText('2027-01-02 2027-01-02T10:20:30'), '2027-01-02 2027-01-02T10:20:30'); assert.equal(maskText('demo-workbook-01--en'), 'demo-workbook-01--en');
  assert.equal(maskText('a'.repeat(20) + '1'.repeat(20)).length, 9); assert.equal(maskText('00000000-0000-4000-8000-000000000001'), '00000000…');
  assert.equal(auditValue('token', 'x'), '(가림)'); assert.doesNotMatch(auditValue('data', { phone: '02-000-0000', api_key: 'abcdef', on: true }), /02-000|abcdef/);
  assert.equal(auditValue('url_changed', true), '예'); assert.equal(auditValue('fields', ['a@example.test']), '(이메일 가림)');
});

test('AUDIT-05 the target is named where its name is known, and leads to its own screen', () => {
  const names = new Map([['demo-01', 'Kitchen Korean 1']]), id = '00000000-0000-4000-8000-000000000001';
  assert.deepEqual(auditTarget('content_published', { kind: 'item', key: 'demo-01' }, names), { text: '상품 · Kitchen Korean 1', href: '/studio/register?edit=demo-01' });
  assert.equal(auditTarget('product_price', { slug: 'demo-01' }, names).href, '/studio/catalog?q=demo-01'); assert.equal(auditTarget('external_offer_saved', { slug: 'other' }, names).text, 'other');
  assert.deepEqual(auditTarget('policy_published', { policy: 'terms', locale: 'ja', document: id }), { text: '이용약관 · 일본어', href: `/studio/settings/policies/${id}` });
  assert.equal(auditTarget('policy_published', { policy: 'legal', document: id }).href, '/studio/settings/legal'); assert.equal(auditTarget('studio_mfa_verified', {}).href, '/studio/settings/security');
  assert.equal(auditWho(null), '자동 또는 시스템'); assert.equal(auditWho(id, id), '나'); assert.equal(auditWho(id), '계정 00000000…');
});

test('AUDIT-06 a run of the same work is one line; two are not, and neither is work of somebody else or of another minute', () => {
  const row = (kind: string, second: number, actor = 'a') => ({ kind, actor, occurred_at: new Date(1_800_000_000_000 + second * 1000).toISOString() });
  assert.deepEqual(auditBundles([row('content_published', 3), row('content_published', 2), row('content_published', 1), row('media_added', 1), row('media_added', 0)]).map((run) => run.length), [3, 1, 1]);
  assert.deepEqual(auditBundles([row('media_added', 60), row('media_added', 30), row('media_added', 0)]).map((run) => run.length), [1, 1, 1]);
  assert.deepEqual(auditBundles([row('media_added', 2), row('media_added', 1, 'b'), row('media_added', 0)]).length, 3);
});
