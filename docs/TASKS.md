# Work queue
## 2027-01-01 · The new Studio

| ID | State | Next |
|---|---|---|
| STUDIO-N01 | Frame, list, registration, dashboard, calculator built and tested locally (DEC-179, DEC-180) | Owner looks at it on the Preview |
| STUDIO-N02 | Checks by hand: real Safari and iPhone, composing Korean and Japanese, a real book of the owner | Owner |

## 2027-01-01 · Pictures apart from the build (F-1)

| ID | State | Next |
|---|---|---|
| PIC-F1 | Built and tested locally (DEC-174) | Push after approval; fill production's bucket before a production deploy |
| PIC-F2, PIC-F3 | Designs only | Owner's decision |
| STUDIO-SLOW | Migration 39 on the test database, data, rights and pages unchanged (DEC-175) | Production needs its own approval |

## 2026-12-31 · Two hosts (P4.13)

| ID | State | Next |
|---|---|---|
| HOST-01 | One code for Vercel and Netlify: built and tested locally | Push after approval |
| HOST-02 | On Pro trial (owner); preview scope, protection and required DNS values still unseen | Owner signs in to the Vercel program |
| HOST-03 | Done 2026-12-31: migrations 36 to 38 applied in production and read back | None; never run them again |
| HOST-04 | Vercel Pro (DEC-172); six privacy documents to change, notice 7 days ahead | Owner approves the texts |

## 2026-12-31 · Product pages (P4.12)

| ID | State | Next |
|---|---|---|
| SHOP-01 | Design C with parts of A and B: built and tested locally | Owner reviews |
| SHOP-02 | 13 files and the 40-page table have the size and pages Gumroad shows; content not compared | Owner downloads them; compare SHA-256 |
| SHOP-03 | Push, merge, migrations 36, 37 and 38, picture upload, one deploy | Separate approvals; Vercel's build of `main` off before the merge |
| SHOP-04 | New books ready to register | Prices, sets and Gumroad pages from the owner |
| SHOP-05 | Free January 2027 sample: recovery candidates in Korean and English made | Owner looks at them; decides about Gumroad |
| SHOP-07 | All 55 diary covers have their small sizes | Done |
| SHOP-06 | Measure speed and credits on Netlify | After the deploy |

## 2026-12-30 · App pages (DEC-146 to DEC-148)

| ID | State | Next |
|---|---|---|
| APP-01 | Built; private test deploy | Owner reads the changed privacy clauses and the terms page |
| APP-02 | Apple licence setting unknown | Owner looks in App Store Connect |
| APP-03 | Migration 35 on the test database only | Production with the others, after a backup and approval |
| APP-04 | Released Mellow 1.0 opens the GitHub Pages addresses | Keep them; change links with a later app version |

## 2026-12-28 · Ready for the move (DEC-125 to DEC-127)

| ID | State | Next |
|---|---|---|
| PREV-EN | Built; private test deploy only | Owner approves the pictures for the website, and separately for this repository |
| POL-12 | Drafts corrected in three languages | Legal review and the owner's decisions |
| BAK-01 | Backup and restore proven with the test project | Owner decides where the key is kept, then production and the schedule |
| SALE-02 | Migrations 26 and 27 on the test database only | Production with the others, after a backup and approval |

## 2026-12-28 · Japanese and Gumroad (DEC-121 to DEC-124)

| ID | State | Next |
|---|---|---|
| JA-01 | Built; checked on the private test deploy with the real Studio | A native reader and the owner review the texts |
| JA-02 | Four policy drafts | Legal review, then the owner's approval |
| JA-03 | February to December have the English cover in the owner's files | Owner decides on Japanese covers |
| SALE-01 | 64 of 64 versions open correctly on Gumroad | Check again after any change on Gumroad (Studio does it on saving) |
| SALE-02 | Migration 26 on the test database only | Production with the others, after a backup and approval |

## 2026-12-28 · Stored pages and content in Studio (DEC-117 to DEC-120)

