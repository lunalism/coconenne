# Logical data model
Logical model below. UUID internal keys; separate opaque customer-facing order number; money integer KRW; timestamptz UTC.

## Implemented foundation (2026-12-11)
[`supabase/migrations/20261211000000_foundation.sql`](../supabase/migrations/20261211000000_foundation.sql), tested in PGlite, not yet applied to a live project.

| Logical entity | Implemented as | Gap |
|---|---|---|
| User | `auth.users` (Supabase Auth, Google) + `public.profiles` (display name only) | Email stays in `auth.users`; no member list UI yet |
| RoleGrant | `public.admin_grants` (user UUID, note, revoked_at); no API privileges | Single admin role; no AAL2/MFA requirement |
| Product | `public.products` (nullable `price_krw`, draft/published/archived) | No edition/format/page count yet; no seed data |
| AssetVersion | `public.asset_versions` (private object path, byte length, SHA-256, label), immutable | No rights reference column yet |
| Order + OrderItem | `public.orders` with one product per order and title/price/file-version snapshots | Multi-item orders, policy version |
| PaymentConfirmation | `public.payment_confirmations`, one per order, immutable | Correction/reversal ledger |
| Refund | `orders.status = refund_requested`, `refund_reason`, `refund_requested_at`, audit event | Settlement, amount, evidence and entitlement revocation records |
| Entitlement | Order status `paid` pins `asset_version_id` | Separate grant table for corrections |
| DownloadAttempt + ReceiptEvidence | `public.download_attempts` (session-bound lease, expected bytes/digest, state, received_at); `orders.first_receipt_at` set once | Observed values and protocol version are not stored separately |
| ConsentRecord | Not stored; the receipt request requires `consent: true` | Persist disclosure snapshot before launch |
| NotificationOutbox | `public.notification_outbox` (`library_ready`, queued) | No delivery worker or provider |
| AuditEvent | `public.audit_events`, append-only | Before/after states, idempotency keys |
| AnalyticsEvent / DailyAggregate | Not implemented | METRIC-01/GRAPH-01 |

| Entity | Key fields / constraints |
|---|---|
| User | id, auth_subject unique, normalized_email protected/unique per identity policy, display_name optional, verified_at, created_at, status |
| RoleGrant | user_id, role, granted_by; privileged management, not self-writable |
| Product | id, slug unique, title, edition, format, page_count, price_krw ≥0, publication_status |
| AssetVersion | id, product_id, private_object_key, sha256, byte_length >0, rights_ref, created_at; immutable |
| PreviewAsset | product_id, public_key, rights_ref; separate from paid version |
| Order | id, order_number unique, user_id FK, status, total_krw, policy_version, row_version, created_at |
| OrderItem | id, order_id, product_id, asset_version_id, title/price snapshot, quantity |
| PaymentConfirmation | id, order_id unique for MVP, amount_krw, confirmed_by, confirmed_at, evidence_ref, idempotency_key unique |
| Refund | id, order_id, request_at, reason_code, status, amount_krw, completed_at, evidence_ref, operator |
| Entitlement | id, user_id, order_item_id unique, asset_version_id, status, first_success_at nullable, row_version |
| DownloadAttempt | id, entitlement_id, lease_expires_at, token_hash, expected bytes/hash, state, issued_at, receipt_at, error_code |
| ReceiptEvidence | attempt_id unique, nonce_hash, observed_bytes, observed_digest, server_verified_at, protocol_version |
| ConsentRecord | user_id/order_id, policy_version, action_type, recorded_at, disclosure snapshot hash |
| NotificationOutbox | id, business_key unique, order_id, template_version, state, retries, next_attempt_at, provider_ref |
| AuditEvent | id, actor, action, entity/id, before/after states, reason, idempotency_key, occurred_at; append-only |
| AnalyticsEvent | event_id unique, schema_version, name, time, minimized dimensions; separate access |
| DailyAggregate | day_KST, metric_version, allowed dimensions, count/amount, recomputed_at |

Migration 11 (DEC-061, applied in production 2026-12-12, owner-reported): `orders.payment_due_at` (UTC, `created_at + 24 h` by trigger), `cancelled_at`, `cancel_reason` (`customer` | `payment_expired` | `no_deposit`; required when cancelled); `public.payment_reviews` (operator-only, immutable: `no_deposit`, `late_deposit_reinstated`, `late_deposit_refund_due`, `late_deposit_refunded` with amount and internal evidence reference); `private.order_expiry_runs` (last scheduler run).

## Storefront language publication (migration 17, DEC-086; not applied)
- **Table `private.storefront_locales`:** `locale` (primary key, BCP 47-like code), `published`, `revision`, `updated_at` and `updated_by` (references `auth.users`, on delete set null).
  - Seeded with ko on, en off and ja off. Korean cannot be unpublished or deleted.
  - No API role has any privilege on the table.
