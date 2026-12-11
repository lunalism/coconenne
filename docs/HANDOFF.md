# Handoff

Updated 2026-12-11 (Asia/Seoul), sixth session.

## Session 6: owner live setup, commit and production deploy of sessions 4–5
**Owner-reported (not observed by the agent before deploy):** public `free-workbooks` bucket created and the optimized free PDF uploaded; all 12 monthly products registered as drafts with NULL prices (`supabase/drafts/monthly_products_draft.sql`); `COCONENNE_FREE_WORKBOOK_URL` added to Vercel Production. No product was published, no price set and no admin granted by the agent.

**Pre-commit checks (agent):** reviewed all pending changes. No PDF, archive or env file is staged; `public/` holds only the 13 cover JPEGs with no readable metadata; `.env.example` holds names only. The secret scan found no keys, tokens, project URLs or personal emails. `pnpm install --frozen-lockfile` up to date; `pnpm test` 25/25; `pnpm typecheck` passed; `pnpm build` (clean) passed; `pnpm test:browser` 7/7 (local mocks). Node 24.22.3, pnpm 11.25.0.

**Post-deploy live checks:** see the next subsection (filled in after the deployment).

---

## Session 5: real catalog, real covers, free workbook (uncommitted, on top of session 4)
Starting state: `main` = `origin/main` = `7cdf2fb` with session 4's footer work uncommitted and preserved. Nothing was committed, pushed, deployed or uploaded, and no product was published. The live database and admin access were not touched.

**Carried forward (still true):** `7cdf2fb` deployed successfully to production (GitHub status from Vercel: `success`; read-only checks in session 4). The owner observed in Chrome on production, as manual checks rather than automated coverage: Google sign-in → `/library`; logout → home; `/library` after logout → `/login?next=%2Flibrary`.

**Catalog scope corrected (DEC-037).**
- Paid: 12 monthly issues “365日の美文字習慣 — N월호”, slugs `bimoji-monthly-01`…`12`.
- Free: `Bimoji_Vol01_83p_Full_Reaudit` “大人の美文字練習帳” is a handwriting-correction workbook for `/samples` and the homepage free panel. It is not a paid basic volume.
- The fictional seasonal catalog (봄/여름/가을, invented prices) moved to `lib/demo/catalog.ts` and `/demo/books`. Demo ordering left the public book pages.

**Sources and verification.** The 13 loose PDFs in `~/Documents/일본손글씨/` were re-hashed and match `Bimoji_Manifest.json` in the re-audit archive, so only those were used.
- Page counts come from the PDFs.
- Theme, days and practice pages come from each issue's page-2 study guide.
- Word, expression and sentence counts come from the re-audit report. The content JSON confirms them for April–December; January–March have no JSON.
- “오늘의 문법” is listed for the February–December issues, per the report.
- A unit test pins these values.

| Issue | Pages | Theme (as printed) | | Issue | Pages | Theme |
|---|---|---|---|---|---|---|
| 1월 | 95 | 새해와 일상 인사 | | 7월 | 95 | 여름 하늘과 다나바타 |
| 2월 | 86 | 늦겨울과 따뜻한 마음 | | 8월 | 95 | 夏祭りと花火 |
| 3월 | 95 | 봄의 시작과 따뜻한 마음 | | 9월 | 92 | 秋の訪れ |
| 4월 | 92 | 벚꽃과 새로운 일상, 함께하는 마음 | | 10월 | 95 | 紅葉の季節 |
| 5월 | 95 | 신록과 여행, 함께하는 휴일 | | 11월 | 92 | 深まる秋 |
| 6월 | 92 | 장마와 수국, 건강과 함께하는 일상 | | 12월 | 95 | 冬の灯りとクリスマス |

**Covers.**
- Page 1 of each of the 13 PDFs was rendered with Apple PDFKit at 900×1273, the exact A4 ratio of the crop box (= media box, no rotation). There is no cropping or redesign.
- They are saved as JPEG q80 in `public/covers/` (13 files, about 6.8 MB total), the only workbook-derived files in the repo. A test fails if any PDF appears under `public/`.
- All 13 were inspected visually. Each shows its correct month badge (Vol01: `SERIES / 01` title page) with no missing elements.
- CoreGraphics logged a recoverable cross-reference warning for 4–6월; the renders are complete.
- Served through `next/image`, limited to `/covers/**` with quality 75 and AVIF/WebP. Browser tests check that every cover decodes and keeps the 1273/900 ratio.

