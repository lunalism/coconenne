// Studio → 다운로드: who downloaded and how often (DEC-082). Query parsing, identity fallbacks, the scope line and the
// synthetic demo fixture's per-customer totals (same definitions as public.studio_download_customers).
import assert from 'node:assert/strict';
import test from 'node:test';
import { activityKinds, downloadFilterQuery, identityText, kstStamp, parseDownloadFilter, scopeText } from '../lib/admin/downloads.ts';
import { parseRange } from '../lib/admin/range.ts';
import { sorts } from '../lib/admin/list.ts';
import { studioFixture } from '../lib/demo/studio-fixtures.ts';

test('DLC-01: filters from the URL: unknown values dropped, search trimmed and capped, customer must be a UUID', () => {
  assert.deepEqual(parseDownloadFilter({}), { search: '', result: '', customer: '', customerPage: 1, view: 'attempts' as const, newestFirst: false });
  assert.deepEqual(parseDownloadFilter({ q: '  합성   고객  ', result: 'verified', customer: '00000000-0000-4000-8000-0000000002BC', cpage: '3', view: 'activity', order: 'newest' }),
    { search: '합성 고객', result: 'verified', customer: '00000000-0000-4000-8000-0000000002bc', customerPage: 3, view: 'activity', newestFirst: true });
  assert.deepEqual(parseDownloadFilter({ q: ['a', 'b'], result: 'clicked', customer: "x' or 1=1", cpage: '-2' }), { search: '', result: '', customer: '', customerPage: 1, view: 'attempts' as const, newestFirst: false });
  assert.equal(parseDownloadFilter({ q: 'x'.repeat(300) }).search.length, 100);
  assert.deepEqual(downloadFilterQuery({ search: 'kim', result: '', customer: '' }), { q: 'kim', result: undefined, customer: undefined });
});

test('DLC-02: a missing name or email is said plainly, never filled from the other field', () => {
  assert.deepEqual(identityText({ name: null, email: 'a@example.test' }), { name: '이름 없음', email: 'a@example.test', missingName: true, missingEmail: false });
  assert.deepEqual(identityText({ name: '합성 고객', email: null }), { name: '합성 고객', email: '이메일 없음', missingName: false, missingEmail: true });
});

test('DLC-03: the scope line names every active condition', () => {
  assert.equal(scopeText('최근 30일', { search: 'kim', result: 'unverified', customer: '', customerPage: 1, view: 'attempts' as const, newestFirst: false }, '1월호'),
    '최근 30일 · 교재: 1월호 · 결과: 확인 없이 종료 · 검색: “kim”');
  assert.equal(scopeText('최근 7일', { search: '', result: '', customer: '', customerPage: 1, view: 'attempts' as const, newestFirst: false }, null), '최근 7일');
});

test('DLC-04: demo fixture: per-customer totals cover every matching attempt, agree with the attempt list, and keep filters combined', () => {
  const now = new Date('2026-12-13T03:00:00Z');
  const fixture = studioFixture('populated', now);
  const range = parseRange({ range: '30d' }, now);
  const sort = sorts.downloads[0];
  const none = { search: '', result: '' as const, customer: '', customerPage: 1, view: 'attempts' as const, newestFirst: false };
  const customers = fixture.customers(range, '', none);
  const list = fixture.attempts(range, '', sort, 1, none);
  assert.ok(customers.ok && list.ok);
  assert.ok(list.total > 25, 'more than one page of attempts');
  assert.equal(customers.data.totals.attempts, list.total);
  assert.equal(customers.data.rows.reduce((sum, row) => sum + row.attempts, 0), list.total);
  assert.ok(customers.data.rows.some((row) => row.name === null) && customers.data.rows.some((row) => row.email === null));
  for (const row of customers.data.rows) {
    const mine = fixture.attempts(range, '', sort, 1, { ...none, customer: row.id });
    assert.ok(mine.ok);
    assert.equal(mine.total, row.attempts, 'drill-down shows exactly the counted attempts');
    assert.ok(mine.rows.every((r) => r.customer?.id === row.id));
    assert.ok(row.verified <= row.attempts && row.orders <= row.attempts);
  }
  // Search combined with the result filter narrows both lists the same way.
  const target = customers.data.rows.find((row) => row.email)!;
  const narrowed = { ...none, search: target.email!.toUpperCase(), result: 'verified' as const };
  const c = fixture.customers(range, '', narrowed);
  const l = fixture.attempts(range, '', sort, 1, narrowed);
  assert.ok(c.ok && l.ok);
  assert.equal(c.data.totals.attempts, l.total);
  assert.ok(l.rows.every((r) => r.outcome === '전체 파일 수신 확인' && r.customer?.id === target.id));
  // Order-number search.
  const number = list.rows[0].order_number;
  const byNumber = fixture.attempts(range, '', sort, 1, { ...none, search: number.toLowerCase() });
  assert.ok(byNumber.ok && byNumber.rows.every((r) => r.order_number === number));
});

test('DLC-05: timeline labels say where each event comes from; KST stamps are precise; unknown view/order fall back', () => {
  assert.equal(kstStamp('2026-12-13T06:57:31.400Z'), '2026-12-13 15:57:31 KST');
  assert.equal(kstStamp('2026-12-31T15:00:00Z'), '2027-01-01 00:00:00 KST');
  assert.deepEqual(Object.values(activityKinds).map((k) => [k.label, k.server]), [['파일 받기 요청', true], ['파일 수신 완료', true], ['PDF 저장 클릭', false]]);
  assert.doesNotMatch(activityKinds.save.label + activityKinds.save.source, /완료|저장됨|저장 성공/);
  const f = parseDownloadFilter({ view: 'timeline', order: 'random' });
  assert.deepEqual([f.view, f.newestFirst], ['attempts', false]);
});
