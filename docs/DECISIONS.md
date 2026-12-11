# Decision register
2026-12-06, updated 2026-12-11. “Owner” records explicit user direction. “Proposed” is autonomous draft work and may change without pretending prior approval.

| ID | Status | Decision / consequence |
|---|---|---|
| DEC-001 | Owner | Business/public brand coconenne; GitHub lunalism/coconenne; do not expose LUNALISM as store brand by default |
| DEC-002 | Owner | Korean market first; Japanese handwriting PDFs first, FUMIUNE later |
| DEC-003 | Owner | Initial payment bank transfer; manually confirmed, no card PG yet |
| DEC-004 | Owner direction | Ready notification via Alimtalk considered; provider and live configuration not chosen |
| DEC-005 | Owner | Customer library supports repeat download, count and timestamp history |
| DEC-006 | Owner | Only successful download counts; click/attempt insufficient |
| DEC-007 | Owner + legal constraint | Before success allow refund; after success simple-change-of-mind restriction, statutory exceptions retained |
| DEC-008 | Owner | Private administrator workspace for sales/click/member/download management |
| DEC-009 | Owner | Dashboard must include analytical graphs, filters and drilldown |
| DEC-010 | Owner | Produce initial docs without repeated permission questions; research actual available documentation |
| DEC-011 | Superseded 2026-12-11 | Email verification login; no password default. Replaced by owner decision DEC-025 (Google-only customer login) |
| DEC-012 | Superseded 2026-12-11 | F balanced C/D hybrid as prototype default; E and G remain options. Resolved by owner decision DEC-024 |
| DEC-013 | Accepted via DEC-025 | Modular server-backed TypeScript app + relational DB + private object storage + outbox. Realized as Next.js on Vercel with Supabase Postgres and Storage; the outbox table exists without a delivery worker |
| DEC-014 | Partly resolved | Framework resolved in DEC-019; hosting, database, auth and storage resolved in DEC-025; production URL resolved in DEC-036. Still open: prices, bank, seller and support details, notification provider, retention and terms |
| DEC-015 | Technical limitation | Browser full receipt can be evidenced, local permanent save cannot be guaranteed; implementation spike mandatory |
| DEC-016 | Observed | Repository Public, not changed; local clone readable but session cannot write it |
| DEC-017 | Proposed | Verified receipt protocol/digest and transaction coordination; no automatic refund denial on ambiguity |
| DEC-018 | Deferred | Card PG, overseas sales, font sale, automation of bank settlement |

| DEC-019 | Owner + implementation | Next.js App Router 16.5.0, React/React DOM 19.3.1, Mantine Core/Hooks 9.9.0, CSS Modules and TypeScript 5.9.3. Node.js 24.22.3 and pnpm 11.25.0 verified locally. Use Mantine for controls and the theme, with CSS Modules for page layout. No shadcn. |
| DEC-020 | Prototype, updated | Concept F is the storefront (confirmed in DEC-024). Cover art and PDF contents are labeled synthetic placeholders. The production catalog is open |
| DEC-021 | Demo only | Local SQLite via Node, opaque cookie sessions, file-backed local operator key, synthetic PDF generation and a mock outbox. Isolated under /demo by DEC-027; never a production substitute |
| DEC-022 | Prototype | Receipt lease is 120 seconds. Require the authenticated session, hashed full body and exact byte length. A refund request suspends access immediately; a later acknowledgement of an in-flight transfer is ambiguous. Refund settlement is outside this demo. |