**Sale state.**
- `lib/commerce/sale.ts` reads published products with a price from Supabase. This is the only price source; the code contains no price.
- Nothing is published, so every issue and the homepage show “판매 준비 중”. A failed query shows “판매 정보를 확인할 수 없어” and offers no ordering.
- The order form renders only with a published price *and* an active purchase notice.
- The `placeOrder` server action refuses unknown slugs, the free workbook and any issue without a published price before calling `place_order`. SQL also refuses: drafts and NULL prices return `CN_PRODUCT_UNAVAILABLE`, and publishing without a price returns `CN_PRODUCT_INCOMPLETE`.
- Draft SQL (not applied, not a migration):
  - `supabase/drafts/monthly_products_draft.sql` registers 12 unpriced drafts.
  - `supabase/drafts/free_workbook_bucket.sql` creates a public PDF-only bucket with a 25 MiB limit.
  - Both are idempotent, run in the PGlite tests, and must match `lib/catalog.ts`.

**Free workbook delivery.**
- `/samples` shows the real cover and the verified facts: A4, 83 pages, 20.1 MB, a 30-day course at 2–3 pages a day, and the 13 topics from page 2.
- With `COCONENNE_FREE_WORKBOOK_URL` set (https, no credentials), it renders a direct link to storage, so the PDF never passes through Vercel. It is unset now, so the page shows “배포 준비 중” and no link.
- `/api/sample` (the synthetic sample PDF) was removed.

**Optimized distribution copy (owner-authorized; original unchanged, SHA-256 `0a199f61…07f4` re-checked after the work).**
- **Output:** `~/Documents/일본손글씨/배포용/Bimoji_Vol01_83p_Free_Optimized.pdf`, outside the repository.
- **Size:** 57,033,615 → **20,082,209 bytes** (SHA-256 `418e2caf7a9a786eb887dd3dd80633072ada214f1ad46a5937d62a7af6103e3e`).
- **What used the space:** WeasyPrint output with about 88,000 objects (about 55,000 small dictionaries uncompressed, with a classic xref table), 42 embedded font programs (30.7 MB), and one cover image (3.7 MB, Flate). Two *full* Noto Sans CJK KR Regular fonts (13.6 MB each) were embedded for 60 and 12 glyphs on pages 2 and 31, the corrected pages.
- **Step 1, lossless repack** with pikepdf 9.11 / qpdf 12.2: object streams, Flate recompression, 262 unreferenced page resources removed (including an unused full NanumGothic). Result: 47,075,386 bytes, still over the target.
- **Step 2, subsetting only those two fonts** with fontTools 4.60.2: Adobe-Identity CID-keyed CFF, `retain_gids`, hinting kept. The 72 glyph outlines used were verified identical to the originals. The fonts gained subset tags (`CNSUBA+`/`CNSUBB+`). Result: 20,082,209 bytes.
- **Unchanged:** the cover image and all other images, content streams and form XObjects. No rasterization, splitting or page changes.
- **Validation:**
  - qpdf syntax check passes.
  - 83 pages; page boxes, all page content streams, form XObjects and the image (raw bytes) identical to the original. The only changed objects are the two fonts.
  - MuPDF 1.26.5 at 120 dpi: all 83 pages pixel-identical, text extraction identical, no warnings.
  - CoreGraphics at 100 dpi: all 83 pages pixel-identical.
  - At 400 dpi, full-page identical for the cover (p1), both subset-font pages (p2, p31), the smallest text (6.3 pt romaji, p23), the thinnest guides (0.35 pt, p46), the palest guides (RGB ≈ 0.96, p72) and the palest tracing text (p77). Side-by-sides were inspected visually.
  - Vol01's text layer has no small furigana: its smallest kana is 15 pt.
- **Not done:** the copy was not uploaded.

