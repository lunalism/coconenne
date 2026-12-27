// Studio dashboard helpers (DEC-047): Seoul date ranges, metric wording and the synthetic review fixture.
// Aggregate correctness against real SQL is in tests/database.test.ts (STUDIO-08).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { duration, percent, readiness, unverifiedTotal, type ProductMetrics } from '../lib/admin/metrics.ts';
import { exactKst, issueTitle, lastPage, pageRows, PAGE_SIZE, parsePage, parseSort, shortKst } from '../lib/admin/list.ts';
import { studioNavFor } from '../lib/admin/paths.ts';
import { addDays, parseRange, seoulStart, seoulToday } from '../lib/admin/range.ts';
import { studioFixture } from '../lib/demo/studio-fixtures.ts';

test('Seoul day boundaries: today switches at 00:00 KST (15:00 UTC), ranges are [from 00:00, to+1 00:00) KST', () => {
  assert.equal(seoulToday(new Date('2026-12-11T14:59:59.999Z')), '2026-12-11');
  assert.equal(seoulToday(new Date('2026-12-11T15:00:00.000Z')), '2026-12-12');
  assert.equal(seoulToday(new Date('2026-11-30T15:00:00Z')), '2026-12-01'); // month rollover
  assert.equal(seoulStart('2026-12-01'), '2026-11-30T15:00:00.000Z');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  const now = new Date('2026-12-11T03:00:00Z');
  const month = parseRange({}, now);
  assert.deepEqual([month.key, month.from, month.to, month.days, month.invalid], ['30d', '2026-11-12', '2026-12-11', 30, false]);
  assert.equal(month.start, '2026-11-11T15:00:00.000Z');
  assert.equal(month.end, '2026-12-11T15:00:00.000Z');
  const week = parseRange({ range: '7d' }, now);
  assert.deepEqual([week.from, week.to, week.days], ['2026-12-05', '2026-12-11', 7]);
  const custom = parseRange({ from: '2026-12-01', to: '2026-12-01' }, now);
  assert.deepEqual([custom.key, custom.days, custom.start, custom.end], ['custom', 1, '2026-11-30T15:00:00.000Z', '2026-12-01T15:00:00.000Z']);
  // Malformed, impossible, reversed or over-long custom ranges fall back to 30 days and say so.
  for (const bad of [{ from: '2026-12-10', to: '2026-12-01' }, { from: '2026-02-30', to: '2026-03-01' }, { from: 'x', to: '2026-12-01' },
    { from: '2025-01-01', to: '2026-12-01' }, { from: '2026-12-01' }]) {
    const range = parseRange(bad, now);
    assert.deepEqual([range.key, range.invalid], ['30d', true], JSON.stringify(bad));
  }
  assert.equal(parseRange({ from: '2025-12-11', to: '2026-12-12' }, now).invalid, false); // 367 days, the SQL limit
});

test('Metric wording: zero denominators read “해당 없음”, durations in Korean', () => {
  assert.equal(percent(null), '해당 없음');
  assert.equal(percent(0), '0%');
  assert.equal(percent(0.1234), '12.3%');
  assert.equal(percent(2 / 3), '66.7%');
  assert.equal(duration(null), '해당 없음');
  assert.equal(duration(30), '1분 미만');
  assert.equal(duration(7200), '2시간');
  assert.equal(duration(2 * 86400 + 3 * 3600 + 59), '2일 3시간');
  assert.equal(duration(5 * 3600 + 12 * 60), '5시간 12분');
});

test('Publishing readiness lists exactly what is missing', () => {
  const product: ProductMetrics = { slug: 'p', title: 'P', status: 'draft', price_krw: null, has_asset: false, asset_version_id: null, asset_check: null,
    orders_created: 0, confirmed_count: 0, confirmed_krw: 0, verified_downloads: 0 };
  const none = readiness(product, { purchase: null, download: null });
  assert.equal(none.ready, false);
  assert.deepEqual(none.checks.filter((check) => !check.ok).map((check) => check.missing), ['가격 미정', '파일 버전 없음', '파일 미검증', '구매 안내 없음', '다운로드 안내 없음']);
  const notice = { id: 'n', activated_at: '2026-12-01T00:00:00Z' };
  const ready = readiness({ ...product, price_krw: 9900, has_asset: true, asset_check: { ok: true, checked_at: notice.activated_at } }, { purchase: notice, download: notice });
  assert.equal(ready.ready, true);
  assert.equal(readiness({ ...product, price_krw: 9900, has_asset: true, asset_check: { ok: false, checked_at: notice.activated_at } }, { purchase: notice, download: notice })
    .checks.find((check) => !check.ok)?.missing, '파일 검증 실패');
});