| DEC-023 | Owner + implementation | Use the supplied LUNALISM_CD_Hybrids.html F variant as the prototype homepage visual reference. Apply coconenne branding, use the existing synthetic catalog and app routes, and omit the reference file’s design comparison toolbar. |
| DEC-024 | Owner | 2026-12-11. The homepage follows variant F in LUNALISM_CD_Hybrids.html with coconenne branding. Preserve the reviewed F layout. E/G are historical options, not planned comparison routes; a future E/F/G experiment needs a new owner decision |
| DEC-025 | Owner | 2026-12-11. Next.js + TypeScript + Mantine + CSS Modules, no shadcn. Vercel hosting. Supabase for database, auth and private storage. Google is the only customer login |
| DEC-026 | Implementation | Auth: @supabase/ssr 0.12.7 + @supabase/supabase-js 2.120.0. HttpOnly SameSite=Lax auth cookies (no browser Supabase client). proxy.ts only refreshes sessions. The data access layer (lib/auth/session.ts) requires a verified JWT (getClaims), a Google OAuth session (providers contain google, amr has oauth) and an Auth-server-confirmed user (getUser). Callback exchanges the PKCE code and redirects only to allowlisted relative paths on COCONENNE_SITE_URL. Logout is a same-origin POST revoking the local session. Admin = admin_grants row by user UUID, checked in SQL (is_admin) and re-checked in every admin function |
| DEC-027 | Implementation | The SQLite commerce demo lives only under /demo and /api/demo/receipt. It runs only with COCONENNE_DEMO=1, never when VERCEL is set, and only for loopback hosts; checks are request-time. Production routes do not import lib/demo/store.ts |
| DEC-028 | Implementation | Database (supabase/migrations/20261211000000_foundation.sql): RLS on all tables; API roles have no INSERT/UPDATE/DELETE. SECURITY DEFINER functions place_order, confirm_payment, set_product_status, request_refund, issue_download, begin_download, finish_download carry the DEC-017/DEC-022 invariants with order-row locks. Attempts bind to the Supabase session_id. Paid PDFs sit in the private paid-workbooks bucket and are streamed by /api/downloads after a server-side size + SHA-256 check. products.price_krw is nullable and nothing is seeded |
| DEC-029 | Tooling | SQL is tested in PGlite 0.6.3 (Postgres 19 wasm) against a Supabase stub of auth.uid()/auth.jwt(), roles and storage.buckets. The OAuth wiring is tested in Chrome against a local Supabase Auth/PostgREST mock. Neither proves behavior of hosted Supabase, Google or Vercel |
| DEC-030 | Updated 2026-12-11 | (a) Resolved by DEC-031. (b) Resolved for the database by DEC-032; provider-level access-token revocation remains impossible before `exp`. (c) Admin MFA (AAL2) is not enforced (open) |
| DEC-031 | Implementation | Paid PDF delivery no longer passes through a Vercel Function. Evidence (vercel.com/docs/functions/limitations, read 2026-12-11): response bodies are capped at 4.5 MB except streamed responses; duration (Hobby max 300 s, Pro 800 s) includes sending; memory 2 GB (Pro up to 4 GB). Candidate files measured locally (read-only): 4,574,595–22,296,508 bytes per month and 57,033,615 bytes for Vol01, all above 4.5 MB. `/api/downloads` now authorizes (`begin_download`) and returns a 60-second signed Storage URL. The browser fetches directly and hashes the file, and `finish_download` verifies. The transfer lease scales with size (120 s + bytes/128 KiB/s, max 30 min). Publishing requires a server-side streamed SHA-256 verification (`asset_verifications`). Supabase Free caps a file at 50 MB, so Vol01 needs Pro or a smaller file |
| DEC-032 | Implementation | Logged-out tokens: Supabase cannot revoke access tokens before `exp`, and the Data API/Storage verify only signature and expiry (supabase.com auth sessions + signOut docs). All RPC functions and customer read policies now also require the token's `session_id` row in `auth.sessions` (`public.session_is_active`, `CN_SESSION_REVOKED`). `is_admin()` requires it too. The paid bucket has no policies; issued signed URLs live at most 60 s. A logout whose server revocation fails is reported to the user |
| DEC-033 | Implementation | Versioned consent: `consent_documents` (immutable text, SHA-256, draft → active → retired, one active per kind, activation requires an owner approval note) and `consent_records` per order (purchase) and per download attempt. Nothing is seeded and there is no fallback text, so ordering and downloads stay unavailable until the owner activates reviewed text. This records acceptance; it is not legal approval |
| DEC-034 | Implementation | OAuth redirect is exactly `<COCONENNE_SITE_URL>/auth/callback` with no query. The return path lives in a 10-minute HttpOnly cookie. Supabase redirect allowlist: exact production URL (plus the exact loopback URL only during local testing). No wildcard; the VERCEL_URL preview fallback is removed |
| DEC-035 | Implementation | Owner asked for compatibility with automatic table grants disabled and automatic RLS enabled. Migrations grant explicitly (including `service_role` INSERT on `asset_verifications`) and enable RLS themselves; the stub reproduces both settings and `supabase/verify.sql` is tested |
| DEC-036 | Owner | 2026-12-11. Production URL is `https://coconenne.net` (`COCONENNE_SITE_URL`, Supabase Site URL, exact redirect `https://coconenne.net/auth/callback`). `www.coconenne.net` is also attached in Vercel; it should redirect to the apex so the PKCE verifier cookie and the callback share one host. Admin bootstrap is deferred: the intended administrator Google account cannot be created yet, and no admin grant may be given to any other account in the meantime. lunalism.com is unchanged |

## Changes
Append new decisions with rationale, evidence and affected docs. Do not erase historical owner intent. If a technical constraint prevents intent, record the tradeoff and a concrete reviewable solution.
No production credentials, domains or legal commitments were authorized by the documentation task.


### Compatibility and follow-up

Next.js declares Node.js >=20.9 and supports React 19. Mantine 9.9.0 declares React and React DOM ^19.2.0 and matching Hooks 9.9.0. Node 24 supplies SQLite and native TypeScript stripping for the store tests. The standalone Node distribution was needed on this Mac for Next.js native SWC. The app-bundled Node rejected the native module due to different signing teams. Build and type checks exercise the pinned combination. [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) · [Mantine App Router setup](https://mantine.dev/guides/next/) · [Mantine package metadata](https://registry.npmjs.org/@mantine%2fcore/9.9.0)

Provider evaluation remains open. Compare a Node container with managed Next hosting for runtime and delivery limits, then compare managed Postgres, private object storage with an authenticated gateway, and email-verification auth options. Evaluate cost, residency, backups, session revocation, transfer timeouts and larger-file behavior before selecting providers.
