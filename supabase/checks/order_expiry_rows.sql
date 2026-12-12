-- Read-only order counts by status (no ids, names or amounts).
-- Run before and after migration 11: the two results must be identical (the migration adds the
-- deadline and cancellation columns but changes no order's status). With no orders: 0, 0, 0, 0, 0, 0.
select
  count(*) as orders,
  count(*) filter (where status = 'awaiting_payment') as awaiting_payment,
  count(*) filter (where status = 'awaiting_payment' and transfer_reported_at is not null) as awaiting_with_notice,
  count(*) filter (where status = 'paid') as paid,
  count(*) filter (where status = 'cancelled') as cancelled,
  count(*) filter (where status = 'refund_requested') as refund_requested
from public.orders;
