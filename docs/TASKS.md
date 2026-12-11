# Work queue
Updated 2026-12-11 (session 7). `4ceae4d` (sessions 4–5) is deployed to https://coconenne.net (Vercel status: success; live checks in HANDOFF session 6). Live Google login and logout were observed by the owner in Chrome. Session 7 (uncommitted, together with the session 6 HANDOFF notes): Korean display titles and interior previews (DEC-038). Session 8: comparison-caption fix. Session 9: Pretendard interim UI typeface with centralized font tokens (DEC-039). Session 10: preview viewer (fit page, thumbnails, arrow keys). The free-workbook page moved to `/free-workbook`; `/samples` redirects permanently (DEC-040). Session 11: header nav order and sign-in state (DEC-041), and commit/deploy of sessions 6–11 (`c5c2c54`, Vercel success). Session 12 (uncommitted): full-height page frame and the login page.

| Scope | State |
|---|---|
| SETUP-01/02 | Done. Next.js/TypeScript/Mantine/CSS Modules; Vercel + Supabase chosen by the owner (DEC-025). `.env.example` added. |
| UI-01 | F homepage confirmed (DEC-024) and preserved. Session 5: real covers (page 1 of each PDF, uncropped) replace the drawn seasonal covers. The free panel shows the free workbook (session 7: Korean display title “하루 한 장, 일본어 손글씨 교정”); the catalog shows this month and the next two issues. Session 7: `/free-workbook` and every issue page have whole-page interior previews with captions, page numbers, alt text and click-to-enlarge, plus a usage section. Footer availability is derived from Supabase and the free-workbook setting, with session-aware account links. Session 9: Pretendard (self-hosted, OFL) for all UI text, Japanese system-font fallback, Georgia wordmark on every page, tokens in `app/base.css` ready for FUMIUNE. Remaining: launch copy, signed-in screenshots and FUMIUNE itself. |
| UI-02 | Preview viewer done locally (session 10): the whole page fits by default, thumbnail rail on desktop and strip on mobile, Left/Right with no wrap-around, zoom ↔ fit, Escape and focus restoration. Browser test UI-02 at 1440×900, 1280×600 and 360×740. Pending: real-phone check (iOS Safari toolbar, touch strip) and production. |
| UI-03 | Header done (session 11): nav order 무료 체험 → 손글씨 교재 → 폰트 → 내 서재, 로그인 or an account avatar menu (name, email, logout), and a compact 메뉴 at ≤720 px. Tested signed out (T01) and signed in through the local Auth mock (AUTH-01/T18). Owner-observed in production: the account menu and logout from it work. |
| UI-04 | Page frame done locally (session 12): footer at the viewport bottom on short pages and after content on long ones, safe-area insets, F homepage and mobile CTA kept. Browser test UI-04 plus the empty library in AUTH-01/T18. Pending: production and iOS Safari. |
| LOGIN-01 | Login page done locally (session 12): borderless block (≤400 px), Google Light button per Google's branding guidelines (official G, Google Sans Medium 14/20), pending state with no duplicate submissions, errors in the block, return path kept. Browser test LOGIN-01. Pending: production and a real Google sign-in through the new button. |
| PRIV-01 | **Pending follow-up (owner request, 2026-12-11; not started).** (1) Inventory the personal data the service processes, including the Google profile fields (account id, email, name, profile-photo URL used for the header avatar), auth sessions and cookies, orders, payment-confirmation records, download and receipt logs, and provider logs (Vercel, Supabase). Cover where each is stored, who can access it, how long it is kept and why. (2) Write an accurate login disclosure from that inventory. The login page currently says only that an account is created on first use; it must not claim that no personal information is collected. Profile-data handling was not changed in the session 12 deployment. |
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
| AUTH-02 | P1 | **Admin hardening (follow-up, recorded 2026-12-11 session 8; not started, no admin routes or permissions changed):** enforce AAL2/MFA for every `/admin` route and admin RPC (DEC-030c); rate limits on admin actions and login; a reviewed bootstrap that grants admin only to the intended account once it exists (DEC-036); admin action audit view; re-test revocation on the live project | Configured and tested on the live project |
| DL-01 | P0 | Full receipt evidence across browsers with the real 4.6–22.3 MB paid files via signed Storage URLs | DOWNLOADS D01–D06 on staging |
| DATA-01 | P0 | Schema/migrations/constraints/outbox | Applied to staging; concurrent confirmation/refund tests on real Postgres |
| SHOP-01 | P0 | Orders and immutable price snapshots | T03 (SQL test passes locally) |
| SHOP-02 | P0 | Manual confirmation and one entitlement/outbox | T04/T05 |
| SHOP-03 | P0 | Refund review, settlement, revocation | T09–T11/T21 |
| LIB-01 | P1 | Library/history/count and repeat retrieval | T06–T08 on staging |
| CAT-01 | P1 | Real catalog in code done (DEC-037): 12 issues and the free workbook with verified facts and covers; sale state from Supabase; ordering refused in the app and SQL until a published price exists. Owner-reported 2026-12-11: 12 draft products registered with NULL prices. Session 7: Korean display titles and interior previews done (DEC-038); retitle draft for the live rows prepared, not applied. Remaining: owner prices, owner run of `monthly_products_retitle.sql` before the first order, owner copy review, an optional move of catalog facts into the database | Draft SQL `supabase/drafts/monthly_products_draft.sql` tested in PGlite; owner prices |
| FREE-01 | P1 | Free workbook delivery: lossless distribution copy validated (20,082,209 bytes). Owner-reported 2026-12-11: public `free-workbooks` bucket created, copy uploaded, `COCONENNE_FREE_WORKBOOK_URL` set in Vercel Production. Live result in HANDOFF session 6 | Public URL size/SHA-256 match; `/free-workbook` link downloads on target browsers |
| ADMIN-01 | P1 | Members, audit view, exports | Role/PII and state checks |
| METRIC-01 | P1 | Validated client tracking and server business events | Consent/minimization/dedup fixtures |
| GRAPH-01 | P1 | CH-01–07/09 on real ledger, filters, tables/CSV | T13–T15 |
| NOTIFY-01 | P1 | Email/Alimtalk adapters, outbox worker, retries | T05/T19 |
| CONSENT-02 | P0 launch | Owner-approved purchase and download texts activated | Active rows with approval notes |
| OPS-01 | P0 launch | Seller data, catalog prices, bank, templates, terms | Protected setup record |
| QA-01 | P0 launch | Full launch matrix and recovery drill | ACCEPTANCE and OPERATIONS complete |

## Autonomous defaults
Missing credentials block only live integration. Keep the demo isolated; do not use it as a production stand-in. Do not invent prices, workbook metadata or cover art.