**Footer.**
- The availability line is derived from the same sources. Now: “월간 교재 12권 판매 준비 중 (가격 미정) · 무료 교정 워크북 배포 준비 중”. It changes automatically when prices are published or the free URL is set.
- The F home band labels the remaining synthetic content (journal list, FUMIUNE specimen).
- Session-aware 로그인 / 내 서재 / 로그아웃 links are unchanged.

| Check (macOS arm64, Node 24.22.3, pnpm 11.25.0, Chrome) | Result |
|---|---|
| `pnpm test` | 25/25 passed (new: catalog facts vs report, covers-only public assets with a planted-PDF probe confirmed failing, Seoul month rollover, free-URL policy, both draft SQL files in PGlite) |
| `pnpm typecheck` | Passed |
| `pnpm build` (clean `.next`) | Passed; all routes dynamic |
| `pnpm test:browser` | 7/7 passed (local mocks). New CAT-01: Supabase-driven sale state (TEST ONLY 1 KRW row), direct free-workbook link to mock storage, footer text. T01 now covers home/books/issue/free pages at 1440 and 360 px, cover decoding and ratio, “판매 준비 중”, no order button, `/books/spring` and `/api/sample` 404, demo books under `/demo` |

Screenshots (home, books, issue, free workbook at 1440 and 360 px) were inspected; the F layout and footer are preserved. They are regenerated under `test-results/` by `pnpm test:browser`.

Not verified: any of this on production (not deployed); real Supabase anonymous reads of `products` in this shape; Vercel image optimization quota; the free download from real storage.

### Remaining blockers (owner)
1. Monthly prices, then paid file upload, verification and publishing (SUPABASE_SETUP §7). Activate approved purchase and download notices (§6).
2. Approve free distribution: run the bucket draft, upload the 20,082,209-byte copy, set `COCONENNE_FREE_WORKBOOK_URL` (§7.1).
3. Review the copy (descriptions, footer, homepage headings) and the cover JPEG quality, then ask for commit/push.
4. Admin bootstrap is still deferred (DEC-036).

---

## Session 4: production observations, footer, real asset inventory (uncommitted)
Starting state: `main` = `origin/main` = `7cdf2fb`, clean. Nothing was committed, pushed or deployed in this session. Admin access was not changed.

