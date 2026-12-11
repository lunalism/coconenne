# Handoff

Updated 2026-12-11 (Asia/Seoul), third session.

## Session 3: owner setup recorded, first commit of sessions 1–2, push to main
**Owner-reported (not observed by the agent):** both migrations applied in the SQL Editor; `supabase/verify.sql` matched all 8 expected values; Google OAuth provider configured in Supabase; four Production environment variables added in Vercel; Vercel shows valid DNS configuration for `coconenne.net` and `www.coconenne.net`.

**Recorded:** production URL `https://coconenne.net` (DEC-036; AGENTS, DECISIONS, DESIGN, OPERATIONS, PRD, SUPABASE_SETUP, TASKS updated). Admin bootstrap is **deferred**: the intended administrator Google account cannot be created yet, and no admin grant is to be given to any other account meanwhile. `/admin` therefore returns 403 for everyone.

**Done by the agent:** reviewed the full staged/unstaged diff; scanned the diff and untracked files for secrets, keys, tokens, personal emails and large files (only synthetic mock values such as `sb_secret_mock` and `*@example.test` found; `.env.example` holds names only; `.env*` ignored). Re-ran validation on macOS arm64 with the official Node.js 24.22.3 tarball (SHA-256 verified against nodejs.org `SHASUMS256.txt`, kept in a session scratch directory), pnpm 11.25.0:

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed, already up to date |
| `pnpm test` | 19/19 passed |
| `pnpm typecheck` | Passed |
| `pnpm build` (clean `.next`) | Passed |
| `pnpm test:browser` | 6/6 passed (local mocks only) |

Sessions 1–2 plus these doc updates were committed with the owner's GitHub noreply identity and pushed to `origin/main` at the owner's request; the push may trigger the connected Vercel production deployment.

**Not verified by the agent:** the hosted Supabase state, Google consent screen, Vercel environment values, the production deployment result, live login at `https://coconenne.net`, and whether `www` redirects to the apex (needed so the PKCE verifier cookie and `/auth/callback` share one host).

### Next owner steps
1. Check the Vercel deployment for this push; open `https://coconenne.net` and confirm the storefront renders and `/login` shows the Google button (not “not configured”).
2. In Vercel Domains, make `www.coconenne.net` redirect to `coconenne.net`. Confirm Supabase Site URL is `https://coconenne.net` and the only production redirect URL is `https://coconenne.net/auth/callback`.
3. Storage plan file limit vs the 57 MB volume (SUPABASE_SETUP §1.6).
4. When the intended admin Google account exists: sign in once, then insert its `admin_grants` row (SUPABASE_SETUP §5). Do not grant any other account.
5. Approved consent texts (§6), final files (§7), then the live checklist (§9).

---


## Session 2: pre-setup risk closure (uncommitted, on top of session 1's uncommitted work)
Starting state: same `03e7f9f` checkout with session 1's changes uncommitted (9 staged demo renames preserved). The owner reported the Supabase project as created. Nothing was applied remotely, committed, pushed or deployed. No secrets were read or printed.

**SQL to run in the SQL Editor, in order:** `supabase/migrations/20261211000000_foundation.sql`, then `supabase/migrations/20261212000000_sessions_consent_delivery.sql`, then read-only `supabase/verify.sql` (expected values in SUPABASE_SETUP §1). Compatible with automatic table grants disabled and automatic RLS enabled (tested; DEC-035).

1. **Delivery (DEC-031).** Official Vercel docs (read 2026-12-11) cap Function response bodies at 4.5 MB except streamed responses. Duration includes sending: Hobby max 300 s, Pro 800 s. Memory is 2 GB (Pro up to 4 GB). The previous route buffered the whole file and returned it unstreamed. Candidate files under `~/Documents/일본손글씨/` (sizes and page counts read only; contents not opened or copied): 12 monthly PDFs of 4,574,595–22,296,508 bytes (86–95 pages) and `Bimoji_Vol01_83p_Full_Reaudit.pdf` at 57,033,615 bytes. All exceed 4.5 MB. They were not confirmed as final sale files. Now the server only authorizes and signs a 60 s Storage URL, and the browser downloads directly with a progress display. The size-based lease covers 57 MB at 128 KiB/s. Admin streamed-hash verification is required before publishing. The Supabase Free plan caps files at 50 MB, so Vol01 needs Pro or a smaller file.
2. **Logged-out tokens (DEC-032).** Provider: access tokens cannot be revoked before `exp`; the Data API and Storage check only signature and expiry. App: `getUser()` already rejected them. Database (fixed): all functions and the customer read policies now require the `auth.sessions` row. After logout, a copied token can read only public products and active consent texts. No private Storage access was possible before or after. Issued signed URLs last at most 60 s. A logout whose server revocation fails now shows a notice.
3. **Consent (DEC-033).** Versioned, immutable `consent_documents` with the activation approval note entered by the owner. `consent_records` per order and per download attempt, with the text's SHA-256. The book page shows the active purchase notice with a required checkbox; the order page shows the active download notice and the recorded versions; admin shows the purchase version per order. Nothing is seeded; without active text, ordering and downloads are not offered.
4. **Redirects (DEC-034).** `redirectTo` is exactly `<site>/auth/callback`, with `next` in an HttpOnly cookie. Supabase redirect allowlist: exact URLs only, no wildcard. The preview `VERCEL_URL` fallback was removed.