- **Reads:** `public.storefront_locale_publication()` (locale and published only, for `anon` and `authenticated`), and the Studio reader `public.studio_storefront_locales()`.
- **Writes:** only `public.studio_storefront_locale_set(locale, published, revision)`. It requires MFA admin, checks the revision for optimistic concurrency, and writes an audit event.
- **Independence:** product publication, orders, consent, downloads and refunds have no reference to this table. Disabling a language removes no purchase and changes no product.

## Refunds (migration 16, DEC-097; prepared, not applied)
- `orders.status` gains `refunded` (terminal; `refunded_at` = recorded transfer time, set only with it). `refund_reason` and `refund_requested_at` keep the latest request's values for older screens.
- `refund_requests`: id, order, customer, reason (`change`/`remedy`), customer note (≤500), state (`requested`/`reviewing`/`approved`/`rejected`/`completed`), amount fixed at request time, verified receipts at request time, request/review/approval/rejection/completion times and operators, customer-facing rejection reason (≤500), `migrated` (backfilled from an existing `refund_requested` order). One active and one completed request per order. Final rows cannot change or be deleted.
- `refund_settlements`: one per completed request and per order; amount, transfer time, transfer reference (≤200, no account numbers), recorder, recorded time; immutable.
- `refund_notes`: append-only internal operator notes (≤1000); never shown to customers.
- No refund bank account is stored (see COMMERCE).

## Seller profile, closure, deadlines, retention (migrations 18–21; prepared, not applied)
- `private.seller_settings` gains seven display fields; `private.seller_history` keeps each save before and after (immutable, operators only).
- `private.feature_switches`: `account_closure`, `retention_destruction`. No API role can read or change them.
- `private.account_closures`: one per user id; `access_ended` → `completed`; attempts and a short error code; counts at closure. `private.closed_account_identity`: email and name of a closed account that has transaction records, apart from every other table.
- `refund_requests` gains `origin` (`customer`/`closure`/`operator`), `basis_at`, `hold_reason`, `hold_at`. The deadline is computed, never stored.
- `private.holiday_years` (`official`/`preliminary`, source, checked date) and `private.holidays`.
- `private.retention_policies`, `private.retention_holds`, `private.retention_runs` (immutable, counts only), `private.readiness_items` (states the operator recorded).

## Integrity
Financial confirmations and refund corrections are append-only ledger events, never history deletion.
One transaction couples confirmation, entitlement activation, business event and outbox.
Refund completion and entitlement revocation transactional; refund-request suspension and active-attempt checks coordinate under same lock.
Download success counted from unique verified evidence, not a mutable client counter. Denormalized counts must be recomputable.
Index user/order histories, entitlement ownership and attempt status/expiry; paginate admin tables.

## Retention and versions
Deletion/anonymization plan must distinguish statutory financial records from optional analytics. Exact periods are a launch-time verified policy, not invented here.
No production database dump committed. Assets are immutable; entitlement pins purchase-time version, future corrections use explicit grants/version policy.

## Policies and card payments (migrations 22 and 23; prepared, not applied)
- `private.policy_documents`: one row per version and per open draft (`draft`/`review`/`scheduled`/`published`/`archived`), content as checked JSON blocks, seller identity fixed at publication. `public.order_policies`: what applied to each order; immutable, readable by its customer.
- `private.seller_settings.pending_shown`: empty details announced as coming soon.
- `orders.payment_method` (`bank_transfer`/`card`) and `payment_environment` (`sandbox`/`live`, card only).
- `private.card_transactions` (one usable per order), `card_adjustments`, `card_events` (inbox), `card_products`, `card_settings`. No name, e-mail, address or card number. No API role reads them directly.
- `private.search_settings`: one row per change of what search engines and AI crawlers may read (migration 36); the newest applies. `private.search_engines`: the operator's own note for each search service. No visitor data.
- Public picture copies (migration 38, DEC-162): bucket `shop-pictures`, `private.media_files.shared_at`, `media_share_plan(int)` and `media_shared(uuid[], bool)` for the server's key alone; a series has up to three sets.
- Goods registered in Studio (migration 37, DEC-158): four more kinds in `private.content_items` and `content_versions`: `category`, `collection` (series), `item` (product, address `/products/<key>`) and `pdf` (one language edition, key `<item or diary edition>--<language>`). `private.goods_ready` checks what is missing on every way to the public; `studio_goods_new`, `studio_goods_add` and `studio_goods_publish` are for operators. No PDF is stored. Undo: `supabase/rollback/20270116000000_studio_goods.sql`.
