# Orders, payments, refunds and notifications
Canonical payment rules; download evidence is defined in DOWNLOADS.

Implemented subset (2026-12-11, Supabase functions in ARCHITECTURE): order `awaiting_payment → paid`, or `cancelled` before payment, or `refund_requested` after payment. Manual confirmation records an evidence reference, one queued `library_ready` outbox row and an audit event. Payment review, refund review/settlement, rejection, entitlement revocation/restoration and expiry are not implemented yet. No bank instructions are shown until the owner supplies them.

**Session 53 (DEC-083, migration 16 prepared, not applied):** refund review, approval, rejection, manual settlement and the `refunded` status are implemented locally; see “Refund lifecycle (implemented)” below. Payment expiry is implemented (DEC-061).

## Independent state dimensions
- Order: awaiting_payment → payment_review → paid; or cancelled/expired. Refund lifecycle separately refund_requested → refund_review → refund_processing → refunded/rejected.
- Payment: unconfirmed → confirmed; reversal recorded as an adjustment, never erased.
- Entitlement: inactive → active → suspended → revoked (or restored after rejected request).
- Download attempt has its own lifecycle; do not overload order status with delivery state.

## Manual bank-transfer workflow
1. Signed-in customer submits product and quantity (MVP one copy per product/order), server snapshots KRW price, product/version, policy version and order number.
2. Before ordering, the customer chooses one of the **active** payment accounts (bank name only is shown) and enters the depositor name. The order stores an immutable copy of the chosen bank, account number, holder, amount and depositor name (`order_payments`, DEC-052); account edits, deactivation or archival never change it. Accounts are managed in Studio → 설정 → 입금 계좌 (private table, operator MFA). With no active account ordering is closed. This replaces the earlier environment-variable proposal.
   - **Payment deadline (DEC-061, migration 11):** 24 hours from ordering, stored as `payment_due_at` (UTC) and shown in Asia/Seoul at checkout (rule), on the order, in the payment instructions and the library. At the deadline an order that is neither confirmed nor reported is cancelled (`payment_expired`) by the database scheduler (Supabase Cron, every minute) and, inline, by any function that touches it. An order reported before the deadline is held for the operator (confirm, or “입금 없음” → `no_deposit`): the report pauses automatic cancellation only; it is not proof of payment and opens no download. A report at/after the deadline is refused. Customer copy says all three (`lib/commerce/deadline.ts`, order page, purchase-notice draft). No confirmation time is promised.
   - **Deposits after cancellation:** recorded by the operator in Studio → 주문 상세 → 취소 후 입금: reopen as paid (orders cancelled for non-payment only, exact amount, no other open order for the product) or record as owed back, then record the refund transfer. Never automatic; downloads open only after reopening.
3. Buyer notification of payment (“입금했습니다”) merely requests review: it records a time, is shown to operators as “고객 입금 알림 (확인 아님)” and never confirms payment or opens downloads.
4. Admin checks the actual bank statement, amount and order, and enters the amount received; it must equal the order amount (`CN_AMOUNT_MISMATCH`). Same names/amounts need explicit matching; mismatch/partial/overpayments enter review, not auto-acceptance.
5. Server transaction inserts unique payment confirmation, activates one entitlement and writes an outbox event with idempotency key order.ready:order_id.
6. Worker sends notification outside transaction; failure cannot revoke paid access or roll back payment.
7. Customer gets download from the authenticated library, not a permanent attachment/link in chat.

## Refund policy intent
Owner: before first successful download, allow cancellation/refund; after successful receipt, restrict simple change-of-mind refunds. No blanket ban on statutory remedies.
- Before payment: cancel order; if money arrives later, reconcile and handle refund explicitly (implemented for cancelled orders: `studio_late_deposit`, DEC-061).
- Owner-confirmed 2026-12-12 (DEC-061): eligibility ends only with a verified full receipt (size + SHA-256 reported by the browser and matched under the order lock). A refund request that wins the order lock stops an in-flight attempt from being verified; a receipt that wins it makes a later change-of-mind request fail with `CN_CHANGE_OF_MIND_RESTRICTED` (remedy still accepted).
- Paid, no successful receipt: request refund; atomically suspend new attempts.
- Any active transfer: coordinate under order/entitlement lock; do not finalize refund while an unexpired attempt could still receive bytes.
- Failed/uncertain attempt: no automatic forfeiture; investigate if needed, keep evidence honest.
- After verified receipt: show policy and support route; required defective/misdescribed/non-performance cases remain reviewable.
- Refund completion requires actual transfer evidence from operator, then ledger entry and entitlement revocation. A UI click on “refund” alone is not bank settlement.
- Bundles: future per-item delivery/refund allocation; do not assume downloading one PDF waives unrelated undelivered items.

