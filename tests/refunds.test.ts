import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRefundDates } from '../lib/admin/refunds.ts';
import { demoRefundMetrics, demoRefunds } from '../lib/demo/refund-fixtures.ts';
import { studioFixture } from '../lib/demo/studio-fixtures.ts';
import { parseRange } from '../lib/admin/range.ts';
import {
  currentRefund, kstLocalNow, parseRefundFilter, refundAmount, refundStateLabel, refundStateText, refundText, transferInstant,
} from '../lib/commerce/refunds.ts';
import { refundCopyIn } from '../lib/i18n/messages/refund.ts';

test('REFUND-UI-01: customer and Studio status names are exactly the five stored states', () => {
  assert.deepEqual(refundStateLabel, {
    requested: '환불 요청 접수', reviewing: '환불 검토 중', approved: '환불 승인 · 송금 대기', completed: '환불 완료', rejected: '환불 요청 거절',
  });
  // Approval is never described as money sent; completion is.
  assert.match(refundStateText.approved, /아직 송금 전/);
  assert.doesNotMatch(refundStateText.approved, /송금했습니다/);
  assert.match(refundStateText.completed, /송금했습니다/);
  assert.match(refundStateText.requested, /새 다운로드는 중지/);
  assert.match(refundStateText.rejected, /다시 받을 수 있습니다/);
  // Product-neutral: diary customers are not told about a workbook.
  for (const text of Object.values(refundStateText)) assert.doesNotMatch(text, /교재/);
});

test('REFUND-UI-02: the request shown is the active one, else the latest', () => {
  const at = (h: number) => new Date(Date.UTC(2026, 11, 14, h)).toISOString();
  assert.equal(currentRefund([]), null);
  assert.equal(currentRefund([{ state: 'rejected' as const, requested_at: at(1) }, { state: 'reviewing' as const, requested_at: at(2) }])?.state, 'reviewing');
  assert.equal(currentRefund([{ state: 'completed' as const, requested_at: at(3) }, { state: 'rejected' as const, requested_at: at(1) }])?.state, 'completed');
});

test('REFUND-UI-03: text, amount and transfer-time input follow the SQL limits', () => {
  assert.equal(refundText(null, 500), null);
  assert.equal(refundText('   ', 500), null);
  assert.equal(refundText('  첫 줄\r\n둘째 줄  ', 500), '첫 줄\n둘째 줄', 'CRLF from a textarea becomes LF before the database sees it');
  assert.equal(refundText('가'.repeat(500), 500), '가'.repeat(500));
  assert.equal(refundText('가'.repeat(501), 500), 'invalid');
  assert.equal(refundText(`보이지 않는${String.fromCharCode(0x200b)}문자`, 500), 'invalid');
  assert.equal(refundText(`제어${String.fromCharCode(7)}`, 500), 'invalid');
  assert.equal(refundText(5, 500), 'invalid');
  assert.equal(refundAmount('1,500원'), 1500);
  assert.equal(refundAmount('₩ 9900'), 9900);
  for (const bad of ['', '1.5', '-1500', 'abc', '1500000000', null]) assert.equal(refundAmount(bad), null, String(bad));
  // datetime-local in Korea time → UTC instant (no daylight saving in Korea).
  assert.equal(transferInstant('2026-12-14T09:30'), '2026-12-14T00:30:00.000Z');
  assert.equal(transferInstant('2027-01-01T08:59'), '2026-12-31T23:59:00.000Z');
  for (const bad of ['2026-02-30T10:00', '2026-12-14 09:30', '2026-12-14T24:00', '', 'now', null]) assert.equal(transferInstant(bad), null, String(bad));
  assert.equal(kstLocalNow(new Date('2026-12-14T15:30:00Z')), '2026-12-15T00:30');
});

test('REFUND-UI-04: Studio list filters drop unknown values; dates are both-or-neither, at most 366 days', () => {
  assert.deepEqual(parseRefundFilter({}), { state: 'open', search: '', page: 1 });
  assert.deepEqual(parseRefundFilter({ state: 'approved', q: '  CN-1  ', page: '3' }), { state: 'approved', search: 'CN-1', page: 3 });
  assert.deepEqual(parseRefundFilter({ state: 'paid', page: '0', q: 'x'.repeat(200) }), { state: 'open', search: 'x'.repeat(100), page: 1 });
  assert.deepEqual(parseRefundDates('2026-12-01', '2026-12-14'), { dates: { from: '2026-12-01', to: '2026-12-14' }, invalid: false });
  assert.deepEqual(parseRefundDates(undefined, undefined), { dates: null, invalid: false });
  for (const [from, to] of [['2026-12-01', ''], ['2026-12-14', '2026-12-01'], ['2025-01-01', '2026-12-01'], ['2026-02-30', '2026-03-01']]) {
    assert.equal(parseRefundDates(from, to).invalid, true, `${from}..${to}`);
  }
});

