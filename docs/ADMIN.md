# Operator workspace
Implemented 2026-12-11 (not live): `/admin` for `admin_grants` holders with a summary table, payment confirmation with an evidence reference, product status changes and download attempts. Members, analytics graphs on real data, notifications, audit views and exports remain. The `/demo/admin` screen is a separate synthetic demo. This document specifies the owner-authorized target.

## Navigation
Overview / orders & bank confirmation / products / members / downloads / analytics / notifications / audit.
Owner session required on every server endpoint. Support role, if introduced, cannot grant admin, alter prices or export members by default.

## Overview
Date range (today / 7d / 30d / custom), comparison period and refresh timestamp.
KPI cards: confirmed receipts, refunded money, net receipts, paid units, new verified members, sessions, workbook CTA rate, order→paid conversion.
Each card links to filtered underlying records; definitions and attribution shown in tooltip.
Graphs are required, not optional decorative cards; see ANALYTICS for exact contracts.

## Order operations
Search order number/email/payer label and filter status/product/date.
Detail: immutable item/price snapshot, bank matching notes, payment confirmation evidence reference, current entitlement, download receipt evidence, policy consent, notification and audit trail.
Confirm payment requires actual statement check and expected order version. Double-click/retry safe. Record operator and reason; correct mistakes with ledger adjustments.
Refund view: eligibility basis, success/uncertain states, required-remedy route, actual refund reference. No fully automatic bank transfer in MVP.

## Products
Draft → ready for review → published → archived. Validate preview rights, private PDF version/hash, price, format, page count and description. Archive stops new orders; already paid buyers retain purchased access subject to published terms.
Asset replacement creates immutable version; no silent overwrite. Decide correction-access policy explicitly.

## Members
Verified signup count and searchable registered email/display name, verification/signup dates, orders and library grants.
No claim to identify anonymous visitor names. Registration is not purchase. Aggregate analytics separate from member support records.
Sensitive profile access audited. Mask phone by default, do not display all personal fields on graph tooltips.

## Downloads and notifications
Filter attempts by product/date/status; inspect failure patterns. Verified counts reconcile with DOWNLOADS rules.
Notifications: queued, attempted, provider_accepted, delivered (only with trustworthy provider callback), failed; retries and template IDs. Provider acceptance is not delivery.

## Graph interactions
Period comparison, product/channel filters, source-data drilldown, accurate empty/error/loading states, accessible table alternative and aggregate CSV.
No made-up fallback numbers. “0” means observed zero, “집계 전” means no tracking, “일부 누락” means incomplete coverage.
Exports of identifiable records are separate privileged actions; aggregate CSV is default.

## Practical runbooks
Daily: pending bank matches → refund requests → notification failures → receipt anomalies.
Weekly: reconcile ledger/graphs, inspect funnel and accessibility/error reports.
Audit actions must include actor, target, reason, timestamp, idempotency key and before/after status.
