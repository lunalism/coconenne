# Analytics and graph specification
Owner explicitly requested graphs for multiple kinds of analysis on 2026-12-06.
No real analytics exist yet. All mock charts must say “예시 데이터”.

## Shared dimensions and filters
UTC event storage; Asia/Seoul calendar boundaries; interval [start, end). KRW integer values. Granularity day/week/month appropriate to range.
Filters: date, equal-length comparison period, product/edition, acquisition source/medium/campaign, device class. Every chart documents unsupported filters; filter does not silently change meaning.
Default timezone and exclusion settings visible; exclude owner/test traffic where identified. Unknown channel remains “알 수 없음”, never redistributed.
Tables available for all graphs; CSV contains active filters, metric version, timezone and generated_at.

## Mandatory chart catalog
| ID | Graph | Measure / question | Interaction |
|---|---|---|---|
| CH-01 | Daily/weekly sales line | confirmed KRW, refunds, net receipts; did cash receipts grow? | period comparison and ledger drilldown |
| CH-02 | Product horizontal bars | paid units and net receipts by edition; which workbook sells? | metric toggle, archived editions retained |
| CH-03 | Visits & CTA lines | sessions and unique workbook/sample clickers; does traffic engage? | placement/product/device filters |
| CH-04 | Signup trend line | verified first-time members; are readers joining? | day/week, comparison, member list with permission |
| CH-05 | Purchase funnel | sessions → product-detail visitors → order creators → paid customers → verified recipients | counts, stage rates, coverage label |
| CH-06 | Acquisition bars | sessions, paid orders and conversion by channel | source/medium/campaign drilldown |
| CH-07 | Download stacked columns | verified/failed/interrupted/ambiguous attempts over time | product/version and failure drilldown |
| CH-08 | Sample-to-order cohort chart | sample recipients who later create orders/pay within chosen window | 7/30d cohorts; mature vs incomplete |
| CH-09 | Orders by status bars | awaiting payment, review, paid, cancelled, refund pending/completed | count and underlying records |
| CH-10 | Not planned (DEC-024: F confirmed). Former E/F/G comparison | Only with a new owner decision and randomized assignment | sample size and uncertainty; no winner by impression |
| CH-11 | Weekday/hour heatmap (later) | sessions or orders by Korea weekday/hour | metric toggle, low-volume suppression |
| CH-12 | Repeat-customer cohort (later) | first paid cohort returning for another order | cohort maturity and date filter |

CH-01–07 and CH-09 are launch targets. CH-08/10 need attribution maturity and real experiment consent/configuration; CH-11/12 may follow.
Revenue and counts use separate axes/charts or a clear toggle, never misleading shared scales. Use bars for source comparison; donut only for small, meaningful part-of-whole groups.

## Metric dictionary
- confirmed_receipts: sum immutable payment confirmations by confirmed_at, excluding duplicate confirmations, not order-created amounts.
- refunds: sum completed refund ledger entries by completed_at; pending requests excluded.
- net_receipts = confirmed_receipts − completed_refunds for cash ledger period. Not accounting profit; no tax/cost deduction implied.
- paid_units: quantities tied to confirmed orders, with gross/refunded/net units separately labeled.
- verified_signups: distinct first verified user IDs by verified_at, not email submissions.
- sessions: proposed 30-minute inactivity session, consent-respecting anonymous ID; cross-device person deduplication is not claimed.
- CTA click-through: unique eligible exposed session IDs clicking a placement / unique session IDs exposed to that placement. Event click count is separate.
- order→paid: same order cohort paid within stated window / orders created in cohort; do not divide period-paid orders by unrelated period-created orders.
- success_downloads: distinct receipt_verified attempt IDs; sample receipt tracked separately.
- sample→paid: consenting/known sample cohort that pays within stated window / trackable sample recipients. Unlinked anonymous receipts reported as unattributed.
- purchase funnel uses ordered steps, cohort/window and consistent unit (trackable visitor/account as labeled), never mixes session and user counts in one funnel. Unknown cross-device links stay unknown.
- traffic channels: proposed last non-direct eligible source before order, 30-day window, preserve first source separately; document direct and unknown explicitly.

## Event contract proposal
event_id UUID, event_name, occurred_at UTC, received_at UTC, schema_version, source(client/server), session_id nullable, user_id nullable (protected), product_id, order_id nullable, placement, concept, campaign, consent_mode, test_flag.
Client events: page_view, cta_exposed, cta_clicked, product_viewed, sample_requested.
Server events: signup_verified, order_created, payment_confirmed, refund_completed, download_receipt_verified, sample_receipt_verified.
Never accept client-submitted revenue, payment/refund success or administrator flags.
Allowed dimensions only; never send email, phone, bank fields, freeform query text, tokens or full URLs with query strings to analytics. Validate campaign parameters against length and allowlist; prevent PII leakage.
Deduplicate by event_id; payment/order business keys additionally unique. Attribution loss from blockers/consent is disclosed.

## Exposure definition and quality
Proposed: CTA 50% visible for ≥1 second, once/session/placement/concept; automate test. Assign stable randomized variant to an eligible visitor before exposure; record experiment version. Self-selected prototype tabs are not A/B evidence.
Bot/test filtering version recorded; late events and freshness lag displayed. Reconciliation job compares server-event ledger to business ledger. Low traffic means descriptive metrics, not confident winner claims.

## Graph acceptance
Known fixture: 3 confirmed payments 10000+12000+8000, 1 completed refund 8000 → receipts 30000, refunds 8000, net 22000. A repeated payment event does not change totals.
100 exposed eligible sessions, 12 unique clickers, 18 click events → CTR 12%, click events 18.
A zero denominator shows “해당 없음”, not 0% or Infinity. Ten successes plus five failed attempts → count 10, attempt success rate 10/15 only if all terminal states and denominator definition are stated.
Date-edge tests include midnight Korea, month rollover and late-arriving events. Each graph's table must match plotted totals.