test('Studio navigation is the same for /studio and the local review copy; settings is current on any settings page', () => {
  const demo = studioNavFor('/demo/studio/empty');
  assert.deepEqual(demo.map((item) => item.href), ['/demo/studio/empty', '/demo/studio/empty/orders', '/demo/studio/empty/payments', '/demo/studio/empty/refunds', '/demo/studio/empty/sales', '/demo/studio/empty/products',
    '/demo/studio/empty/downloads', '/demo/studio/empty/analytics', '/demo/studio/empty/audit', '/demo/studio/empty/settings/security']);
  assert.deepEqual(demo.filter((item) => item.current('/demo/studio/empty/settings/security')).map((item) => item.name), ['설정']);
});

test('Synthetic review fixture: totals match their daily series and tables; empty is empty; error fails', () => {
  const now = new Date('2026-12-11T03:00:00Z');
  const range = parseRange({}, now);
  const populated = studioFixture('populated', now);
  const result = populated.metrics(range);
  assert.ok(result.ok);
  const m = result.metrics;
  assert.ok(m.payments.count > 0 && m.orders.created > 0 && m.downloads.total > 0);
  assert.equal(m.payments.daily.length, 30);
  assert.equal(m.payments.daily.reduce((sum, day) => sum + day.amount_krw, 0), m.payments.amount_krw);
  assert.equal(m.payments.daily.reduce((sum, day) => sum + day.count, 0), m.payments.count);
  assert.equal(m.downloads.daily.reduce((sum, day) => sum + day.verified + day.unverified + day.pending, 0), m.downloads.total);
  assert.equal(m.downloads.verified + unverifiedTotal(m.downloads) + m.downloads.pending, m.downloads.total);
  // studio_metrics has no refunded count (migration 5); refunded orders are the rest (DEC-097), shown as such in Studio.
  const refunded = m.orders.created - (m.orders.awaiting_payment + m.orders.paid + m.orders.cancelled + m.orders.refund_requested);
  assert.ok(refunded >= 0 && refunded <= 1);
  assert.equal(m.products.reduce((sum, product) => sum + product.confirmed_krw, 0), m.payments.amount_krw);
  const newest = parseSort('orders', undefined);
  const orders = populated.orders(range, '', '', false, newest, 1);
  assert.ok(orders.ok && orders.total === m.orders.created);
  const attempts = populated.attempts(range, '', parseSort('downloads', undefined), 1);
  assert.ok(attempts.ok && attempts.total === m.downloads.total);
  // Pagination: totals and aggregates do not depend on the page; pages partition the rows in sort order.
  assert.ok(orders.ok && orders.rows.length === Math.min(PAGE_SIZE, orders.total));
  const pages = Array.from({ length: lastPage(orders.total) }, (_, i) => populated.orders(range, '', '', false, newest, i + 1));
  const seen = pages.flatMap((p) => (p.ok ? p.rows.map((row) => row.created_at) : []));
  assert.equal(seen.length, orders.total);
  assert.equal(new Set(pages.flatMap((p) => (p.ok ? p.rows.map((row) => row.id) : []))).size, orders.total);
  assert.deepEqual(seen, [...seen].sort().reverse());
  assert.ok(pages.every((p) => p.ok && p.total === orders.total));
  const beyond = populated.orders(range, '', '', false, newest, 999);
  assert.ok(beyond.ok && beyond.page === lastPage(orders.total) && beyond.rows.length > 0); // a stale page shows the last page
  const byAmount = populated.orders(range, '', '', false, parseSort('orders', 'amount_desc'), 1);
  assert.ok(byAmount.ok);
  assert.deepEqual(byAmount.rows.map((row) => row.price_krw), [...byAmount.rows.map((row) => row.price_krw)].sort((a, b) => b - a));
  assert.equal(populated.metrics(range).ok && (populated.metrics(range) as { metrics: typeof m }).metrics.orders.created, m.orders.created);
  // The download queue is current state: identical for any range.
  const week = parseRange({ range: '7d' }, now);
  const weekly = populated.metrics(week);
  assert.ok(weekly.ok);
  assert.deepEqual(weekly.metrics.queue, m.queue);
  // Product filter narrows both the aggregates and the list consistently.
  const slug = m.products.find((product) => product.confirmed_count > 0)!.slug;
  const one = populated.metrics(range, slug);
  assert.ok(one.ok);
  assert.equal(one.metrics.payments.amount_krw, m.products.find((product) => product.slug === slug)!.confirmed_krw);
  const empty = studioFixture('empty', now).metrics(range);
  assert.ok(empty.ok);
  assert.deepEqual([empty.metrics.payments.count, empty.metrics.orders.created, empty.metrics.downloads.total, empty.metrics.orders.paid_rate, empty.metrics.downloads.success_rate],
    [0, 0, 0, null, null]);
  assert.equal(empty.metrics.products.length, 12);
  assert.ok(empty.metrics.products.every((product) => product.price_krw === null && product.status === 'draft'));
  assert.deepEqual(studioFixture('error', now).metrics(range), { ok: false, code: 'SYNTHETIC_ERROR' });
});