test('REFUND-UI-05: the synthetic review data is one business state — queue, refund cards and list reconcile; every state is present', () => {
  const now = new Date('2026-12-14T10:00:00Z');
  const range = parseRange({}, now);
  const all = demoRefunds('populated', 'all', '', null, now);
  assert.ok(all.ok);
  assert.deepEqual(new Set(all.rows.map((row) => row.state)), new Set(['requested', 'reviewing', 'approved', 'completed', 'rejected']));
  const metrics = studioFixture('populated', now).metrics(range);
  const refunds = demoRefundMetrics('populated', range, now);
  const open = demoRefunds('populated', 'open', '', null, now);
  assert.ok(metrics.ok && refunds.ok && open.ok);
  const pending = refunds.metrics.awaiting_review + refunds.metrics.approved_waiting;
  assert.equal(metrics.metrics.queue.refund_requested, pending, 'queue 환불 처리 = 검토 대기 + 승인 · 송금 대기');
  assert.equal(open.total, pending, 'list 처리 중 = the same');
  assert.equal(open.total, all.counts.requested + all.counts.reviewing + all.counts.approved);
  // One active request per refund_requested order; a rejected request followed by a new one; completed only on refunded orders.
  const activeOrders = all.rows.filter((row) => ['requested', 'reviewing', 'approved'].includes(row.state)).map((row) => row.order_id);
  assert.equal(new Set(activeOrders).size, activeOrders.length);
  assert.ok(all.rows.some((row) => row.state === 'requested' && row.earlier_requests > 0));
  for (const row of all.rows) {
    if (row.state === 'completed') assert.equal(row.order_status, 'refunded');
    if (activeOrders.includes(row.order_id)) assert.equal(row.order_status, 'refund_requested');
    if (row.state === 'rejected' && !activeOrders.includes(row.order_id)) assert.equal(row.order_status, 'paid');
  }
  // Outstanding counts ignore the period; completed counts follow the transfer time in the KST range.
  const narrow = parseRange({ range: 'custom', from: '2020-01-01', to: '2020-01-02' }, now);
  const old = demoRefundMetrics('populated', narrow, now);
  assert.ok(old.ok);
  assert.equal(old.metrics.awaiting_review + old.metrics.approved_waiting, pending);
  assert.equal(old.metrics.completed_count, 0);
  assert.equal(refunds.metrics.completed_count, all.counts.completed);
  for (const scenario of ['empty'] as const) {
    const e = demoRefundMetrics(scenario, range, now); const m = studioFixture(scenario, now).metrics(range);
    assert.ok(e.ok && m.ok && e.metrics.awaiting_review + e.metrics.approved_waiting === m.metrics.queue.refund_requested);
  }
  assert.equal(demoRefunds('error', 'open', '', null, now).ok, false);
});

test('REFUND-UI-06: count units are written once — count() already adds 건, so no call site appends 건/회/명/개 after it', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { count, plain, times } = await import('../lib/admin/metrics.ts');
  assert.equal(count(1248), '1,248건');
  assert.equal(times(0), '0회');
  assert.equal(`${times(1)} · 시도 ${times(3)}`, '1회 · 시도 3회');
  assert.equal(plain(12480000), '12,480,000');
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? walk(join(dir, entry.name))
    : /\.(tsx?|mjs)$/.test(entry.name) ? [join(dir, entry.name)] : []);
  const files = ['components', 'app', 'lib'].flatMap((dir) => walk(dir));
  const doubled = files.flatMap((file) => [...readFileSync(file, 'utf8').matchAll(/\bcount\([^()]*(?:\([^()]*\))?[^()]*\)\)?\}(?:<\/span>)?\s?(건|회|명|개)/g)]
    .map((match) => `${file}: ${match[0]}`));
  assert.deepEqual(doubled, []);
});

test('REFUND-UI-06: refund wording exists in every language, never calls an approval a transfer, and names both reasons and five states', () => {
  const shape = (value: unknown): unknown => (typeof value === 'function' ? 'fn' : Array.isArray(value) ? value.length
    : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)])) : typeof value);
  assert.equal(refundCopyIn.ko.state, refundStateLabel, 'Korean customers and Studio read the same status names');
  for (const locale of ['en', 'ja'] as const) {
    const copy = refundCopyIn[locale];
    assert.deepEqual(shape(copy), shape(refundCopyIn.ko), locale);
    assert.doesNotMatch(JSON.stringify(copy), /[가-힣]/, `${locale} has no Korean text`);
    assert.doesNotMatch(JSON.stringify([copy.state, copy.stateText, copy.pause, copy.detail]), /SHA|migration|RLS|aal2|settlement/i);
    assert.equal(new Set(Object.values(copy.state)).size, 5);
  }
  assert.match(refundCopyIn.en.stateText.approved, /hasn’t been sent yet/);
  assert.match(refundCopyIn.ja.stateText.approved, /まだ送金前/);
  for (const copy of Object.values(refundCopyIn)) assert.ok(copy.outcome('₩1,500').includes('₩1,500'));
});
