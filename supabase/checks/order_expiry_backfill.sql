-- Read-only check of migration 11's deadline backfill. Run AFTER the migration and BEFORE enabling the scheduler
-- (supabase/schedule/order_expiry_cron.sql), within 24 hours of the migration. Counts only; no ids or amounts.
-- Expected: 0, 0, 0, 0, 0, 0.
--   orders_without_deadline             every order has payment_due_at
--   unpaid_deadline_not_fresh           every order still awaiting payment has a deadline in the next 24 hours
--                                       (existing ones: 24 h from the migration; new ones: 24 h from ordering)
--   unpaid_deadline_before_24h          no unpaid order's deadline is earlier than created_at + 24 h
--   other_deadline_not_created_plus_24h paid/cancelled/refund orders: exactly created_at + 24 h
--   cancelled_not_by_customer           existing cancelled orders are marked 'customer' (later cancellations by the
--                                       scheduler or the operator make this non-zero; that is expected then)
--   cancel_fields_mismatch              cancel_reason/cancelled_at set exactly on cancelled orders
-- Before the migration this query fails (column payment_due_at does not exist); use order_expiry_state.sql then.
select
  count(*) filter (where payment_due_at is null) as orders_without_deadline,
  count(*) filter (where status = 'awaiting_payment'
    and not (payment_due_at > now() and payment_due_at <= now() + interval '24 hours')) as unpaid_deadline_not_fresh,
  count(*) filter (where status = 'awaiting_payment' and payment_due_at < created_at + interval '24 hours') as unpaid_deadline_before_24h,
  count(*) filter (where status <> 'awaiting_payment' and payment_due_at <> created_at + interval '24 hours') as other_deadline_not_created_plus_24h,
  count(*) filter (where status = 'cancelled' and cancel_reason is distinct from 'customer') as cancelled_not_by_customer,
  count(*) filter (where (status = 'cancelled') <> (cancel_reason is not null and cancelled_at is not null)) as cancel_fields_mismatch
from public.orders;
