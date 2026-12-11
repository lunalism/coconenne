# COCONENNE product requirements
Baseline: 2026-12-06. Requirements marked Owner reflect conversation instructions; “Proposed” is an implementation assumption, not owner approval.

## Purpose
Sell Japanese handwriting PDF workbooks to Korean customers while introducing the future Korean/English/Japanese FUMIUNE typeface. Build a coherent publishing brand with free samples, customer library and a private operator workspace.

## Users and journeys
- Visitor: understands what the workbook is, views real interior samples, tries a free sample and chooses a product.
- Customer: signs in, orders, transfers KRW, waits for confirmation, obtains the workbook, returns for downloads and sees history.
- Owner/operator: reconciles bank receipts, grants access, handles exceptions, manages products, understands sales and visitor behavior with graphs.

## MVP requirements
| ID | Requirement | Source |
|---|---|---|
| FR-01 | Responsive Korean storefront, product list/detail, sample access and future-font page | Owner |
| FR-02 | Membership/sign-in and private “내 서재” with orders and purchased products | Owner |
| FR-03 | Bank transfer only initially; server records admin confirmation | Owner |
| FR-04 | Confirmation grants library access and enqueues ready notification | Owner |
| FR-05 | Re-download, successful download count and full timestamped history | Owner |
| FR-06 | Pre-download cancellation/refund; post-success simple-change-of-mind restrictions with required exceptions | Owner |
| FR-07 | Admin dashboard, product/order/member/download management | Owner |
| FR-08 | Traffic/click/signup/sales analytics with interactive graphs and period/product/source filters | Owner, latest addition |
| FR-09 | Products, prices, previews and private delivery files editable by authorized operator | Derived operational need |
| FR-10 | Separate sample, paid asset and asset-version provenance | Derived |
| FR-11 | Google sign-in only (Supabase Auth), no password; server-validated sessions | Owner (DEC-025); replaces the email-verification proposal |
| FR-12 | Optional Alimtalk through a provider, with notification status/retry and library always available | Owner direction; provider unresolved |

## Success criteria
The criteria are functional targets, not invented revenue forecasts:
1. A paid, authorized customer can retrieve an intact workbook and repeat retrieval after sign-in.
2. Unpaid, other-account and refunded access attempts fail server-side.
3. Duplicate admin actions create one payment and one entitlement.
4. Failure/ambiguous receipt creates no successful count and no automatic refund exclusion.
5. Dashboard values reconcile with payment/refund ledger and graph totals for the same period.
6. Critical flows work at 360px mobile and desktop, by keyboard; UI has loading/error/empty states.

## Out of initial scope
Card PG integration, automatic bank scraping, overseas checkout, subscriptions, font sale before ready, mobile app, personal behavior surveillance, recommendation engine and multiple administrative roles beyond owner/support separation.

## Unknowns that do not block documentation
Actual catalog/prices (production URL resolved: https://coconenne.net, DEC-036); email/Alimtalk providers; bank instructions; seller details and support SLA. Use explicit placeholders, no public invented promises. Launch dependencies live in OPERATIONS.
