// TEST ONLY stand-in for migrations 18 to 21 in the local mock Supabase: account closure (with the Auth server's soft
// delete), the refund calendar, retention, readiness and the seller change history. Mirrors the SQL contracts; the PGlite and PostgreSQL tests own the SQL.
// Synthetic data only; nothing leaves the process.
import { randomUUID } from 'node:crypto';
import { demoHolidays } from '../../lib/demo/business-days.ts';
import { demoReadinessFacts, demoRetention } from '../../lib/demo/compliance-fixtures.ts';

const FIRST_USER = '00000000-0000-4000-8000-000000000001';
export const freshCompliance = () => ({
  // The one synthetic Google account: its current user id, replaced by a new one after a soft delete.
  account: { id: FIRST_USER, created_at: '2026-11-02T03:04:05.000Z' },
  closureSwitch: false, closureFail: false, closures: [], removals: [],
  holidays: demoHolidays(), retention: demoRetention(true, new Date()), readiness: demoReadinessFacts(false, new Date()),
});
const orderFacts = (shop, user) => shop.shopOrders.filter((o) => o.user_id === user);
const received = (order) => (order.attempts ?? []).some((a) => a.state === 'receipt_verified');
const fingerprint = (orders) => orders.map((o) => `${o.id}${o.status}${!!o.transfer_reported_at}${received(o)}`).sort().join();
export const closureOf = (compliance, user) => compliance.closures.find((c) => c.user_id === user);

/** Secret-key calls: the Auth admin soft delete and the two service_role functions. Returns true if handled. */
export function handleClosureService({ compliance, sessions, path, request, body, send, response, audit }) {
  const removal = /^\/auth\/v1\/admin\/users\/([0-9a-f-]{36})$/.exec(path);
  const name = ['account_closure_claim', 'account_closure_finish'].find((fn) => path === `/rest/v1/rpc/${fn}`);
  if (!removal && !name) return false;
  if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 401, { code: '42501', message: 'permission denied' }), true;
  const args = JSON.parse(body || '{}');
  if (removal) {
    // supabase-js reads the user before it sends the DELETE.
    if (request.method === 'GET') return send(response, 200, { id: removal[1], aud: 'authenticated', role: 'authenticated', email: 'reader@example.test' }), true;
    if (request.method !== 'DELETE') return send(response, 405, { msg: 'TEST ONLY: soft delete only' }), true;
    compliance.removals.push({ user: removal[1], soft: args.should_soft_delete === true, failed: compliance.closureFail });
    if (compliance.closureFail) return send(response, 500, { code: 'unexpected_failure', msg: 'TEST ONLY: provider unavailable' }), true;
    for (const session of sessions.values()) if (session.user.id === removal[1]) session.revoked = true;
    const closure = closureOf(compliance, removal[1]);
    if (closure) closure.removed = true;
    if (compliance.account.id === removal[1]) compliance.account = { id: randomUUID(), created_at: new Date().toISOString() };
    return send(response, 200, {}), true;
  }
  const closure = closureOf(compliance, args.p_user);
  if (name === 'account_closure_claim') {
    const open = closure?.state === 'access_ended';
    if (open) closure.attempts += 1;
    return send(response, 200, open), true;
  }
  if (!closure) return send(response, 400, { code: 'P0001', message: 'CN_ACCOUNT_NOT_CLOSED' }), true;
  if (closure.state !== 'completed') {
    if (closure.removed) { Object.assign(closure, { state: 'completed', completed_at: new Date().toISOString(), last_error: null }); audit(null, 'account_identity_removed', { closure: closure.id }); }
    else closure.last_error = args.p_error ?? 'not_removed';
  }
  return send(response, 200, closure.state), true;
}

