# Work queue
Updated 2026-12-11 (session 5). `7cdf2fb` is deployed to production at https://coconenne.net (Vercel status: success). Live Google login and logout were observed by the owner in Chrome. The storefront now shows the real catalog (12 monthly issues, prices undecided → “판매 준비 중”) and the free workbook (delivery pending). Sessions 4–5 are uncommitted.

| Scope | State |
|---|---|
| SETUP-01/02 | Done. Next.js/TypeScript/Mantine/CSS Modules; Vercel + Supabase chosen by the owner (DEC-025). `.env.example` added. |
| UI-01 | F homepage confirmed (DEC-024) and preserved. Session 5: real covers (page 1 of each PDF, uncropped) replace the drawn seasonal covers. The free panel shows 大人の美文字練習帳; the catalog shows this month and the next two issues. Footer availability is derived from Supabase and the free-workbook setting, with session-aware account links. Interior previews and launch copy remain. |
| AUTH-01 | Code done: Google-only Supabase login, PKCE callback, POST logout, server-validated sessions, protected customer routes, admin grants checked in SQL. Automated: unit, PGlite SQL and browser tests against a local Auth mock. **Owner-observed in Chrome on production, 2026-12-11 (not automated):** Google sign-in → `/library`; logout → home; `/library` after logout → `/login?next=%2Flibrary`. Admin bootstrap deferred (DEC-036). |
| DATA-01 | Migration with RLS, immutable ledger rows, private bucket. Tested in PGlite. Not applied to a hosted project; no concurrent-connection race test on real Postgres. |
| SHOP-01/02 | `place_order`, `confirm_payment` implemented. Bank instructions, prices and seller details missing. Notification delivery worker missing (NOTIFY-01). |
| SHOP-03 / DL-01 / LIB-01 | Receipt protocol and refund coordination in SQL. Delivery moved to direct signed Storage URLs (DEC-031) with a size-based lease and pre-publish file verification. Mock-tested with a 6 MiB file. Real Storage CORS, the largest paid file (22.3 MB) on target browsers, refund settlement and revocation remain. |
| ADMIN-01 / GRAPH-01 | Production admin: summary, payment confirmation, product status, attempts. Members, real-data charts, exports, audit view remain. Demo charts stay in `/demo/admin`. |
| DEMO | Isolated under `/demo` (DEC-027); covered by existing browser tests. |
| AUTH-03 | Done locally: logged-out tokens refused by all SQL functions and customer policies (DEC-032); exact OAuth redirect (DEC-034). |
| CONSENT-01 | Done locally: versioned consent documents/records and customer flow (DEC-033). Needs owner-approved text. |

| ID | Priority | Task / dependency | Completion evidence |
|---|---|---|---|
| DOC-01 | P0 | Foundation docs and source analysis | Done |
| SETUP-01 | P0 | Stack and providers | Done (DEC-019/025) |
| SETUP-02 | P0 | Scaffold, scripts, env template | Done; install/build/typecheck/tests in HANDOFF |
| OPS-SUPA | P0 | Owner-reported done 2026-12-11: both migrations applied, verify.sql matched all 8 expected values, Google provider configured, 4 Production env vars in Vercel, DNS valid for coconenne.net/www. Remaining: admin bootstrap (deferred until the intended admin account exists), plan file limit, consent texts, live §9 checklist | SUPABASE_SETUP §7 checklist results recorded in HANDOFF; no secrets in Git |
| UI-01 | P1 | F home, catalog/detail/sample/fonts with real assets | Desktop/mobile screenshots with owner-supplied assets |
| AUTH-01 | P0 | Verified identity, owner role, session/ownership checks | T02/T12/T18 on the live project |
| AUTH-02 | P1 | Admin AAL2/MFA or equivalent; rate limits | Configured and tested |
| DL-01 | P0 | Full receipt evidence across browsers with the real 4.6–22.3 MB paid files via signed Storage URLs | DOWNLOADS D01–D06 on staging |
| DATA-01 | P0 | Schema/migrations/constraints/outbox | Applied to staging; concurrent confirmation/refund tests on real Postgres |
| SHOP-01 | P0 | Orders and immutable price snapshots | T03 (SQL test passes locally) |
| SHOP-02 | P0 | Manual confirmation and one entitlement/outbox | T04/T05 |
| SHOP-03 | P0 | Refund review, settlement, revocation | T09–T11/T21 |
| LIB-01 | P1 | Library/history/count and repeat retrieval | T06–T08 on staging |
| CAT-01 | P1 | Real catalog in code done (DEC-037): 12 issues and the free workbook with verified facts and covers; sale state from Supabase; ordering refused in the app and SQL until a published price exists. Owner-reported 2026-12-11: 12 draft products registered with NULL prices. Remaining: owner prices, an optional move of catalog facts into the database, and interior previews | Draft SQL `supabase/drafts/monthly_products_draft.sql` tested in PGlite; owner prices |
| FREE-01 | P1 | Free workbook delivery: lossless distribution copy validated (20,082,209 bytes). Owner-reported 2026-12-11: public `free-workbooks` bucket created, copy uploaded, `COCONENNE_FREE_WORKBOOK_URL` set in Vercel Production. Live result in HANDOFF session 6 | Public URL size/SHA-256 match; `/samples` link downloads on target browsers |
| ADMIN-01 | P1 | Members, audit view, exports | Role/PII and state checks |
| METRIC-01 | P1 | Validated client tracking and server business events | Consent/minimization/dedup fixtures |
| GRAPH-01 | P1 | CH-01–07/09 on real ledger, filters, tables/CSV | T13–T15 |
| NOTIFY-01 | P1 | Email/Alimtalk adapters, outbox worker, retries | T05/T19 |
| CONSENT-02 | P0 launch | Owner-approved purchase and download texts activated | Active rows with approval notes |
| OPS-01 | P0 launch | Seller data, catalog prices, bank, templates, terms | Protected setup record |
| QA-01 | P0 launch | Full launch matrix and recovery drill | ACCEPTANCE and OPERATIONS complete |

## Autonomous defaults
Missing credentials block only live integration. Keep the demo isolated; do not use it as a production stand-in. Do not invent prices, workbook metadata or cover art.