| ID | State | Next |
|---|---|---|
| CMS-01 | Built; checked on the private test deploy with the real sign-in | Owner reviews on a phone |
| CMS-02 | Migration 25 on the test database only | Production with 18, 22, 16, 19–24, after a backup and approval |
| PERF-01 | Done: stored pages | Watch credits for a month after the move |
| CMS-03 | Open: Japanese texts | Owner decides; the language stays closed |
| STG-02 | A wrong code is refused on the real service: checked | Second authenticator, physical iPhone |

## 2026-12-28 · Real test environment (DEC-114 to DEC-116)

| ID | State | Next |
|---|---|---|
| STG-01 | Done: test database, sign-in, second factor, Studio on Netlify | Owner reviews |
| STG-02 | Not checked: a wrong 6-digit code on the real service, recovery of a lost authenticator, a physical iPhone | Owner, with the checklist |
| STG-03 | Solved by stored pages (PERF-01) | |
| STU-03 | Done with STG-01 | |

## 2026-12-27 · Creative studio on Netlify (DEC-111 to DEC-113)

| ID | State | Next |
|---|---|---|
| STU-01 | Built and tested locally | Owner review |
| STU-02 | 24 workbook links connected | Owner confirms the diary addresses, bundles and the Japanese edition |
| STU-03 | Not verified on Netlify: Google sign-in, second factor, Studio | A separate Supabase test project, made by the owner |
| STU-04 | Not applied | Migrations 18 and 22, then 16, 19, 20, 21, 23, 24, with separate approval |
| HOST-02 | Private test deploy only | Domain move, with separate approval |

## 2026-12-27 · Outside sales (DEC-109, DEC-110)

| ID | State | Next |
|---|---|---|
| EXT-01 | Built and tested locally | Owner creates the platform pages and enters the links in Studio |
| EXT-02 | Eight drafts written | Owner review; legal questions listed in the drafts |
| EXT-03 | Not applied | Migrations 16 and 18–24 after a backup, with separate approval |
| HOST-01 | Test only | Owner decides on hosting after the comparison |

## 2026-12-27 · Card payments and policy CMS (DEC-105 to DEC-108)

On `feature/paddle-policy-cms-integration`; nothing released. Each release needs its own owner approval (order: SUPABASE_SETUP 1.16).

| ID | State | Next |
|---|---|---|
| CMS-01 | Built and tested locally | Owner reviews the eight texts; apply 18 and 22; import, publish |
| SELLER-02 | Built and tested locally | Owner enters the business phone number and contact address |
| MCP-01 | Built, checked on a lookup-only test host; not connected to the telephone service (DEC-143 to DEC-145) | Owner approves the connection; connection test; real calls name the right prices |
| PAY-01 | Built; tested with a stand-in provider | Owner adds sandbox keys and a separate test database; run the official sandbox checks in PAYMENTS |
| CLOSE-01 | Built; tested with the real Auth server; switched off | Owner decides on sign-in log rows (DEC-108); check the hosted project |
| PAY-EN | Not started | English checkout, after the separate English commerce work is merged |
| PAY-LIVE | On hold | Provider approval, domain approval, commercial hosting plan |

## 2026-12-27 · Portfolio production build (DEC-092)

Owner requested production verification. Release from the portfolio Preview branch before separate English commerce and refund integration. Keep indexing off and locale gates unchanged. Four stripped photographs, published sample pages and a silent 540×960 15-second Mellow export with moving plate masks. The Tokyo night scene remains in the export, not in the interactive reel. No raw assets or paid PDFs. Before push, typecheck, Next build, 286 unit tests and local browser playback (home, film, pause, workbook selector) passed. Automated browser runners could not launch under the host sandbox. Verify production separately. Previous production af4dc89.

