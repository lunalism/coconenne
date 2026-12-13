// TEST ONLY synthetic download attempts with customer identities for Studio → 다운로드 (DEC-082). Invented names on the
// reserved example.test domain; not people, accounts or orders. Fed to the local Supabase mock through /__control.
const id = (n) => `00000000-0000-4000-9000-${String(n).padStart(12, '0')}`;
export const syntheticCustomers = {
  kim: { id: id(1), name: 'TEST 합성 김하늘', email: 'haneul.test@example.test' },
  long: { id: id(2), name: 'TEST 합성 이바다', email: 'very.long.synthetic.customer.address.for.wrapping.checks@example.test' },
  noName: { id: id(3), name: null, email: 'no-name.test@example.test' },
  noEmail: { id: id(4), name: 'TEST 합성 박들', email: null },
  busy: { id: id(5), name: 'TEST 합성 최노을', email: 'noeul.test@example.test' },
};

/**
 * kim: one order received twice (1 order, 2 attempts, 2 receipts) plus a failed attempt on a second order;
 * long: one verified; noName: an expired attempt; noEmail: one still pending; busy: 30 failed/ambiguous attempts (paging).
 * All on days before `now` (Asia/Seoul), within the last 30 days.
 */
export function syntheticDownloadAttempts(now = Date.now()) {
  const day = 86_400_000;
  const rows = [];
  let n = 100;
  const add = (customer, order_number, state, ago, product = 'bimoji-monthly-01', title = 'TEST ONLY 손글씨 교재') => {
    const created = new Date(now - ago).toISOString();
    rows.push({ id: id(n++), order_number, title, product, state, customer, created_at: created,
      expires_at: new Date(now - ago + (state === 'transferring' ? 3 * day : 120_000)).toISOString(),
      received_at: state === 'receipt_verified' ? new Date(now - ago + 30_000).toISOString() : null });
  };
  const c = syntheticCustomers;
  add(c.kim, 'CN-261201-TESTA001', 'receipt_verified', 5 * day);
  add(c.kim, 'CN-261201-TESTA001', 'receipt_verified', 4 * day);
  add(c.kim, 'CN-261202-TESTA002', 'failed', 3 * day, 'bimoji-monthly-02', 'TEST ONLY 손글씨 교재 2');
  add(c.long, 'CN-261203-TESTB001', 'receipt_verified', 2 * day);
  add(c.noName, 'CN-261204-TESTC001', 'issued', 6 * day);
  add(c.noEmail, 'CN-261205-TESTD001', 'transferring', 3600_000);
  for (let i = 0; i < 30; i++) add(c.busy, 'CN-261206-TESTE001', i % 3 ? 'failed' : 'ambiguous', 7 * day + i * 600_000);
  return rows;
}

/** TEST ONLY: one PDF 저장 click reported 9 s after kim's second verified receipt (order CN-261201-TESTA001). */
export function syntheticSaves(attempts) {
  const second = attempts.filter((a) => a.order_number === 'CN-261201-TESTA001')[1];
  return [{ id: '00000000-0000-4000-9000-00000000ff01', attempt_id: second.id, client_event: '00000000-0000-4000-9000-00000000ee01',
    reported_at: new Date(Date.parse(second.received_at) + 9_000).toISOString() }];
}
