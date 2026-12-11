# Architecture
Status 2026-12-11: stack chosen by the owner (DEC-024/025), foundation implemented, **not deployed and not connected to a live Supabase or Google project**. See [SUPABASE_SETUP](SUPABASE_SETUP.md) for the external steps.

## Stack
- Next.js App Router 16.5 + React 19.3 + TypeScript, Mantine for controls and theme, CSS Modules for layout. No shadcn (DEC-019/025).
- Hosting: Vercel (Node.js 26.x runtime; `engines` 26.x, DEC-057).
- Supabase: Postgres for transactional state, Auth with Google as the only customer provider, Storage with a private `paid-workbooks` bucket.
- Single deployable app with modules catalog, identity, orders, payments, entitlements/downloads, notifications (outbox only), admin. Public preview assets stay separate from paid files.

## Trust boundaries
Browser → Next.js server (route handlers, server actions, server components) → Supabase (Data API under the visitor's JWT; Storage with the secret key only after an authorized attempt).
- `proxy.ts` refreshes Supabase auth cookies. It does not make authorization decisions.
- `lib/auth/session.ts` is the data access layer: verified JWT (`getClaims`), Google OAuth session (providers contain google, `amr` contains oauth), Auth-server confirmation (`getUser`). `requireCustomer` redirects to `/login?next=…`; `requireAdmin` additionally calls `public.is_admin()` and returns 403.
- The database is the final authority: RLS on every table, no direct writes for `anon`/`authenticated`, and SECURITY DEFINER functions that re-check `auth.uid()`, the Google claims and admin grants.
- The secret key is used only to sign a 60-second Storage URL for the object `begin_download` returned for this user and session, and to verify stored files and record `asset_verifications`. Paid bytes never pass through a Vercel Function (4.5 MB response limit; DEC-031).
- Every SQL function and customer read policy requires the token's session to still exist in `auth.sessions` (DEC-032).
- All configuration is server-side environment variables; nothing is inlined into client bundles.

## Routes
| Path | Purpose |
|---|---|
| `/`, `/books`, `/books/[slug]`, `/free-workbook` (`/samples` → 308 redirect, DEC-040), `/fonts/fumiune` | Public storefront (F layout, real catalog of 12 monthly issues + free workbook; DEC-037). Covers in `public/covers`. Sale state from published Supabase rows only (`lib/commerce/sale.ts`); free workbook by direct storage URL. Synthetic seasonal catalog only at `/demo/books` |
| `/login` | Google sign-in (server action `signInWithGoogle`, PKCE) |
| `/auth/callback` | Code exchange, Google check, allowlisted redirect |
| `POST /auth/logout` | Same-origin sign-out (scope local) |
| `/library`, `/library/[id]/history`, `/orders/[id]` | Customer pages; RLS limits rows to the owner |
| `/studio/[[...section]]` | Operator summary, payment confirmation, product status, download attempts, read-only audit log (grant + TOTP aal2 checked in SQL; DEC-043) |
| `/studio/mfa` | Second-factor step: TOTP enrolment inside the owner-set window, code verification with the attempt throttle |
| `/admin`, `/admin/*` | No route: plain 404, no redirect |
| `POST /api/downloads` | Receipt protocol: issue (with consent version) → transfer (signed Storage URL) → finish (see DOWNLOADS) |
| `/demo/*`, `POST /api/demo/receipt` | Isolated local demo (DEC-027); 404 unless `COCONENNE_DEMO=1`, off Vercel, loopback host |

## Database contracts
Migration: [`supabase/migrations/20261211000000_foundation.sql`](../supabase/migrations/20261211000000_foundation.sql). RPC functions (all require a Google session):
- `place_order(p_slug, p_consent_document)` → order id; records the accepted purchase notice version. Price, title and file version are snapshotted from the published product; duplicate open orders return the existing id.
- `confirm_payment(p_order, p_evidence_ref)` (admin). Idempotent: one confirmation row, one outbox row, one audit event.
- `set_product_status(p_slug, p_status)` (admin). Publishing requires a price and a file version.
- `request_refund(p_order, p_reason)` → `cancelled` before payment, `refund_requested` after; change-of-mind refused only after a verified receipt; remedy always accepted.
- `issue_download(p_order, p_consent_document)`, `begin_download(p_attempt)`, `finish_download(p_attempt, p_bytes, p_digest, p_failed)`: 120 s issue lease, size-based transfer lease, bound to the Supabase `session_id`, counted only on exact length + SHA-256 while the order is still paid. Migration 2: `supabase/migrations/20261212000000_sessions_consent_delivery.sql`.
Errors are stable `CN_*` codes mapped to fixed Korean messages (`lib/commerce/errors.ts`).

## Deployment assumptions
- Development and staging use synthetic data only; staging sends no customer messages (no sender exists yet).
- Migrations are version-controlled and tested on a disposable PGlite database (`tests/database.test.ts`). Hosted Supabase behavior, backups and restore still need a live drill before production data.
- Paid PDFs never go under `public/` or a static export.
- Open: Storage CORS and large-file behavior on real browsers, notification worker, admin MFA, audit export (TASKS).
- No real bank details, customer PII or operator credentials in docs or env examples.