## Refund lifecycle (implemented locally, DEC-083; migration 16 not applied)
- **Customer request** (`request_refund`, order page “환불 및 구제 요청”): reason `change` (단순 변심) or `remedy` (안내와 다르거나 정상 제공되지 않음), optional note ≤500 characters, and a confirmation checkbox (server-checked) that new downloads are suspended. Unpaid orders are cancelled as before. Paid orders get one `refund_requests` row (`requested`) and status `refund_requested` in one transaction under the order lock; a repeated or concurrent request returns the current status and adds nothing. `change` is refused once any attempt is `receipt_verified`.
- **Studio** (환불 list, 주문 상세 → 환불): optional 검토 시작 (`reviewing`), 승인 (`approved`, still awaiting the transfer) or 거절 (`rejected`, customer-facing reason required, order back to `paid`). Approved requests cannot be rejected; 송금 완료 기록 is the only next step.
- **Settlement:** the operator transfers the money in the bank, then records it: exact full amount, transfer time (Korea time), reference, confirmation. One immutable `refund_settlements` row; the request becomes `completed` (completion time = transfer time) and the order `refunded` (downloads closed for that order; history kept). The app never moves money.
- **Customer screens:** 환불 요청 접수 / 환불 검토 중 / 환불 승인 · 송금 대기 / 환불 완료 (amount and KST transfer time) / 환불 요청 거절 (reason); earlier requests stay listed.
- **Races:** a request and an in-flight transfer share the order lock. If the request commits first, the transfer can finish but is not verified (`ambiguous`) and does not count as a receipt; if the receipt commits first, a later change-of-mind request is refused (remedy still accepted). Settlement is refused while an attempt that began before the request is still within its lease (`CN_REFUND_TRANSFER_ACTIVE`), so no file can still be arriving when an order becomes `refunded`. Concurrent decisions are serialised (order then request lock): one wins, a repeat of the same decision returns its result, a conflicting one gets `CN_REFUND_STATE`; concurrent settlements produce one settlement (`already_completed` for the rest).
- **Refund bank account (proposal, owner decision pending):** the original payer's account is not in the order data (only bank name and depositor name). Minimum needed: bank, account number, account holder. Proposed: do not store it in the app now; the operator asks for it through the support email/phone after approval and keeps it in the bank app only. If collection in the app is wanted later: a separate table encrypted at rest with a server-held key, write-only for the customer, readable only through an MFA-protected Studio function that audits each view (without the number), deleted automatically N days after settlement, never in audit detail, notes or logs.
- **Refund bank account — deferred (2026-12-14):** collection is postponed until the payment methods are decided (Bootpay and direct Naver Pay / Kakao Pay / PayPal agreements are being evaluated; card and wallet payments would be refunded through the provider, not by bank transfer). Until then the operator arranges the account with the customer through the support contact; the app stores no refund account details. Manual bank-transfer checkout is unchanged.
- **Future customer email events:** `audit_events.kind = 'refund_requested'` (detail.refund = request id; written in the same transaction as the request) and `'refund_completed'` (written with the settlement). Approval (`refund_approved`) must not be described as a completed refund.

## Disclosure
Show real preview/sample and restriction clearly before purchase, retain policy version. Before first download show an unchecked acknowledgement of immediate provision/restriction and record it. This is a UX/evidence choice; a checkbox alone does not establish legal compliance.
Working copy: “첫 다운로드 전에는 취소·환불이 가능합니다. 다운로드 후에는 단순 변심에 따른 취소·환불이 제한됩니다. 안내와 다른 상품 또는 정상 제공되지 않은 상품은 관련 법령에 따라 처리합니다.”
Session 31 (DEC-060): notices are managed in Studio (drafts, preview, separate activation with approval note); review drafts, official-source notes, owner decisions and unsupported mechanisms are in PURCHASE_NOTICE_DRAFT. The order page shows the full text of the accepted purchase notice. Legal references/revalidation: SECURITY_PRIVACY and RESEARCH. Exact time windows and operational text require verification before launch; do not imply indefinite pre-download eligibility without a published policy.

Seller and support details (DEC-059): saved in Studio → 설정 → 판매자·고객지원 and shown as *current* information in the footer, beside the order form and on the customer's order page (support route; optional payment-confirmation note). They are not part of the versioned purchase/download notice the customer accepts and never rewrite it or any order snapshot. Missing details are shown as missing (“판매자 정보 준비 중”), never invented. Readiness is unchanged: seller details do not open or close sales by themselves.

## Free workbooks: usage policy (owner-approved 2026-12-16, DEC-088)
Both free workbooks (`/free-workbook`, Japanese handwriting with Korean explanations; `/en/free-workbook/korean-handwriting`, Korean handwriting with English explanations) are offered without sign-in or payment under one personal-use policy, shown in each page's questions and in its structured data:
- **Korean:** “이 워크북은 개인 학습 및 가정에서의 인쇄를 위해 무료로 제공됩니다. PDF 파일의 무단 공유, 재판매 및 재배포는 허용되지 않습니다.” / “주변 분들에게도 소개하고 싶으시다면 이 페이지의 링크를 공유해 주세요. 누구나 회원가입 없이 무료로 다운로드할 수 있습니다.”
- **English:** “This workbook is free for personal study and home printing. Unauthorized sharing, resale, or redistribution of the PDF is not permitted.” / “If you’d like to recommend it to someone, please share the link to this page. Anyone can download the workbook for free without creating an account.”
- The English PDF (v1.1) already prints the matching licence line. **The Korean PDF prints no usage notice; it should receive the same notice in its next editorial revision** (owner action; the current file is unchanged).
- Paid-product licensing (purchase notices, DEC-060) is separate and unchanged.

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