| Check (macOS arm64, Node 24.22.3, pnpm 11.25.0, Chrome 158) | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed, no dependency changes this session |
| `pnpm test` | 19/19 passed. 4 demo, 4 auth-policy, 11 PGlite migration tests. New ones cover: revoked session (same signed claims) can't read orders/attempts/consent/profiles or call any function, admin included; time-boxed `not_after`; consent required/invalid/draft/wrong-kind, records with hash, immutability, one active per kind, transitions; lease for 57,033,615 bytes; publish requires passing verification; grants-disabled + auto-RLS stub with exact grant inventory; `verify.sql` expected values |
| `pnpm typecheck` | Passed |
| `pnpm build` (clean `.next`) | Passed |
| `pnpm test:browser` | 6/6 passed. New DL-01 runs against the local mock: without an active download notice no download is offered. With one, the browser downloads a 6 MiB synthetic file directly from the mock Storage signed URL. The cross-origin GET carries the app origin and receives a CORS header. The three `/api/downloads` responses are each under 2 KB, the RPC sequence and consent id are checked, and the saved file is 6 MiB. OAuth test asserts `redirect_to` is exactly `<app>/auth/callback` |

Not verified (account-dependent): hosted Supabase behavior, including `postgres` reading `auth.sessions`, `verify.sql` output, Storage CORS/signed URL behavior, and real large-file download times; Google consent screen; Vercel limits in practice. See SUPABASE_SETUP §9.

### Exact next owner steps
1. SQL Editor: run the two migrations in order, then `supabase/verify.sql`; compare against the expected row.
2. Storage settings: check the plan file limit (50 MB on Free) against the 57 MB volume.
3. Google Cloud: OAuth web client with the single redirect URI `https://<project-ref>.supabase.co/auth/v1/callback`; consent screen with scopes openid, email, profile.
4. Supabase Auth: enable Google; disable Email, phone and anonymous; Site URL = production origin; Redirect URLs = exact `https://<domain>/auth/callback` (plus exact `http://127.0.0.1:3000/auth/callback` only while testing locally).
5. Vercel: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` (Production, sensitive), `COCONENNE_SITE_URL`. Then sign in once and insert your `admin_grants` row (§5).
6. When text is approved: insert and activate the purchase and download consent documents (§6). When final files are chosen: upload, register, verify and publish (§7). Then run §9.

---

## Session 1 record

## Starting state
Branch `main` at `03e7f9f` ("Build the COCONENNE storefront and commerce prototype"), working tree clean, up to date with `origin/main` per `git status`. Baseline before changes: `pnpm test` 4/4 passed, `pnpm typecheck` passed. Node 24 was not installed on this Mac (only an app-bundled Node 26, outside `engines`), so the official Node.js 24.22.3 darwin-arm64 tarball was downloaded to a session scratch directory after SHA-256 verification against nodejs.org `SHASUMS256.txt`. Nothing was committed, pushed or deployed.

## Current outcome
Owner decisions recorded (DEC-024/025): F homepage preserved; Next.js + TypeScript + Mantine + CSS Modules, no shadcn; Vercel; Supabase database/auth/private storage; Google-only customer login.

**Implemented and locally verified (no live services):**
- Supabase SSR auth (`@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.120.0, `server-only`). HttpOnly SameSite=Lax cookies; `proxy.ts` refreshes sessions only.
- `lib/auth/session.ts` data access layer: `getClaims` (signature) + Google OAuth claim check + `getUser` (Auth-server confirmation). `requireCustomer`, `requireAdmin` (SQL `is_admin()` → 403).
- `/login` (Google button only), `signInWithGoogle` server action (PKCE, `redirectTo` from `COCONENNE_SITE_URL`), `/auth/callback` (code exchange, Google check, allowlisted `next`), `POST /auth/logout` (same-origin, revokes the local session, clears `sb-*`).
- Protected `/library`, `/library/[id]/history`, `/orders/[id]` on Supabase under RLS; `/admin` with summary, payment confirmation (evidence reference + amount match), product status, download attempts.
- `POST /api/downloads`: same receipt protocol as the demo, backed by SQL functions; the private object is read with the secret key only after `begin_download`, checked against registered size and SHA-256, then streamed.
- Migration `supabase/migrations/20261211000000_foundation.sql`: profiles, admin_grants, products (nullable price, nothing seeded), immutable asset_versions, orders with snapshots, immutable payment_confirmations and audit_events, session-bound download_attempts, outbox, private `paid-workbooks` bucket, RLS on all tables, no direct writes for API roles, Google-only enforcement in SQL.
- Demo isolated under `/demo/*` and `/api/demo/receipt` (`git mv`, history preserved). Runs only with `COCONENNE_DEMO=1`, not on Vercel, loopback hosts only, evaluated per request. Production routes do not import SQLite.
- `.env.example` (names only), `docs/SUPABASE_SETUP.md` (exact external steps).
- Docs reconciled: AGENTS, README, ARCHITECTURE, DATA_MODEL, SECURITY_PRIVACY, DESIGN, PRD (FR-11), ACCEPTANCE (T18/T20), ANALYTICS (CH-10 not planned), ROADMAP, ADMIN, DOWNLOADS, COMMERCE, OPERATIONS, INDEX, VALIDATION, TASKS, DECISIONS (DEC-011/012 superseded; DEC-024–030 added).