test('List helpers: page and sort parsing, issue titles, short and exact KST times', () => {
  assert.deepEqual([parsePage(undefined), parsePage('3'), parsePage('0'), parsePage('-2'), parsePage('x'), parsePage('999999')], [1, 3, 1, 1, 1, 1]);
  assert.deepEqual(pageRows(2), { from: 25, to: 49 });
  assert.deepEqual([lastPage(0), lastPage(25), lastPage(26)], [1, 1, 2]);
  assert.equal(parseSort('orders', 'amount_asc').column, 'price_krw');
  assert.equal(parseSort('orders', 'drop table', 'created_asc').key, 'created_asc'); // unknown values never reach the query
  assert.equal(parseSort('audit', undefined).key, 'occurred_desc');
  assert.deepEqual(issueTitle('365일 일본어 바른 글씨 습관 — 12월호'), { issue: '12월호', series: '365일 일본어 바른 글씨 습관' });
  assert.deepEqual(issueTitle('하루 한 장, 일본어 손글씨 교정'), { issue: '하루 한 장, 일본어 손글씨 교정', series: null });
  const now = new Date('2026-12-11T03:00:00Z');
  assert.equal(shortKst('2026-12-10T15:00:05Z', now), '12.11 00:00'); // midnight KST is the next Seoul day
  assert.equal(shortKst('2025-12-31T14:59:59Z', now), '2025.12.31 23:59');
  assert.equal(exactKst('2026-12-10T15:00:05Z'), '2026-12-11 00:00:05 KST');
});

test('STAT-FIT-01: metric groups choose columns from the width their figures need, never by shrinking or breaking a figure', async () => {
  const { statFit, statNeed } = await import('../lib/admin/stat-fit.ts');
  // Measured one-line widths (Pretendard 600, Chromium and WebKit agree): the estimate must never be smaller.
  const measured: [string, boolean, number][] = [['₩374,700', true, 159], ['₩12,480,000', true, 208], ['₩123,456,789', true, 228],
    ['₩374,700', false, 139], ['₩123,456,789', false, 200], ['1,248건', false, 103], ['100%', false, 79], ['1,248회', false, 103]];
  for (const [text, primary, px] of measured) assert.ok(statNeed(text, primary) - 33 >= px, `${text} ${primary}: estimate ${statNeed(text, primary) - 33} < measured ${px}`);
  // Typical payment row: all four in one row from an 800 px group, two per row from 440 px.
  assert.deepEqual(statFit([{ value: '₩374,700', primary: true }, { value: '12건' }, { value: '30건' }, { value: '9건' }]), { c4: '800', c2: '440' });
  // Owner's case: ₩374,700 in a 625–748 px group (sidebar visible, 901–1024 px windows) is two per row, not four.
  const owner = statFit([{ value: '₩374,700', primary: true }, { value: '1,248건' }, { value: '1,248건' }, { value: '1,248건' }]);
  assert.equal(owner.c4, '800');
  // A nine-digit amount still fits four in one row from 800 px: its column widens (min-content) and the others share the rest.
  const big = statFit([{ value: '₩123,456,789', primary: true }, { value: '1,248건' }, { value: '1,248건' }, { value: '100%' }]);
  assert.ok(Number(big.c4) >= 640 && Number(big.c2) >= 440, JSON.stringify(big));
  // Refund row: four figures including a won amount, not primary.
  assert.deepEqual(statFit([{ value: '0건' }, { value: '0건' }, { value: '1건' }, { value: '₩1,500' }]), { c4: '800', c2: '440' });
});
