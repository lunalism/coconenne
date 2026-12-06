# Architecture proposal
Status: proposed, not deployed. No framework/provider has been installed or purchased.
Choose the smallest server-backed TypeScript web app supporting transactional commerce, customer identity and authenticated file delivery. A static HTML preview is not production commerce.

## Proposed boundaries
Single deployable app with modules catalog, identity, orders, payments, entitlements, downloads, notifications, admin, analytics.
Relational database for transactional state; private object storage for paid PDFs; public preview assets separate. Durable outbox worker for notification delivery and aggregation jobs.
Managed verified-email authentication preferred over custom password handling. Evaluate Korean delivery/support and provider cost before selection.
Framework, runtime and versions remain a bounded technical-selection task. Do not declare Next.js/Supabase/Vercel accepted simply because they are familiar.

## Trust boundaries
Browser → authenticated server → transactional database/private storage.
Admin server endpoints use authoritative role check, recent-session policy and audit. Application access to storage uses server credentials never browser service keys.
Analytics ingest validates non-authoritative client events; business events originate only from transaction outbox.

## Contracts (proposed paths)
GET /api/catalog
POST /api/orders {product_id, policy_version} → immutable order snapshot; client price ignored.
POST /api/admin/orders/:id/confirm-payment {idempotency_key, expected_version, evidence_ref}
POST /api/orders/:id/refund-requests {reason_code}
POST /api/library/:id/download-attempts → scoped capability + expected length/digest
POST /api/download-attempts/:id/receipt → server verifies bound acknowledgement
GET /api/library and GET /api/library/:id/history → own records only
GET /api/admin/analytics/:metric → server-computed authorized aggregates
Consistent 401/403, bounded pagination and validation; idempotency conflict returns deterministic conflict, not duplicate side effect.

## Deployment assumptions
Development/staging synthetic data only. Staging sandbox sends no real customer messages.
DB migrations version-controlled and tested on disposable copy. Explicit backup/restore and rollback plan before production data.
Paid PDFs never under public/ or static export. Short TTL capability does not eliminate already active streams; see DOWNLOADS.
Do not put actual bank details, customer PII or operator credentials in docs/env examples.
Application not hosted by GitHub Pages: production needs authorization, transactions and protected delivery.