**Deployment of `7cdf2fb` (observed by the agent after session 3's push):** the GitHub commit status from Vercel went from pending to `success`, “Deployment has completed”. Read-only requests then returned: `https://coconenne.net/` 200; `/login` 200 with the “Google로 계속하기” button; `https://www.coconenne.net/` 307 → `https://coconenne.net/`; `/demo/login` 404; `/admin` 307 → `/login?next=%2Fadmin`.

**Owner-observed in Chrome on production (manual checks, not automated coverage):** Google sign-in → `/library`; logout → home; opening `/library` after logout → `/login?next=%2Flibrary`.

**Footer (F design preserved; screenshots at 1440 and 360 px inspected):**
- The blanket “로컬 프로토타입 · … 모두 합성 예시” and “로컬 데모 · …” lines were replaced. Inner pages now say “판매 준비 중 · 교재 표지, 쪽수와 가격은 확정 전 예시입니다. 주문과 결제는 아직 받지 않습니다.”; the F home says “판매 준비 중 · 주문과 결제는 아직 받지 않습니다.”. The bottom band (renamed `.demoFooter` → `.placeholderFooter`) says “교재 표지와 가격은 확정 전 예시입니다. 실제 교재 정보는 판매를 시작할 때 반영합니다.”. Per-item labels remain (가상 표지, 예시 가격, 콘텐츠 구성 예시, 배치 예시, 합성 샘플 PDF). **These sentences are static: revise them when the first product is published with a price and active purchase consent.**
- New `components/footer-auth.tsx`: signed out → “로그인”; signed in (same `getSession()` check as protected pages) → “내 서재” and a POST “로그아웃”. An Auth error falls back to “로그인”. Visitors without `sb-*` cookies make no Auth request. As a result, every route now renders dynamically (`/samples`, `/fonts/fumiune` and `/_not-found` were static before).
- The demo sign-in link was removed from the footer. Demo wording was removed from non-demo pages: `/books` intro, the empty-catalog text and `/samples` intro. Remaining demo strings outside `app/demo/` are shown only when `COCONENNE_DEMO=1` on loopback: the book page demo-order branch, the `/login` demo hint, and `components/analytics.tsx`, which only `/demo/admin` uses.
- Tests: the production-without-Supabase run checks the footer on `/` and `/books` (has “판매 준비 중” and “로그인”; no “프로토타입”, “데모” or “합성”) and that `/` has no “데모”. The mock OAuth run checks footer links while signed in, after the library logout, and through a footer logout from the F home.

| Check (macOS arm64, official Node 24.22.3 SHA-256 verified, pnpm 11.25.0) | Result |
|---|---|
| `pnpm test` | 19/19 passed |
| `pnpm typecheck` | Passed |
| `pnpm build` (clean `.next`) | Passed; all routes dynamic (ƒ) |
| `pnpm test:browser` | 6/6 passed (local mocks) |

Not verified: the new footer on production (not deployed); live session-aware footer against hosted Supabase.

**Real workbook assets (read-only inspection of `~/Documents/일본손글씨/` and an older drafts folder elsewhere in the owner's Documents; nothing copied into the repo, uploaded or published).** We read sizes, Spotlight metadata, SHA-256, the archive listing, its manifest and its audit report. We rendered page 1 of four PDFs only to a session scratch directory to look at the covers.
- Series “365日の美文字習慣” (`JAPANESE HANDWRITING SERIES / 02`), 12 monthly issues `1월.pdf`–`12월.pdf`, A4 (595×842 pt). Pages and bytes: 1월 95 p / 15,833,213; 2월 86 / 14,834,173; 3월 95 / 22,296,508; 4월 92 / 16,111,885; 5월 95 / 11,978,873; 6월 92 / 9,367,005; 7월 95 / 4,574,595; 8월 95 / 13,281,454; 9월 92 / 17,767,326; 10월 95 / 13,261,833; 11월 92 / 5,785,695; 12월 95 / 6,401,303.
- Basic volume “大人の美文字練習帳” (`SERIES / 01`), `Bimoji_Vol01_83p_Full_Reaudit.pdf`, 83 p, 57,033,615 bytes. It is over the Supabase Free 50 MB file limit.
- `Bimoji_All_13_Books_Full_Reaudit_Final.zip` (177,982,947 bytes, 2026-12-06) holds the same 13 PDFs under `Bimoji_Vol02_<Month>_<pages>p_Full_Reaudit.pdf` names. Its `Bimoji_Manifest.json` SHA-256 values **match all 13 loose PDFs**. The zip also holds an audit report, which says all 1,202 pages were re-checked and 9 corrections made; monthly content is 1,825 words, 1,095 expressions and 365 sentences. Per-month content JSON (30–31 entries of `theme`/`words`/`expr`/`sentence`) exists for April–December only, with no JSON for January–March or Vol01. There is also a page checklist and evidence files.
- **Covers:** no standalone cover image files were found. Each cover exists only as PDF page 1: an illustrated scene with the series title, month badge and tagline (for example 1월 shows a snowy shrine with Mt. Fuji; Vol01 shows a desk, notebook and coffee). The covers carry no coconenne branding. Web covers would need owner-approved image exports.
- PDF metadata titles are mostly empty (only 4월, 10월 and Vol01 have titles), so do not rely on them for catalog data.
- Older drafts in that folder (`NewCover/` January–June, `September_Cover_Revised`): April, May, June and September hash-identical to the re-audited files; January, February and March differ. Treat them as superseded and use the re-audited set.
- Gap against the placeholders: the site shows three seasonal books (봄/여름/가을; 24–28 pages; 8,000–9,000 KRW examples), while the real catalog is 12 monthly issues plus one basic volume. Product structure (monthly, seasonal bundles or a series), Korean titles and descriptions, prices and the cover images are owner decisions. No prices were inferred.

### Next owner steps
1. Decide the catalog structure and supply Korean titles/descriptions and prices; approve cover exports (page-1 renders or originals).
2. Choose a hosting path for the 57 MB Vol01 (Supabase Pro or a smaller file).
3. Review the footer copy, then ask for commit/push when ready.
4. Still pending from session 3: admin bootstrap when the intended account exists; consent texts; §9 live checklist.

---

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
