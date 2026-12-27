// Row shapes returned by the Supabase Data API under RLS. Kept by hand until
// generated types are available from a live project (see docs/SUPABASE_SETUP.md).
export type OrderStatus = 'awaiting_payment' | 'paid' | 'cancelled' | 'refund_requested' | 'refunded';
export type AttemptState = 'issued' | 'transferring' | 'receipt_verified' | 'failed' | 'ambiguous';

export type AttemptRow = {
  id: string; order_id: string; state: AttemptState; created_at: string; expires_at: string; received_at: string | null;
};

export type OrderRow = {
  id: string; order_number: string; user_id: string; title_snapshot: string; price_krw: number; status: OrderStatus;
  refund_reason: 'change' | 'remedy' | null; created_at: string; paid_at: string | null; first_receipt_at: string | null;
  transfer_reported_at?: string | null;
  /** Migration 11: deadline (UTC, created_at + 24 h) and how the order was cancelled. Absent before the migration. */
  payment_due_at?: string | null; cancelled_at?: string | null; cancel_reason?: 'customer' | 'payment_expired' | 'no_deposit' | null;
  /** Migration 16: when the refund transfer was made (status 'refunded' only). Absent before the migration. */
  refunded_at?: string | null;
  /** Migration 23. Absent before the migration: a bank transfer. */
  payment_method?: 'bank_transfer' | 'card'; payment_environment?: 'sandbox' | 'live' | null;
};

/** Payment-destination snapshot of one order (public.order_payments); never changes after the order. */
export type OrderPaymentRow = {
  order_id: string; account_id: string; bank_name: string; account_number: string; account_holder: string;
  amount_krw: number; depositor_name: string; created_at: string;
};

export type CheckoutAccount = { id: string; bank_name: string };

export type ProductRow = {
  id: string; slug: string; title: string; price_krw: number | null; status: 'draft' | 'published' | 'archived';
  current_asset_version_id: string | null;
};

export type ConsentDocument = { id: string; kind: 'purchase' | 'download'; title: string; body: string; body_sha256: string;
  /** When the owner activated it (customer label “…부터 적용”); absent in older fixtures. */
  activated_at?: string | null };
export type ConsentRecordRow = { kind: 'purchase' | 'download'; document_id: string; recorded_at: string };