**Not verified:** any hosted Supabase project, Google OAuth client, Vercel deployment, real PDF delivery, or concurrent transactions on real Postgres. No credentials, prices, workbook metadata or cover art were created.

## Verification (2026-12-11, macOS arm64, Node 24.22.3, pnpm 11.25.0, Chrome 158)

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | Passed (lockfile updated by adding the three runtime deps and `@electric-sql/pglite` 0.6.3 dev). |
| `pnpm test` | 13/13 passed. 4 demo store tests (unchanged), 4 auth-policy tests (redirect allowlist incl. `//`, backslash, control chars, dot segments; Google-only claims; config fail-closed and secret-key-as-publishable rejection; error-code mapping), 5 PGlite migration tests (RLS denies anon/authenticated table writes and admin_grants access; Google-only in SQL; server price and duplicate-order idempotency; non-owner gets `CN_ORDER_NOT_FOUND`; admin confirmation idempotent with one confirmation/outbox/audit; revoked grant loses access; session-bound attempts; bad digest or skipped transfer is ambiguous; verified replay counts once; first_receipt_at set once; expired lease unusable; failed attempt keeps change-of-mind refund; refund beats in-flight ack → ambiguous; remedy after verified receipt; immutability triggers; bucket private). |
| `pnpm typecheck` | Passed. |
| `pnpm build` (clean `.next`) | Passed. All auth, protected and demo routes are dynamic (ƒ); Proxy registered. |
| `pnpm test:browser` | 5/5 passed. T01 storefront 1440/360 (screenshot inspected: F layout unchanged); T02/T04/T06/T12/T21 and T07/D05 on `/demo`; production server without Supabase: protected routes → `/login?next=…`, “not configured”, no Google button, `/demo/*` and `/api/demo/receipt` 404, `/api/downloads` 401, cross-origin logout 403, forged callback → `/login?error=unconfigured`, book page “판매 준비 중”; app wired to `tests/support/mock-supabase.mjs`: Google button → authorize with `provider=google`, `redirect_to=<site>/auth/callback?next=%2Flibrary`, S256 challenge → PKCE verified exchange → `/library`; `sb-*` cookies HttpOnly + Lax; `/admin` 403 then 200 with grant; logout revokes (`scope=local`); replayed pre-logout cookies rejected; non-Google identity → `google_only`; hostile `next` → `/library`. |

The mock implements only the HTTP endpoints the app calls, with ES256 JWTs and a JWKS. It proves the app's wiring, not Supabase's or Google's behavior. A bug found by the PGlite tests was fixed: the anonymous products policy needed EXECUTE on `is_admin()`.

## Remaining external setup (owner accounts required)
Follow [SUPABASE_SETUP](SUPABASE_SETUP.md):
1. Create the Supabase project and apply the migration; confirm RLS and the private bucket.
2. Create the Google OAuth web client (redirect URI `https://<ref>.supabase.co/auth/v1/callback`), enable Google in Supabase, disable Email/phone/anonymous, set Site URL and redirect URLs (`…/auth/callback**`).
3. Set Vercel env vars (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` Production-only, `COCONENNE_SITE_URL`); never `COCONENNE_DEMO`.
4. Sign in once, then insert the owner's `admin_grants` row by UUID in the SQL editor.
5. Run the §7 live checklist and record results here.

## Next work
- Live setup and the §7 checklist (OPS-SUPA). Then DL-01 with the largest real PDF on target browsers, including Vercel response limits.
- Owner inputs: prices, workbook metadata, cover/interior assets, bank instructions, seller/support details, terms and retention.
- Gaps in DEC-030 and TASKS: admin MFA, short JWT lifetime, notification worker, refund settlement/revocation, consent persistence, database-driven catalog, members/audit/export views, real-data charts.
- Footer/demo copy on the storefront still describes a prototype; revise when sales open.
