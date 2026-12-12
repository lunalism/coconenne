# Orders, payments, refunds and notifications
Canonical payment rules; download evidence is defined in DOWNLOADS.

Implemented subset (2026-12-11, Supabase functions in ARCHITECTURE): order `awaiting_payment → paid`, or `cancelled` before payment, or `refund_requested` after payment. Manual confirmation records an evidence reference, one queued `library_ready` outbox row and an audit event. Payment review, refund review/settlement, rejection, entitlement revocation/restoration and expiry are not implemented yet. No bank instructions are shown until the owner supplies them.

## Independent state dimensions
- Order: awaiting_payment → payment_review → paid; or cancelled/expired. Refund lifecycle separately refund_requested → refund_review → refund_processing → refunded/rejected.
- Payment: unconfirmed → confirmed; reversal recorded as an adjustment, never erased.
- Entitlement: inactive → active → suspended → revoked (or restored after rejected request).
- Download attempt has its own lifecycle; do not overload order status with delivery state.

## Manual bank-transfer workflow
1. Signed-in customer submits product and quantity (MVP one copy per product/order), server snapshots KRW price, product/version, policy version and order number.
2. Before ordering, the customer chooses one of the **active** payment accounts (bank name only is shown) and enters the depositor name. The order stores an immutable copy of the chosen bank, account number, holder, amount and depositor name (`order_payments`, DEC-052); account edits, deactivation or archival never change it. Accounts are managed in Studio → 설정 → 입금 계좌 (private table, operator MFA). With no active account ordering is closed. This replaces the earlier environment-variable proposal.
   - Automatic expiry of unpaid orders is **off** pending an owner decision; no deadline or confirmation time is promised.
3. Buyer notification of payment (“입금했습니다”) merely requests review: it records a time, is shown to operators as “고객 입금 알림 (확인 아님)” and never confirms payment or opens downloads.
4. Admin checks the actual bank statement, amount and order, and enters the amount received; it must equal the order amount (`CN_AMOUNT_MISMATCH`). Same names/amounts need explicit matching; mismatch/partial/overpayments enter review, not auto-acceptance.
5. Server transaction inserts unique payment confirmation, activates one entitlement and writes an outbox event with idempotency key order.ready:order_id.
6. Worker sends notification outside transaction; failure cannot revoke paid access or roll back payment.
7. Customer gets download from the authenticated library, not a permanent attachment/link in chat.

## Refund policy intent
Owner: before first successful download, allow cancellation/refund; after successful receipt, restrict simple change-of-mind refunds. No blanket ban on statutory remedies.
- Before payment: cancel order; if money arrives later, reconcile and handle refund explicitly.
- Paid, no successful receipt: request refund; atomically suspend new attempts.
- Any active transfer: coordinate under order/entitlement lock; do not finalize refund while an unexpired attempt could still receive bytes.
- Failed/uncertain attempt: no automatic forfeiture; investigate if needed, keep evidence honest.
- After verified receipt: show policy and support route; required defective/misdescribed/non-performance cases remain reviewable.
- Refund completion requires actual transfer evidence from operator, then ledger entry and entitlement revocation. A UI click on “refund” alone is not bank settlement.
- Bundles: future per-item delivery/refund allocation; do not assume downloading one PDF waives unrelated undelivered items.

## Disclosure
Show real preview/sample and restriction clearly before purchase, retain policy version. Before first download show an unchecked acknowledgement of immediate provision/restriction and record it. This is a UX/evidence choice; a checkbox alone does not establish legal compliance.
Working copy: “첫 다운로드 전에는 취소·환불이 가능합니다. 다운로드 후에는 단순 변심에 따른 취소·환불이 제한됩니다. 안내와 다른 상품 또는 정상 제공되지 않은 상품은 관련 법령에 따라 처리합니다.”
Legal references/revalidation: SECURITY_PRIVACY and RESEARCH. Exact time windows and operational text require verification before launch; do not imply indefinite pre-download eligibility without a published policy.

Seller and support details (DEC-059): saved in Studio → 설정 → 판매자·고객지원 and shown as *current* information in the footer, beside the order form and on the customer's order page (support route; optional payment-confirmation note). They are not part of the versioned purchase/download notice the customer accepts and never rewrite it or any order snapshot. Missing details are shown as missing (“판매자 정보 준비 중”), never invented. Readiness is unchanged: seller details do not open or close sales by themselves.

## Notifications
### Operator: customer transfer notices (Telegram, DEC-058; migration 8 applied in production 2026-12-12, owner-observed)
- Trigger: the first successful `report_transfer` of an order (“입금했습니다”). Repeated or concurrent presses record nothing new and queue nothing new (order row lock, `notification_outbox` primary key `(order_id, 'transfer_reported')`).
- Content, plain text: “입금 확인 요청 · 실제 입금 확인 전”, order number, title snapshot, expected amount, and one URL button “스튜디오에서 주문 확인” to `<COCONENNE_SITE_URL>/studio/orders/<order id>`. Never customer names, depositor names, emails, bank details, download links or credentials.
- Delivery: the customer's server action awaits one pass after the notice is committed: secret-key claim (`queued → attempted`, attempt number, 45 s lease) → one Telegram `sendMessage` with a 6 s timeout → outcome for that attempt (`provider_accepted`, or `failed` with a short code such as `timeout`, `network`, `api_400`, `api_502`). A failure never rolls back the notice, never blocks checkout or confirmation, and is never shown to the customer (whose page only says the notice was received). `provider_accepted` means Telegram accepted the message, not that anyone read it; `delivered` is never used.
- Retries: only by an operator in Studio → 주문 상세 (`다시 보내기` / `지금 보내기`), for a queued row, a failed row or an attempt whose lease passed without an outcome, while the order awaits payment. There is no automatic retry or cron. A retry after a timeout, network error, 5xx, unreadable answer or a crash after acceptance may produce a duplicate message; Studio warns before such a retry. Delivery is at-least-once on retry, never exactly-once.
- Off by default: without `VERCEL_ENV=production`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, an https `COCONENNE_SITE_URL` and `SUPABASE_SECRET_KEY`, nothing is sent and the row stays queued (Studio shows why). An order confirmed before its notification was claimed is not announced (`order_not_awaiting`).
- Telegram never approves a payment: confirmation is only `confirm_payment` in Studio under full operator authorization.

### Customer: library ready (not built)
Proposed information-only template: product and order reference, “입금이 확인되어 교재가 준비되었습니다”, button to authenticated library.
No raw asset token or PII in URL. Provider/template/business registration, customer phone processing, failure retry/backoff and email fallback must be configured and tested. Use stable outbox IDs; retries must not duplicate grants or falsely label queued messages as delivered.