Updated 2026-12-11 (session 7). `4ceae4d` (sessions 4–5) is deployed to https://coconenne.net (Vercel status: success; live checks in HANDOFF session 6). Live Google login and logout were observed by the owner in Chrome. Session 7 (uncommitted, together with the session 6 HANDOFF notes): Korean display titles and interior previews (DEC-038). Session 8: comparison-caption fix. Session 9: Pretendard interim UI typeface with centralized font tokens (DEC-039). Session 10: preview viewer (fit page, thumbnails, arrow keys). The free-workbook page moved to `/free-workbook`; `/samples` redirects permanently (DEC-040). Session 11: header nav order and sign-in state (DEC-041), and commit/deploy of sessions 6–11 (`c5c2c54`, Vercel success). Session 12 (uncommitted): full-height page frame and the login page.

| Scope | State |
|---|---|
| SETUP-01/02 | Done. Next.js/TypeScript/Mantine/CSS Modules; Vercel + Supabase chosen by the owner (DEC-025). `.env.example` added. |
| UI-01 | F homepage confirmed (DEC-024) and preserved. Session 5: real covers (page 1 of each PDF, uncropped) replace the drawn seasonal covers. The free panel shows the free workbook (session 7: Korean display title “하루 한 장, 일본어 손글씨 교정”); the catalog shows this month and the next two issues. Session 7: `/free-workbook` and every issue page have whole-page interior previews with captions, page numbers, alt text and click-to-enlarge, plus a usage section. Footer availability is derived from Supabase and the free-workbook setting, with session-aware account links. Session 9: Pretendard (self-hosted, OFL) for all UI text, Japanese system-font fallback, Georgia wordmark on every page, tokens in `app/base.css` ready for FUMIUNE. Remaining: launch copy, signed-in screenshots and FUMIUNE itself. |
| UI-02 | Preview viewer done locally (session 10): the whole page fits by default, thumbnail rail on desktop and strip on mobile, Left/Right with no wrap-around, zoom ↔ fit, Escape and focus restoration. Browser test UI-02 at 1440×900, 1280×600 and 360×740. Pending: real-phone check (iOS Safari toolbar, touch strip) and production. |
| UI-03 | Header done (session 11): nav order 무료 체험 → 손글씨 교재 → 폰트 → 내 서재, 로그인 or an account avatar menu (name, email, logout), and a compact 메뉴 at ≤720 px. Tested signed out (T01) and signed in through the local Auth mock (AUTH-01/T18). Owner-observed in production: the account menu and logout from it work. |
| UI-04 | Page frame done locally (session 12): footer at the viewport bottom on short pages and after content on long ones, safe-area insets, F homepage and mobile CTA kept. Browser test UI-04 plus the empty library in AUTH-01/T18. Pending: production and iOS Safari. |
| UI-05 | One palette and header on every route done locally (session 13): shared colour/layout tokens, homepage on the ivory palette and the shared container, homepage header/footer overrides removed, path-only `aria-current` with distinct current/hover/focus styles. Browser test UI-05. Pending: owner review, production. |
| NAV-01 | **Session 19, local and uncommitted:** navigation feedback (DEC-049): delayed indeterminate top bar from `onRouterTransitionStart`, Studio data and prices streamed below the status-deciding checks with layout-matched skeletons, pending submit buttons, `next/form` filters. Browser tests NAV-01 (delayed responses, failed navigation, rapid clicks, back/forward, query-only, modifier-click, pending filter, reduced motion) and NAV-02 (status codes kept). Pending: owner review, production. |
| NAV-03 | **Session 27, deployed in ce8ecfb (DEC-055):** 스튜디오 header link after 내 서재 for active operator grants only (before and after MFA), fail closed, mobile menu, current on /studio routes; /studio authorization and MFA unchanged. | Browser NAV-03 and full suite 22/22 locally; not deployed |
| PRODUCT-DRAWER | **Session 28, local and uncommitted (DEC-056):** Studio → 상품 → 관리 opens a right-side edit drawer over the list (tabs 기본 정보 / 이미지·미리보기 / PDF·검증 / 공개 설정), URL-kept list state, unsaved-change confirmation, busy blocking, focus trap/restore, scroll lock; compact readiness count and global prerequisites once. | Unit list-state, browser PRODUCT-03 and full suite 23/23 locally; not deployed |
| LOGIN-01 | Login page done locally (session 12): borderless block (≤400 px), Google Light button per Google's branding guidelines (official G, Google Sans Medium 14/20), pending state with no duplicate submissions, errors in the block, return path kept. Browser test LOGIN-01. Pending: production and a real Google sign-in through the new button. |
| PRIV-01 | **In progress (session 14, uncommitted).** Done locally: personal-data inventory (SECURITY_PRIVACY); name and email only (DEC-042), with the photo removed from the app, the header and browser payloads; the login disclosure; the Korean policy draft (`docs/PRIVACY_POLICY_DRAFT.md`, not for publication). Open: owner inputs listed in the draft (business details, privacy officer, retention periods, provider regions and classification, deletion procedure, `evidence_ref` rule, effective date, legal review); a decision on provider-side cleanup of the photo metadata (Supabase still stores it and it rides in the HttpOnly session cookie); publishing the policy and linking it from the login page once complete. |
| AUTH-02 | **Session 19, local and uncommitted:** authenticator replacement in 설정 → 보안 (DEC-048; migration 6 `20261216000000_studio_factor_replacement.sql`, applied by the owner 2026-12-11 with migration 5, 26 `verify.sql` values matched, owner-observed; tests PGlite STUDIO-09, PostgreSQL section E, browser STUDIO-UI). **Session 18, local and uncommitted:** Studio dashboard (DEC-047) with the session 17 security page inside it. **Session 17, local and uncommitted:** authenticators moved from the summary to Studio Settings → Security (`/studio/settings/security`); spare enrolment link only there and only while the window is open. **Session 16 (`278265e`, deployed):** authenticator labels (named at enrolment, renamable by id after full authentication; migration `20261214000000_studio_factor_labels.sql` applied by the owner 2026-12-11, 19 `verify.sql` values matched, owner-observed; code deployed with session 16) and `/studio/mfa` in the login page's centred frame (DEC-045). **Steps 1–2 done (session 15); migration applied live by the owner 2026-12-11 (owner-observed checks); code deployed with session 15.** `/studio` operator console with database-enforced TOTP (aal2), enrolment window, attempt throttle, append-only audit and audit tab; `/admin` is a 404. Nobody holds a grant. See ADMIN "Studio access and MFA". |
| MAINT-01 | **Session 28, local and uncommitted (DEC-057):** Node.js 26 (Active LTS; 26.15.0 released 2026-12-07; Vercel lists 26.x as its default). `package.json` `engines.node` `26.x` (was `>=24 <25`, which overrode Vercel's 26.x setting), `.nvmrc` `26.15.0`; README, ARCHITECTURE and SUPABASE_SETUP updated. No CI workflow exists. Owner step before or with deployment: Vercel → Settings → Build and Deployment → Node.js Version **26.x** (engines also selects it). | Fresh `pnpm install --frozen-lockfile`, unit 82/82, typecheck, clean build, browser 23/23 and `test:postgres` on Node 26.15.0 locally; no dependency `engines` excludes 26.15.0; not deployed |
| MAINT-02 | **Session 28, local and uncommitted (DEC-057):** Google Sans (button only) self-hosted through `next/font/local` from the unmodified Google Fonts Latin weight-500 WOFF2 (byte-identical to the file `next/font/google` fetched; SIL OFL 1.1 kept in `assets/fonts/google-sans/`), so Next.js computes the Arial fallback's size-adjust and ascent/descent overrides from the file. The build warning is gone without suppression; button appearance unchanged. | LOGIN test checks the self-hosted face loads and the fallback has computed overrides; clean build prints no warnings |
| AUTH-01 | Code done: Google-only Supabase login, PKCE callback, POST logout, server-validated sessions, protected customer routes, admin grants checked in SQL. Automated: unit, PGlite SQL and browser tests against a local Auth mock. **Owner-observed in Chrome on production, 2026-12-11 (not automated):** Google sign-in → `/library`; logout → home; `/library` after logout → `/login?next=%2Flibrary`. Admin bootstrap deferred (DEC-036). |
| DATA-01 | Migration with RLS, immutable ledger rows, private bucket. Tested in PGlite. Not applied to a hosted project; no concurrent-connection race test on real Postgres. |
| SHOP-01/02 | `place_order`, `confirm_payment` implemented. Bank instructions, prices and seller details missing. Notification delivery worker missing (NOTIFY-01). |
| SHOP-03 / DL-01 / LIB-01 | Receipt protocol and refund coordination in SQL. Delivery moved to direct signed Storage URLs (DEC-031) with a size-based lease and pre-publish file verification. Mock-tested with a 6 MiB file. Real Storage CORS, the largest paid file (22.3 MB) on target browsers, refund settlement and revocation remain. |
| ADMIN-01 / GRAPH-01 | Production operator console at `/studio` (session 15; `/admin` is a 404): summary, payment confirmation, product status, attempts, read-only audit log. Members, real-data charts and exports remain. Demo charts stay in `/demo/admin`. |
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
| AUTH-02 | P1 | **Steps 1–2 done (session 15); migration applied live by the owner 2026-12-11 (owner-observed):** `/studio` with `/admin` 404; TOTP second factor enforced in SQL (grant + aal2 session + approved factor + app registration within 12 h); owner-set enrolment window (≤24 h, ≤2 factors); app throttle of 5 attempts per 15 min, counted before verifying; append-only audit with grant triggers; `/studio/audit`. Tests: PGlite STUDIO-01…05, browser STUDIO-UI, unit studio paths, and a one-off multi-connection run on local PostgreSQL 17.12 (25 connections, exactly 5 allowed per window; HANDOFF session 15) (DEC-043). **Remaining:** owner grants their existing Google account by User UID and enrols two authenticators, then closes the window (DEC-044); verify on the live project; Vercel WAF rate limits (step 3); account closure (step 4) | Configured and tested on the live project |
| DL-01 | P0 | Full receipt evidence across browsers with the real 4.6–22.3 MB paid files via signed Storage URLs | DOWNLOADS D01–D06 on staging |
| DATA-01 | P0 | Schema/migrations/constraints/outbox | Applied to staging; concurrent confirmation/refund tests on real Postgres |
| SHOP-01 | P0 | Orders and immutable price snapshots | T03 (SQL test passes locally) |
| SHOP-02 | P0 | Manual confirmation and one entitlement/outbox | T04/T05 |
| SHOP-03 | P0 | Refund review, settlement, revocation | T09–T11/T21 |
| LIB-01 | P1 | Library/history/count and repeat retrieval | T06–T08 on staging |
| CAT-01 | P1 | Real catalog in code done (DEC-037): 12 issues and the free workbook with verified facts and covers; sale state from Supabase; ordering refused in the app and SQL until a published price exists. Owner-reported 2026-12-11: 12 draft products registered with NULL prices. Session 7: Korean display titles and interior previews done (DEC-038); retitle draft for the live rows prepared, not applied. Remaining: owner prices, owner run of `monthly_products_retitle.sql` before the first order, owner copy review, an optional move of catalog facts into the database | Draft SQL `supabase/drafts/monthly_products_draft.sql` tested in PGlite; owner prices |
| CAT-02 | P0 | **Session 24, local and uncommitted (DEC-053):** product categories (handwriting, diary, font; Studio → 설정 → 상품 분류), automatic immutable `/products/<code>-<NNNNNN>` URLs with idempotent creation, `/diaries`, generic `/products/[slug]` pages, category filter and editing in Studio, optional diary details, font products not publishable. Ships inside migration 7 (unapplied, edited in place). | Database CATEGORY-01/PRODUCT-01, Postgres G, unit, browser PRODUCT-01/CATALOG-03/UI-05 pass locally; live rollout not done |
| CAT-03 | P1 | **Session 25, local and uncommitted (DEC-054):** file-name suggestions for category, diary dates/duration/colour and issue month/year in single and bulk registration; analysis table, per-mapping and batch confirmation, manual values never overwritten; `p_details jsonb` validated by `private.product_details`; issue month backfilled (no year); Studio format/year/colour filters; `/diaries` filter chips. Ships inside migration 7 (unapplied). | Unit filename/details/filters, database DETAILS-01, Postgres G, browser PRODUCT-01/PRODUCT-02 pass locally; live rollout not done |
| CHECKOUT-01 | P0 | **Session 23, local and uncommitted (DEC-052):** pricing (₩1,500 draft SQL, not run), bank-transfer checkout with per-order payment snapshots, Studio payment accounts, prices, product registration (single and bulk), readiness-driven storefront/footer, purchase-notice draft. Remaining before launch: apply migration 7 (SUPABASE_SETUP §1.5) and deploy; owner enters real accounts in Studio; upload and verify the 12 PDFs; approve and activate purchase and download notices; seller information; refund method; expiry policy; then publish. | Database CHECKOUT-01–03/PRODUCT-01, Postgres F, browser CHECKOUT-01/PRODUCT-01 pass locally; live rollout not done |
| FREE-01 | P1 | Free workbook delivery: lossless distribution copy validated (20,082,209 bytes). Owner-reported 2026-12-11: public `free-workbooks` bucket created, copy uploaded, `COCONENNE_FREE_WORKBOOK_URL` set in Vercel Production. Live result in HANDOFF session 6 | Public URL size/SHA-256 match; `/free-workbook` link downloads on target browsers |
| ADMIN-01 | P1 | Members, audit view, exports | Role/PII and state checks |
| METRIC-01 | P1 | **Sessions 20–21, local and uncommitted:** Umami visitor analytics, off by default (DEC-050), on **Umami Cloud Hobby** (DEC-051): production Studio shows status + private dashboard link only; API mode kept for later. Page allowlist, before-send sanitizer, `free_pdf_click` as clicks; labels per API definitions (no 명, fixed-scale countries with unknown, 잠정 device/page/referrer). Tests `tests/analytics.test.ts`, ANALYTICS-01, STUDIO-UI, STUDIO-REVIEW. **Remaining (owner):** region, privacy wording and legal review, then ANALYTICS “Setup steps”; verify on production | Consent/minimization/dedup fixtures |
| GRAPH-01 | P1 | **Session 19, local:** compact dashboard (DEC-049): current queues incl. 다운로드 미해결 separated from period statistics, server-side paging/sorting, chart read-outs on hover/focus/touch. **Session 18, local:** Studio dashboard on `studio_metrics` (migration 5 applied by the owner 2026-12-11, owner-observed): confirmed payments by day (CH-01 without refunds), products (CH-02), downloads (CH-07), order statuses (CH-09), filters and tables. Still open: refunds/net receipts (needs a refund ledger), CSV, period comparison, CH-03–06 (need visit analytics) | T13–T15 |
| NOTIFY-OPS | P0 | **Session 29 (DEC-058); migration 8 applied in production 2026-12-12 (owner-observed: state `true, 6, 3, true, false, true`, 54 `verify.sql` values matched):** Telegram operator notification for “입금했습니다” (outbox row per notice, awaited claim/send/outcome, `/studio/orders/<id>` with delivery state and controlled retry). Deployed as `ca6b020` (2026-12-12, Vercel success). Owner-observed 2026-12-12: the local `--test-send` helper message arrived (bot and chat confirmed). Remaining: first Vercel-triggered order notification, tested with the owner. Bot and Vercel variables owner-reported done | T19/T22; NOTIFY-01/02 browser, NOTIFY-01 SQL; `test:postgres` A–H pass (PostgreSQL 17.12, 2026-12-12) |
| NOTIFY-01 | P1 | Customer “library ready” via email/Alimtalk adapters, outbox worker, retries | T05/T19 |
| CONSENT-02 | P0 launch | Owner-approved purchase and download texts activated | Active rows with approval notes |
| SELLER-01 | P0 launch | **Session 30 (DEC-059), deployed in `31e6049`; migration 9 applied in production 2026-12-12, owner-observed: state `true, 3, true, false, true, false`, rows `1, 0, 0, 0`, all 59 `verify.sql` values matched:** Studio → 설정 → 판매자·고객지원 with preview and “공개 정보 저장”; migration 9 `20261219000000_seller_settings.sql` (SUPABASE_SETUP §1.7); footer, order-form card and order-page support route. Owner-reported 2026-12-12: real details saved and visible in the production footer. Remaining: nothing in code; the session 31 drafts refer to the displayed details instead of copying them (PURCHASE_NOTICE_DRAFT) | T23; unit SELLER-UNIT-01…05, database SELLER-01 + state checks, browser SELLER-01, `test:postgres` I pass locally |
| NOTICE-01 | P0 launch | **Session 31, released in session 33 (DEC-060):** Studio → 설정 → 구매·다운로드 안내 (drafts, customer preview, separate activation with approval note); migration 10 `20261220000000_consent_studio.sql` (applied in production 2026-12-12, owner-reported; SUPABASE_SETUP §1.8); review drafts in PURCHASE_NOTICE_DRAFT. Remaining: owner decisions and legal review (PURCHASE_NOTICE_DRAFT §6–7), paste and activate approved texts in Studio | T24; NOTICE-UNIT-01…05, database NOTICE-01/02 + state checks, browser NOTICE-01, `test:postgres` J pass locally |
| NOTICE-02 | P0 launch | **Session 34, local and uncommitted (DEC-062):** ready-made Korean purchase/download notices loadable in Studio (no save/activation), unique id suggestions, edit protection, sectioned customer layout shared with the preview. Remaining: owner decisions (usage scope, refund days), review, save and activate in production; commit/deploy on request | T26; TEMPLATE-01…05, NOTICE-UNIT-05, database NOTICE-02, browser NOTICE-02 pass locally |
| PDFID-01 | Deferred | **Deferred by the owner (session 38, DEC-066):** embedded order-level PDF identification for all products. The sessions 35–37 experiment (personalized copies, migration 12 draft, Studio lookup, copy retention, C2PA analysis) was never applied or deployed and has been removed; history in DEC-063–065 and VALIDATION. Customers download the registered file byte for byte. Revisit only with an owner decision (C2PA-signed per-order manifests, see DEC-065) | — (history: VALIDATION sessions 35–37) |
| DIARY-01 | Done locally (session 39, DEC-067), uncommitted | **Implemented:** file-name suggestions for the 55 real names, duration filter, diary wording and homepage section; then owner registration. **Originally recorded in session 38:** Studio file-name suggestions for the real diary names (`coconenne_<6month|Nyear>_<dated_YYYY[_YYYY]|undated>_photo_<colour>.pdf`; category, duration, dated/undated, years, colour) without renaming source files, and diary-specific format wording for 600×800 pt (3:4) digital PDFs instead of the workbook “A4 PDF” text. “2027 AQUA EDITION” is a colour-edition label (owner clarification, session 41); files unchanged | VALIDATION “Diary PDFs (session 38)” |
| DIARY-03 | Done locally (sessions 42–43, DEC-068), uncommitted | CSV import in bulk registration; file selection accumulates across folders (session 43); registration manifest months filled (Jan–Dec for the 25 dated rows, confirmed by each cover's printed record period) | VALIDATION “CSV import (session 42)” |
| BATCH-01 | Released (session 48); migrations 12 and 13 applied in production (owner-reported) | Three-stage bulk registration, durable batches with recovery, stop/retry, error report, batch page with scoped series/prices and selective publication | VALIDATION “Bulk registration batches (session 46)” |
| UI-47 | Released (session 48); migrations applied (owner-reported) | Registration UI finished to the reviewed three-stage design: compact review, concise file preparation with acknowledged partial imports, bounded file browser, count-led progress with reconciled “결과 확인 필요”, batch tabs, drawer readiness/validation, single-product result, phone filters on /diaries; review screenshots and 55/300-item performance measurements | VALIDATION “Studio registration UI (session 47)” |
| LIST-01 | Released (session 48); migrations 12–14 applied (owner-reported); owner still enters the 12 monthly workbooks' languages | Studio → 상품: bulk 공개/준비 중/보관 with exact previews and per-product server re-check; contextual structured filters with 미설정; explicit selection scope; workbook target/explanation languages (owner enters the confirmed values after migration 14, SUPABASE_SETUP §1.12); clean URLs with the `/studio/products/<slug>` edit route; authorization re-verified at four caller levels | VALIDATION “Studio registration UI (session 47)” |
| DIARY-04 | Released (session 48); migration 12 applied (owner-reported); owner still assigns the series and prices in Studio | One diary series: 판 고르기 options on product pages, grouped listings, Studio membership and per-duration prices (approved 5,000–30,000원) | VALIDATION “Diary series (session 45)” |
| DIARY-05 | Done locally (session 49, DEC-073), uncommitted | Diary editions as separate customer products (11 from 55 SKUs, colour-only options, related editions list), 날짜형/만년형 wording, Studio bulk button polish. No migration. Next: owner review, then commit and deploy on request |
| DIARY-06 | Released (session 51, DEC-075) | Diary interior previews (103 real pages, 11 editions, colour-labelled) and separate checkout `/checkout/<slug>` with 구매하기 on the product page; workbook checkout unchanged. Evidence: VALIDATION “Diary interior previews and checkout (session 51)”, browser DIARY-06. Next: owner inspects the live signed-in checkout before a real test order. |
| DIARY-02 | Owner | **Owner-reported done (session 45): 55 registered as drafts, one file verified, notices activated, diary-000001 published at 10,000원.** Remaining: apply migration 12 and deploy, assign the series and apply prices in Studio (다이어리 시리즈·가격), verify each file, publish when ready. Originally: register the 55 diary editions in Studio (bulk, with **CSV 불러오기** and `상품등록_manifest.csv`) with the prepared covers in `~/Documents/다이어리/상품표지` (session 40, manifest included), set prices, verify files, publish when ready (all 55 under the same requirements). Steps in HANDOFF session 39; registration manifest in HANDOFF session 41 | — |
| PAY-02 | P0 launch | **Sessions 32–33, released in session 33 (DEC-061):** 24-hour payment deadline, scheduled cancellation, held notices, no-deposit cancellation, deposits after cancellation, refund-eligibility tests; migration 11 `20261221000000_payment_deadline.sql` and `supabase/schedule/order_expiry_cron.sql` (both applied in production 2026-12-12, owner-reported; scheduler check `true, 1, true, true, 0, 0`; SUPABASE_SETUP §1.9). Remaining: watch Studio's automatic-cancellation panel; first real held/expired order handled by the operator | T25; DEADLINE-UNIT-01…03, database EXPIRY-01…03/LATE-01/REFUND-01 + state checks, browser EXPIRY-01, `test:postgres` K pass locally |
| OPS-01 | P0 launch | Seller data (now entered in Studio, SELLER-01), catalog prices, bank, templates, terms | Protected setup record |
| QA-01 | P0 launch | Full launch matrix and recovery drill | ACCEPTANCE and OPERATIONS complete |

## Autonomous defaults
Missing credentials block only live integration. Keep the demo isolated; do not use it as a production stand-in. Do not invent prices, workbook metadata or cover art.