/** Session calls. A closed account gets nothing but its own closure state, on every device. Returns true if handled. */
export function handleCompliance({ compliance, shop, sessions, grant, path, body, send, response, session, operator, audit }) {
  const user = session.user.id;
  const name = path.startsWith('/rest/v1/rpc/') ? path.slice('/rest/v1/rpc/'.length) : null;
  const err = (code) => (send(response, 400, { code: 'P0001', message: code }), true);
  const ok = (value) => (send(response, 200, value), true);
  const args = name ? JSON.parse(body || '{}') : {};
  const closed = closureOf(compliance, user);
  if (name === 'account_closure_state') return ok(closed?.state ?? 'none');
  if (closed) return name ? err('CN_ACCOUNT_CLOSED') : ok([]);
  const recent = Date.now() - session.created < 10 * 60_000;
  const mine = orderFacts(shop, user);
  if (name === 'account_closure_overview') return ok({
    enabled: compliance.closureSwitch, operator: !!grant && !grant.revoked, signin_recent: recent, fingerprint: fingerprint(mine),
    orders: mine.filter((o) => o.status !== 'cancelled').map((o) => ({ id: o.id, order_number: o.order_number, title: o.title_snapshot, status: o.status, price_krw: o.price_krw,
      transfer_reported: !!o.transfer_reported_at, received: received(o), transfer_until: null })) });
  if (name === 'close_account') {
    if (!compliance.closureSwitch) return err('CN_CLOSURE_DISABLED');
    if (grant && !grant.revoked) return err('CN_CLOSURE_OPERATOR');
    if (!recent) return err('CN_REAUTH_REQUIRED');
    if (!['access', 'restore', 'records'].every((key) => args.p_acknowledged?.includes(key))) return err('CN_CLOSURE_ACK_REQUIRED');
    if (args.p_fingerprint !== fingerprint(mine)) return err('CN_CLOSURE_CHANGED');
    for (const o of mine) if (o.status === 'awaiting_payment' && !o.transfer_reported_at) Object.assign(o, { status: 'cancelled', cancel_reason: 'customer', cancelled_at: new Date().toISOString() });
    const awaiting = mine.filter((o) => o.status === 'awaiting_payment').length;
    const refunds = mine.filter((o) => o.status === 'refund_requested').length;
    compliance.closures.push({ id: randomUUID(), user_id: user, state: 'access_ended', requested_at: new Date().toISOString(), completed_at: null, attempts: 0, last_error: null });
    for (const o of mine) o.customer_closed = true;
    audit(user, 'account_closed', { awaiting_confirmation: awaiting, refunds_open: refunds });
    return ok({ state: 'access_ended', awaiting_confirmation: awaiting, refunds_open: refunds, transfer_until: null });
  }
  const studio = ['studio_closures', 'studio_closure_user', 'studio_holidays', 'studio_holiday_add', 'studio_holiday_remove', 'studio_holiday_year_confirm',
    'studio_retention', 'studio_retention_check', 'studio_retention_hold', 'studio_retention_release', 'studio_readiness', 'studio_readiness_set', 'studio_seller_history'];
  if (!studio.includes(name)) return false;
  if (!operator) return err('CN_ADMIN_REQUIRED');
  const r = compliance.retention;
  switch (name) {
    case 'studio_seller_history': return ok([...(shop.sellerHistory ?? [])].reverse());
    case 'studio_closures': return ok({ enabled: compliance.closureSwitch, total: compliance.closures.length, unfinished: compliance.closures.filter((c) => c.state === 'access_ended').length,
      rows: compliance.closures.map(({ user_id, removed, ...c }) => ({ ...c, awaiting: orderFacts(shop, user_id).filter((o) => o.status === 'awaiting_payment').length,
        refunds: orderFacts(shop, user_id).filter((o) => o.status === 'refund_requested').length })) });
    case 'studio_closure_user': { const c = compliance.closures.find((x) => x.id === args.p_closure && x.state === 'access_ended'); return c ? ok(c.user_id) : err('CN_ACCOUNT_NOT_CLOSED'); }
    case 'studio_holidays': return ok(compliance.holidays);
    case 'studio_holiday_add': {
      const year = compliance.holidays.find((y) => y.year === Number(args.p_day.slice(0, 4)));
      if (!year || !args.p_name || year.days.some((d) => d.day === args.p_day)) return err('CN_HOLIDAY_INVALID');
      year.days.push({ day: args.p_day, name: args.p_name, kind: args.p_kind });
      year.days.sort((x, y) => x.day.localeCompare(y.day));
      audit(user, 'holiday_added', { day: args.p_day });
      return ok(null);
    }
    case 'studio_holiday_remove': for (const y of compliance.holidays) y.days = y.days.filter((d) => d.day !== args.p_day); audit(user, 'holiday_removed', { day: args.p_day }); return ok(null);
    case 'studio_holiday_year_confirm': Object.assign(compliance.holidays.find((y) => y.year === args.p_year), { status: 'official', source: args.p_source }); audit(user, 'holiday_year_confirmed', { year: args.p_year }); return ok(null);
    case 'studio_retention': return ok(r);
    case 'studio_retention_check': r.last = { ran_at: new Date().toISOString(), mode: 'dry_run', due: 3, held: r.holds.length, destroyed: 0, failed: 0 }; audit(user, 'retention_checked', {}); return ok(r.last);
    case 'studio_retention_hold': {
      if (!shop.shopOrders.some((o) => o.order_number === args.p_order_number)) return err('CN_ORDER_NOT_FOUND');
      r.holds.push({ id: randomUUID(), order_number: args.p_order_number, reason: args.p_reason, created_at: new Date().toISOString() });
      return ok(null);
    }
    case 'studio_retention_release': r.holds = r.holds.filter((h) => h.id !== args.p_hold); return ok(null);
    case 'studio_readiness': return ok({ ...compliance.readiness, closure_enabled: compliance.closureSwitch, closures_unfinished: compliance.closures.filter((c) => c.state === 'access_ended').length,
      payment_accounts: shop.accounts.filter((a) => a.status === 'active').length, purchase_notice: true, download_notice: true, retention_last: r.last?.ran_at ?? null });
    case 'studio_readiness_set': Object.assign(compliance.readiness.items.find((i) => i.key === args.p_key), { state: args.p_state, note: args.p_note, updated_at: new Date().toISOString() }); return ok(null);
  }
  return false;
}
