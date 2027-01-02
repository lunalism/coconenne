# Handoff
**Preview since 2027-01-02:** `release/storefront-2027-01` = `271fa18`, the same files as local `27a289c` on `feature/vercel-return`. The owner inspects it. `main`, the live site and both databases are unchanged. Another push needs a new approval.

## 2027-01-01 · The new Studio, first part (DEC-179 to DEC-181) — on the release branch for a Preview, not released

- **Frame:** `components/studio-frame.tsx`, menu in `lib/admin/studio-menu.ts`. Only while products are sold elsewhere; `/demo/studio` and the own shop keep the earlier frame. A page that is not built has no menu entry.
- **Books that fill their draft (DEC-192):** `lib/goods/book.ts` reads names, covers and headings, `lib/goods/fill.ts` decides what may fill what, `components/studio-register.tsx` shows it. `scripts/product-info.mjs <PDF or folder> --out <new folder>` writes `product.json` beside finished books. Keep real books and what it makes outside this repository.
- **All products:** `/studio/catalog` reads the three places that keep products (`lib/admin/catalog-server.ts`) and opens the editor of each. It stores nothing.
- **Back to the list:** `components/studio-return.tsx`. The address keeps the filters, the history entry keeps the place; the links of Studio say that they lead back, the menu opens the list anew (REG-S-16 to 18). Mended locally after the Preview of `22ea881`, not pushed.
- **Public and seen:** `unseenBy` in `lib/goods/board.ts` says why an entry that is public by itself is not seen; `hideProduct` takes a product and its editions back, the product first (VIS-01 to 04).
- **Sales links:** `/studio/links` lists every product with the pages it is really sold on (`components/studio-links.tsx`, pure rules in `lib/admin/links.ts`). Whether something is on sale is read from `saleEverywhere()` in `lib/commerce/sale.ts`, the steps of the customer pages for all three languages; nothing is stored. Both lists share `useListState` in `components/studio-return.tsx` (DEC-182).
- **Figures and states (DEC-195):** what each figure counts and every combination of states are in `docs/ADMIN.md`. `linkTotals`, `storeTally`, `statesOf` and `storageOf` are the only places that count them. Made after the Preview of `271fa18`, local only, not pushed.
- **Media:** `/studio/media` (`components/studio-media.tsx`, rules in `lib/admin/media.ts`). What is public is asked from `content_public` and `media_public`, the functions of visitors (`lib/admin/media-server.ts`); `studio_media` alone calls a picture of a hidden product public. The real room is read from the storage's lists when the operator asks (`measureStorage`), never by opening files (DEC-183).
- **Visits:** `lib/analytics/policy.ts` decides where and what, `components/visitor-tracker.tsx` sends, `components/studio-visit-device.tsx` takes the operator's browser out, in Studio or at `/visit-settings` without a sign-in (docs/ANALYTICS.md, DEC-185, DEC-187). Collection is off.
- **Seller details:** required fields in `launchKeys` (`lib/commerce/seller.ts`); contradictions in `lib/admin/seller-notices.ts`, read by `seller-notices-server.ts` for 판매자·고객지원 and 판매 준비 (DEC-188).
- **Policies:** the list, the comparison and the release say how far each text is (`lib/admin/policies.ts`, `policy-release.ts`, `policy-compare.ts`, `policy-words.ts`, read by `policy-desk-server.ts`; DEC-190). No migration. Publishing one by one: Korean first, then the translation with that version chosen.
- **Log and security:** `lib/admin/audit.ts` names, groups, judges and masks the entries; `AuditView` in `components/studio-views.tsx` shows them, with what is not recorded (DEC-193). 보안 shows this sign-in and, through `components/studio-session.tsx`, the unsaved texts of this browser.
- **Japanese disclosure:** `lib/policies/japan-check.ts` holds the text against the list and the seller details; `components/studio-legal.tsx` shows gaps, preview, comparison and history (DEC-194). Questions for an expert stay marked as such.
- **Telephone lookups:** products of Studio through `lib/mcp/goods.ts`, fields by switch in `lib/mcp/tools.ts` (DEC-189, docs/MCP.md). After a release, reload the list of tools at the telephone service and try one call.
- **Video of a product:** optional fields `video_media` and `video_poster_media` of the kinds `product` and `item`; `components/own-video.tsx` is the one player, also of projects. `lib/content/video-open.ts` closes the file of a product whose row is not published (DEC-184).
- **Search:** `/studio/settings/search` tells candidates, what the sitemap serves, and why each product is in or out (`lib/admin/search-reasons.ts`), and checks the pages on request (DEC-186, docs/SEO.md). Search stays closed.
- **Registration:** `/studio/register` is the one way in. Rules in `lib/goods/register.ts` (pure), folders in `lib/goods/folder.ts`. It saves drafts only and goes on to `/studio/goods`, whose exact publication is unchanged. The earlier screens stay at `/studio/goods/import` and `/studio/products/new`.
- **Dashboard and calculator:** `components/studio-dashboard.tsx`, `/studio/pricing`. A figure that is not collected says so.
- **No migration.** BOOTH address and price and the day of the address check are records for the operator (`inner` fields, DEC-181). They are stored in `checked`, which `public.content_public` never sends. The code before ignores them, but its editor does not know them: see the way back in [VALIDATION](VALIDATION.md).
- **Dashboard:** each figure once. What the earlier cards told is in the figures or under “확인할 일”; purchases and the last changes stay below (`StudioRecord`).
- **Tests:** `tests/studio-register.test.ts`, `tests/stack/studio-register.stack.mjs`.
- **Sale switches, both stops, 판매 준비 (DEC-191, local, 2027-01-02):** what is free in Studio follows the free links' switch everywhere; two buttons prepare a stop and nothing is saved unread; no failed reading opens a stopped sale on the real site; 판매 준비 starts with what can be bought now and shows the real state of Japanese. No database change. Going back: revert the commit; saved settings stay valid.

## 2027-01-01 · Studio's three worst defects and the slow goods functions (DEC-175, DEC-176) — local commits, not pushed or released

- **Publication:** `lib/goods/board.ts` works out the list for the screen and again for the server. `CN_GOODS_CHANGED` means nothing was published.
- **Registration:** `lib/goods/import-state.ts` (new PDFs), `runOutcome` in `lib/admin/batch.ts` (the older bulk page).
- **Pictures of goods taken back:** `lib/goods/share.ts`, `components/studio-share.tsx`.
- **Migration 39** (functions only) is on the test database since 2027-01-01, with a rollback; production needs its own approval; code and database work in either order.
- **Tests:** `tests/stack/studio-safety.stack.mjs` cuts connections at each step.
## 2027-01-01 · Product pictures apart from the build (F-1, DEC-174) — local commit, not pushed or released

- **Builds ask for no picture** on Vercel and Netlify; `lib/shop/approved.ts` decides what is shown where, `components/picture-guard.tsx` what happens in an outage: [IMAGES](IMAGES.md). No migration, no new setting.
- **Order that must hold:** production's bucket is empty. Send the approved pictures (the owner's third stop) before a production deploy of this code, or every product page shows originals and cards.
- **Local files moved:** `pictures/` (Git-ignored) has the made sizes and the pages that are not in the repository. `public/` holds only what Git has.
- **Next:** the owner's approval to push to the release branch, which builds a preview.
## 2026-12-31 · Return to Vercel Pro, prepared (P4.13, DEC-172) — migrations 36 to 38 applied to production, code not released

The owner moved the Vercel project to a Pro trial team (ends 2027-01-14) and chose Vercel for the public site. Owner's four stops: before migrations 36–38, before merge and production deploy, before product pictures become public, before DNS.
- **Migrations 36–38 are applied in production** (2026-12-31 18:38 KST, one transaction, run by the owner); never run them again. Read back over a new connection: 64 tables and 401 rights and RLS entries unchanged, search settings empty, no new products, `shop-pictures` empty. The live site still runs the earlier code.
- **Backup** after the move: restored in isolation, all 64 tables and 290 files the same as production. Migrations 36–38 forward, back and forward again on that copy; the live code and this code both work ([VALIDATION](VALIDATION.md)).
- **The published privacy policy promises notice 7 days before a change takes effect** (30 if it matters to rights). It names the present host, and says product photos come from this site's own address, which direct pictures make untrue. New versions of six documents (privacy, app privacy; three languages) are published right after the migrations, not before (a saved text makes the backup differ and the tool stops); DNS and direct pictures on or after their effective date.
- **Preview:** branch `release/storefront-2027-01`, behind the Vercel login. It uses the test database `coconenne-staging`, with values in the Preview scope of this one branch; the production values are production only. The test database has migrations 36–38, the pictures that are already public and the free workbooks.
- **Pictures that were never public** (1,503 files) are held back by `lib/shop/approved.ts`: 462 everywhere, 1,041 everywhere but the test site (DEC-173). Production needs its own approval.
- **Merge does not deploy:** `vercel.json` keeps `main` from building by itself. The production deploy is started by hand, once.
## 2026-12-31 · Ready for either host (P4.13, DEC-169 to DEC-171) — local, not pushed or released

Branch `feature/vercel-return` = P4.12 `136967b` + the host rules. Nothing outside this computer changed; no new migration.
- **Before the next deploy anywhere:** the real site needs `COCONENNE_SERVICE=production` on Vercel too (Netlify has it). A Vercel project that still has the old settings builds a site without a database.
- **Netlify has no link to GitHub,** so a push or merge costs no credits. Vercel builds every pushed branch except, from this commit on, `main`.
- **Public site on Vercel:** only with Pro or Vercel's answer (DEC-171). Also needed then: policy versions that name the host.
- **For the push:** a branch with one new commit, the same files as this branch, without the earlier local commits (DEC-168).
- **Waiting for the owner:** a backup made after the move, so that 36 to 38 can be tried on a copy of the real data; the settings of the Vercel project.
## 2026-12-31 · P4.12 closed locally (DEC-166 to DEC-168) — not pushed or released

The owner chose the storage with this site as the way out (B). No push today; the owner decides on 2027-01-01 or later. Migrations and the order of release are as in the entry below; [RELEASE_36_38](RELEASE_36_38.md) says what each does and how to go back.
- **All 55 diary covers** have their small sizes. The 33 were not made because only 22 storage addresses were known, not for want of files.
- **Pictures that do not come:** no answer at all, and neither place having one, are handled too ([IMAGES](IMAGES.md)). Goods taken back stay away on both ways.
- **Diary colours:** going back to one seen in the last five minutes takes about 25 ms and asks nobody (was about 160). A new one still needs the server.
- **Migration 36** has a rollback file now; 38, 37, 36 and forward again is tested (GOODS-DB-08).
- **A push publishes the history too.** Vercel has built every branch pushed so far.
- **Waiting for the owner:** 14 PDFs to compare, prices of new books, the free sample, Vercel's setting, credits used per day, real phones, native readers.
## 2026-12-31 · Before the move to production (P4.12-FINAL, DEC-161 to DEC-165) — built and tested locally, not pushed or released

Same branch, `feature/global-storefront-redesign`; adds migration 38. This entry replaces the release order and the LCP note of the entry below.
- **Pictures** go straight from the public bucket `shop-pictures` to the visitor, with this site's own copy as the way out: [IMAGES](IMAGES.md).
- **Studio:** three sets per series; pictures of published goods are copied to the public bucket and removed when taken back.
- **Fixed:** boxes ticked before the page was ready kept the account-closure button locked; the large picture moved the page when it arrived.
- **Review:** the same folder, `index.html` (20 sections and the ten answers), earlier results in `p412-review.html`. Rebuild with `tools/build-final.py`, then `tools/build-last.py`.
- **Release order, each with the owner's approval:** push → 7-day result on 2027-01-06 → the owner turns off Vercel's build of `main` → merge → backup and a tried restore → migrations 36, 37, 38 (back: 38, 37, 36) → `shop-pictures.mjs check --release`, upload, verify → one Netlify deploy → look at the real paths and credits → search, new products.
- **Still open:** SHA-256 of 14 PDFs against Gumroad, credits used per day, Vercel's setting, real phones, native readers.
## 2026-12-31 · Product pages and Studio registration (P4.12, DEC-156 to DEC-160) — built and tested locally, not pushed or released

Branch `feature/global-storefront-redesign` = P4.11 `7b97731` + migration 37. Local commits only.
- **Review:** the owner's local review folder, `index.html`, with `manual.html` (owner's manual), `gumroad.html` (what to prepare at the seller) and `originals.html`. Rebuild: `tools/results.py`, then `tools/build-final.py`. The folder holds pictures of paid pages: never into Git, never published.
- **Pages:** `components/shop-*.tsx`, `lib/shop/`, `app/shop.module.css`. They serve the outside-sale mode only; the own shop's pages are unchanged. The home page is pixel-identical at nine widths in three languages.
- **Studio → 상품 등록** (`lib/goods/`, migration 37): series, products and PDF languages without code or a deploy. PDFs are read in the browser with `public/vendor/pdfjs-*` and never uploaded.
- **Release order, each with the owner's approval:** push the branch (Vercel builds a preview only) → the owner turns off Vercel's production build of `main` → merge → backup → migrations 36 and 37 → one Netlify deploy with the Git-ignored preview folders → search, new products.
- **`COCONENNE_PENDING_PREVIEWS=1`** shows the pages of the Japanese-explained workbooks. Leave it unset for a release until the owner confirms the files. On 2026-12-31 the sizes shown by Gumroad equalled the owner's 13 files, and the 40-page conjugation table, to the byte.
- **Not checked:** real phones, native readers, Netlify, the free space in Supabase. The Korean workbook page has an LCP of 2.8 s in the mobile test (goal 2.5).
## 2026-12-31 · Search in three languages (P4.11, DEC-152 to DEC-155) — not released

Branch `feature/global-search` = the live code + migration 36. Local commits only; nothing in production changed and search is still closed.
- **Migration 36** (`private.search_settings`, `private.search_engines`) only adds. Order for release: the owner's backup, migration 36, one deploy. The new code without it stays closed.
- **Studio → 설정 → 검색·AI 노출:** search, AI search, AI training, Google-Extended, the questions page, verification codes, history, notes about search services. See SEO.
- **`/faq`** in three languages is written and closed. A Japanese reader has not checked it yet.
- **Fixed:** “판매 링크 0 / 55” now counts what visitors can buy; the 36 workbooks can be found; the diary colours no longer compete with each other.
- **`.claude/skills/`:** search rules, AI crawlers, report and credits. For another site copy them and rewrite `coconenne-seo/project.json`.
- **Next, each with the owner's approval:** backup, migration, deploy, opening search, registering at the search services.
## 2026-12-31 · The move is done: coconenne.net is served by Netlify (P4.10-B)

The owner confirmed the sign-in, MFA, an iPhone and general use. Everything marked “not released” below, up to and including DEC-151, is live, except migrations 33 and 34 and the telephone assistant.
- **Live code:** `a014184` (built under the local number `e9d8785`: same files, another author address) on `feature/mellow-support-policy-integration`, published by hand with the Netlify CLI. Netlify is not connected to Git.
- **`main` is behind on purpose.** A push to `main` still starts a Vercel production build, and the old deployment there is the way back. Turn that off first, then merge.
- **Same database as the old site.** The seventeen migrations are applied; never run them again.
- **Free plan:** 300 credits a month, 15 for each production deploy. At zero every site of the team stops. Run regressions locally.
- **Studio dashboard, “판매 링크 0 / 55”:** counts links saved for single products only. All 55 sell through the product-page listings. Reword it with the next deploy; do not save 55 links to change the number.
- **Search indexing is still off.** Before it is turned on: the 36 monthly workbooks on sale are left out of search by the present rules, and the 55 diary pages differ by colour only.
## 2026-12-30 · Support, privacy and terms pages of apps (DEC-146 to DEC-148) — not released

Branch `feature/mellow-support-policy-integration` = `feature/coco-studio-mcp-integration` + migration 35. Not merged, nothing in production changed. The Mellow repository and its GitHub Pages were only read.
- **Pages:** `/apps/mellow/{support,privacy,terms}` in three languages. Nothing of an app is public before its nine texts are in force and it is shown in Studio; until then the product page keeps its earlier links.
- **Migration 35** adds its own tables and functions and redefines `content_schedule`. It needs 22 and 24, not 33 or 34. Order for production: 18, 22, 16, 19, 20, 21, 23 to 32, then 35 (seventeen); 33 and 34 only with the telephone assistant.
- **Studio → 앱:** facts, nine documents, publishing three languages together, history. See ADMIN.
- **At the move:** “Mellow 초안 가져오기”, read, publish together, show. Do this only when coconenne.net is served by the new host: the privacy text names it.
- **Telephone assistant:** on hold by the owner's decision; no key, no connection, no published number.
- **Next:** the owner's reading of the changed privacy clauses and of the licence shown in App Store Connect.
## 2026-12-30 · Lookup-only test host and keys with a last day (DEC-145) — not released

Same branch `feature/coco-studio-mcp-integration`. Not merged, nothing in production or at the telephone service changed.
- **Migration 34** adds a last day to lookup keys. It goes with 33 or not at all. Order for production: 18, 22, 16, 19, 20, 21, 23 to 32 (sixteen), then optionally 33 and 34.
- **`services/coco-lookup/`:** the same lookup as one Netlify edge function on its own project, test database only. It refuses the real database. Build with `bundle.mjs`, deploy the folder it writes; a draft costs no credits, `--prod` costs 15.
- **Do not send bursts to a Netlify host:** 280 requests in two seconds got this network refused by all of the project's test addresses for a while.
- **Next:** the owner approves connecting the assistant to the test address, then real calls.
## 2026-12-30 · Lookups for the telephone assistant (DEC-143, DEC-144) — not released

Branch `feature/coco-studio-mcp-integration` = `feature/final-production-readiness` + a read-only MCP server + migration 33. Not merged, nothing in production or at the telephone service changed.
- **Migration 33** only adds. Order for production: 18, 22, 16, 19, 20, 21, 23 to 33 (seventeen), or without it the sixteen of DEC-142: the site works either way.
- **Studio → 설정 → AI 고객상담:** switches, keys, price comparison with the store, preview of an answer. See docs/MCP.md.
- **Not connected yet:** the telephone service cannot reach the private test site. No real call has used it.
- **Next:** the owner's choice of a test address, then the connection and real calls, each with its own approval.
## 2026-12-30 · Main number and telephone assistant (DEC-142) — not released

Same branch `feature/final-production-readiness`. Not merged, nothing in production changed.
- **Migration 32** adds `private.ai_support` and refuses mobile numbers as public phones. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32 (sixteen).
- **Studio → 판매자·고객지원:** main number and email as before; “AI 상담” below them with its own switch.
- **At the move:** enter the main number and email, keep the assistant switched off.
## 2026-12-28 · Everything opens at the move; sale controls (DEC-139 to DEC-141) — not released

Same branch `feature/final-production-readiness`. Not merged, nothing in production changed.
- **Migration 31** adds `private.sale_controls` and replaces three sale functions. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30, 31.
- **Studio → 판매 링크:** pause and resume selling, history. Default: everything on.
- **At the move:** publish the twelve policies and the Japanese disclosure together, before DNS changes. No buy button is held back.
- **Next:** the move, with its own approval.
## 2026-12-28 · Roles, typefaces and the Japanese disclosure (DEC-134 to DEC-137) — not released

Same branch `feature/final-production-readiness`. Not merged, nothing in production changed.
- **Migration 30** only adds, and extends the seller functions with three Japanese fields and the filing state. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29, 30.
- **Studio:** 설정 → 일본 법정표시 (`/ja/legal`), Japanese seller fields, filing state, reasons why policies cannot be published yet.
- **Typefaces** are in `public/webfonts/`; add no `preconnect` or stylesheet of another company.
- **Next:** the owner's legal decisions, then the move with its own approval.
## 2026-12-28 · Final preparation for the move (DEC-128 to DEC-131) — not released

Branch `feature/final-production-readiness` = `feature/production-readiness` + migrations 28 and 29 + new policy texts. Not merged, nothing in production changed.
- **Migrations 28 and 29** only add tables and functions, and replace `studio_mfa_register` and `studio_access`. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25, 26, 27, 28, 29.
- **Studio:** a spare authenticator (설정 → 보안) and the twelve policies at once (정책 관리). See ADMIN.
- **Policy texts** name only the companies used after the move, so publish them with the move and not before.
- **Prepared, not shown:** `/ja/legal` and the link to the commission's business page.
- **Next:** the owner's backup of production, the open legal questions, then the move with its own approval.
## 2026-12-28 · Ready to rehearse the move (DEC-125 to DEC-127) — not released

Branch `feature/production-readiness` = `feature/japanese-gumroad-integration` + English diary previews + migration 27. Not merged, nothing in production changed.
- **English previews:** `node scripts/diary-previews.mjs --edition en --source <folder>` writes `public/previews/diary-en/` (ignored by Git). Copy that folder into the checkout that is deployed; without it the pages show the Korean edition only.
- **Migration 27** only replaces the publish function of migration 22 with one more word in its check. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25, 26, 27.
- **Fixed on the way:** the labels of the buy buttons sat at the top of the button; an English or Japanese sentence that quotes a Korean label was broken into pieces; the draft preview in Studio had no Japanese button.
- **Test database:** the leftover “in preparation” link of the first diary is gone; all 110 links of the 55 diaries work. Look for such rows in production before the move: a saved link comes before the product page.
- **Next:** the owner's decisions, then the production steps, each with its own approval.
## 2026-12-28 · Japanese pages and every product page on Gumroad (DEC-121 to DEC-124) — not released

Branch `feature/japanese-gumroad-integration` = `feature/studio-cms-performance` + Japanese + migration 26. Not merged, nothing in production changed; Japanese is public only on the private test deploy.
- **Japanese:** every public page, the Japanese-explained Korean workbooks (twelve months and the free one), Studio fields and policy drafts. Who sees it is decided in Studio → 언어 관리, not by a deploy.
- **Sale links:** `lib/commerce/listings.ts` holds the owner's eleven product pages with 64 versions. Studio → 판매 링크 changes one page, and every month, length or colour that uses it follows. A link saved for a single product still comes first.
- **Migration 26** only adds one private table and its functions. Applied to the test database. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25, 26.
- **Policies:** Japanese drafts of all four, none in force. They need a legal review; the questions are outside the repository.
- **Not checked:** a physical iPhone, a native reader, a real purchase.
- **Next:** owner review, then production steps, each with its own approval.
## 2026-12-28 · Stored public pages, and texts, projects and pictures in Studio (DEC-117 to DEC-120) — not released

Branch `feature/studio-cms-performance` = `feature/creative-studio-netlify-ready` + stored pages + migration 25. Not merged, nothing in production changed. Read [CONTENT](CONTENT.md) and [NETLIFY](NETLIFY.md) first.
- **Speed:** a visitor gets a finished page from the nearest server; no function and no database question. Numbers: VALIDATION.
- **Studio:** 홈페이지, 프로젝트, 상품 문구, 미디어 are new; 판매 링크 has changes for many at once. The approved design and texts are the starting point; an empty database shows them.
- **Migration 25** only adds. It is applied to the test database, not to production. Order for production: 18, 22, 16, 19, 20, 21, 23, 24, 25.
- **Found on the real host or by the whole suite, fixed:** an order in shop mode stopped because an action asked which page it was on (`lib/commerce/order-sale.ts`; CACHE-ACTION guards the rule); an open page reloaded a planned change before the host had dropped its old copy; typing before Studio had started was shown and not stored; phones downloaded workbook covers at three times the needed width.
- **Setting:** `COCONENNE_PAGE_CACHE=on` per deploy context. Without it the site works as before, slower.
- **Kept for a day:** with 1 to 10 minutes a visitor to a quiet site waited 2 to 4 s for the renewal. Every read inside a page must use `ages`; the shortest one decides (CACHE-AGE).
- **Not checked:** a physical iPhone; real monthly usage; more than one operator at once on the real host.
- **Next:** the owner's review, then production database, policies and the domain, each with its own approval.
## 2026-12-28 · Netlify with a real test database and real sign-in (DEC-114 to DEC-116) — not released

Same branch, not merged, nothing in production changed. A separate Supabase test project (Free, Seoul, synthetic data only) and the private Netlify deploy ran together for the first time.
- **Found and fixed on the real host:** the product edit page redirected to itself for ever; `/samples` was a 404; the sign-in code was copied into the address after sign-in; the message after saving a sale link was lost; there was no button to start again from an earlier policy.
- **Product texts:** titles and introductions of the 12 workbooks and the diaries in a series come from the code, as in production. Studio now says so in the edit form. Sale links, prices, sale state, covers, policies, seller details and languages change without a deploy.
- **Sign-ups:** “Allow new users to sign up” off is not enough to rely on alone: the Email provider of a new project is on. Turn both off and check with a sign-up attempt (`signup_disabled`, `email_provider_disabled`).
- **Languages:** with a database connected, English is open only after it is published in Studio → 설정 → 언어 관리.
- **Speed:** from Korea the first answer takes about 0.5 to 1.0 s longer than on Vercel, because functions run in Ohio and the database is in Seoul. Another region needs a paid plan. Short caching of public pages is the free way and is not built.
- **Next:** docs/NETLIFY.md, and the owner's decision on speed before the domain moves.
## 2026-12-27 · Creative studio, ready for a Netlify move (DEC-111 to DEC-113) — not released

Branch `feature/creative-studio-netlify-ready` = `feature/creative-studio-external-commerce` `fe23250` + this step. Not merged into `main`, not in production; migrations 16 and 18–24 are still not applied to production.
- **Visitors:** nothing of members is left. Sign-in, library, orders, account and checkout answer 404 in every language, and their actions and APIs refuse. `COCONENNE_SWITCHES=member_login=on,library=on,refunds=on,closure=on,shop_studio=on` brings the earlier-buyer screens back.
- **Operator:** `/studio` only, by address; no public page links to it. Google sign-in and the second factor are unchanged. Shop pages of Studio are 404 while `shop_studio` is off.
- **Workbooks:** 24 checked Gumroad links in `lib/commerce/registered-offers.ts` (12 with Korean notes, 12 with English notes). Once migration 24 is applied, Studio's own offers win for every published product: enter the twelve links in the same step. The English-notes issues have no product rows, so their links stay in the code.
- **Diaries:** not found on the public Gumroad page; “판매 준비 중” until the owner confirms their addresses.
- **Sign-ups:** turn off “Allow new users to sign up” in Supabase Auth. The hook of migration 24 is listed for Team and Enterprise plans only, so do not rely on it on Free.
- **Migrations, order matters:** 18, 22 (policies), then 16, 19, 20, 21, 23, 24. Applying 24 before 23 works at first, but 23 can then no longer be applied.
- **Release needs:** the twelve counts repeated right before the move, two authenticators, published policies, the settings in NETLIFY.md, the owner's approval.
## 2026-12-27 · Outside sales and hosting test (DEC-109, DEC-110) — not released

Branch `feature/creative-studio-external-commerce` = `commerce-v1.0.0-rc.1` `086708e` + migration 24 and outside sales. Not merged into `main`, not in production; **migrations 16 and 18–24 are not applied to production**.
- **Visitors:** no sign-in, no order form, no payment script. Product pages lead to the platform; without a checked address they say “판매 준비 중”.
- **Studio:** 대시보드, 판매 링크 (one product, or all colours of a diary edition), 설정 → 사이트 운영 (database locks, switches, counts, hosting name). Orders, refunds and downloads are grouped under 기존 구매 관리 while there are any.
- **Policies:** eight new drafts for outside sales (`<slug>-2026-12-27-external`), imported by Studio in this mode. Not published.
- **Before migration 24** nothing is on sale and Studio says why. A new account is still turned away in the sign-in callback.
- **Release needs, in this order:** a backup, migrations, the `own_orders` and `new_members` locks in Studio, real sale links, published policies. While real diaries are on sale in production, releasing this code ends those sales until links exist.
## 2026-12-27 · Policies written in Studio, card payments in the test environment (DEC-105 to DEC-108) — Preview only

Branch `feature/paddle-policy-cms-integration` = `feature/store-compliance-integration` `dd75a56` + migrations 22 and 23. Not merged into `main`, not in production; **no migration is applied to production**. Order, checks and releases: SUPABASE_SETUP §1.16.
- **Policies:** Studio → 설정 → 정책 및 약관 imports the eight texts from the code as drafts, then edits, compares, previews, publishes, schedules and keeps every version. A published version cannot be changed. Visitors see it at the next request, without a deployment. Until something is published, or before migration 22, the site shows the texts in `lib/policies`.
- **Empty details:** the operator chooses which empty details visitors see as “(준비중)” / “(Coming soon)”. Policies hold tokens such as `{{support.phone}}`, so a saved number appears without publishing again. Identity (name, registration, address) is fixed at publication.
- **Card payments:** [PAYMENTS](PAYMENTS.md). Built and tested against a local stand-in for the provider. **The provider's own sandbox has not been used yet: no keys exist here.**
- **Previews only read** unless `COCONENNE_ISOLATED_DATABASE=confirmed` (every POST answers 403).
- **Closure (migration 19 changed before it was applied anywhere):** Supabase Auth's audit log keeps the e-mail of a deleted account. Completing a closure now removes that person's rows, or records `audit_log_kept` when the database refuses.
- **Next:** the owner's sandbox keys and a separate test database, then one real test purchase and refund; the open owner inputs below.
## 2026-12-27 · Account closure, refund deadlines, seller profile, retention (DEC-101 to DEC-104) — Preview only

Branch `feature/store-compliance-integration` = `feature/legal-policies-integration` `fa8d941` + migrations 18–21 and their screens. Not merged into `main`, not in production; **no migration is applied to production**. Order and checks: SUPABASE_SETUP §1.15.
- **Everything that removes data is off.** Closing an account needs `COCONENNE_ACCOUNT_CLOSURE=enabled` on the deployment *and* the `account_closure` switch in the database; a Vercel Preview is refused in the server code whatever its settings say. Destruction of expired records has its own database switch, no button and no schedule.
- **Customer:** `/account` (settings), `/account/refunds`, `/account/close`, `/account/closed`, tabs shared with 내 서재. Korean only, like 내 서재.
- **Studio:** 설정 → 판매자·고객지원 (17 fields, review before saving, history, Korean and English preview), 영업일, 개인정보·탈퇴, 판매 준비; refund deadlines on 요약, 환불 and the order page.
- **Before migrations 16 and 18–21** the new pages degrade: account pages work without closure, the new Studio pages say they could not be loaded, and the seller form saves its first ten fields.
- **Owner inputs still open:** business phone number, publication of the privacy officer, overseas-transfer details, effective dates, retention of unpaid depositors' names and of audit records, social-media sharing scope. Studio → 설정 → 판매 준비 lists them.
## 2026-12-27 · Policy pages (DEC-100) — drafts, Preview only

Branch `feature/legal-policies-integration` = `feature/refund-integration` `f397afb` + the four policy pages in Korean and English. Not merged into `main`, not in production, no migration of its own (migration 16 is still waiting, see below).
- Text and versions: `lib/policies/*.ts`. Page: `components/policy-page.tsx`. Links beside sign-in, free downloads, ordering, orders and 내 서재: `components/policy-links.tsx`.
- To publish: owner approval, passages marked 확인 중 settled, `status: 'published'` and an effective date.
- The refund policy describes the refund code on this branch; release the two together.
- Not implemented, and the texts say so: closing an account on the site, automatic deletion of old records, an age check.

## 2026-12-27 · Refund management on the current storefront (DEC-099) — Preview only

Branch `feature/refund-integration` = `main` `ef1bf29` + `feature/refund-management` `3546e4f` + follow-ups. Not merged into `main`, not in production. **Migration 16 is not applied**: apply it (SUPABASE_SETUP §1.14) before releasing this code.
- Pages moved under `app/[locale]`; refund decisions renumbered DEC-097 and DEC-098.
- A Preview that reads the production database shows no refund history until migration 16 is applied. Do not submit a refund there: it is a real order.
- Not done: refund bank-account collection, customer emails, payment provider refunds, reversing an approved refund. The app records a transfer the operator made; it never sends money.
- When the English order page is merged, pass its locale to `RefundForm` and `RefundStatus`, and return the action to that language's page.

## 2026-12-27 · Owner decisions, scroll position, the 20-second film (DEC-095, DEC-096)

Released to production with the owner's approval, together with the fixes in the next section. No migration, setting or data change.
- Pages with the text wrapper (workbooks, diaries, free workbooks, FUMIUNE) kept the previous page's scroll position. Fixed; `tests/scroll.spec.ts` clicks real links after scrolling in Chromium and WebKit at 1440, 390 and 320 px in three languages.
- About: two photographs replaced, their files deleted.
- The film players hid their own video (`opacity: 0` from the short scenes' rule). Fixed.
- The 20-second film is on the homepage (last tab), Mellow and About, from one file (DEC-096).

## 2026-12-27 · Fixes from the production check (released with DEC-096)

No migration, setting or data change.
- Studio: `<details>` help inside `<p>` made React redraw `/studio` and `/studio/downloads` (error 418). Those lines are now `<div>`s; STUDIO-DL-01 fails on any page error.
- Diaries are on sale, so the series note no longer says the series is being prepared (ko, en, ja).
- When a finished film is published again, the About player stops off screen and when another film starts.
- `supabase/checks/account_continuity_rows.sql` and `catalog_readiness_rows.sql`: read-only, counts and yes/no only. The owner runs them in the SQL Editor; neither has been run on production.

## 2026-12-27 · New travel media (DEC-094)

Branch `hotfix/media-rights-audit`. `footage` in `lib/portfolio/assets.ts` now has three real clips (`scene-kamakura`, `scene-surf`, `scene-shore`) and no photograph stands in for one. The train-cab clips and the old Tokyo pictures are deleted. The new finished film is **held**: an owner decision and permissions come first; its copy in `mellow-copy.ts` still describes the earlier film and must be rewritten for the one that is published. The full rights audit is kept outside this repository.

## 2026-12-27 · Film withdrawn (hotfix, DEC-093)

Branch `hotfix/media-rights-audit` from `e055155`. Removed the 15-second film and its poster (homepage 완성 tab, Mellow “Made with Mellow”, About process gallery). The tab and the gallery show the app's own final review screen; the section is absent. To publish a replacement, follow the note in `lib/portfolio/film.ts`. The nine-second demonstration never contained the tower: Kamakura and Enoden footage, and a Tokyo street photograph. Earlier commits in this public repository and earlier Vercel deployments still hold the file; removing those needs the owner's decision. Fixes from the production check (About film off-screen pause, diary series wording, a Studio hydration error) wait uncommitted in `/Volumes/Data/dev/coconenne-portfolio`.

## 2026-12-27 · Portfolio production build (DEC-092)

Owner requested production verification. Release from the portfolio Preview branch before separate English commerce and refund integration. Keep indexing off and locale gates unchanged. Four stripped photographs, published sample pages and a silent 540×960 15-second Mellow export with moving plate masks. The Tokyo night scene remains in the export, not in the interactive reel. No raw assets or paid PDFs. Before push, typecheck, Next build, 286 unit tests and local browser playback (home, film, pause, workbook selector) passed. Automated browser runners could not launch under the host sandbox. Verify production separately. Previous production af4dc89.


Updated 2026-12-27 (Asia/Seoul), session 64 (sessions 61 and 63 are on `feature/english-workbook-commerce`).

## Preview corrections, four projects, About as a portfolio (session 64, DEC-091)
- **Status:** same branch and worktree as session 62; pushed for the Vercel **Preview** only. Not merged, not in production. No migration, Supabase, Storage, Vercel setting, DNS, indexing, language publication or payment change.
- **Owner's report:** no language selector, and available products shown as not ready. Read from the code and the public production site; the Vercel project settings themselves were not opened.
  | What the Preview shows | Cause |
  |---|---|
  | No language selector, `/en` 404 | Languages are published in the database. Without `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` only Korean is served (fail closed, intended). |
  | Diaries “not ready” | Same two variables. In production 55 diary products are on sale. |
  | Japanese handwriting free workbook “not ready” | `COCONENNE_FREE_WORKBOOK_URL`. Downloadable in production. |
  | Korean handwriting free workbook “not ready” | `COCONENNE_KOREAN_FREE_URL` and `COCONENNE_KOREAN_FREE_PAGES_URL` (both, and the version in them must match the catalog). |
  | Monthly Japanese handwriting workbooks “not on sale” | **True:** they are not on sale in production either (price or verification missing in Studio). |
  | English monthly workbooks | **Not released:** the commerce work is uncommitted in `/Volumes/Data/dev/coconenne-ewc`; no price exists. |
- **Fixed here:** the homepage called a product “not ready” even when the catalog could not be read; it now says that availability could not be checked. The diary panel shows its live sale state. Preview deployments carry a line naming the missing variables (`lib/preview-settings.ts`, names only; never in production).
- **To connect the Preview (owner, Vercel → Settings → Environment Variables, scope Preview, then redeploy):** copy the five variables above. **Leave out** `SUPABASE_SECRET_KEY`, `COCONENNE_SITE_URL`, `TELEGRAM_*` and the analytics variables: without the site URL sign-in is off, so nobody can place an order against the production database from a Preview. The Preview then reads the public catalog with the publishable key, exactly as a signed-out visitor does.
- **Made with Mellow:** the finished film was left out because a number plate is readable in it and the Tokyo Tower shot and music are undecided. The still that stood in its place looked like a broken player, so the whole section is now absent until a film is published (`lib/portfolio/film.ts`). `components/portfolio/mellow/film-player.tsx` is the reusable player (play, pause, resume, replay, seek, keyboard, poster only before play, silent). Local review: start the app with `COCONENNE_FILM_REVIEW=http://127.0.0.1:8392/_review/mellow-film-01` while the prototype server runs; refused on Vercel. A compilation of the two published clips was not made: it would not be a Mellow export and repeats the hero.
- **Projects:** ON THE FRAME (movable playhead), FUMIUNE, EOHANG (a pixel aquarium on one canvas, no library, paused off screen and under reduced motion) and UInela (four native controls in two looks). EOHANG and UInela are “in planning”; both visuals are labelled as concepts. EOHANG has no approved fish artwork yet, so the guppies were drawn for this page.
- **About:** `lib/portfolio/about-copy.ts`, `components/portfolio/about-page.tsx`. Employers, titles and years come from the owner's résumé, limited to the three employers the owner named. Inquiries use the support address saved in Studio.
- **Fonts:** Pretendard now comes as the official variable “dynamic subset” (92 slices) instead of three whole weights. Figures in VALIDATION, session 64.
- **Integration plan, checked by a three-way trial merge (working copies, nothing written):**
  - `feature/english-workbook-commerce` (uncommitted: 71 changed and 63 new files). Real conflicts: `app/[locale]/page.tsx`, `components/korean-series-page.tsx`, `lib/i18n/messages/en.ts` and three docs. Removed here but edited there: `components/home/*`, `app/concept-f.module.css`; port their orderable/price logic into `components/portfolio/shelf.tsx`. Merges cleanly: books page, `site.module.css`, `lib/i18n/config.ts`, i18n and prototype tests. Missing here until then: issue pages with four samples and lesson lists, English order and library pages, edition-specific free links.
  - Database: no new migration; needs migration 14 and the reviewed registration drafts, then price, PDF, verification and publication per issue in Studio. The KRW 7,900 in the mock is a test price.
  - `feature/refund-management`: conflicts in `app/site.module.css`, `tests/database.test.ts`, `tests/postgres/studio-throttle.mjs` and four docs. Not merged in this session.
  - Order: commit the English commerce work on its own branch, release it, then refund management, then rebase this branch.
- **Owner decisions open:** a film without the plate; public use of the name UInela (its own strategy report says trademark clearance is unfinished); LinkedIn and Instagram links; a portrait; more travel photographs; the years of the 2026 entries; legal pages; native-speaker review.

## Creator portfolio homepage and Mellow page: Vercel Preview (session 62, DEC-090)
- **Status:** on `feature/portfolio-home-mellow-preview` (worktree `/Volumes/Data/dev/coconenne-portfolio`, from `origin/main` `af4dc89`). The owner approved a commit, a branch push and a Vercel **Preview** for review on real hosting and a physical iPhone. **Not approved for production; not merged.** No migration, Supabase, Storage, Vercel setting, DNS, indexing or payment change.
- **What changed:**
  - **Homepage:** creator introduction inside the Mellow hero, projects (ON THE FRAME, FUMIUNE), workbooks and diaries, about Chris. The variant F homepage components are removed.
  - **New pages:** `/apps/mellow`, `/projects`, `/about`, in Korean, English and Japanese under the same publication rules as every translated page.
  - **Menu:** Mellow, projects, books and diaries (one entry with tabs), about; languages, library and sign-in at the end; a menu panel up to 1100 px. The footer has Explore, Store, Information and Elsewhere groups; terms, privacy and refund are named as not ready and are not links.
  - **Journal:** `lib/journal.ts` holds only the visibility rule. Nothing is published, so there is no menu entry, section, route or sitemap line. The layouts and Studio editing come with their storage design.
- **Media:** only optimized, metadata-free derivatives in `public/portfolio` (content-hashed, `immutable`). Some footage waits for the owner's publication decisions; the page uses a photograph or a still in its place and says so where it matters. All video files are silent.
- **Known environment limits:** a deployment without the Supabase settings serves Korean only (fail closed), so `/en` answers 404 there. That is the existing publication rule, not a fault of this branch.
- **Integration with the other branches (not merged here):**
  - `feature/english-workbook-commerce` edits files this branch rewrites or removes: `app/[locale]/page.tsx`, `app/concept-f.module.css`, `components/home/*` (removed here), `app/site.module.css`, the books, diaries and free workbook pages, `lib/i18n/{config,products}.ts`, `lib/i18n/messages/en.ts`, and the i18n, catalog and prototype tests. Its homepage changes need to be redone in `components/portfolio/shelf.tsx`. Unused homepage fields in `lib/i18n/products.ts` are left in place to keep that merge small. It also uses the number DEC-089.
  - `feature/refund-management` overlaps in `app/site.module.css`, `tests/prototype.spec.ts`, the docs and the Studio and order pages' shared styles. Migration 16 stays there.
  - Planned order: English commerce, refund management, then this branch, rebased.
- **Owner decisions open:** footage publication, legal pages, music rights, native-speaker review of the English and Japanese copy.
- **Tests:** VALIDATION, session 62.

## Phase 3 refinement: usage policy, two existing bugs, structured data review (session 60, DEC-088)
- **Status:** on `feature/structured-data-aeo` (sessions 59–60). **Owner visual acceptance, 2026-12-16:** the Phase 3 implementation and refinements, including the free workbook guides and questions and the approved usage policy. **Release:** authorized for production with search indexing **OFF**; committed, pushed and fast-forwarded to `main` (the production check is in the release report). No migration, Supabase, Storage, Vercel, DNS or Studio change; no PDF changed.
- **Free workbook usage policy, owner-approved (2026-12-16):** one personal-use policy for both free workbooks; it is the sharing question on both pages (text in COMMERCE “Free workbooks: usage policy”). **Owner follow-up:** the Korean PDF prints no usage notice and should receive the same notice in its next editorial revision.
- **Existing bug 1, fixed:** `/diaries` at 320 px overflowed by 6 px in **both** engines (the session 59 sweep only caught WebKit).
  - **Element:** the nowrap span “2027년 1월–2028년 12월 ·” (158 px) in the summary line of the 2-year and 4-year diary cards. The card is 133 px wide at 320 px (153 px at 360 px, where it spilled into the gap without page overflow).
  - **Cause:** `koSegments` (DEC-078/081) glued the whole cross-year range plus its separator into one run. Its 15 em limit assumes a full 320 px column, but catalog cards are two to a row.
  - **Fix:** a range dash that leads into another year is now a break point (`lib/korean-wrap.ts`), and `Ko` adds `<wbr>` after a run ending in “–”, because WebKit does not break there under keep-all. Same-year ranges (“2027년 1월–12월 ·”) stay together. No clipping and no `overflow-x`.
  - **Result:** content is ≤ card width at all 8 widths in both engines; English cards are unaffected.
- **Existing bug 2, resolved:** the four “src-less images” on `/en` were the enlarged covers inside the closed “View cover” dialogs. `CoverButton` deliberately set `src` only on first opening, so nothing was missing or broken on screen; the sweep's “complete with zero width” test was a false positive. Still, an `<img>` without `src` is invalid HTML and reads as broken to tools, so the dialog now renders its image only once opened. Each dialog shows its own month (checked for every button), and all 12 English monthly covers load on `/en/books` (new `tests/images.spec.ts`).
- **Structured data review:**
  - `timeRequired` removed: schema.org defines it as the time to work through the content, and the workbooks give only a suggested schedule. The schedule stays visible and in `description`.
  - English-explained editions are identified on their `/en` landing page, and the Korean-storefront pages of the same editions use that id.
  - Entity names and descriptions are now what each page shows: diary products use their visible introduction; English pages no longer use the catalog meta description as the product text.
- **Extra sale-data read (session 59 risk):** measured behind a counting proxy. Every page makes the same number of Supabase requests as `d21a008`, with one `catalog_sale` call each (React `cache`). Median response time differed by < 1 ms (local mock).
- **English editorial pass** (not a native-speaker review): serial commas to match the approved policy text, complete sentences in the FAQ, a US Letter printing note, “Frequently asked questions” as the heading.
- **Tests:** typecheck, build, unit 278/278; Chromium full 74 passed, 2 skipped by design; WebKit images, structured data, SEO and i18n 33 passed, 2 skipped by design; I15 and I17 with the owner's local v1.1 files 2 passed. Details in VALIDATION.

## Structured data and answer-ready free workbook pages (session 59, DEC-088)
- **Status:** implemented on `feature/structured-data-aeo` (worktree `/Volumes/Data/dev/coconenne-aeo`, from `origin/main` `d21a008`); released together with session 60 (see above). No migration, Supabase, Vercel, DNS or Studio change. Search indexing stays OFF.
- **Phase 2 release, recorded:** `d21a008` is live on coconenne.net (fast-forward to `main`; Vercel production deployment succeeded). Production check: 172/174 passed; the 2 others are expected (a not-on-sale checkout redirects to its product page; `favicon.ico` is served as `image/vnd.microsoft.icon`).
- **Domains, done by the owner (2026-12-16):** `www.coconenne.net` and `coconenne.vercel.app` answer **308** to `https://coconenne.net`, keeping path and query. Verified in production. SEO.md “Domains” updated.
- **Owner acceptance after release:** the favicon, the dark-theme favicon, the sharing cards, real KakaoTalk previews and the browser tab icon.
- **What changed:**
  - **JSON-LD** on the home pages, both free workbook pages, the workbook catalogs and issues, the diary catalog and products, and FUMIUNE. Nothing on private, unpublished, protected or error pages. Details, entity diagram and eligibility in SEO.md “Structured data”.
  - **Offers** only for orderable products at their shown KRW price (diaries, Korean pages). None for free workbooks, monthly workbooks not on sale, preview editions or FUMIUNE.
  - **Free workbook pages:** owner-approved search titles and descriptions; short sharing titles; a guide, eight questions and related workbooks after the existing usage section. The download card and H1s are unchanged.
  - **Fix:** `/en/books` said “Free download coming soon” for the English free workbook while it was downloadable; it now says “Free to download, no sign-in needed.”
- **Owner decisions:**
  1. ~~Korean free workbook sharing answer~~ — resolved in session 60 (owner-approved usage policy).
  2. Review of the Korean and English guide and FAQ wording (English not yet reviewed by a native speaker).
  3. Breadcrumbs (none visible today, so no BreadcrumbList) and ProductGroup for diary colours (with any canonical consolidation): later.
- **Existing issues seen, unchanged from production:** at 320 px in WebKit, `/diaries` overflows by 6 px; `/en` has four cover `<img>` elements without a `src` that browsers report as not loaded. Both are identical on `d21a008`. (Both resolved in session 60.)
- **Local review:** 3311 = this branch (production-like: both free workbooks offered, indexing off); 3312 = `d21a008` with the same settings, for comparison; mock on 54329 seeded with 55 TEST ONLY diaries and English published.
- **Refund branch:** expect conflicts only where it also edits `app/[locale]/products/[slug]/page.tsx` and `app/[locale]/books/[slug]/page.tsx` (imports and the top of the page body). No migration.
- **Tests:** typecheck and build pass. Unit 277/277. Chromium full suite 71 passed, 2 skipped by design. WebKit SEO, structured data and i18n specs 30 passed, 2 skipped by design. Details in VALIDATION.

## Technical SEO foundation and the official “c.” icon (session 58, DEC-087)
- **Status:** implemented on `feature/seo-foundation` (worktree `/Volumes/Data/dev/coconenne-seo`, from `origin/main` `9a45790`).
  - **Owner visual approval, 2026-12-16:** Design A, the adaptive dark-theme `icon.svg`, the ivory Apple Touch Icon, and all 37 social sharing cards.
  - **Release:** the owner authorized release to production with **indexing OFF**. The commit is released to `main` by fast-forward; the production check is recorded in the release report.
  - No migration, Supabase, Vercel environment, DNS or Studio change.
- **Production state for this release (2026-12-16):**
  - Korean ON, English ON, Japanese OFF.
  - The English free workbook v1.1 is available.
  - Search indexing is OFF: `COCONENNE_SEARCH_INDEXING` is not created.
  - The refund branch (`feature/refund-management`, `3546e4f`) stays separate, and migration 16 is unapplied.
- **Production state at the start of this session (owner, 2026-12-16):** the English storefront is **public** (Studio → 언어 관리, configuration B). The English free workbook v1.1 is published from Supabase Storage (the PDF and 166 viewer images). Japanese stays OFF. English monthly workbooks are preview-only. Search indexing is off. The session 56 and 57 notes below that say English is OFF describe the state before that publication.
- **Search indexing stays off.** Every page still says `noindex, nofollow`, and the sitemaps answer 404. robots.txt now exists: it allows public pages so the noindex can be read, and disallows private sections. Turning indexing on is an owner decision; the procedure and rollback are in SEO.md.
- **What changed:**
  - **Icon:** Design A “c.” (BRAND_ICONS.md). `/favicon.ico` is a real icon; it used to return the home page as HTML.
  - **Dark browser themes (owner-approved):** `icon.svg` switches to a light “c.” on dark themes in Chromium. WebKit keeps Design A, and so do the PNG, ICO and home-screen icons.
  - **SEO policy:** a central module in `lib/seo/` with an explicit equivalence registry, absolute canonical URLs, hreflang among published languages, and a fail-closed indexing switch.
  - **Metadata:** every public page family takes its metadata from the policy. FUMIUNE and 404 pages have their own titles. Descriptions are one line. Open Graph and X cards use 37 social cards.
  - **Cache invalidation:** Studio product actions call `revalidateCatalog()`, which also refreshes the sitemap's catalog read.
  - **Canonical origin:** canonical URLs are now always `https://coconenne.net`, also on previews and local servers. Two older browser tests were updated to match (PRODUCT-01, CATALOG-03).
- **Visible storefront:** unchanged. The visible text is identical to `main` on 176 page comparisons at 8 widths in 2 engines.
- **Local review:**
  - 3307: this branch, indexing off.
  - 3308: indexing simulation.
  - 3310: review pages (icon sheet, card gallery, robots/sitemap/head preview).
  - The mock on 54329 has 55 TEST ONLY diaries, with English published as in production.
- **Refund branch:** expect conflicts only in `app/[locale]/studio/products/*-actions.ts` (`revalidatePath` → `revalidateCatalog`) and `tests/prototype.spec.ts`. No migration is involved.
- **Owner decisions:** listed in SEO.md under “Turning indexing on”: the indexable pages, the training-crawler policy, the domain redirects in Vercel, and whether the preview editions can be indexed.
- **Tests:** typecheck and build pass. Unit 261/261. Chromium full suite 65 passed, 2 skipped by design. WebKit SEO and i18n specs 24 passed, 2 skipped by design. Details in VALIDATION.

## Language management in Studio and English release preparation (session 56, DEC-086)
- **Status:** committed on `feature/i18n-foundation` (`949e9bc`) and released to `main` by fast-forward (session 57). Nothing was uploaded to Storage, and no Vercel variable or publication setting changed. English and Japanese stay OFF.
- **Migration 17 applied in production by the owner (2026-12-16):** 8/8 schema and privilege checks pass. ko published at revision 0; en and ja unpublished at revision 0; every `updated_by` null; 0 language audit events. Migration 16 (refund) is still unapplied.
- **Owner acceptance (2026-12-16):** the owner tested Studio → 설정 → 언어 관리 by hand on the local preview (mock Supabase, synthetic operator, disposable TEST ONLY authenticator). They switched English and Japanese on and off independently and accepted the result. Not yet seen on a real Supabase project or a Vercel deployment.
- **Worktree sync:** the worktree's uncommitted files were byte-identical to the pushed commit (same tree `850e302a…`).
  - It was moved onto the branch with `git reset --mixed 687905c` and the upstream set; no duplicate commit was made.
  - Backup: `/private/tmp/claude-501/s/748145829405/scratchpad/sync-backup/` (`tracked.patch`, `untracked.tgz`).
  - `feature/refund-management` (`3546e4f`) is untouched.
- **Studio → 설정 → 언어 관리** (`/studio/settings/languages`, ADMIN.md):
  - Korean is always on; English and Japanese default OFF.
  - Changes need a confirmation and an MFA operator, are audited, and take effect at the next request without redeploying.
  - A visitor sees only public languages, and no selector when Korean is alone.
  - Disabled languages are 404 at every depth.
  - An MFA operator can preview them; those responses are `private, no-store`.
  - An operator's preview never adds languages to the public pages they browse: the selector lists public languages, plus the language of the page being previewed.
  - A read failure means Korean only.
- **Migration 17** (`20261227000000_storefront_locales.sql`, SUPABASE_SETUP §1.14):
  - It does not depend on refund migration 16; orders 15→16→17, 15→17→16 and 15→17 were verified on PostgreSQL 17.
  - Keep the repository order 16→17. Production may apply 17 first in the SQL Editor.
  - The i18n code deployed without 17 serves Korean only.
- **English free workbook v1.1:**
  - **File:** replaces v1.0: 11,388,887 bytes, SHA-256 `76e6b37e…859f`, the same 83 pages and 20 bookmarks, plus a linked table of contents on page 2. Visible changes are on pages 6, 49, 50, 54, 55, 60, 64, 65, 68 and 69.
  - **Generated assets:** the catalog data, 166 viewer images (with `manifest.json`), the cover and the page-5 sample are regenerated by `scripts/korean-handwriting.mjs`. No v1.0 delivery reference remains, and a unit test enforces it.
  - **Delivery:** off, local review, or **public**: direct links to Supabase Storage, prepared but not active. Upload, verify and rollback use `scripts/korean-free-upload.mjs` (SUPABASE_SETUP §7.2).
- **English monthly workbooks:** all 12 PDFs (v1.0) match the catalog's SHA-256, bytes, page count (95, 86, 95, 92, 95, 92, 95, 95, 92, 95, 92, 95) and month. Every cover is page 1 and every sample is page 3 (image comparison). They stay preview-only, with no price or purchase.
- **Review findings fixed:**
  - Synthetic diary fixtures no longer borrow another edition's cover (`tests/support/diary-fixture.mjs`). Production is unaffected, because each product shows its own `cover_path`.
  - DIARY-04 waits for `data-preview-ready` instead of hovering before hydration.
- **Local review:**
  - Mock on 54329.
  - 3302: production-like, Korean only unless changed in Studio.
  - 3303: en and ja previews, with review access to the English free workbook v1.1.
  - 3306: previews without review access.
  - Operator login on 3302: `/login?next=/studio` → Google로 계속하기, then `curl -X POST http://127.0.0.1:54329/__control -d '{"grant":{"enroll_until":"2099-01-01T00:00:00Z","revoked":false}}'`, then in `/studio` register an authenticator app. The code comes from `node -e "import('./tests/support/totp.mjs').then(m=>console.log(m.totp('<secret>')))"` in the worktree.
- **Production release checklist (owner decisions first):**
  1. Decide the order with the refund branch. Refund is not a prerequisite: either branch can go first, and migrations 16 and 17 apply in either order.
     - The Phase 1 notes below list the moved `app/[locale]/` files.
     - This session also touched files the refund branch changes: `lib/admin/paths.ts` and `lib/admin/audit.ts` (new settings tab and audit labels), `app/[locale]/studio/actions.ts`, `tests/support/mock-supabase.mjs`, `tests/prototype.spec.ts` (diary fixture and DIARY-04) and `tests/checkout.test.ts` (settings navigation). Merge these by hand, keeping both sides.
  2. ~~Apply migration 17~~: done by the owner, 2026-12-16, all checks passing (§1.14).
  3. Deploy `feature/i18n-foundation`: released to `main` in session 57, Korean only until step 5. See VALIDATION for the production check.
  4. With approval, publish the English free workbook (§7.2: buckets, upload, verify, two Vercel variables, redeploy).
  5. In Studio → 언어 관리, switch English ON (configuration B). Japanese stays OFF.
  6. Check: `/en` and the free workbook as a signed-out visitor, the download SHA-256, `/ja` → 404, the Korean storefront unchanged, and the audit row.
  - Rollback: switch English OFF (immediate); unset the free workbook variables; remove the Storage version.
- **Tests:** typecheck and build pass. Unit 246/246. PostgreSQL 22/22, and migrations 16 and 17 apply in either order. Chromium full suite: 59 passed, 1 skipped by design. WebKit i18n: 18 passed, 1 skipped. Layout sweep: 272 loads at 320–1440 px with no overflow. Details in VALIDATION.
- **Open:** distribution approval and cover rights; native-speaker review; noindex stays; checkout, library and order localization (Phase 3).

## English free workbook: local review delivery (session 55, DEC-085)
- **Status:** implemented in the worktree (`feature/i18n-foundation`). Not committed, pushed or deployed. **Public distribution stays off.**
- **What English visitors get (review only):** `/en` → “Open the free workbook” (and the Free sample link) → `/en/free-workbook/korean-handwriting`:
  - introduction, language facts;
  - five pages in place and “Browse all 83 pages” (the existing viewer: thumbnails, arrows, zoom, localized loading and error text);
  - how to use it and the licence line (quoted from page 2 of the PDF);
  - download of the complete original PDF without sign-in.
- **Source (superseded by v1.1 in session 56):** the owner's file stays at `~/Documents/손글씨/한국어/Base Lang = ENG/COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf`, unchanged. Nothing was copied into `public/` or Git.
- **How access works** (`lib/delivery/korean-free-access.ts`, `korean-free-workbook.ts`):
  - **On only when both `COCONENNE_KOREAN_FREE_REVIEW_FILE` (the PDF) and `COCONENNE_KOREAN_FREE_REVIEW_PAGES` (rendered pages) are set.** Both must be absolute paths outside `public/`; the setting is refused on `VERCEL_ENV=production`.
  - The PDF is served only if its size and SHA-256 match the catalog.
  - Independent of storefront language publication.
- **Routes:**
  - `/api/free-workbook/korean-handwriting` (PDF, attachment);
  - `/api/free-workbook/korean-handwriting/pages/pNN.jpg` and `tNN.jpg` (page images and thumbnails).
  - When off, all of them answer 404 and the page says “Free download coming soon”. Responses are `private, no-store` and `noindex`; images skip the optimizer.
- **Page images:** rendered read-only with PDFKit into the git-ignored `.coconenne/review/korean-handwriting-free/pages/` (83 pages at 1241 px plus 83 thumbnails, 19 MB). To re-render, use the scratch script described in VALIDATION.
- **Local preview launcher:** `serve-review.sh` (scratchpad) sets both variables for port 3303.
- **Unchanged:**
  - Korean free workbook and every Korean page (parity with `main`);
  - Japanese page (準備中, no download);
  - paid workbooks, diaries, payment, refunds, Studio.
- **Before public release (owner decisions and work):**
  1. Owner approval to distribute.
  2. Upload the PDF and page images to Supabase Storage (public bucket, like DEC-037) and add a public state that links there. A Vercel Function cannot serve the 11.4 MB PDF in production (4.5 MB response limit unless streamed, and it would cost function time).
  3. Rights for the cover artwork.
  4. Privacy notice wording for the free download, if analytics clicks are recorded.

## i18n Phase 2: catalog in English and Japanese, locale availability, Phase 1 refinements (session 54, DEC-084)
- **Status:** implemented in the same worktree (`/Volumes/Data/dev/coconenne-i18n`, `feature/i18n-foundation`, from `origin/main` `0daee0f`).
  - **Not committed, pushed or deployed.** The owner approved the Phase 1 desktop design, Option B header, typography and homepage direction; Phase 2 awaits visual review.
  - `feature/refund-management` (`3546e4f`) untouched. No migration (16 stays unapplied). No Supabase, Storage, product, PDF, hash, order or consent change.
- **Local preview** (repository Supabase mock with 55 TEST ONLY synthetic diaries, seeded by a scratch script):
  - `http://127.0.0.1:3303` with English and Japanese previews; `http://127.0.0.1:3302` the same build with previews off (production-like); `http://127.0.0.1:3301` `main` baseline.
- **Phase 1 refinements:**
  - Japanese hero breaks only at the phrase: 一文字ずつ、/ 韓国語をもっと身近に。 (dictionary `\u200b` → `.phrase` nowrap spans; ≤650 px a width-based size, 24–36 px). Never a lone に。 (browser test I12 at 430/390/375/320).
  - "Free, and coming soon." → "Free download coming soon."
  - **Correction:** the English-explained free workbook **does exist**: `~/Documents/손글씨/한국어/Base Lang = ENG/COCONENNE_Korean_Handwriting_00_Free_v1.0.pdf` (83 pages, 11,386,888 bytes, SHA-256 `2d38c1a9…5d011`, matches the owner's `product_catalog.json`). All 13 English-edition PDFs match the catalog. Session 53's “no English free-workbook file” was wrong. Distribution stays off: no file was copied into the repository or public assets.
  - English product names inside Japanese pages now stay in Klee One; Korean text and the header's “English” link keep Pretendard.
- **Phase 2: translated catalog routes** (`translatedRoutes` in `lib/i18n/config.ts`; `*` is one path segment):
  - `/books`, `/books/<slug>`, `/free-workbook`, `/free-workbook/korean-handwriting`, `/diaries`, `/products/<slug>`, `/fonts/fumiune`, plus home and login.
  - Still Korean-only notice in English/Japanese: checkout, library, orders (Phase 3).
  - Korean pages are unchanged: identical text, structure, links, alt text and height to `main` on 10 routes (VALIDATION).
- **Editions:**
  - `bimoji-ko` (Japanese handwriting, Korean explanations, on sale): translated pages in English/Japanese with language facts, won price and “Order on the Korean page”. No form, consent or checkout in another language.
  - `korean-handwriting-en` (Korean handwriting, English explanations): preview pages `/books/korean-handwriting-01…12` and `/free-workbook/korean-handwriting`, built from the owner catalog (titles, page counts, descriptions, daily topics, SHA-256 in `lib/i18n/catalog/korean-series-data.ts`). One interior image each (resized from the asset pack). No price, download or order link. Served only when English or Japanese is served; 404 on a Korean-only deployment.
  - `korean-handwriting-ja`: planned. Japanese pages say 準備中 and show the English edition as what it is (英語解説版). No Japanese PDF is implied.
- **Diaries:** the same 55 SKUs. English/Japanese titles, durations, dated/undated, colours, filters, specs, preview captions and alts. Quoted Korean page labels are marked `lang="ko"` with a translation. Every English/Japanese diary page and the list say the PDFs are printed in Korean. Ordering goes to the SKU's Korean page.
- **Locale availability** (owner requirement, DEC-084): `lib/i18n/availability.ts` is the single interface (publication source + server-side preview access). Phase 2 source is static (English, Japanese off). See DEC-084 for the Phase 4 Studio, database, authorization and cache design.
- **Diary PDF audit:** all 11 editions “separate localized edition required” (VALIDATION).
- **Remaining (Phase 3+):**
  - checkout, library, orders and downloads in English/Japanese; translated notices with their own versions and owner approval;
  - seller footer and route `error.tsx` files still Korean;
  - Studio → Settings → Language Management and `storefront_locales` (Phase 4);
  - English/Japanese diary editions need regenerated PDFs (owner decision);
  - hreflang/sitemap/indexing still unchanged (noindex).
- **Refund branch integration:** unchanged from session 53, plus: its pages that render prices or diary names must pass the new `words`/`locale` arguments (`diarySummary`, `editionName(seriesCode, …)`, `catalogCards`, `PreviewGallery labels`); `editionName` now takes the series code, not the name.

## i18n Phase 1: localization foundation, Option B language links, localized homepage (session 53, DEC-083)
- **Status:** implemented on `feature/i18n-foundation`, in the separate worktree `/Volumes/Data/dev/coconenne-i18n` created from `origin/main` `0daee0f`.
  - **Not committed, pushed or deployed.** Awaiting the owner's visual approval.
  - `feature/refund-management` (`3546e4f`) is untouched in `/Volumes/Data/dev/coconenne`; nothing from it was merged or picked.
  - No migration (16 stays unapplied); no Supabase, Storage, product, PDF, hash, order or consent change.
- **Preview:**
  - English and Japanese appear only with `COCONENNE_PREVIEW_LOCALES=en,ja`; this is ignored on Vercel production.
  - Local owner preview: `http://127.0.0.1:3303/`, `/en`, `/ja`, on the repository Supabase mock.
  - With the variable unset the Korean site is unchanged: same HTML apart from the font source (VALIDATION).
- **What exists:** see DEC-083.
  - Routing (`lib/i18n/config.ts`, `routing.ts`, `proxy.ts` rewrites, `skipProxyUrlNormalize` in `next.config.ts`); pages moved to `app/[locale]/`; unknown paths → `app/[locale]/unavailable/`. A new top-level page section must be added to `koreanSections` (a unit test compares it with `app/[locale]`).
  - Language links (`components/language-switcher.tsx`, `app/site.module.css`).
  - Fonts (`app/fonts.css`, `lib/i18n/fonts.ts`, `app/base.css` tokens).
  - Dictionaries (`lib/i18n/messages/`).
  - Editions and showcase copy (`lib/i18n/editions.ts`, `products.ts`, `home.ts`).
  - Shared homepage sections (`components/home/`); localized login and FUMIUNE story.
  - Korean-only notice (`app/[locale]/korean-only/`); localized not-found.
- **Intentional Korean changes:**
  1. Pretendard is loaded from jsDelivr v1.3.9 instead of `next/font/local`. The bytes are identical; a 700 face was added.
     - Privacy: visitors' browsers now contact `cdn.jsdelivr.net`, which sees IP and user agent. jsDelivr states it does not use cookies or track users, but this should be noted in the privacy notice.
     - Google Fonts is contacted only on Japanese pages, or for the 日本語 label while previews are on.
  2. With previews on, the header gains the language row: 87 px desktop and 99 px mobile, instead of 75 px on both.
  3. Nothing else: body, footer and links are identical (HTML parity in VALIDATION).
- **Remaining customer routes (not translated; the en/ja URL shows the Korean-only notice):**
  - books and issue pages, diaries and diary product pages, free workbook, checkout, library, orders and downloads.
  - The seller footer is kept in Korean (`lang="ko"`) on every locale: its legal text needs an approved translation.
  - Studio and `/demo` stay Korean only.
  - Error and loading states: only not-found and the navigation label are localized; route `error.tsx` files are Korean.
- **Next phases** (architecture report Phases 3–8):
  - database-backed locale homepage configuration;
  - `product_translations` and edition metadata;
  - localized library, order and download screens using the stored snapshots;
  - translated notices with their own versions and owner approval before any localized purchase flow;
  - Studio management;
  - hreflang, sitemap and indexing (indexing is unchanged now: still noindex).
- **Refund branch integration (when it is released):**
  - Rebase or merge order: release the refund branch first, then bring this branch onto it. Every `app/<dir>/` file it touches now lives in `app/[locale]/<dir>/`; git rename detection handles most, but check:
    - `app/orders/[id]/page.tsx`;
    - `app/studio/**` (order detail and settings pages);
    - `app/layout.tsx` if it changed;
    - `@/app/...` imports in its new components (they must become `@/app/[locale]/...`).
  - `revalidatePath` calls in its server actions must keep Korean paths (Korean URLs are unchanged; internal rewrites need no change), but re-run its browser tests.
  - Any new Korean customer screen it adds must be added to `koreanOnlySections` if it has a top-level segment.
  - Its migration 16 comes before any future localization migration.
  - Its browser tests that call server actions directly must post to the action's own page (see the `actionPage` helper in `tests/prototype.spec.ts`); a call on another page now answers 409 without running.
- **Owner decisions needed:**
  1. Visual approval of the header and the three homepages.
  2. Rights and approval for the Korean Handwriting cover artwork (`public/covers/korean-handwriting-en-*.jpg`, resized from the owner asset pack).
  3. A Japanese-explained edition (none exists; pages say 準備中). *Corrected in session 54: the English free-workbook file exists; distribution is off pending owner approval.*
  4. Whether to keep the jsDelivr CDN or go back to self-hosted Pretendard (both work; rollback is one import).
  5. Translated seller and notice text, and who approves it.
  6. When English and Japanese go public.
- **Preview servers left running:**
  - `127.0.0.1:3303`: previews on (owner review);
  - `127.0.0.1:3302`: previews off;
  - `127.0.0.1:3301`: `main` baseline;
  - mock Supabase `127.0.0.1:54329`.
  - Started from the scratchpad launcher; not part of the repository.
- **Checks:** VALIDATION session 53.
  - `pnpm typecheck` and `pnpm build` pass; `pnpm test` 211/211.
  - i18n browser tests 8/8 in Chromium and 8/8 in WebKit.
  - Full browser suite (Chromium): 49/49. Six existing tests failed on the first run; all were caused by the move and are fixed (VALIDATION).
- **Not verified:** Vercel preview deployment of the routing; a real phone; real Google sign-in on `/en` or `/ja`.

## Session wrap-up 2026-12-14 — refund management on branch `feature/refund-management`; migration 16 NOT applied
- **Where the work is:** sessions 53–54 (DEC-097, DEC-098) committed on `feature/refund-management` (pushed to origin, not merged). `main` and production are unchanged at `0daee0f`. **Migration 16 (`20261226000000_refund_settlement.sql`) is prepared but NOT applied to production**; apply it (SUPABASE_SETUP §1.14: pre-check → migration → post-check) before deploying this branch.
- **Validation (local, synthetic):** typecheck and clean build pass; `pnpm test` 210/210 (unit + PGlite database); browser Chromium 43/43; two targeted WebKit tests (STAT-LAYOUT-01, REFUND-01) pass; real PostgreSQL 17.12 suite 31/31 including refund section M1–M10, seven consecutive successful runs. Details in VALIDATION.
- **Owner review (screenshots and manual local testing, 2026-12-14):** dashboard responsive layout approved; refund list and 내 서재 layout approved. On TESTR001 the owner submitted a change-of-mind request as the customer; Studio showed the customer's explanation correctly; review and approval were completed; customer and operator screens both showed 환불 승인 · 송금 대기; the internal approval note did not appear on the customer screen. **Not yet tested by the owner:** recording a manual settlement (환불 완료) and the post-receipt remedy request → rejection scenario (TESTR002).
- **Pending UX improvements (owner feedback, not implemented):** simplify the customer refund instructions; adapt the optional explanation placeholder to the selected reason; remove the duplicated refund-status headings on the customer order page; make the difference between order status and refund workflow status clearer.
- **Deferred:** refund bank-account collection (nothing is stored, see COMMERCE); customer transactional email (not implemented).

## Refund review follow-ups (session 54, DEC-098) — committed on `feature/refund-management`; migration 16 still NOT applied
- **State:** on top of session 53's refund work; committed on the feature branch only (see wrap-up above), not deployed; no production data, schema or settings touched; CN-261213-2F06ACE7 untouched; no email or notification sent.
- **Fixed:** “건회” double units in Studio refunds (and three older “건건” in the expiry panel); metric groups now choose 4/2/1 columns from their own width (`lib/admin/stat-fit.ts`, container queries in `app/site.module.css`), so ₩374,700 no longer breaks at 901–1024 px with the sidebar; 내 서재 order cards use label/value rows with KST kept with its time.
- **Refund counts:** production SQL already reconciled (queue = 검토 대기 + 승인 · 송금 대기 = list 처리 중; see DEC-098 for exact definitions); the mismatch was only between two independent demo fixtures, now one. New PGlite REFUND-08 proves it on one dataset including a legacy migrated request and a late-deposit return.
- **Test tooling:** `PW_BROWSER=webkit pnpm test:browser …` runs in Playwright's WebKit (default stays Chromium); the operator test helper grants clipboard permissions in Chromium only. Mock: `metricsPatch`, `umamiStats` and `shop.refundMetricsPatch` (TEST ONLY large figures).
- **Next:** owner review of the local preview; then the session-53 rollout order (pre-check → migration 16 → post-check → deploy) once approved.

## Refund management and manual settlement (session 53, DEC-097) — committed on `feature/refund-management`; migration 16 NOT applied
- **State:** implemented and validated locally on top of `0daee0f`; not committed, pushed or deployed. No production data, schema, DNS, environment variable or email change. The owner's test order CN-261213-2F06ACE7 was not touched (nothing ran against production).
- **Migration 16:** `supabase/migrations/20261226000000_refund_settlement.sql`; state check `supabase/checks/refund_settlement_state.sql`; runbook SUPABASE_SETUP §1.14 (apply before deploying this code). Adds the `refunded` status, `refund_requests` / `refund_settlements` / `refund_notes`, `request_refund(p_order, p_reason, p_note)`, eight Studio functions, and a backfill of one `migrated` request per existing `refund_requested` order. Changes no existing order, receipt, consent, payment snapshot, confirmation or outbox row.
- **Customer:** order page shows the refund card (환불 요청 접수 / 환불 검토 중 / 환불 승인 · 송금 대기 / 환불 완료 with amount and KST transfer time / 환불 요청 거절 with the reason) and earlier requests; the request form has an optional note (16 px fields), the download-suspension notice and a required confirmation; “교재 받기” → “파일 받기”. 내 서재 shows the refund state per order.
- **Studio:** new 환불 section (list, state tabs, search, request-date range), 주문 상세 → 환불 panel with receipts vs attempts, consents, history, internal notes and the actions 검토 시작 / 환불 승인 / 요청 거절 / 송금 완료 기록 / 메모; 요약 refund cards; the queue's refund link opens 환불. The local review copy has `/demo/studio/<scenario>/refunds`.
- **Not done / owner decisions:** see DEC-097 and the session report: refund bank-account collection (proposal in COMMERCE, nothing stored), whether approved refunds may later be rejected (currently no), customer-note retention period, production rollout order, and customer emails (events identified only).

## Customer order screens: diary colour names kept together, notice versions in words (session 52)
- **Released 2026-12-14 as `0dd76ae`** (pushed `58050b2..0dd76ae`, normal push). Vercel status for the commit: pending → “success | Deployment has completed”. Production read-only check afterwards (signed out): `/`, `/books`, `/diaries` 200 with no notice ids in the HTML; `/library` and `/checkout/diary-000001` redirect 307 to login. The signed-in checkout, order and library pages were not viewed in production by the agent.
- **Release (2026-12-14, owner-reviewed on the local mock and owner-authorized):** one commit on `main` after `58050b2` (owner noreply identity, no AI co-author), a normal push to trigger Vercel. No migration, no production data change. Pre-release checks: clean `pnpm build` (no warnings), `pnpm typecheck`, `pnpm test` 195/195, full `pnpm test:browser` 41/41 (logs `test-logs/session52/release2-*.log`).
- **Scope:** the two UI follow-ups listed under DEC-082 below. Presentation only: no data, migration, payment, order, refund or download change.
- **1. Colour name split (“… 아쿠아 / 2027”):**
  - `KeepColours` (`components/ko-text.tsx`): the title unchanged, wrapping normally. Only a diary colour name with a space (from `diaryColours`: 더스티 블루, 로즈 베이지, 아쿠아 2027) becomes a `.keep` nowrap span. No nowrap on the whole title, no size change.
  - Used for the order page h1 (`Intro keepColours`), the 내 서재 order titles, and the checkout page h1, 선택한 색상, 상품 and 색상 rows, plus the inline checkout summary.
- **2. Internal notice ids on customer screens:**
  - Removed from customer text: “안내 버전 purchase-…”, “위 안내(버전 …)를 …”, the order page “구매 안내 동의: 버전 …”, “(버전 …)” and “최근 버전 …”.
  - Customer text now:
    - the notice line “YYYY년 M월 D일부터 적용” (activation date, Asia/Seoul; `noticeEffectiveLabel`);
    - agreement lines “위 구매 안내를 확인하고 주문합니다.” / “위 다운로드 안내를 확인했습니다.”;
    - order page lines “구매 안내 동의 · <time> KST” and “다운로드 안내 동의 N회 · 최근 <time> KST”;
    - the accepted-notice summary “… 보기 (YYYY년 M월 D일부터 적용)”.
  - **Unchanged:** the exact ids are still what is submitted and recorded (`consentDocument` hidden input, download request `consentDocument`, `consent_records.document_id`) and stay in the markup (`data-consent-version`, `data-notice-version`, `data-consent-document`). Studio still shows ids (operator screen); its preview shows the customer wording, with “활성화한 날부터 적용” for drafts.
  - `activeConsent` and the order page's accepted-notice read add `activated_at` (column exists, readable by customers already; no migration).
- **Verification (local mock, synthetic TEST ONLY diary “… 2027–2031 날짜형 · 아쿠아 2027”):**
  - The deployed HEAD `58050b2` (scratch worktree) was compared with the change on WebKit and Chromium at 320, 360, 375, 390, 430 and 1440 px. Screens: checkout, order (accepted notice open), 내 서재 and the paid order's download notice.
  - Before: the colour name split in 11 places (checkout rows at 320/390/430, order h1 at 375 in Chromium, library at 430), and ids were visible 84 times.
  - After: 0 of 60 colour-name occurrences split, 0 visible ids, no horizontal overflow.
  - Logs: `test-logs/session52/order-ui-before.log` and `order-ui-after.log`.
- **Checks:**
  - `pnpm typecheck` and `pnpm build` pass; `pnpm test` 195/195.
  - Browser (`pnpm exec playwright test -g "DL-01|CHECKOUT-01|DIARY-06|SELLER-01|NOTICE-01|NOTICE-02|EXPIRY-01|T02/T04|DIARY-04"`): the runner reported “Running 10 tests using 1 worker” and “10 passed (34.8s)”, log `test-logs/session52/order-ui-browser.log`.
    - The 10 test cases: T02/T04/T06/T12/T21 (one test whose title covers five acceptance IDs), DL-01, CHECKOUT-01, DIARY-04, DIARY-06, SELLER-01, NOTICE-01, EXPIRY-01, NOTICE-02 and STUDIO-DL-01.
    - Counted as acceptance IDs, that is 14 IDs in 10 tests. STUDIO-DL-01 ran because its title also matches the `DL-01` pattern.
  - Tests that matched the old id wording now check the customer text and assert the exact id through the hidden input / data attributes; NOTICE-UNIT-04 also covers `noticeEffectiveLabel`.
- **Owner to check:** a real order page and download notice on a phone; that the production notices' activation dates read as expected.

## Mobile fixes: homepage CTA, Studio summary cards, MFA code field, narrow header, homepage footer (session 52)
- **Release (2026-12-14, owner-authorized):** commit `58050b2` on `main` after `1b09666` (owner noreply identity, no AI co-author), a normal push. Vercel reported the deployment successful for that commit; production read-only checks afterwards matched (footer two columns from 900 px, bar hidden on load, no overflow at 320/375/430, signed-out `/studio` 307).
- **Owner screenshots:** not available to the agent. Each issue was reproduced locally instead:
  - HEAD `1b09666` (as deployed) was built in a scratch worktree and compared with the change on the same Supabase mock.
  - Engines: Playwright WebKit and Chromium.
  - Safari-like phone viewports: 320×568, 360×640, 375×553, 390×664 and 430×740, plus 1440×900.
- **1. Homepage CTA “손글씨 교재 둘러보기”:**
  - **Reproduced on HEAD:** the bar shows on load and covers the free-workbook card while that card is on screen.
    - Scrolling in 20 px steps, the bar overlapped the card at 9–18 of about 42 positions where the card was visible.
    - It fully hid “무료 워크북 살펴보기”, “12월호 살펴보기”, the issue cards' “자세히 보기”, diary cards and “다이어리 페이지”.
  - **Change:** new `components/mobile-cta.tsx`, rendered from `app/layout.tsx`.
    - The bar is hidden (`visibility: hidden`, fade only without reduced motion) while a section marked `data-cta-clear` is on screen. Marked in `app/page.tsx`: hero, the two cards, books, diaries.
    - Past those sections it shows again as the way back to the books.
    - It keeps its place in the layout, so the page still ends with the bar below the notice (UI-04).
    - It starts hidden; with no IntersectionObserver it stays visible as before.
  - **After (WebKit and Chromium, all five phone sizes):** card overlap 0 and card button covered 0; at the end of the page the bar is shown, and its top equals the notice's bottom.
  - Round 1 also added `scroll-padding-bottom` (`--mobile-cta-height` 75 px + safe-area inset + 12 px) and a bar `min-height`. These still keep focused links clear when the bar is shown.
  - **FUMIUNE “개발 이야기”:** the button carries `data-cta-clear-bottom`. The bar is hidden only while the button reaches into the bottom strip the bar occupies (the bar's measured height + 12 px). It is not marked for the whole section, which would also hide the bar at the page end.
    - Before (5 px steps through the section, 320/360/375/390/430, WebKit and Chromium): the bar overlapped the button for 26 steps, and a centre tap hit the bar for 20–21.
    - After: 0 overlap and 0 blocked taps, in both engines at all five widths. Chromium showed one apparent blocked step at 360, 375 and 390; there the button was only 0.4 px into the viewport, with the bar hidden.
    - The bar's state at 20 px steps over the whole page differs only at the 7–8 positions where the button is in the strip. It is still shown at the page end, below the notice.
    - Logs: `test-logs/session52/fumiune-before.log`, `fumiune-after.log`. Browser tests rerun: 8/8 (`browser-r3.log`).
- **Homepage footer (business/contact details):**
  - **Cause:** the homepage rule `body:has([data-concept="f"]) .footer p { margin: 13px 0 }` also matched each seller-detail line. That left 28 px between lines, against 2 px on other pages.
  - **Change (`app/site.module.css`, homepage only):**
    - detail lines have no margin and a 6 px gap;
    - at ≥ 900 px they form two columns filled top to bottom: business and registration on the left, address and contact on the right (4 px rows, 48 px between columns);
    - brand and navigation blocks, type, colours, wrapping, text and links are unchanged.
  - **Measured with every seller field set (TEST ONLY values via the mock's `shop.seller`), WebKit and Chromium:**
    - footer 378 → 251 px at 1440, 629 → 537 px at 320, 543 → 451 px at 375–430;
    - the footer's text and link targets are identical before and after;
    - no horizontal overflow.
  - **CTA:** the `<footer>` is marked `data-cta-clear-bottom`. Before, the bar covered footer text and links at about 400 of the 5 px scroll steps; after, at 0. It is still shown at the page end, below the notice.
  - **Owner screenshot discrepancy (resolved, 2026-12-14):** the owner's screenshots came from production (coconenne.net, then still `1b09666`). At that point nothing in this session had been deployed.
    - Production inspected read-only (Chromium): no seller-grid rule in its stylesheets; one column at 900, 1000 and 1440; 28 px between the four lines at every width; footer 378 px at 1440.
    - Working tree, clean rebuild (`rm -rf .next`), WebKit and Chromium: two columns of 568 px at 1440 (394 px at 900) with a 48 px gap; 4 px rows; 6 px gaps at 320–430; footer 251 px at 1440.
    - Production has the same four detail lines, so the change applies to the real details once deployed.
    - Logs: `footer-dom-production.log` (text snippets removed), `footer-dom-worktree-*.log`, `footer-clean.log`. Browser tests 7/7 (`browser-r5.log`).
  - Logs: `test-logs/session52/footer-before.log`, `footer-after.log`. Browser tests T01, AUTH-01 (×2), UI-04, UI-05, SELLER-01 and DIARY-03: 7/7 (`browser-r4.log`).
- **2. Studio summary:**
  - **Before:** with TEST ONLY figures (₩12,480,000, 1,248건, 1,532건, 2,817건) at ≤ 480 px, the two-column grid split the amount over two lines (“₩12, / 480,000”). No horizontal scroll appeared in either engine here: both break the number with `overflow-wrap: anywhere`. A browser that cannot break it would push the value past the card and the screen, which matches the owner's report. That was not reproduced.
  - **After:** one card per row up to 480 px. Every value is on one line and inside its card at 320–430 px. Desktop keeps 4 columns.
  - The mock gained a TEST ONLY `metricsPatch` control (`tests/support/mock-supabase.mjs`). It is absent by default.
- **3. MFA code field:**
  - **Cause:** Mantine's default input is 14 px, and iOS Safari zooms on focus below 16 px. The enrolment and challenge fields measured 14 px.
  - **Change:** `.mfaForm` inputs are 16 px at ≤ 720 px or with a coarse pointer. The viewport meta is unchanged (pinch zoom kept).
  - **After:** the fields measure 16 px. Desktop WebKit does not emulate focus zoom (scale 1 before and after), so the zoom itself still needs an iPhone.
  - **Not changed:** other Studio inputs (product, settings and filter forms) remain 14 px.
- **4. Header:** the signed-out header at ≤ 360 px (round 1: 28 px wordmark, tighter gaps and padding, “메뉴” on one line) still fits. The signed-in header (account avatar) fits at 320, 360 and 375 px on `/` and `/studio`, on HEAD as well.
- **Checks:**
  - `pnpm build` and `pnpm typecheck` are clean.
  - Reproduction script logs: `test-logs/session52/owner-before-webkit.log`, `owner-after-webkit.log`, `owner-after-chromium.log`.
  - Screenshots are in the scratchpad (not in Git); see the session report.
  - Existing browser tests T01, STUDIO-UI, UI-02, UI-04, UI-05, STUDIO-REVIEW, DIARY-03 and DIARY-04: 8/8 pass (`test-logs/session52/browser-r2.log`).
- **Needs the owner on a physical phone:**
  - the bar's fade while scrolling in iOS Safari and in KakaoTalk's in-app browser;
  - no zoom on tapping the code field;
  - the signed-in production Studio summary with live figures.

## Studio → 다운로드: who downloaded, how often, and the activity timeline (DEC-082)
- **Release (2026-12-13):**
  - Commit `88bdaf5` was pushed to main (owner noreply identity, no AI co-author) and Vercel reported success for that exact commit.
  - Production checks (headless Chromium, signed out, read-only): 15/15 passed (`test-logs/session51/prod-downloads-1.log`, screenshots in `review-shots/production-session51-downloads/`).
    - `/studio/downloads`, including `?view=activity&q=CN-261213-2F06ACE7` and a customer filter, redirects to login (307) with no identity in the response.
    - A signed-out `saved` report gets 401 before any database call.
    - The login page and `/diaries` at 1440 and 360 px have no overflow and no page errors.
  - **Not checked by the agent:** the signed-in Studio view (identity, search, totals and timeline for CN-261213-2F06ACE7). No authorized operator session was available, so this is left to the owner. Expected for that order: 1 order, 2 attempts, 2 receipts; the timeline shows 2 파일 받기 요청 and 2 파일 수신 완료 events and 0 PDF 저장 클릭, with the note that save clicks were not recorded before release. No orders, downloads, save events, notifications or data changes were made.
- **Owner production verification (2026-12-13, owner-reported, signed in; the agent did not view these screens):**
  - Studio → 다운로드 shows the customer's name and email correctly.
  - Test order CN-261213-2F06ACE7 shows 1 order, 2 attempts and 2 verified receipts.
  - Its timeline shows 2 requests + 2 receipts = 4 activities.
  - Historical PDF 저장 clicks show 0, as intended: no save history exists before release.
  - The owner confirmed the downloaded PDF opens and matches the selected diary.
  - **Record note:** CN-261213-2F06ACE7 is the owner's own test order with no actual bank transfer. Do not alter or delete its order, attempt, consent or audit records.
- **Remaining checks:**
  - PDF 저장 click tracking after release: the first real click should appear as one PDF 저장 클릭 event, with the 첫 기록 time shown.
  - Safari and real phones.
- **UI follow-ups (not started; no application change in this docs commit):**
  - The order title splits the colour name “아쿠아 2027” across lines. **Done (session 52, see above).**
  - Customer pages show internal notice version identifiers (e.g. in consent labels). Review what customers should see; recorded consent must still store the exact version. **Done (session 52, see above).**
- **New:**
  - A 사용자 column (name over email).
  - Search by name, email or order number, and a 결과 filter.
  - 사용자별 합계 with its scope line.
  - 시도 보기, which keeps the filters.
  - A 활동 기록 timeline (파일 받기 요청 / 파일 수신 완료 from the server, PDF 저장 클릭 from the browser) with precise KST times, both orders and paging.
  - The customer's 'PDF 저장' button now reports each click (fire and forget, one retry with the same id, silent on failure).
- **Migration 15: applied in production 2026-12-13 (owner-reported; the agent ran no production SQL).** The owner's after-check `supabase/checks/studio_download_customers_state.sql` returned exactly functions=true, save_table_rls=true, authenticated_calls=true, anon_calls=false, authenticated_calls_helpers=false, api_reads_table=false, save_events=0 (the expected values). The file is `supabase/migrations/20261225000000_studio_download_customers.sql` (runbook SUPABASE_SETUP §1.13); the pre-check output was not reported.
- **Files:**
  - Code: `lib/admin/downloads.ts`, `components/studio-views.tsx` (DownloadsView, ActivityTimeline, Pager `param`), `app/studio/[[...section]]/page.tsx`, `app/api/downloads/route.ts` (action `saved`), `components/download.tsx` (`reportSaves`), `app/orders/[id]/page.tsx`, `lib/commerce/errors.ts`, the demo fixture and page, and CSS.
  - Local mock: the four new RPCs.
  - Tests: `tests/studio-downloads.test.ts`, database DL-CUSTOMERS-01 and DL-ACTIVITY-01, the migration 15 check test, browser STUDIO-DL-01 and DL-01 (extended), `tests/review/downloads.review.ts` and `tests/support/download-fixture.mjs`.
- **Checks:** see VALIDATION, “Studio → 다운로드”.

## Catalog, grid and storefront wrapping release (2026-12-13)
- **Commits on main** (owner noreply identity, no AI co-author): `26ee7ec` (DEC-080 composition grid, DEC-081 catalog sidebar/panel, 필터 초기화, storefront wrapping) and `57135e9`. The production check of `26ee7ec` found the diary page heading wrapping as “다이어리 1년 / · 만년형” at 390 px (h1 and related-edition names were outside `Ko`; neither local audit read them). `57135e9` adds `Intro koTitle` (diary product pages only) and `Ko` on related names; the audits now read the h1 and two diary product pages. Before pushing `57135e9`: unit 187/187, typecheck, build, browser 40/40 (`browser-full-14.log`), storefront-wrap (now incl. product pages), diary wrap audit, catalog and grid review tests all clean.
- **Vercel:** success for both commits; coconenne.net served the new markup (checked by GET).
- **Production check of `57135e9`** (headless Chromium, signed out, GET pages and filter links only; no forms, orders, SQL or data changes): 77/77 (`test-logs/session51/prod-catalog-2.log`, screenshots `review-shots/production-session51-catalog/`).
  - /diaries at 390×844, 768×1024, 1000×800, 1440×900 and 1280×600: sidebar from 1000, panel below; 11 products; all images load; no overflow. Short window: sidebar sticks at 16 px and its last filter is reachable.
  - Desktop: 3년 + 날짜형 + 로즈 베이지 → 1 card; reload restores; back/back/forward/forward; removing 날짜형 leaves 2 cards, each opening a 3년 로즈 베이지 product; 필터 초기화 hidden with no filter, shown with one, quiet style, 44 px, focus ring by Tab, Enter resets to 11 and it disappears; empty result (만년형 + 2028년) and reset from it; card hover preview.
  - Phone (390, touch emulated): panel stays open while choosing; reset in the panel restores 11, panel stays open, reset disappears; “결과 1개 보기” closes and focuses the results; Escape returns focus to 필터.
  - Grids: diary-000044 (5년 날짜형) and diary-000007 (1년 만년형) at 1440/1000 two columns, 페이지 이동 bottom-left, 2월 29일 bottom-right on 000044; at 390 one column ending 페이지 이동 (, 2월 29일).
  - Wrapping at 390 and 1440 on /, /diaries, /books, /books/bimoji-monthly-01, /free-workbook, /fonts/fumiune and /products/diary-000007: no in-word breaks, no line starting with “·”, no dangling 수/것/때; images load; no overflow. No page errors or failed requests.
- **Not checked:** Safari/WebKit, real phones, signed-in pages. The pre-existing 2 px header overflow at 320 px remains.

## Session 51 follow-up: diary catalog sidebar and storefront wrapping (DEC-081; released 26ee7ec + 57135e9)
- **Catalog:** /diaries has a left filter sidebar from 900 px and a “필터” panel below it (`components/filter-panel.tsx`), sharing one filter model; URL-only state, same links and grouping. Grid: 3 columns only when cards stay ≥ 13.5rem, else 2.
- **필터 초기화:** the reset action (formerly “모두 지우기”) is a quiet text link with a small inline-SVG reset icon (`components/reset-icon.tsx`; the site has no icon library), set apart after the applied-filter chips and in the phone panel; shown whenever at least one filter is active (previously two or more), 44 px tall, keyboard focus ring; still links to `/diaries`. Catalog test checks its style, spacing, focus, keyboard and mouse reset of combined filters, full results restored, and that the panel stays open after reset.
- **Wrapping:** `.koProse` now on the public storefront pages (not Studio, checkout, account, orders, or the workbook order form); `Ko` on cards, workbook captions/usage and “-ㄹ 수 있습니다” ledes; `keepTogether` gained the “word ·” and “noun + number-counter” rules.
- **Checks:** unit 187/187, typecheck/build clean, browser 40/40, catalog and storefront-wrap review tests, diary wrap audit and composition grid re-run clean; after 필터 초기화: unit 187/187, typecheck, build, browser 40/40 (`browser-full-13.log`), catalog (`catalog-9.log`), grid and storefront-wrap re-run clean. Owner screenshots `review-shots/catalog-filters-owner-review/` (05–07 refreshed, 09–10 added).
- **Not done:** no commit, push or deploy; Safari and real phones not checked. The 320 px header overflow (2 px) remains, out of scope.

## Session 51 follow-up: “안에 담긴 구성” two-column grid (DEC-080; released 26ee7ec)
- **Change:** the section is a grid of at most two columns, decided by the list's width (two from about 1000 px; 768 px and phones stay single-column). Order fixed by item id in `lib/diary-previews.ts`: 기록 페이지, 하루·해마다, 시작할 때, 마지막에, 페이지 이동, then 2월 29일 (dated 2–5-year). No item spans both columns: desktop's last row is 페이지 이동 | 2월 29일, or 페이지 이동 alone on the left. Bullets replaced by subtle top rules. Wording, labels, phrase protection and every other section unchanged.
- **Checks:** unit 186/186, typecheck/build clean, browser 40/40, grid review test (11 editions × 5 widths) and wrapping audit clean. Desktop section 435 / 459 px vs 479 / 590 px live (1년 만년형 / 5년 날짜형, 1440 px). Screenshots `review-shots/diary-contents-grid-owner-review/`.
- **Not done:** no commit, push or deploy; Safari and real phones not checked.

## Diary lower-sections release (2026-12-13)
- **Released:** `c314902` (DEC-079), author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer, pushed to `origin/main` from `bb652f1`; Vercel commit status `success`. Written after the release and left uncommitted.
- **Production check by Claude** (https://coconenne.net/products/diary-000007, signed out, read-only; Playwright headless Chromium shell 148, deviceScaleFactor 2, touch emulation below 768 px; `test-logs/session51/production-check-51-sections.log`, screenshots `review-shots/production-session51-sections/`): 100 passed, 0 failed.
  - 22 widths: 360, 430, 768, 1440, plus 400–480, 580–600, 740–760 (around the old 745 px break), 1000, 1280 and 1920. At every width “페이지를 누르면 크게 볼 수 있습니다.” is one line. 구성 and 미리보기 text, measured per block across text nodes, has no dependent noun starting a line, no break inside a word, short dot-joined word or short quoted name, and nothing wider than the viewport.
  - Screenshots at 360, 430, 768 and 1440 px reviewed visually.
  - At 360 and 1440 px: ₩10,000 and 구매하기 → `/checkout/diary-000007`; the viewer opens, pages and closes; 5 preview images load; the 세이지 swatch opens diary-000010 with its colour label, exact-colour preview label, ₩10,000 and `/checkout/diary-000010`, intro kept, sections still clean. Signed-out checkout → 307 login with the exact `next`. No page errors, 4xx/5xx or non-GET requests.
  - **Not checked:** Safari/WebKit, real phones, the Chrome app, signed-in checkout. The 320 px header overflow (pre-existing) was left as instructed.

## Session 51 follow-up: diary lower sections (DEC-079; released as `c314902`)
- **Reported:** live 1년 만년형 preview introduction ended “크게 볼 / 수 있습니다.” at every desktop width ≥ 745 px. Cause: one long paragraph, and the DEC-078 rule kept “수 있습니다.” but not its verb; the DEC-078 audit missed breaks at span boundaries (now fixed).
- **Change:** the action sentence is its own line; 구성 items show a bold label and one line per sentence (labels added: 2월 29일, 페이지 이동); the -ㄹ 수 있다 construction, short quoted names and dot-joined words are kept whole within a 15 em cap; `text-wrap: pretty` on diary prose. Intros unchanged.
- **Checks:** unit 185/185, typecheck/build clean, browser 40/40, audit 11 editions × 6 widths all 0 (released: 93 / 120 / 55), 320–1920 px scan clean. Screenshots `review-shots/diary-section-wrapping-owner-review/`.
- **Not checked:** Safari and real phones.

## Korean wrapping release (2026-12-13)
- **Released:** `d95e062` (wrapping and headless test browsers) and `bb652f1` (CSS scoping fix for a regression found in the live check of `d95e062`), author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer, pushed to `origin/main`; Vercel commit status `success` for both. This entry is written after the release and left uncommitted.
- **Production checks by Claude (signed out, read-only; Playwright headless Chromium 148 shell at 1440×900 and 360×780 with touch emulation; `test-logs/session51/production-check-51-wrap.log`, screenshots `review-shots/production-session51-wrap/`):** 76 passed, 0 failed, on 6개월 만년형 (diary-000052), 1년 만년형 (diary-000007) and 5년 2027–2031 날짜형 (diary-000044):
  - No breaks inside words, colour names or kept phrases. Kept phrases render like the surrounding text, and the headlines have exactly the approved lines. No horizontal overflow; copy (textContent) identical to `lib/diary-intros.ts`.
  - Colour labels, previews and captions match the manifest; all preview images load. Prices ₩5,000 / ₩10,000 / ₩30,000. 구매하기 → each SKU's own checkout; signed-out checkout → 307 login with the exact `next`. Footer seller/support present.
  - At 360 px, a swatch tap opens the same edition's other SKU with the intro kept and label, exact-colour previews and checkout following; the viewer opens, pages and closes. The workbook page has no diary wrapper. No page errors, 4xx/5xx or non-GET requests; no orders or other writes.
  - **Not checked:** Safari/WebKit, real iPhones or other phones, Chrome app (only the headless Chromium shell), signed-in checkout.

## Session 51 follow-up: Korean wrapping on diary pages (DEC-078; released as `d95e062` plus a CSS scoping fix)
- **Change:** diary product pages break Korean lines only at spaces (`.koProse`, diary pages only) and keep short units on one line — colour names, dates, page labels, numeral + counter, verb + auxiliary (`lib/korean-wrap.ts`, `components/ko-text.tsx`, `PreviewGallery koText`). Text, copy, column widths, grid rows and controls unchanged; workbooks, checkout and Studio untouched.
- **Test browsers:** Playwright now uses its bundled headless shell (no Dock icon) instead of the installed Chrome app; `PW_CHANNEL=chrome PW_HEADED=1` for a visible run. AUTH-01 and AUTH-01/T18 no longer launch their own Chrome. PRODUCT-03 centres the 관리 link before measuring the scroll position (headless-shell font metrics).
- **Checks:** unit 182/182, typecheck and build clean, browser 40/40 headless, wrapping audit 120 → 0 kept-unit breaks with no overflow at 360–1440 px (details in VALIDATION). Owner screenshots: `review-shots/diary-wrapping-owner-review/`.
- **Regression and fix:** `d95e062` made kept phrases inside headline lines and feature titles inherit two descendant `span` rules, which added an extra headline break (6-month) and changed weights in feature titles. The follow-up commit scopes those rules to direct children, and the audit now checks that kept spans look like their surroundings (see VALIDATION).
- **Not checked:** WebKit/Safari and real phones.

## Diary hero and introductions release (2026-12-13)
- **Released:** commit `317d6ed` (author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer), pushed to `origin/main` as a fast-forward from `d184249`; Vercel commit status `success`. This entry is written after the release and is not in that commit. Validation reused as recorded (unit 179/179, typecheck/build clean, browser 40/40 before the same-year summary wording change, DIARY-07/unit/build after it); no code changed after those runs.
- **Production checks by Claude (signed out, read-only, Chrome; `test-logs/session51/production-check-51-hero.log`, screenshots `review-shots/production-session51-hero/`):** 470 passed, 0 failed; no page errors, 4xx (other than the browser's favicon request) or non-GET requests.
  - All 55 SKUs: the introduction (headline, body, closing, three features, summary) equals `lib/diary-intros.ts` for the edition named in the H1; all 11 editions seen; previews and colour labels as the manifest; price equals the approved duration rate (₩5,000…₩30,000); 구매하기 → own checkout; no seller card or inline order form; 5 swatches, each linking to one of the edition's other four colours.
  - Colour change on 1년 만년형 (diary-000007 dusty blue → diary-000010 sage): introduction kept; colour name, “선택한 색상”, cover, exact-colour preview label and checkout href follow. 360 px swatch tap opens the oatmeal SKU of the same edition.
  - 1440 px: rows aligned on all 11 default SKUs (row 1 538 px, row 2 146 px), nothing clipped. 360 px (touch emulation) on five editions: cover → colour → intro → purchase, no horizontal overflow.
  - Footer shows seller and support details. Viewer opens, moves with arrow keys and closes; 103/103 preview files served. Signed-out checkout → 307 login with the exact `next`; 구매하기 lands there; missing → 404. Workbook pages (01, 02, 12) load with previews and viewer; a workbook checkout slug goes to its page.
  - **Not checked:** signed-in production checkout (no authorized session; owner to resume at https://coconenne.net/products/diary-000007), real phones, browsers other than Chrome.

## Session 51 follow-up: editorial diary introductions (DEC-077; owner-approved release 2026-12-13)
- **Change:** the introduction cell of each diary edition (opposite the cover) shows reviewed Korean copy — headline, short body, closing line — plus up to three feature blocks and a quiet summary line, all inside the DEC-076 two-row grid (column widths and row alignment unchanged; natural heights; mobile order unchanged). Copy: `lib/diary-intros.ts`; final text for all 11 editions: `docs/DIARY_INTROS.md`. Feature blocks/summary derive from the inspected manifest. Database descriptions untouched; unmatched products keep them.
- **Checks:** unit 179/179 (new `tests/diary-intros.test.ts` INTRO-01…05), typecheck and build clean, full browser suite 40/40 (`browser-full-4.log`), then DIARY-07 again after a one-line summary wording change (`browser-diary07-3.log`). Owner review: `review-shots/diary-layout-owner-review/` (01–04 desktop hero close-ups, 05–07 360 px heroes, 08 colour selected, 09 desktop viewport).
- **Owner approval:** the owner reviewed the desktop/360 px screenshots and approved the design and copy for release.
- **Not done:** no production SQL, data change, upload, order or notice change.

## Session 51 follow-up: diary hero layout (DEC-076; owner-approved release 2026-12-13, with DEC-077)
- **Change:** diary edition pages use one grid with two aligned rows in the usual column widths — cover | 소개, 색상 | 구매. Compact swatches (published colours of the edition only; selected = ring + check + name; links to exact SKUs; keyboard focus ring; 44 px targets). Compact purchase card (price, 구매하기, one short line). No seller card on diary product pages (footer keeps seller/support details). Colour-navigation explanation removed. Phones: cover → 색상 → 소개 → 구매.
- **Files:** `components/diary-options.tsx` (`DiaryChoice`, `ColourSwatches`, `PurchaseGuard`), `components/diary-purchase.tsx`, `app/products/[slug]/page.tsx`, `app/site.module.css`; tests `tests/prototype.spec.ts` (new DIARY-07; SERIES-00/DIARY-04 updated), `tests/review/diary.review.ts` (REVIEW_SET=diary-layout).
- **Checks:** unit 174/174, typecheck and build clean, browser 40/40 (`test-logs/session51/browser-full-3.log`). Review captures with real covers: `review-shots/diary-layout/`; owner set `review-shots/diary-layout-owner-review/` (01-desktop, 02-mobile, 03-color-selected).
- **Not done:** no production SQL, upload, data change or order.

## Session 51 release (2026-12-13)
- **Released:** commit `d184249` (author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer), pushed to `origin/main` as a fast-forward from `b184a92`; Vercel commit status `success`. This entry is written after the release and is not in that commit.
- **Production checks by Claude (signed out, read-only, Chrome; `test-logs/session51/production-check-51.log`, screenshots `review-shots/production-session51/`):** 218 checks passed.
  - All 55 diary SKU pages: 200; previews equal the manifest's set for the edition named in the H1 and the selected colour (all 11 editions seen); labels “고른 색상 · X” / “X 색상 견본” as planned; page labels “N쪽 중 M쪽”; no bank, depositor, agreement or order form; 구매하기 → `/checkout/<own slug>`; undated contents name no year.
  - All 103 preview files served as `image/jpeg`.
  - `/checkout/diary-000001` and `diary-000055` signed out → 307 `/login?next=%2Fcheckout%2F<slug>`; clicking 구매하기 lands on that login URL (stopped there); `/checkout/diary-999999` → 404; `/checkout/bimoji-monthly-12` → 307 to its workbook page.
  - 1440 and 360 px: all images load, no horizontal overflow; the viewer moves 4 → 5 with the arrow key and closes on Escape (incl. the 29 February page); 360 px touch emulation: tap opens the viewer, thumbnail tap selects.
  - Workbooks `/books/bimoji-monthly-12`, `-01`, `-02`: 200, 4 previews each, viewer opens, no checkout link; they show 판매 준비 중 (existing production state), so the inline workbook order form could not be exercised signed out.
  - Page errors: none. One console 404 is the browser's automatic `/favicon.ico` request (the site has none; not new).
  - **Not checked:** signed-in production checkout (no authorized signed-in session available to Claude; left to the owner), real phones, browsers other than Chrome.

## Session 51: diary interior previews and a separate checkout (DEC-075; owner-authorized release 2026-12-13)
- **Previews:** 103 whole pages from the owner's diary PDFs (owner-authorized; sources only read, SHA-256 55/55 equal to `상품표지/manifest.csv`) in `public/previews/diary/`. Each of the 11 editions has 5 pages: 사용 안내, 목차, first month index, first daily page and closing page. Dated 2–5년 also have 29 February, making 6. Pages come from one sample colour (the edition's default card colour), and the daily page comes from every colour's own file. Every page is labelled “고른 색상 · X” or “X 색상 견본”. Manifest with source hashes, page numbers, expected text and captions: `lib/diary-previews.ts`. Re-render: `node scripts/diary-previews.mjs` (macOS, PDFKit; stops on any mismatch). Page table and inspection: VALIDATION “Diary interior previews and checkout (session 51)”.
- **Product page (diaries):** cover, introduction, colour, price, **구매하기** (a link to `/checkout/<slug>`) and the seller card. Then 안에 담긴 구성, 내지 미리보기 (the workbook viewer, now with per-item page size and a colour note), 파일과 이용 안내, related editions. The bank, depositor, notice and order form are gone from the product page.
- **Checkout `/checkout/<slug>`:** login required, with the exact path returned through login. Same readiness, price, notice and accounts as before (`lib/commerce/purchase-state.ts`); shows the SKU, period, colour, cover, exact price and a manual-transfer note; the existing form with the notice's own headings plus the full scrollable text; keyed by SKU and notice version. `placeCheckoutOrder` shares all checks with `placeOrder`; `place_order` is unchanged. Workbook pages keep their inline form. No migration or env var.
- **Checks (final, after the refinement):** unit 174/174, typecheck and build clean, browser 39/39 (`browser-full-2.log`), all 103 previews byte-identical to a fresh render from the hash-checked sources (`diary-previews-verify.log`); earlier run also (new DIARY-06; SERIES-00, DIARY-03, DIARY-04 and CATALOG-03 updated to the new flow), review captures with real covers in `review-shots/diary-previews-checkout/`. Details in VALIDATION.
- **Release refinement:** the checkout's product card is the single summary; the form starts with 입금할 은행 and 입금자명 (heading 입금 정보, no repeated product/amount/method/deadline rows); the transfer note is three short steps including the 24-hour rule once. Verified with a full-length TEST ONLY notice supplied as the mock's active notice, collapsed and expanded, 1440 and 360 px.
- **Replacing a diary PDF:** previews do **not** follow the uploaded file automatically. After replacing a source PDF, update its hash/expected text in `lib/diary-previews.ts`, re-run `node scripts/diary-previews.mjs`, review the pages and commit them (DEC-075).
- **Limitations:** previews are tied to the SKU by catalog metadata (series + duration + format + whole period), not by the uploaded file's hash, which the public catalog does not expose. Shared pages show the sample colour, as labelled. No “already ordered” hint on checkout: a repeated order still opens the existing order, as before. Real PostgreSQL not rerun (no SQL changed). Touch was emulated in Chrome only. The preview images add 12.9 MB to the repository.
- **Not done:** no production SQL, upload, order, price/status/membership/notice change or notification. Real PostgreSQL suite not run (needs a disposable cluster; no SQL changed).

## Session 49: diary editions as separate products; Studio button polish (DEC-073; released, see the release entry below)
- **Owner-reported production state (2026-12-12; not queried by the agent):** all 55 diary SKUs are explicitly in the `coconenne-diary` series, priced at the approved duration rates and published. Bulk publication reported 54 changed and 1 already published.
- **Change:** customers now see 11 diary products instead of one series card — 6개월 만년형, and for 1–5년 a 날짜형 (by record period) and a 만년형 product; colour is the only option inside a product. Other editions appear as a separate related-products list. Wording 날짜형/만년형 replaces 날짜 있음/없음 on customer pages. One grouping implementation serves `/diaries`, the homepage and the product page. No migration; no production data touched.
- **Studio:** bulk panel buttons have one size and spacing per row; labels 공개로 변경…, 준비 중으로 변경…, 보관으로 변경…, and the drawer's “공개로 변경”. Authorization and bulk semantics unchanged.
- **Checks:** `pnpm test` 167/167, typecheck and build clean, full browser suite 38/38 (Chrome, local mock). Review captures `review-shots/diary-editions/` (desktop and 360 px). Real PostgreSQL not rerun: no SQL changed. Details in VALIDATION “Diary editions (session 49)”.
- **Not done:** no commit, push, deploy or production SQL. After deployment the live `/diaries` should show 11 products; check it signed out.
- **Heading (owner decision):** a grouped diary's detail page uses the shared product name as its H1 and browser title, with “선택한 색상 …” beneath. Database titles, SKUs, checkout targets and order snapshots are unchanged; the order form's 상품 row still shows the SKU's own title. Standalone or ambiguous products keep their own title.
- **Checks after the heading change (new runs):** `pnpm test` 167/167 (`unit-2.log`), typecheck and build clean (`typecheck-2.log`, `build-3.log`), full browser suite 38/38 (`browser-full-3.log`; DIARY-04 and SERIES-00 now assert the H1, the selected-colour line and the browser title through colour switches, keyboard and related-product navigation, and that a standalone diary keeps its own title).

## Session 50 release (2026-12-13)
- **Released:** commit `b184a92` (author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer), pushed to `origin/main` as a fast-forward from `5bd4381`; Vercel commit status “success — Deployment has completed”. No migration, environment variable or production SQL; no product data, price, publication, membership, notice or asset changed; no order, upload or notification.
- **Production checks by Claude (signed out, read-only, Chrome; `test-logs/session49/production-check-50.log`, screenshots `review-shots/production-session50/`):**
  - `/diaries`: 11 cards with the expected names and prices (₩5,000–₩30,000 by duration). The default colours vary (오트밀, 더스티 블루, 로즈 베이지, 세이지 in rotation), and each card's default image is the cover shown on its linked SKU page.
  - Hover on each of the 11 cards: the preview image equals the cover of the same product's 아쿠아 2027 SKU (found through that product page's colour link). The preview turns on, turns off on leave, and the card link is unchanged during hover. Before hover each card loads one image.
  - `?colour=dusty_blue`: 11 cards, each showing and linking to the dusty blue SKU's own cover, with no preview on hover.
  - Homepage at 1440 and 360 px: the 3 diary covers stay within their frames, with no horizontal overflow.
  - 360 px touch context (emulated): the first tap on a card opens its default SKU.
  - No page errors.
  - **Not checked:** real phones or tablets, browsers other than Chrome, signed-in pages.

## Session 50: diary card covers — varied defaults and aqua hover preview (DEC-074; owner-authorized release 2026-12-13)
- **Change:** diary edition cards on `/diaries` and the homepage show a fixed, varied everyday colour per product (sage/oatmeal/dusty_blue/rose_beige) instead of the first listed SKU. Desktop hover or keyboard focus previews the same product's aqua_2027 cover, and leaving restores the default. With a colour filter active, the card shows and links to that colour without a preview. Touch has no preview. Card links, names, prices and checkout follow the default SKU. Code: `lib/commerce/diary-series.ts` (`preferredColour`, `defaultMember`, `catalogCards` preview), `components/diary-card-cover.tsx`, `components/storefront.tsx`, `app/page.tsx`, `app/diaries/page.tsx`, CSS `.cardCover`/`.cardPreview`.
- **Visible effect in production after deploy:** the card links change from the aqua SKU (the first orderable in display order) to each edition's default colour; e.g. 1년 · 2027 날짜형 opens oatmeal. No data changes; no migration.
- **Checks:** `pnpm test` 168/168, typecheck and build clean, full browser suite 38/38 (Chrome, local mock). Details in VALIDATION “Diary card covers (session 50)”. Screenshots `review-shots/diary-editions/09`–`14`.
- **Visual verification with exact covers:** the review fixture now uses each SKU's own cover from the owner's folder, matched by manifest and SHA-256 (55/55, no mismatch), uploaded only to the local mock. This found and fixed a homepage bug: the preview wrapper made covers render at full size over the card text (`app/concept-f.module.css`). Browser 38/38 after the fix. Screenshots `review-shots/diary-editions/09`–`14`.
- **Not done:** no commit, push, deploy or production SQL. Not tested on real touch devices or other browsers (touch emulated in Chrome).

## Session 49 release (2026-12-13)
- **Released:** commit `5bd4381` (author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer), pushed to `origin/main` as a fast-forward from `c2767df`; Vercel commit status “success — Deployment has completed”. No migration, environment variable or production SQL; no product data, price, membership, status, notice or asset changed; no order or notification.
- **Production checks by Claude (signed out, read-only; `test-logs/session49/production-check.log`):**
  - `/diaries` → 11 product cards with the shared names; `?duration=12` → 2 (1년 · 2027 날짜형, 1년 · 만년형); `?duration=6` → 1. Card prices ₩5,000 / 10,000 / 15,000 / 20,000 / 25,000 / 30,000 by duration.
  - For each colour filter (5 colours × 11 cards = all 55 SKUs): the card opens a SKU whose page shows “선택한 색상 <that colour>”, the same colour as current, only a 색상 option group with 4 links, all to SKUs with the same heading; the browser title carries the name and colour. Each edition: 5 SKUs, one heading, one 결제 금액 (signed-out purchase card), 10 related products.
  - Homepage diary links: 1년 · 2027 날짜형, 1년 · 만년형, 2년 · 2027–2028 날짜형 (“색상 고르기”).
  - Signed-out guards: `/studio`, `/studio/products` (also `?edit=`), `/studio/products/diary-000001`, `/new`, `/bulk`, `/series`, `/library` → 307 to `/login?next=…`; `/admin`, `/demo`, an unknown product → 404. `/`, `/free-workbook`, `/books` → 200.
  - Chrome at 1440 and 360 px (`/diaries`, `?duration=12`, two product pages, `/`): no horizontal overflow, no broken images, no page errors. Screenshots `review-shots/production-session49/`.
  - **Not checked in production:** signed-in ordering form and colour-switch interaction (the signed-out page shows a login prompt instead of the form; tested locally in DIARY-04), signed-in Studio, other browsers, real phones.

## Session 48: release of sessions 45–47 (DEC-069–072)
- **Owner-authorized release** of the diary series and option selection, the reviewed duration-price tools, three-stage bulk registration with progress, recovery and batch management, the product-list filters, workbook language metadata and bulk status actions, the clean Studio URLs with authorization checks, and the final reviewed UI refinements (exact bulk-action counts; "전송 완료 · 서버 응답 대기").
- **Production database (owner-reported SQL output, 2026-12-12; the agent ran no production SQL and did not rerun migrations):**
  - Migration 12: `diary_series_state` → `true, 2, true, true, false, true, 0`.
  - Migration 13: `import_batches_state` → `true, 6, true, false, 0`.
  - Migration 14: `language_columns true, languages 6, authenticated_sets_language true, anon_sets_language false, products_with_language 0, workbooks_without_language 12`.
  - `supabase/verify.sql`: the full output matched all 88 expected values.
  - Row counts after migrations 12–13: `products 67, published 1, priced 13, orders 0, active_notices 2`.
- **Validation reused (app code unchanged since):**
  - `pnpm test` 166/166; full browser suite 38/38 (Chrome, local mock); typecheck and build clean (VALIDATION, session 47 and "Final UI review findings").
  - Real PostgreSQL 17.12: 3/3 runs passed (21 checks each, including the new L5) **before** the final UI-only changes: the bulk-action wording, the upload acknowledgment state and a comment-only edit in migration 14. Those changes touch no SQL behaviour, and the PostgreSQL runs were **not** repeated after them.
- **Not changed by the release:** prices, series membership, language fields, product statuses, notices, assets. No PDF uploaded, nothing published, no order created, no notification sent.
- **Free workbook:** remains a fixed page outside the product catalog; no product is created for it.
- **Released:** commit `c2767df`, author `Byungjin Choi <201077343+lunalism@users.noreply.github.com>`, no co-author trailer. Pushed to `origin/main` as a fast-forward from `7f2ca66`; Vercel commit status "success — Deployment has completed". This post-release record is committed with the next change (no docs-only commits).
- **Production checks by Claude (2026-12-12, signed out, read-only; no order, notification or data change):**
  - **Plain HTTP:**
    - 200: `/`, `/diaries`, `/diaries?duration=12`, `/products/diary-000001`, `/books`, monthly issues 01 and 12, `/free-workbook`, `/fonts/fumiune`, `/login`.
    - `diary-000001` is published at ₩10,000 with the order form and no 판 고르기 (no series assigned yet); `/diaries` and the homepage show ₩10,000.
    - Draft products (`diary-000002`, `diary-000055`, `handwriting-000001`) → 404. No `/studio` link or analytics on the homepage.
  - **Signed-out guards:** each → 307 to `/login?next=…`:
    - `/studio`, `/studio/products`, `/studio/products/diary-000001` (also with `?tab=pdf`), `/studio/products/new`, `/studio/products/bulk`, `/studio/products/bulk/<uuid>`, `/studio/products/series`, `/library`.
    - The login return path is path-only, as before this release. `/studio/products?edit=…` and filter queries return to `/studio/products` after login, and the edit-route path is kept.
  - **Removed routes:** `/admin`, `/demo`, `/demo/studio/populated`, `/api/cron/delivery-cleanup` → 404.
  - **Headless Chrome at 1440 and 360 px** (`/`, `/diaries`, `/products/diary-000001`, `/free-workbook`, monthly issue 01): no horizontal overflow, broken images or page errors. The only outside host is the project's Supabase storage (cover image). `/diaries` at 360 shows the compact 필터 bar. Screenshots were reviewed and are not kept in the repo (the footer shows seller details).
  - **Not checked in production:** signed-in Studio, including the canonical redirect of old `?edit=` links after sign-in (browser-tested locally only), bulk registration, batches, series/prices, language editing and bulk status.


## Session 47: Studio registration UI finished to the reviewed design, product-list bulk status, structured filters, workbook languages, clean URLs (DEC-071, DEC-072; local, uncommitted, on top of sessions 45–46; needs migrations 12, 13 and 14)
- **Kept:** all session 45–46 work (diary series and prices, migration 12; durable batches, migration 13). No migration is applied anywhere.
- **Schema (owner-approved additions, DEC-072):** migration 13 (unapplied) extended in place with `private.publish_blocker` (the one publish rule) and `studio_set_products_status`; `studio_publish_products` now calls it. **New migration 14** `supabase/migrations/20261224000000_workbook_languages.sql` (unapplied): `product_languages` vocabulary, `products.target_language` / `explanation_language` (workbooks only), `studio_set_product_language`. It writes no product row. The visual work (DEC-071) needed no schema change. Real PostgreSQL: see VALIDATION.
- **Studio → 상품 (DEC-072):**
  - Filters: structured and contextual (common; diary; workbook languages and 월호, each with 미설정), URL-backed with server-side counts and chips; 25 per page; a phone filter button.
  - Selection: bound to the filter scope, with page and all-matching choices kept explicit.
  - Bulk 공개 / 준비 중 / 보관: an exact preview, a database re-check at apply time, per-product outcomes, "결과 확인 필요" with a safe resend. Archiving keeps orders, purchased access and download history (inspected and tested).
  - Language editing: a reviewed selection, never inferred.
  - Edit route `/studio/products/<slug>`, with old `?edit=` links redirected.
  - Canonical URLs, back/forward, and close-to-list without extra history entries.
- **Owner step after migration 14 and deploy:** enter the confirmed languages for the 12 monthly workbooks (학습 언어 일본어, 설명 언어 한국어) in Studio, as SUPABASE_SETUP §1.12 step 6. The free Japanese workbook is a fixed page (`lib/catalog.ts`), not a product row: it is outside the product-language editor, and no product is to be created for it.
- **Final review findings:** the bulk-status preview names exactly what is sent ("선택한 4개 검사·공개"; every selected product is re-checked by the server), and results say "보낸 N개: …". Uploads show "전송 완료 · 서버 응답 대기" between the last byte and storage's answer; 서버 검증 starts only after that answer (browser PRODUCT-07, including a lost storage answer). See VALIDATION "Final UI review findings".
- **Performance work:**
  - Review rows are memoised, with key→file maps and per-render validation caching.
  - Duplicate detection and preparation share one SHA-256 cache.
  - Measured on 55 and 300 synthetic items; see VALIDATION.
- **Bulk registration** (`/studio/products/bulk`), as DEC-071:
  - **A. 파일 준비:** styled pickers; a concise “파일 맞추기” tally with a ✓/!/✕ icon and words on every tone; a partial CSV import stated as “N행 가운데 M행을 가져왔고, K행은 제외했습니다.”, with excluded lines listed and acknowledged before review and save; CSV details collapsed; a bounded selected-file browser (switch, search, filters, pages, copy, size, linked product, labelled remove).
  - **B. 검토·수정:** compact rows; one row expands on request, with focus kept; evidence in a separate disclosure; explicit visible-versus-all selection scope; prices fill blanks only unless replacing is chosen separately.
  - **C. 등록 진행·결과:** count-led hero; separate product and transfer bars; a “결과 확인 필요” state with server reconciliation; HTTP-status-based upload failure codes with collapsed diagnostics; distinct success, partial, stopped and none outcomes.
- **Batch page** (`/studio/products/bulk/<batch>`): summary tallies plus tabs 등록 결과 / 시리즈·옵션 / 가격 / 공개. Series price scope is the whole series, with batch-outside products tagged and counted. Publication has its own selection. Cards replace tables.
- **Product drawer:** two-line title with “전체 제목 보기”; readiness “n/8 통과” with blockers and fix links, passed checks collapsed (all eight checks unchanged); client-side field validation with a linked error summary; values kept (and restored after a server refusal); unsaved-change guard extended to in-drawer links; the old broad rule paragraphs replaced by field descriptions.
- **Single product** (`/studio/products/new`): a result card replaces the form after creation (draft / cover / PDF / sale readiness; 상품 관리, 새 상품 등록); a partial result offers only the resume of unfinished steps with the same request id.
- **Customer `/diaries` at ≤720 px:** a “필터” disclosure with the applied and result counts, plus removable chips. URLs, desktop groups and series behaviour unchanged. Unavailable selections are kept and marked “지금 없음”.
- **Layout:** the sidebar measured at the top (103 px) and when scrolled (20 px) behaves as sticky. The mid-page sidebar in full-page images is a capture artefact (both full-page variants are kept for comparison), so its positioning is unchanged. Bulk and batch introductions shortened.
- **Code:** `components/studio-bulk-products.tsx`, `components/studio-batch-run.tsx`, `components/studio-batch.tsx`, `components/studio-series.tsx` (`part`), `components/studio-views.tsx`, `components/studio-drawer.tsx`, new `components/studio-product-form.tsx`, `components/studio-upload.tsx`, `lib/admin/batch.ts` (`uploadFailure`, `runOutcome`, `importTally`, `importSentence`, `unresolved`), `lib/commerce/errors.ts`, `app/diaries/page.tsx`, both bulk pages, `app/site.module.css`. Tests: `tests/batch.test.ts` (+3); browser specs updated for the new labels (see VALIDATION). Review captures: `playwright.review.config.ts`, `tests/review/`.
- **Test data (TEST ONLY, local mock only):**
  - **Fixture A** (`tests/review/fixtures.ts`): 55 synthetic diary editions (“하루를 모으는 다이어리 …” titles, all valid duration/format/colour combinations, approved prices). Descriptions are marked “(TEST ONLY 합성 소개)”; the PDFs are generated placeholders.
  - **Fixture A covers:** diary cover previews copied read-only from the owner's local `~/Documents/다이어리/상품표지` when present (this run), else from `public/covers/diary-*.jpg`. Workbook covers are never used.
  - **Fixture B:** long title, missing prices, a rejected CSV line, a same-name PDF from another folder, a typed/CSV conflict, a storage HTTP 500, a lost answer with an unreadable server state, stop and resume.
  - Nothing is written outside a temporary directory and the mock. Screenshots go to `review-shots/` (git-ignored).
- **Checks:** see VALIDATION “Studio registration UI (session 47)”.
- **Not done (as instructed):** commit, push, deploy, production SQL, price changes, uploads, product creation, publication, notice activation.
- **Remaining production steps:**
  1. SUPABASE_SETUP §1.10: migration 12.
  2. §1.11: migration 13.
  3. §1.12: migration 14, then `verify.sql` (88 values).
  4. Deploy this code (owner request).
  5. Owner, signed in: Studio checks and the confirmed language entry.

## Session 46: three-stage bulk registration, durable batches, publication (DEC-070; local, uncommitted, needs migrations 12 and 13)
- **Kept:** all session 45 work (diary series, bulk pricing, migration 12) and the uncommitted session 44 release record. Existing SKUs, files, order snapshots and authorization rules unchanged.
- **Bulk registration** (`/studio/products/bulk`): A 파일 준비 → B 검토·수정 → C 등록 진행·결과, as DEC-070. Missing prices never block drafts. Stop after the current product; retry of unfinished steps only; error report CSV.
- **Batches:** migration 13 `supabase/migrations/20261223000000_import_batches.sql` (not applied anywhere) records batches and items (no file bytes), a per-tab lease, and `studio_publish_products`. `/studio/products/bulk/<batch>`: recovery with reselected files (identity checked by name, size and SHA-256), current readiness, series editor scoped to the batch, selective publication with preview and per-product server re-check.
- **Fixed during testing:** a product with two lost answers in a row was reported failed without checking the server (now resolved from the server's state, up to three passes); a paused run refreshed the batch page, which sent an expired session to the login page and lost the explanation (now only finished/stopped runs refresh); the “reopened” notice showed during an active run; doubled numbering in the result list.
- **Code:** `components/studio-bulk-products.tsx`, `components/studio-batch-run.tsx`, `components/studio-batch.tsx`, `lib/admin/batch.ts`, `app/studio/products/batch-actions.ts`, `app/studio/products/bulk/page.tsx`, `app/studio/products/bulk/[batch]/page.tsx`, `app/studio/products/actions.ts` (batch-time actions return codes via `adminForAction()`), `lib/auth/session.ts`, `lib/commerce/errors.ts`, `lib/admin/paths.ts`, `components/studio-series.tsx` (`scope`), `app/site.module.css`; checks `supabase/checks/import_batches_state.sql`; `supabase/verify.sql` (81 values); mocks `tests/support/mock-shop.mjs`, `mock-supabase.mjs`; tests `tests/batch.test.ts`, database BATCH-01/02, browser PRODUCT-01/02/04/05 (updated), PRODUCT-06, SERIES-00; real PostgreSQL section L. The PostgreSQL runner now keeps its logs in `test-logs/postgres/` (git-ignored), because Playwright clears `test-results/` and deleted this session's first copies (full output kept in the scratchpad; see VALIDATION).
- **Checks:** see VALIDATION “Bulk registration batches (session 46)”.
- **Not done (as instructed):** commit, push, deploy, production SQL, price changes, uploads, product creation, publication, notice activation.
- **Remaining production steps:** SUPABASE_SETUP §1.10 (migration 12), then §1.11 (migration 13), then deploy; signed-in Studio checks by the owner.

## Session 45: diary options and series prices (DEC-069; local, uncommitted, needs migration 12)
- **Owner-reported production state (not independently checked):** all 55 diary editions registered as drafts with PDFs and covers uploaded; screenshots show one product passed file verification; notices `purchase-2026-12-12` and `download-2026-12-12` activated; `diary-000001` (1년 · 날짜 있음 2027 · 아쿠아 2027) published at 10,000원. The other 54 are not assumed priced or published.
- **Customer:** one diary series experience: 판 고르기 (기간 · 날짜 · 색상) on each member's product page; each option is a link to the exact published sibling SKU, so URLs are shareable and old SKU links keep working; unavailable combinations say “준비 중” / “날짜 없는 판만 있음” without link or substitute; the form is keyed by SKU and disabled while the next SKU loads. `/diaries` and the homepage show one series card (filters still apply) with a price range from orderable members only.
- **Studio → 상품 → 다이어리 시리즈·가격** (`/studio/products/series`): explicit membership (candidates / blocked with reasons / confirmation) and per-duration prices prefilled with the approved table, previewed per product; applying is refused if anything changed since the preview; retries are safe; nothing is published.
- **Migration 12** `supabase/migrations/20261222000000_diary_series.sql` (not applied anywhere): `products.series` + constraints, `catalog_sale()` with `series`, `studio_set_series`, `studio_series_prices`. Runbook: SUPABASE_SETUP §1.10. **Migrate before deploying** (new code reads `series` from `catalog_sale`).
- **Code:** `lib/commerce/diary-series.ts`, `components/diary-options.tsx`, `app/products/[slug]/page.tsx`, `components/storefront.tsx`, `app/page.tsx`, `components/purchase.tsx` (form keyed by slug), `lib/admin/series.ts`, `components/studio-series.tsx`, `app/studio/products/series/page.tsx`, `app/studio/products/actions.ts`, `lib/commerce/errors.ts`, `lib/admin/paths.ts`, `components/studio-views.tsx`, `app/site.module.css`; checks `supabase/checks/diary_series_state.sql`, `diary_series_rows.sql`; `supabase/verify.sql` (+5 values).
- **Checks:** unit/database 144/144, browser 34/34 (full suite, after all changes), typecheck and build; details in VALIDATION “Diary series (session 45)”.
- **Not done (as instructed):** commit, push, deploy, production SQL, uploads, production price changes, publication, notice activation.
- **Remaining production steps:** SUPABASE_SETUP §1.10, then (owner, signed in) assign the 55 members, apply prices, verify files, publish.

## Session 44: release of sessions 42–43 (DEC-068)
- **Released:** commit `7f2ca66` (“Studio bulk registration: CSV import and folder-by-folder file selection”), pushed to `origin/main` as a fast-forward from `bc5e510`; Vercel commit status “success — Deployment has completed”. No migration, no environment variable.
- **Validation used:** unit/database 134/134, browser 32/32 (full suite), typecheck and build — the full suite ran **before** the final CSS-only fix that wraps file names in the selected-file list at 360 px; after that fix the six affected browser tests (PRODUCT-01–05, DIARY-03) were rerun and passed. Real-file local preparation (session 43): 55 PDFs from 11 folders and 55 covers matched the real manifest, all 55 rows ready to save; nothing uploaded and no product created.
- **Signed-out production checks (plain HTTP, 2026-12-12):** `/`, `/books`, `/diaries`, `/diaries?duration=12`, `/free-workbook`, `/fonts/fumiune`, `/login`, monthly issues 01 and 12 → 200; `/studio/products/bulk`, `/studio/products`, `/studio`, `/studio/settings/notices`, `/library`, `/orders/<id>` → 307 to `/login?next=…` with the path kept (the login page keeps `/studio/products/bulk`); `/admin`, `/demo`, `/products/diary-000001`, `/api/cron/delivery-cleanup` → 404; no Umami or outside scripts; monthly issue still “판매 준비 중”; no `/studio` link on the homepage.
- **Not verified:** the signed-in bulk screen in production, real uploads and saving (owner). Recorded here after the release; committed with the next change.

## Session 43: file selection accumulates across folders (DEC-068; local, uncommitted, on top of session 42)
- **Change:** in 여러 상품 등록, each PDF or cover pick now **adds** to the selection (before: it replaced it), so the 55 diaries can be chosen folder by folder without copying or reorganising the source PDFs. Existing links, edits, confirmations and request ids stay. A file already selected (same name, size, modification time **and** SHA-256, computed in the browser only for that comparison; files over 200 MB are never merged) is not added again. A different file with the same name is added and flagged; every row using that name must be confirmed again, and saving is blocked until one of the two is removed. A cancelled picker changes nothing.
- **Removing:** “선택한 파일 보기·빼기” lists each file (size, modified time, linked row) with **빼기**, plus **PDF/표지 선택 모두 비우기**. If a removal would undo row links, a confirmation names the rows first; removed links must be chosen and confirmed again (CSV rows relink automatically, unconfirmed, when a single file with the exact name remains). Files of rows already uploaded cannot be removed.
- **Code:** `lib/admin/file-selection.ts` (merge, duplicate names, affected rows); `components/studio-bulk-products.tsx`; `app/site.module.css` (file list).
- **Real check (read-only, local mock, not saved):** the real `상품등록_manifest.csv`, the 55 real PDFs picked from their 11 folders one by one and the 55 covers in one pick → 55/55 PDFs and covers linked, one-step exact-link confirmation, review 55/55 “저장 가능”, nothing reserved or created. Source PDF hashes unchanged (55/55).
- **Checks:** VALIDATION “File selection across folders (session 43)”.

## Session 42: CSV import in bulk registration (DEC-068; local, uncommitted, on top of release bc5e510)
- **Studio → 상품 → 여러 상품 등록 → CSV 불러오기:** reads the chosen CSV in the browser into editable preview rows; files link only by exact name, in either order; nothing is reserved, saved or uploaded until the existing 검토하기 → batch confirmation → 준비 중 상태로 저장. Details and rules in DEC-068; workflow in SUPABASE_SETUP §7.
- **Code:** `lib/admin/csv-import.ts` (parser, manifest reader, merge plan, exact file match); `components/studio-bulk-products.tsx` (button, summary panel, per-row CSV panel with conflict choices, exact-name links and blocking checks; the bulk “분석 결과로 상품 행 만들기” no longer makes a second row for a PDF a CSV row names); `app/site.module.css` (summary panel; long file names now wrap in the suggestion panels — at 360 px the real names had widened the page to 423 px).
- **Registration manifest updated (owner-approved):** `~/Documents/다이어리/상품표지/상품등록_manifest.csv` — the 25 dated rows now have `month_from` 1 and `month_to` 12 (and `year_to` filled for 1-year editions), each after checking that its cover's printed 기록 기간 is exactly `<year_from>.01.01 - <year_to>.12.31` (25/25 matched). Undated rows keep years and months blank. Titles and descriptions unchanged (approved as defaults, subject to review). Prices blank.
- **Manifest ready for operator use:** the real CSV reads as 55 rows with no errors or warnings; all 55 PDF and 55 cover names exist exactly among the files in `~/Documents/다이어리` and `상품표지` (read-only check, nothing uploaded).
- **Checks:** VALIDATION “CSV import (session 42)”.
- **Not done (as instructed):** commit, push, deploy, production SQL, uploads, product creation, notice activation, publication.

## Session 41: diary release (DEC-067)
- **Owner clarification:** “아쿠아 2027 / aqua_2027 / 2027 AQUA EDITION” is a colour-edition label, not a dated format or product year. The wording decision and any hold for the six undated aqua editions are removed; all 55 editions follow the same registration and publication requirements. `manifest.csv` decision notes cleared (images unchanged). Parser tests keep asserting that `aqua_2027` sets no year or dated format.
- **Release:** sessions 39–41 (homepage, `/diaries`, product pages, file-name suggestions, five site covers, generic diary format line), plus the 2b7e7f1 deployment evidence (session 38). No migration, no environment variable. Code is unchanged since session 40, whose results apply: unit/database 126/126, browser 30/30, typecheck and build.
- **Released:** commit `bc5e510` pushed to `origin/main` (fast-forward from `2b7e7f1`); Vercel commit status “success — Deployment has completed”. Signed-out production checks (plain HTTP and headless Chrome, 2026-12-12): 26 public URLs 200 (pages, `/diaries?duration=6|12|60`, all 12 issues, the five diary covers); homepage has the diary section, the preparation note, the series note, six `/diaries?duration=N` links, five covers, the free-workbook and `/books` links and no `/products/` link; `/diaries` shows the 판매 준비 중 state, the guide and no filter bar; Studio routes (incl. products, bulk, notices), exact order and library → 307 to `/login?next=…`; `/admin`, `/demo`, `/products/diary-000001`, `/api/cron/delivery-cleanup` 404; monthly issues still not orderable; no Umami. Visual: homepage, `/diaries` and `/diaries?duration=12` at 1440 and 360 px — no horizontal overflow, no broken images, no page errors; screenshots reviewed (not kept in the repo: the footer shows the owner's seller details).
- **Registration manifest (draft, not registered):** `~/Documents/다이어리/상품표지/상품등록_manifest.csv` (UTF-8 with BOM), 55 rows: PDF file and path, matching cover, category, duration, dated/undated, years from the file name only (months blank), colour code and Korean name, proposed title and description (from each cover's own Korean lines plus the edition facts and usage scope; no dimensions or compatibility claims), price blank with “가격 확인 필요”, and the cover's printed 기록 기간 for dated editions as evidence only. Generated through Studio's parser, so the details equal what bulk registration suggests. Uncommitted here; committed with the next change.

## Session 40: 55 product covers prepared; diary format wording corrected (DEC-067; local, uncommitted, on top of session 39)
- **Covers:** `~/Documents/다이어리/상품표지` (owner folder, outside Git): 55 page-1 JPEGs, 900×1200 (all sources 600×800 pt, 3:4), 58,973–73,881 bytes (Studio cover limit 2 MB), each named exactly like its PDF with `.jpg`, plus `manifest.csv` (source path, cover file, source SHA-256 and size, cover size and SHA-256, cover top line, owner decision). Checks: all decode at 900×1200; page-1 text agrees with each name's duration and dated/undated; each cover's background is nearest its named colour; contact sheet reviewed (readable, no blank or swapped cover). Source PDFs unchanged (hashes match the session 38/39 records). The six undated aqua covers are extracted as-is; the session 40 “awaiting decision” notes were cleared in session 41 (colour-edition label). Nothing uploaded, registered or published.
- **Wording correction:** matching catalog details do not verify the uploaded PDF, so product pages and cards no longer state 600×800pt or link behaviour; the verified-edition match was removed. Product line: “디지털 다이어리 · PDF”; the card heading is now 이용 범위. The series note (600×800pt, links and bookmarks, app-dependent behaviour) appears only in the static introductions on the homepage and `/diaries`, scoped to “준비 중인 coconenne 다이어리 시리즈(6개월~5년, 55종)”. Registration steps no longer ask the operator to omit metadata.
- **Checks:** VALIDATION “Product covers and wording correction (session 40)”.

## Session 39: diary catalog, file-name suggestions and homepage (DEC-067; local, uncommitted, on top of release 2b7e7f1)
- **Release 2b7e7f1 (session 38) is deployed:** see the session 38 entry below for the commit, Vercel status and signed-out production checks. That evidence is recorded here for the first time in a commit, together with this change (no docs-only commits).
- **File-name suggestions:** `lib/admin/filename.ts` recognises the owner's diary series `coconenne_<N>year|6month_<dated_YYYY[_YYYY]|undated>_photo_<colour>` (no category word). It suggests the one active diary-kind category, duration, dated/undated, start/end year (dated only) and the colour verbatim. Compound colours (`dusty_blue`, `rose_beige`, `aqua_2027`) stay whole everywhere, so `aqua_2027` never sets a year; `YYYY_YYYY` reads as a year range. Ambiguous cases stay blank or are flagged: no diary category, several, an unknown colour, a duration/year conflict, or a partial shape. Operator edits, mapping confirmation and idempotent bulk registration are unchanged. The 55 real names give complete suggestions with no warnings (checked read-only against the folder).
- **Customer pages:** `lib/commerce/diary.ts` (durations, Korean colour names, format line, series note, representative covers); `components/diary-guide.tsx` (durations with available formats, date formats, colour swatches); `/diaries` gains a duration filter, colour names, a 고르는 법 guide and a preparation state with five example covers; catalog cards show “1년 · 날짜 있음 2027 · 세이지” and the format; diary product pages add an 이용 범위 card (own devices, personal printing, no sharing/resale/redistribution). Product pages and cards say “디지털 다이어리 · PDF” only, with no dimensions (session 40 correction, below).
- **Homepage (F variant kept):** the hero introduces workbooks and diaries; the free-workbook and monthly panels and the monthly section are unchanged in structure; a new diary section has five covers, six durations linking to `/diaries?duration=N`, date formats and colours, and up to three published diaries from `catalog_sale`, else an honest preparation note. The flow strip and library call mention PDFs and diaries.
- **Covers:** five page-1 renders (900×1200 JPEG, 63–68 KB) in `public/covers/diary-*.jpg`; source mapping in VALIDATION. The undated aqua cover is not among the five; its wording is unchanged (a colour-edition label, session 41).
- **Checks:** VALIDATION “Diary catalog (session 39)”.
- **No migration, no environment variable.** Nothing registered, uploaded or published; no production SQL.
- **Remaining owner steps to register the 55 editions (DIARY-02):**
  1. Studio → 상품 → **여러 상품 등록**; choose the PDFs (by duration folder is easiest). Check each row's suggestion (category diary, duration, dated/undated, years, colour); enter a title and description for each (names give none); confirm each file mapping and then the batch. Re-running is idempotent.
  2. Covers: choose the matching files from `~/Documents/다이어리/상품표지` (55 JPEGs named like their PDFs, so Studio pairs them; `manifest.csv` maps each to its PDF and source SHA-256). The five site previews are not product covers.
  3. Let Studio verify each uploaded file (size and SHA-256), then set prices.
  4. Check the suggested details against each file; add month ends only if you know them (file names do not state them).
  5. Activate the purchase and download notices (Studio → 설정 → 구매·다운로드 안내) before anything can be ordered.
  6. Publish products one by one when ready.

## Session 38: final scope — original-file delivery, notices finished, identification removed (DEC-066; local, uncommitted, on top of session 34 and release ab33515)
- **Owner decision:** embedded PDF identification is deferred for all products. Customers download the registered source file byte for byte through the existing private, authorized flow (`issue_download` → `begin_download` → 60 s signed URL → `finish_download`).
- **Migration 12 confirmed never applied before removal:** never committed or in git history, SUPABASE_SETUP §1.10 said “Not applied”, and the owner reported applying only migrations 10 and 11 (verify.sql 71 values). Deployed migrations stay 1–11.
- **Removed (sessions 35–37 experiment):** `lib/pdf/identify.ts`, `lib/commerce/delivery.ts`, `delivery-cleanup.ts`, `pdf-code.ts`, `components/studio-pdf-lookup.tsx`, `app/api/cron/delivery-cleanup`, `vercel.json` (cron), the migration 12 draft and `supabase/checks/pdf_identification_*.sql`, identification tests and fixtures, PostgreSQL sections L–M, the Studio lookup and the PDF-check sales gate (`file_not_identifiable`, `pdf_check`). Files that changed only for the experiment were restored to `ab33515` (route, Studio page/views/actions, asset verification, metrics, readiness, errors, verify.sql, Playwright config, mocks, PostgreSQL script, SUPABASE_SETUP, OPERATIONS, DATA_MODEL, DOWNLOADS, SECURITY_PRIVACY); mixed files were edited to keep session 34's work. Source PDFs untouched; C2PA status is not a gate and no claim is made that the existing credentials validate.
- **Kept:** asset versions, server-side size/SHA-256 verification, receipt verification against the registered file's exact size and SHA-256, consent history, refund enforcement, payment deadline and automatic cancellation, private download records, file name `coconenne-<order number>.pdf` (cannot trace a renamed or redistributed file). New database test REFUND-ORDER-01 keeps the refund-ordering coverage on this flow.
- **Notices (session 34 work, finished):** template revision `2026-12-12-3`: “디지털 상품”; [이용 범위] own devices and personal printing allowed, no sharing/resale/redistribution; identification, per-order copy and extra-time sentences removed; download notice points to the usage scope. Stored and active notices unchanged (none active).
- **Diaries (owner context, read-only):** `~/Documents/다이어리`, 55 PDFs, all distinct. 6개월: 5 (undated only); 1년–5년: 10 each (5 dated + 5 undated); colours sage, oatmeal, dusty_blue, rose_beige, aqua_2027 in every edition. Details and issues in VALIDATION “Diary PDFs (session 38)”.
- **Checks:** VALIDATION “Final scope (session 38)”: unit/database 119/119, browser 29/29, typecheck and build. The PostgreSQL concurrency runner was not run in session 38 (earlier 22/22 was on the experimental tree).
- **Release (owner-approved):** commit `2b7e7f1` pushed to `origin/main` (fast-forward from `ab33515`); Vercel commit status “success — Deployment has completed”. Signed-out production checks (plain HTTP, 2026-12-12): 18 public pages incl. all 12 issues 200; `/studio`, `/studio/orders`, exact Studio order, `/studio/settings` (→ security), `/studio/settings/seller`, `/studio/settings/notices`, `/studio/settings/security`, `/studio/mfa`, `/orders/<id>`, `/library` → 307 to `/login?next=…` with the path kept; `/admin*`, `/demo*`, `/products/diary-000001` and the removed `/api/cron/delivery-cleanup` 404; no Umami or external scripts, no Studio link; every issue “판매 준비 중” with no order form; footer shows saved seller details (values not recorded). Not checked: signed-in Studio (notice templates, save/activation), order and library pages. This entry is committed with the next change (no docs-only commits).
- **Next task (recorded only, not started):** diary file-name suggestions for the real names in `~/Documents/다이어리` (keep source names and files), and diary-specific format wording for 600×800 pt digital PDFs. The undated “2027 AQUA EDITION” cover wording is undecided; do not alter it. (Superseded in session 41: a colour-edition label, no decision pending.)
- **Release:** no new migration and no new environment variable. Commit/deploy on request; then activate notices and publish products only by the owner.

## [History — deferred and removed in session 38, never applied or deployed] Session 37: Content Credentials kept; options for the ten affected files (DEC-065; local, uncommitted, on top of session 36)
- **Owner direction:** keep C2PA credentials; no stripping (DEC-064's stripping plan withdrawn, not retried); no files with knowingly broken credentials; no weaker identification or unblocked sales without a decision.
- **Findings:** appending (our identification, or any PDF edit) breaks a C2PA data hash unless a new manifest signed by the editor is added; an update manifest cannot cover it. 9 of the 10 sources already fail their data hash (1–3, 6–9, 12월 restructured after signing; 5월 edited after signing); only 11월 is intact (recomputation, not a full validator). VALIDATION “Content Credentials (session 37)”.
- **Delivery unchanged:** the ten stay refused (`CN_PDF_CREDENTIALS`, product blocker `file_not_identifiable`); 4월 and 10월 keep embedded identification; retention and refund-ordering work from session 36 unchanged and uncommitted.
- **Options for the owner (none chosen):**
  1. *coconenne signs a new manifest per order* (supported): append the code plus a new standard manifest (ingredient `parentOf` the existing one, `c2pa.edited.metadata`, data hash over the identified file). Needs a C2PA signing certificate (a trust-list CA for “trusted”; self-signed shows an unknown signer), a PDF-capable C2PA writer in the delivery path (native library on Vercel, private key as a secret), and per-order signing. For the nine already-broken sources the chain would show a failed ingredient, so it only reads cleanly for sources whose own credential is intact.
  2. *Repair the sources first:* obtain versions whose credential validates (11월 today; others only if exported again from the generator without later edits, or re-signed by the editor as in option 1).
  3. *Defer embedded identification for credentialed files* (fallback): deliver the source bytes unchanged; keep private records (order, asset version, consent, attempts, verified receipt, time) and an order-specific filename (already `coconenne-<order number>.pdf`). Cannot trace a renamed or shared file: every buyer gets identical bytes. Under the “no knowingly broken credentials” rule this would apply only to 11월 today.
- **Remaining:** owner choice among the options; everything in session 36 “Remaining”.

## [History — deferred and removed in session 38, never applied or deployed] Session 36: distribution copies, temporary per-order copies, refund ordering (DEC-064; local, uncommitted, on top of session 35)
- **Content Credentials:** inspected read-only. The ten affected monthly files each carry one C2PA manifest (embedded file linked from the catalog `/AF`), not an ordinary PDF signature; at least six record **creation by ChatGPT (`gpt-6-2-thinking`), source type `trainedAlgorithmicMedia`**, signed for OpenAI. Removing it removes that AI-provenance record (owner decision whether to disclose AI involvement elsewhere; not legally reviewed).
- **Blocker:** distribution copies were not produced. No C2PA validator or full PDF rewriter is installed, and installing c2pa-python and pikepdf (qpdf) into a scratchpad environment was refused by this session's permission policy. Owner action, either: allow that install (then: 7월 sample → rewrite without `/AF`, the embedded manifest and the attachments page mode → compare pages, text, fonts, links, annotations, bookmarks, rendering → validator shows no manifest → remaining nine), or export the ten files again without Content Credentials from the tool that produced them and put them in a local folder for comparison. Then upload as new asset versions and re-verify in Studio. 4월 and 10월 need nothing.
- **Retention (migration 12 updated in place; still unapplied):** artifact identity, generator `cnid-append-1`, length, SHA-256, attempts, receipts, consent, code mapping permanent; stored copy `object_state` stored → deleting → absent after 7 days without use and never with a live attempt; regenerated only byte-identically; daily cleanup route `/api/cron/delivery-cleanup` (Vercel Cron in new `vercel.json`, inactive until `CRON_SECRET` is set); `lib/commerce/delivery-cleanup.ts`; customer message `CN_DELIVERY_BUSY`; Studio lookup notes a removed copy. Retention bounds idle copies, not bursts.
- **Refund ordering clarified:** refund before generation/authorisation → accepted, nothing generated or issued afterwards; refund during an unverified transfer → accepted, receipt not verified, no new transfer (bytes already streaming from a ≤60 s signed URL are not recalled, they just do not count); verified receipt first → change of mind refused, remedy accepted.
- **Checks:** VALIDATION “Distribution copies, copy retention and refund ordering (session 36)”.
- **Not verified:** real Storage and Vercel behaviour (no credentials here; nothing sent to the live project), C2PA removal.
- **Remaining:** the blocker above; migration 12 rollout (SUPABASE_SETUP §1.10: state `true, 7, true, false, true, true`, `verify.sql` 80 values); deploy on request; set `CRON_SECRET`; upload distribution copies and re-verify every product file; a first real download plus a cleanup run to confirm Storage behaviour.

## [History — deferred and removed in session 38, never applied or deployed] Session 35: order-level PDF identification (DEC-063, migration 12; local, uncommitted, on top of session 34)
- **Owner-approved policy:** personal use on own devices and personal printing; no sharing, resale or redistribution; an opaque order-level code in PDF metadata; no visible watermark or page change; no personal data in the file.
- **Delivery:** first download of a paid order → `prepare_delivery` (one artifact and random code `CNID-…` per order and file version) → the server (`lib/commerce/delivery.ts`, secret key) fetches the source, checks its registered length/SHA-256, appends one PDF incremental update with `/CoconenneID` in the document information (`lib/pdf/identify.ts`, no dependency), uploads to private `paid-workbooks/personalized/<artifact>.pdf` without overwriting, records length/hash once. Attempts use the copy's values; transfer stays browser ↔ Storage via 60 s signed URLs. Re-downloads serve the same bytes; a lost copy is regenerated identically. Failures: no fallback, no attempt, no consent record, refund rights unchanged (customer message says so). New source versions get their own copy on the next download (existing asset-version policy unchanged).
- **Refused sources:** encrypted, signed, C2PA Content Credentials, unreadable, already identified, >100 MB. Studio verification now records `pdf_check`; a product whose current file is not `ok` cannot be ordered (`file_not_identifiable`).
- **Studio:** 다운로드 → PDF 식별 코드 조회 (operator-only, audited without the code, no upload); product checklist shows the identification check.
- **Notices:** templates revision `2026-12-12-2`: “디지털 상품”, new [이용 범위] section (approved policy and the brief code disclosure; no monitoring/protection/attribution claims), download note about the per-order copy. Stored and active notices unchanged; still nothing activated.
- **Owner-reported/confirmed earlier (unchanged):** release ab33515 deployed; Studio automatic-cancellation panel and notice editor load (page loading only).
- **Checks:** VALIDATION “Order-level PDF identification (session 35)”.
- **Blocking owner decision:** ten monthly sources (1–3, 5–9, 11, 12월) carry C2PA Content Credentials and are refused. Either re-export them without Content Credentials and upload as new versions (recommended; keeps every credential claim truthful), or approve accepting that the credential becomes invalid in delivered copies (code change: pass `acceptCredentials`). 4월 and 10월 are ready.
- **Remaining:** migration 12 rollout (SUPABASE_SETUP §1.10: state/rows checks, `verify.sql` 78 values), then deploy (request only), then re-verify every product file in Studio; storage plan before ≈65–70 paid orders on Free; `Bimoji_Vol01` (57 MB) exceeds Free's 50 MB per-file limit if it is ever sold; GoodNotes/device check of a delivered copy; privacy-policy mention of the code is a review item. Commit/deploy on request.

## Session 34: ready-made purchase and download notices (DEC-062; local, uncommitted, on top of release ab33515)
- **Release ab33515 (sessions 31–33):** pushed to `origin/main`; Vercel reported “Deployment has completed”; signed-out production checks passed (public pages 200, Studio/order/library routes redirect to login with the return path incl. `/studio/settings/notices`, `/admin` and demo 404, no analytics or outside scripts, all 12 issues “판매 준비 중 · 가격이 정해지지 않아 아직 주문을 받지 않습니다”). **Owner-confirmed:** the production deployment, and screenshots showing that, signed in, Studio's automatic-cancellation panel (주문·입금) and the notice editor (설정 → 구매·다운로드 안내) load. That observation covers page loading only; saving a notice draft, activation, and the panel's actions (입금 없음 처리, 취소 후 입금) have not been exercised in production.
- **Templates (single source `lib/commerce/notice-templates.ts`):** complete Korean purchase and download notices following DEC-061 and the implemented download flow; revision `2026-12-12`. No prices, bank or contact details, processing times, re-download period, usage scope or legal-review claims (open owner decisions, PURCHASE_NOTICE_DRAFT §6). The review document no longer keeps its own copy.
- **Studio:** empty notice section → primary **기본 안내문 불러오기**, secondary **직접 작성**; with versions → 새 초안 / 기본 안내문으로 새 초안; inside the editor **기본 안내문 불러오기** replaces title and body, asking first when text was changed since the editor opened (an existing id is kept; an empty one gets the suggestion). Suggested ids: `<kind>-<Seoul date>`, then `-2`, `-3`, unique across every stored version. Loading never saves or activates; start buttons are hidden while a draft editor is open. Editor and preview now share the width equally.
- **Customer presentation:** `components/notice-text.tsx` lays out stored plain text (`[제목]` → heading, `- ` → list, rest as written; React text only, no HTML) with the site's palette and type; used for the checkout notice, the download notice (no longer a collapsible `details`), the accepted notice on the order page and Studio's preview (identical markup, tested). Stored bodies and their hashes are unchanged.
- **Consent integrity unchanged:** templates are imported only by the Studio editor (tested); no fallback; activation, immutable versions and consent records as before. No migration. Mock readiness now treats any active purchase version as SQL does.
- **Checks:** VALIDATION “Ready-made notices (session 34)”.
- **Remaining (owner):** decide usage scope (and add it to the draft if wanted) and whether to state refund days; review the loaded text; save, then activate each notice with an approval note in production (not done); products remain unpublished. Commit/deploy on request.


## Session 33: review of the commerce-policy work (local, uncommitted, on top of sessions 31–32)
- **Policy confirmed by the owner:** a transfer reported before the 24-hour deadline pauses automatic cancellation while the operator checks the bank; the report is not proof of payment and opens no download; an unreported unpaid order is cancelled at the deadline; a report at/after it is refused. Customer wording (`lib/commerce/deadline.ts`, order page, purchase-notice draft) now says all of this.
- **Session 32's unexplained `test:postgres` failure:** from the surviving server log it stopped inside K2/K3 on a script check, not a database error; **the exact cause was not established.** A millisecond-precision timestamp comparison in K2/K3 (a plausible cause) is fixed. Details: VALIDATION “Payment deadline review (session 33)”.
- **Runner:** `pnpm test:postgres` → `tests/postgres/run-logged.mjs` keeps stdout, stderr, exit status and the failing scenario per run under `test-results/postgres/`. 10/10 runs passed with logs kept.
- **Scheduler SQL hardened and reviewed (not executed):** `supabase/schedule/order_expiry_cron.sql` checks for migration 11, is idempotent and removes duplicate jobs; `order_expiry_scheduler.sql` adds `job_role_can_run` (expected now `true, 1, true, true, 0 or 1, 0`).
- **Migration checks:** new `supabase/checks/order_expiry_backfill.sql` (expected all 0 after migration 11); the database test covers every existing order state.
- **Production (owner-reported 2026-12-12, not queried by the agent):** migrations 10 (`20261220000000_consent_studio.sql`) and 11 (`20261221000000_payment_deadline.sql`) applied successfully, with the owner reporting their verification checks passing (individual values for those checks were not relayed to the agent). Scheduler installed; `supabase/checks/order_expiry_scheduler.sql` returned `pg_cron_installed true, expiry_jobs 1, job_active true, job_role_can_run true, minutes_since_last_run 0, overdue_unreported 0`, which matches the expected `true, 1, true, true, 0 or 1, 0`. The agent ran no production SQL and did not rerun migrations or the scheduler installation.
- **Production activation, in order (steps 1–5 and 7 done by the owner, see above; step 6 is the session 33 release):** (1) `order_expiry_state.sql` → `false, 0, false, false, false` and note `order_expiry_rows.sql`; (2) apply migration 11 once; (3) state `true, 5, true, false, false`, rows identical, backfill all 0, `verify.sql` 71 values; (4) run `order_expiry_cron.sql`; (5) after ~2 min `order_expiry_scheduler.sql` → `true, 1, true, true, 0 or 1, 0` and Studio's panel says it runs; (6) only then commit/deploy the code on request (it needs the new columns); (7) migration 10 (notices, §1.8) is also pending; apply it, with its checks, before migration 11 to keep file order. Details: SUPABASE_SETUP §1.9.

## Session 32: payment deadline, automatic cancellation and refund eligibility (DEC-061; local, uncommitted, on top of session 31)
- **Owner-confirmed policy (2026-12-12):** (1) before a verified download completes, a paid order stays eligible for cancellation/refund; (2) after it, change-of-mind refunds are blocked and the remedy flow stays; (3) an unpaid order is cancelled automatically 24 hours after creation.
- **Refunds (1)–(2):** already enforced in SQL (migration 1 `request_refund`; only `receipt_verified` counts; order row lock shared with `finish_download`); unchanged in substance, now proven by database REFUND-01 (issued-unused, interrupted, wrong-size, failed and in-flight attempts keep `change`; a refund first leaves the in-flight attempt unverified; a verified receipt refuses `change`, accepts `remedy`) and real-PostgreSQL K4 (simultaneous refund vs completion: exactly one wins, never both). The order page now says which applies.
- **Deadline (3), migration 11 `20261221000000_payment_deadline.sql` (applied in production 2026-12-12, owner-reported; migrations 1–10 untouched):** `orders.payment_due_at` (UTC, trigger `created_at + 24 h`; existing unpaid orders get 24 h from the migration), `cancelled_at`, `cancel_reason`; `private.expire_unpaid_orders()` (skip-locked, idempotent, audited `order_expired` without actor, last run in `private.order_expiry_runs`); inline expiry in `place_order`, `report_transfer` (returns null), `confirm_payment` (returns `'expired'`), `request_refund`; operator `studio_cancel_unpaid`, `studio_late_deposit` (reinstate/refund), `studio_late_deposit_refunded`, `studio_order_expiry_status`; ledger `public.payment_reviews` (operators only, immutable). Scheduler: `supabase/schedule/order_expiry_cron.sql` (Supabase Cron/pg_cron, every minute; the SQL follows the Supabase Cron docs read 2026-12-12). Checks: `order_expiry_state.sql` (`false, 0, false, false, false` → `true, 5, true, false, false`), `order_expiry_rows.sql` (identical before/after), `order_expiry_scheduler.sql`, `verify.sql` 71 values (SUPABASE_SETUP §1.9).
- **Interpretation recorded in DEC-061:** “unpaid” = neither confirmed nor reported. A customer notice before the deadline holds the order for the operator (no automatic cancellation); at/after it the notice is refused. Deposits after cancellation are recorded and resolved by the operator (reopen or refund + refund transfer), never discarded and never opening downloads by themselves.
- **App:** `lib/commerce/deadline.ts` (phase, KST formatting, wording); checkout states the rule; order page shows the deadline (KST, time left), held/expiring/cancelled explanations and the refund state, hides payment instructions once expired; library shows deadlines and cancel reasons; Studio list notes and a scheduler/held/owed panel (`lib/admin/expiry.ts`), exact-order view with 입금 기한/취소 facts, “입금 없음 처리”, “취소 후 입금”, payment-decision history; actions `cancelUnpaid`, `recordLateDeposit`, `markLateRefunded`, `confirmPayment` handles `'expired'`. New error codes CN_PAYMENT_EXPIRED, CN_ORDER_EXPIRED, CN_NOT_CANCELLED, CN_REINSTATE_NOT_ALLOWED, CN_OPEN_ORDER_EXISTS, CN_NO_REFUND_DUE, CN_CHECK_REQUIRED; audit labels.
- **Purchase-notice draft updated** (PURCHASE_NOTICE_DRAFT §1 [결제] and [취소와 환불], §3, decisions 5–6 marked decided). Still a draft; nothing activated.
- **Not updated:** the isolated SQLite `/demo` order prototype (it predates bank-transfer checkout and has no deadline).
- **Checks:** see VALIDATION “Payment deadline (session 32)”.
- **Remaining (owner):** commit/deploy on request; apply migration 11 **before** deploying (the new code selects the new columns); enable Supabase Cron and run `order_expiry_cron.sql`; check `order_expiry_scheduler.sql` and Studio's panel; re-review the purchase-notice draft with the deadline text before activation. pg_cron itself was not run locally (no pg_cron in the local PostgreSQL build); the job body was exercised directly, as pg_cron calls it.

## Session 31: purchase/download notices in Studio and review drafts (DEC-060; local, uncommitted)
- **Release 31e6049 (session 30, recorded here per the no-docs-only-commit rule):** “Seller and customer-support settings in Studio; Telegram test-send helper”, owner's noreply identity, no co-author trailer, fast-forward `ca6b020..31e6049` to `origin/main`; Vercel commit status success. Live checks by Claude (signed out, plain HTTP, read-only): public pages and all 12 issue pages 200 with “판매자 정보 준비 중” at that time; `/studio/settings/seller` 307 → `/login?next=%2Fstudio%2Fsettings%2Fseller`; other protected routes → login with their path; `/admin*`, `/demo*` 404; no analytics script; every issue “판매 준비 중”.
- **Owner-reported (2026-12-12, not observed by the agent; no values recorded here):** the owner saved the real seller and support details in Studio and confirmed they appear in the production footer. All 12 monthly PDFs uploaded (January's verification shown by the owner; the other 11 reported complete). Monthly prices ₩1,500; payment accounts active; products still drafts; purchase/download notices not active. Telegram: local `--test-send` delivery confirmed (session 30); Vercel-triggered order notifications still unverified. No support hours, confirmation deadline, refund-processing period or retention policy approved.
- **Seller settings fixes:** the preview heading now says what it shows — “현재 공개 중인 내용 · 저장된 정보와 같습니다” (no unsaved edits), “저장 전 미리보기 · 바뀐 N개 항목은 아직 공개되지 않음” (draft), or “공개된 판매자 정보 없음” (nothing saved). The last-saved line printed “KST KST” and, right after a save, used the browser clock; it now shows the stored `updated_at` read back from the database (only when it belongs to the saved revision), converted to Asia/Seoul once (`exactKst`, fixed UTC+9; Korea has no DST), and checked in the browser test against an independent `Intl` Asia/Seoul conversion and after reload.
- **Notices in Studio (migration 10 `20261220000000_consent_studio.sql`, applied in production 2026-12-12, owner-reported; migrations 1–9 untouched):** `private.consent_text_valid`, `public.studio_consent_documents()`, `studio_consent_draft_save(text,text,text,text,text)`, `studio_consent_draft_delete(text,text)`, `studio_consent_activate(text,text,text,text)` (authenticated; `require_admin`; hash- and active-version-guarded; per-kind advisory lock; audit ids/kinds/hashes). Checks: `supabase/checks/consent_studio_state.sql` (`0, false, false, false, false` → `4, true, false, false, false`), `supabase/checks/consent_notices_rows.sql` (identical before/after), `verify.sql` 64 values (SUPABASE_SETUP §1.8).
- **App:** `lib/commerce/notices.ts` (kinds, cleaning, validation, parsing); `components/notice-text.tsx` (the customer notice markup, now shared by checkout, download and the Studio preview); `components/studio-notices.tsx`; actions `saveNoticeDraft`, `deleteNoticeDraft`, `activateNotice`; page `/studio/settings/notices`; demo `/demo/studio/<scenario>/settings/notices`. The order page shows the accepted purchase notice's full text (“주문할 때 확인한 구매 안내 보기”).
- **Drafts:** `docs/PURCHASE_NOTICE_DRAFT.md` rewritten — exact Korean purchase and download notices, the implementation facts they rely on, official-source notes (law.go.kr, read 2026-12-12), Studio activation steps, ten owner decisions and seven unsupported mechanisms. Nothing activated; no legal approval.
- **Checks (2026-12-12, macOS arm64, Node 26.15.0, Chrome):** see VALIDATION “Notices (session 31)”.
- **Remaining (owner):** decisions and legal review (PURCHASE_NOTICE_DRAFT §6–7); commit/deploy on request; apply migration 10 (§1.8); paste, preview and — only after approval — activate the notices in Studio; then publish products when ready. Not done: no live SQL, deployment, notice activation, product publication, order or Telegram message.

## Session 30: seller and customer-support settings in Studio (DEC-059)
- **Owner-observed (2026-12-12, not queried by the agent):** migration 9 `20261219000000_seller_settings.sql` applied in production. `supabase/checks/seller_settings_state.sql` → `true, 3, true, false, true, false`; `supabase/checks/seller_settings_rows.sql` → `1, 0, 0, 0` (rows, values_set, revision, audit_rows: the row exists and holds no values); all 59 `supabase/verify.sql` values matched SUPABASE_SETUP §1.7. The agent ran no live SQL.
- **Release:** committed and pushed to `origin/main` at the owner's request together with the `--test-send` helper; commit hash, Vercel status and live checks are reported to the owner and recorded with the next change (no docs-only commits).
- **Release ca6b020 (session 29, recorded here per the no-docs-only-commit rule):** “Telegram operator notifications for customer transfer notices”, owner's noreply identity, no co-author trailer, fast-forward `478a2d9..ca6b020` to `origin/main`; Vercel commit status success (“Deployment has completed”). Live checks by Claude (signed out, plain HTTP requests, read-only): `/`, `/books`, `/diaries`, `/free-workbook`, `/fonts/fumiune`, `/login` and all 12 issue pages 200; `/studio/orders/<uuid>` 307 → `/login?next=/studio/orders/<uuid>` (full path kept; upper-case or malformed ids 404 by design); `/orders/<uuid>`, `/library`, `/studio`, `/studio/orders`, `/studio/mfa`, `/studio/settings/security` → login with their path; `/admin*`, `/demo*`, `/products/diary-000001` 404; no Umami reference or external script; every issue “판매 준비 중” with no price or order form. Headless Chrome was not used for that release.
- **Owner-observed (2026-12-12, not observed by the agent):** the owner ran `python3 -I scripts/telegram-setup.py --test-send` locally; it sent the labelled test message (“✅ coconenne 텔레그램 연결 확인용 테스트입니다. 실제 주문이나 입금 요청이 아닙니다.”) and the owner confirmed receipt. This verifies the bot token and private chat; it does **not** verify Vercel-triggered order notifications (no real order has been placed).
- **Setup helper kept (uncommitted since session 29's follow-up):** `--test-send` mode in `scripts/telegram-setup.py` and `tests/python/telegram_setup_test.py` (12/12 again this session).
- **Owner context (owner-reported, not verified, not legal advice):** the owner holds an existing mail-order business registration (evidence supplied to the owner's conversation, not copied anywhere) and reports that the responsible authority advised that updating its registered internet domain can be handled later. Recorded in DEC-059; not a technical sales blocker. The initial support email is entered by the owner in Studio after rollout and later changed to a coconenne.net address; it is not in the repository.
- **Database (migration 9 `20261219000000_seller_settings.sql`, applied in production 2026-12-12, owner-observed: state `true, 3, true, false, true, false`, rows `1, 0, 0, 0`, all 59 `verify.sql` values matched; migrations 1–8 untouched):** `private.seller_settings` (one row, all NULL, no API privilege; `revision`, `updated_at`, `updated_by` internal), `private.seller_field_valid` (check constraints + save), `public.seller_info()` (ten display fields; anon/authenticated), `public.studio_seller_settings()` and `public.studio_seller_settings_save(jsonb, integer)` (authenticated; `require_admin`; exact key set, string-or-null values, canonical validation, stale revision `CN_SELLER_STALE`, identical save = no change and no audit; audit `seller_settings_updated` {fields, revision}). Checks: `supabase/checks/seller_settings_state.sql` (`false, 0, false, false, false, false` → `true, 3, true, false, true, false`), `supabase/checks/seller_settings_rows.sql` (after only: `1, 0, 0, 0`), `verify.sql` 59 values (SUPABASE_SETUP §1.7).
- **App:** `lib/commerce/seller.ts` (fields, normalization — business number 000-00-00000, domestic phone grouping — validation, public filter, mailto/tel builders); `lib/commerce/seller-server.ts` (`sellerInfo`, per request, cached per render; failure → nothing shown); `components/seller-info.tsx` (footer lines, support contact, seller details); `components/seller-footer.tsx` in the root layout; the purchase card “판매자 정보 · 문의” beside the order form (and the signed-out order card); the order page's 문의 card, contact under “운영자에게 문의해 주세요”, and “입금 확인 안내” when saved. Studio: `/studio/settings/seller` (`components/studio-seller.tsx`, `saveSellerSettings` with `useActionState`), demo `/demo/studio/<scenario>/settings/seller`. Readiness rules, notices and snapshots unchanged.
- **Checks (2026-12-12, macOS arm64, Node 26.15.0, Chrome):** `pnpm test` 96/96 (new SELLER-UNIT-01…05; database SELLER-01, migration 9 state checks, verify.sql 59 values, STUDIO-06 seller privileges; `tests/checkout.test.ts` settings-tab list updated for the fourth tab); `pnpm typecheck` clean; clean `pnpm build`; `pnpm test:browser` 26/26 including new SELLER-01 (signed-out 307 with `next`; empty footer placeholder; 10 “공개” tags; preview formats the draft and drops an invalid email; unsaved values never public; client/server validation with no database call; save → canonical values, 10 field names audited and no values; products/prices/notice untouched; footer text, `mailto:`/`tel:` links and the order-form card at 1440 and 360 px; order page support card and confirmation note; stale save refused with typed value kept; server failure “아무것도 저장되지 않았습니다”; clearing an optional field removes it; order payment snapshot and consent version unchanged after a later save; Studio at 360 px one column, equal-width inputs, no overflow; read failure message; public read failure → pages 200 with no seller block; revoked grant 403). `pnpm test:postgres` A–I on a fresh socket-only PostgreSQL 17.12 cluster (UTF8, C locale; stopped afterwards): new I — 25 simultaneous saves from one revision → 1 applied, 24 `CN_SELLER_STALE`, 1 audit row with field names only. Screenshots reviewed: `test-results/prototype-SELLER-01-…/` (`studio-seller-invalid-1440`, `studio-seller-saved-1440`, `studio-seller-360`, `seller-public-1440`, `seller-public-360`).
- **Fixed during review:** the order page's support card rendered even with no contact (JSX element is always truthy); the failure alert for unexpected errors now states that nothing was saved; footer label/value pairs render as single text nodes.
- **Remaining (owner):** review the signed-in editor and enter the real details in Studio; decide whether the purchase/download notice texts embed the details or refer to the displayed ones (PURCHASE_NOTICE_DRAFT §3), then approve and activate notices (§6) — this task approves no legal text. Not done: no live SQL, deployment, real seller data, product publication, notice activation, order or Telegram message.

## Session 29: Telegram operator notifications (DEC-058)
- **Owner-observed (2026-12-12, not queried by the agent):** migration 8 `20261218000000_operator_notifications.sql` applied in production. `supabase/checks/operator_notifications_state.sql` returned `true, 6, 3, true, false, true` (outbox_kind, outbox_columns, notification_functions, service_role_claims, authenticated_claims, report_transfer_queues); all 54 `supabase/verify.sql` values matched SUPABASE_SETUP §1.6, including the five notification permission checks. The agent ran no live SQL.
- **Release:** committed and pushed to `origin/main` with the owner's request; commit hash, Vercel status and live checks are reported to the owner and recorded with the next change (no docs-only commits).
- **Owner-reported (2026-12-12, not observed by the agent):** commit `478a2d9` (session 28: product-edit drawer, Node 26, self-hosted Google Sans) is on `origin/main` (the local clone tracks it) and deployed to production; its checks were those reported in session 28 below (`pnpm test` 82/82, `pnpm typecheck` clean, clean `pnpm build`, `pnpm test:browser` 23/23, `pnpm test:postgres` A–G on Node 26.15.0 / PostgreSQL 17.12). The owner reviewed the signed-in production product-edit drawer after that deployment. The owner uploaded the monthly PDFs and activated payment accounts in production Studio; products remain drafts and the purchase/download notices are still pending, so nothing is orderable. The Telegram bot and its private recipient were confirmed with `scripts/telegram-setup.py`, and `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` were added to Vercel Production as Sensitive. The agent never saw these values.
- **Connectivity test (local, uncommitted):** `python3 -I scripts/telegram-setup.py --test-send` reads the token and chat ID with hidden input, checks getMe and that getChat is a private chat, shows the bot and the chat ID's last four digits, and only after the owner types `SEND` makes one `sendMessage` (plain text “✅ coconenne 텔레그램 연결 확인용 테스트입니다. 실제 주문이나 입금 요청이 아닙니다.”, 15 s timeout, redirects refused, no retry). Outcomes: accepted (exit 0), not sent (exit 1), uncertain (exit 3: “may have arrived, check Telegram before running again”). Errors in both modes now show only the HTTP status and a fixed hint (no Telegram description). Mocked tests `python3 -I tests/python/telegram_setup_test.py` 12/12 (no network). Not run against Telegram by the agent; the owner runs it.
- **Setup helper:** `scripts/telegram-setup.py` (stdlib Python 3; `python3 -I scripts/telegram-setup.py`): hidden token input; getMe, getWebhookInfo (stops if a webhook exists), getUpdates without an offset; private chat ids only; writes nothing.
- **Delivery (DEC-058):** migration 8 `20261218000000_operator_notifications.sql` (applied in production 2026-12-12, owner-observed; rollout SUPABASE_SETUP §1.6, state check `supabase/checks/operator_notifications_state.sql`, `verify.sql` now 54 values). `report_transfer` queues one `notification_outbox` row (`transfer_reported`) the first time only; `reportTransfer` awaits `deliverTransferNotice` (`lib/notify/operator.ts`): secret-key claim → one `sendMessage` (`lib/notify/telegram.ts`, plain text, 6 s timeout, no redirects) → outcome for that attempt. Off unless `VERCEL_ENV=production` + both `TELEGRAM_*` + https `COCONENNE_SITE_URL` + secret key. Errors are fixed codes; logs carry only codes.
- **Studio:** `/studio/orders/<id>` (`app/studio/orders/[id]/page.tsx`, `OrderDetailView`): facts, the shared `ConfirmPaymentForm` (returns to the order), Telegram state and a controlled retry (`retryTransferNotice` → `studio_notification_requeue`). `safeStudioPath` accepts `/studio/orders/<lower-case uuid>` so the button survives Google login and MFA. The list links each order and flags unsent/failed/unknown notifications.
- **Limits (also in COMMERCE):** no automatic retry or cron; at-least-once on operator retry (timeouts, 5xx, network errors, or a crash after Telegram accepted can lead to a duplicate if retried; Studio warns); `provider_accepted` is not proof of reading; an order confirmed before its notification was claimed is not announced; the customer-facing “library ready” notification is still unbuilt.
- **Checks (2026-12-12, macOS arm64, official Node 26.15.0 re-downloaded to the scratchpad and checked against nodejs.org SHASUMS256.txt, Chrome):** `pnpm test` 89/89 (new `tests/telegram.test.ts` NOTIFY-UNIT-01…05 with mocked fetch: settings gate, message content, timeout/API/network failures with no token, chat id or URL in results, delivery-state rules, the login/MFA path; new PGlite NOTIFY-01 and the migration 8 state check; STUDIO-06 and `verify.sql` extended); `pnpm typecheck` clean; clean `pnpm build`; `pnpm test:browser` 25/25 including new NOTIFY-01 (two tabs press at once while the stand-in fails → one notice, one attempt, nothing shown to the customer; message fields and button URL; signed-out 307 with `next`, no grant 403; the button at 360 px through Google login and MFA to the exact order; slow answer → `timeout` within the bound; stale lease → “결과 불명” + duplicate warning → retry accepted; no resend on reload; list link; wrong then right amount confirmation on the order page; revoked grant 403) and NOTIFY-02 (port 3278, settings missing: notice recorded, nothing claimed or sent, “알림 대기”, “지금 보내기” sends nothing, confirmation still works). Telegram was a loopback stand-in in `tests/support/mock-supabase.mjs`; the synthetic token/chat id live only in `playwright.config.ts`. Screenshots: scratchpad `shots33/` (order at 360 px failed and paid, 1440 px accepted, 1440 px unconfigured).
- **`pnpm test:postgres` A–H (2026-12-12, PostgreSQL 17.12, Node 26.15.0, 25 connections, read committed):** fresh cluster in a new scratchpad directory, Unix socket only (`listen_addresses=''`, socket dir 0700; server log shows no TCP listener), stopped afterwards. All sections pass. H: 25 simultaneous notices → 1 outbox row and 1 audit row, every press gets the one recorded time; 25 simultaneous claims → 1 (attempt 1); 25 claims during its lease → 0; 25 repeat notices after the claim → still 1 row, attempts 1; 25 outcomes → 1; 25 claims after the failure → 0 (no automatic resend); 25 operator retries → 1 requeue audited; 25 claims → 1 (attempt 2); stale attempt-1 outcome refused; 25 claims during attempt 2 → 0. Two fixes to the untested H before it could run: a `claims` name clash with the F helper (syntax error), and H now reactivates the payment account F leaves inactive. Lease expiry and the stale-lease retry are covered by browser NOTIFY-01, not by this multi-connection run. Known noise: a `pg` 8.23 deprecation warning from F's `newCustomer` (concurrent queries on the setup client).
- **Not done:** no live SQL by the agent, product publication, notice activation, real order or real Telegram message. Real Telegram delivery is to be tested separately with the owner.

## Session 28: product-edit drawer (DEC-056; local, uncommitted)
- **Release ce8ecfb (session 27):** the 스튜디오 header link pushed to `origin/main` as a fast-forward from `45a4875`; Vercel reported the production deployment completed. Live checks by Claude (signed out; plain requests and headless Chrome at 1440 and 360 px; read-only): menu 무료 체험 | 손글씨 교재 | 다이어리 | 폰트 | 내 서재, then 로그인, 손글씨 교재 current on `/books`, no overflow or page errors; no “studio”/“스튜디오” on `/`, `/books`, `/diaries`, `/free-workbook`, `/login`; `/admin`, `/admin/products`, `/admin/mfa` 404 without redirect or studio mention; `/studio`, `/studio/mfa`, `/studio/products`, `/studio/settings/security`, `/studio/settings/payment-accounts` 307 → `/login?next=…` (only the redirect URL mentions studio); `/library` → login. The owner checks the administrator header.
- **Drawer:** Studio → 상품 → 관리 now opens a right-side modal drawer over the list (`components/studio-drawer.tsx`, `ProductsView` in `components/studio-views.tsx`); no editor inside table cells. `?edit=<slug>&tab=basic|images|pdf|publish` on top of the list's range and filters. Tabs: 기본 정보 (fixed product URL with copy/open, category, title, multiline 소개, order, issue or diary details; 정보 저장 in a fixed footer), 이미지·미리보기 (current cover, cover upload), PDF·검증 (file state, upload, re-verify), 공개 설정 (full readiness with 고치기 links to the right tab, price, status changes). Unsaved edits and chosen-but-not-uploaded files ask before closing; a running save or upload blocks closing; Escape, close button, backdrop and the browser's own close request follow the same rule. Product actions (`setProductPrice`, `setProductStatus`, `verifyAsset`, `updateProduct`) now return to the submitted list state via `productsReturnUrl` (`lib/admin/paths.ts`, allowlisted keys only) with `saved=`/`error=` shown in the drawer; authorization and SQL checks unchanged. The list shows a 0–5 readiness count with hidden details; notices and active payment accounts once above the list. Uploads show a progress bar.
- **Demo:** `/demo/studio/<scenario>/products` opens the same drawer with every control disabled.
- **Owner review → narrower drawer:** 640 px on desktop (was 860), still full screen at ≤ 720 px; tighter header/tab/body spacing; display order, issue month/year and diary fields side by side in flexible narrow columns with one note per group; price field 160 px; upload label above its picker; the slide-in plays only when opened from the list. PRODUCT-03 now asserts 640 px, short fields on one row and ≤ 160 px wide, title/description full width, and reviews all four tabs plus the discard confirmation at 1440, 1280 and 360 px (tabs fit or scroll; no panel overflow). Screenshots: scratchpad `shots32/`. Login page unchanged.
- **Second review → 560 px:** desktop width 560 px (full screen at ≤ 720 px unchanged); the active tab scrolls into view when the strip scrolls; the price hint moved below its 160 px field. PRODUCT-03's review pass now uses a TEST ONLY long unbroken title and a diary with every field filled, and asserts 560 px, no sideways scroll in the drawer or its body, and the active tab fully inside the strip at 1440, 1280 and 360 px. Checks for this width-only change: `pnpm typecheck`, clean build (no warnings), PRODUCT-03 (Node 26.15.0). Screenshots: scratchpad `shots33/`.
- **Owner approval (2026-12-12):** the owner reviewed and approved the 560 px product-edit drawer (owner-reported visual approval; the signed-in production drawer is checked by the owner after deployment).
- **Checks (2026-12-12, macOS arm64, Node 24.22.3, Chrome):** `pnpm test` 82/82 (new list-state test); `pnpm typecheck` clean; clean `pnpm build` (Google Sans warning only); `pnpm test:browser` 23/23 including new PRODUCT-03 (also passed 3× repeated) and updated PRODUCT-01, PRODUCT-02, CATALOG-03. Two fixes came from testing: the close guard now reads busy markers from the DOM (the effect-driven state lagged and let Escape close during a save), and an unrequested native close reopens the dialog.
- **Screenshots:** scratchpad `shots31/` (drawer tabs at 1440 and 360, unsaved confirmation, demo list and drawer).
- **Not verified:** production; real phones (iOS Safari dynamic toolbar with the full-screen drawer); screen readers; uploads to real Supabase Storage from the drawer.
- **MAINT-01 Node 26 (DEC-057):** `engines.node` `26.x` (was `>=24 <25`), `.nvmrc` `26.15.0`; README, ARCHITECTURE, SUPABASE_SETUP. Official Node 26.15.0 darwin-arm64 downloaded to the scratchpad and checked against nodejs.org `SHASUMS256.txt` (the GPG signature of that file was not checked). No dependency `engines` range excludes 26.15.0; no CI workflow exists in the repo. **Owner step:** Vercel → Settings → Build and Deployment → Node.js Version = 26.x (already shown as 26.x in the owner's screenshot; `engines` now agrees instead of overriding it). Not done: no production setting changed, nothing deployed.
- **MAINT-02 Google Sans (DEC-057):** self-hosted with `next/font/local` (`assets/fonts/google-sans/`, OFL 1.1, byte-identical to the previous build's file); fallback metrics computed from the file; warning gone; button unchanged (LOGIN test plus screenshot `shots31/login-node26-1440.png`).
- **Checks on Node 26.15.0 (2026-12-12):** fresh `pnpm install --frozen-lockfile` (80 packages, no engine warnings); `pnpm test` 82/82; `pnpm typecheck` clean; clean `pnpm build` with no warnings; `pnpm test:browser` 23/23; `pnpm test:postgres` A–G pass (PostgreSQL 17.12, Unix socket only, stopped afterwards). The drawer checks above were first run on Node 24.22.3.

## Session 27: 스튜디오 header link (DEC-055; local, uncommitted)
- **Release 45a4875 (session 26):** sessions 23–25 pushed to `origin/main` as a fast-forward from `a7e8ad0`; Vercel reported the production deployment completed. Live checks by Claude (plain requests and headless Chrome at 1440 and 360 px, read-only, no sign-in): `/`, `/books`, `/diaries`, `/free-workbook`, `/fonts/fumiune`, `/login` 200; all 12 `/books/bimoji-monthly-NN` 200 with “판매 준비 중”, no price, no order form or button; footer “월간 교재 12권 판매 준비 중 · 무료 교정 워크북 배포 중” (the new `catalog_sale` answers; the fallback would read “판매 정보 확인 중”); `/diaries` empty state; `/products/bimoji-monthly-01` 308 → `/books/bimoji-monthly-01`; `/samples` 308; `/products/diary-000001`, `handwriting-000001`, `font-000001`, `/books/diary-000001` 404 without redirect (no generated product exists yet, so draft 404s for a real draft are covered by local tests only); `/admin`, `/admin/products` 404 without mentioning studio; `/studio`, `/studio/products`, `/products/new`, `/products/bulk`, `/settings/categories`, `/settings/payment-accounts`, `/studio/orders` 307 → `/login?next=…`; demo Studio 404; `/library` → login; no Umami, `window.umami` undefined, only coconenne.net contacted; no overflow or page errors; free PDF still 20,082,209 bytes. Not run, by instruction: pricing SQL, bank accounts, uploads, notices, publication, orders. The owner reviews the signed-in product, category and account screens.
- **Header:** 스튜디오 (→ `/studio`) after 내 서재, only when `hasStudioGrant()` (`lib/auth/session.ts`) finds an active grant through `studio_access().granted`; request-scoped, fail closed, boolean only. `components/site-nav-server.tsx` (`MainNav`) passes the link to the client `SiteNav` only when granted, so no Studio path or prop appears in other visitors' HTML (an earlier `studio={false}` prop leaked the word into every page and failed AUTH-01; fixed). Current: `aria-current="page"` on `/studio`, `"true"` below it (including `/studio/mfa`). Mobile: the same item in the 메뉴 panel. Public order unchanged. `/studio` authorization and MFA unchanged.
- **Mock:** TEST ONLY `accessError` makes `studio_access` answer 500.
- **Checks (2026-12-11, macOS arm64, Node 24.22.3, Chrome):** `pnpm test` 81/81; `pnpm typecheck` clean; clean `pnpm build` (Google Sans warning only); `pnpm test:browser` 22/22 including new NAV-03 (signed out and customer: public order only; granted before MFA: link after 내 서재, `/studio` → `/studio/mfa`, current there; lookup failure: link hidden, page renders; after MFA: current on `/studio` and `/studio/products`, not on `/books`; 360 px menu panel, no overflow; revoked: link gone and `/studio` 403; no grant fields in HTML) and AUTH-01 (`/admin` 404 never mentions studio). DL-01 now ignores the header's display lookup in its exact RPC list.
- **Screenshots:** scratchpad `shots30/` (operator header at 1440, before-MFA page with the link current, 360 px menu).
- **Not verified:** production; real Supabase `studio_access` latency on every page for signed-in users (one indexed lookup for customers).

## Session 26: release of sessions 23–25
- **Owner-observed (2026-12-11, not seen by Claude):** migration 7 (`20261217000000_bank_transfer_checkout.sql`, the session 25 version) applied in production; `supabase/checks/checkout_state.sql` returned `true, 4, 23, 0, true`; all 49 `supabase/verify.sql` values matched the expected results (SUPABASE_SETUP §1.5, including `authenticated_updates_products true` and `issues_without_month 0`).
- **Release:** sessions 23–25 committed together and pushed to `origin/main` (commit and live results recorded with the next change). Not done, by instruction: `monthly_products_pricing.sql`, real bank accounts, PDF uploads, notice activation, publication, production orders. Analytics stays off. The owner reviews the signed-in product, category and account screens.

## Session 25: file-name-assisted product classification (DEC-054; local, uncommitted)
Builds on sessions 23–24 (still uncommitted). Nothing committed, pushed, deployed or applied. No live SQL, uploads, publication, real bank accounts, analytics, price, account, grant or provider change; product URLs and existing slugs are unchanged.

- **Suggestions only:** `lib/admin/filename.ts` reads PDF names (separators `_ - . space`, case, full-width digits, Korean/Japanese words) and suggests category, date format, duration, start/end year and month, colour, and workbook issue month/year. It never renames or changes files, never sets the URL and never takes a year from today's date, upload or file times. Invalid, reversed, over-10-year, two-digit-year, multi-candidate or contradictory parts stay blank with “확인 필요” and a reason. A year range alone never yields a duration.
- **Studio registration:** bulk has a **파일 이름 분석** table (file, suggestions, warnings including duplicate suggestions, suggested cover with thumbnail) and **분석 결과로 상품 행 만들기**. Each row shows its suggestion, warnings, values kept from manual input, and **파일 이름 다시 적용**; manual values are never overwritten. Every suggested PDF/cover mapping needs its own confirmation (a manual choice counts), and the batch needs “표의 최종 값과 파일 연결을 모두 확인했습니다” before saving. Rows have diary month fields and a workbook “월호 정보” block. 상품 filters by category, date format, year and colour; 관리 edits the new fields. Single registration parses the chosen PDF the same way.
- **Database (migration 7 edited in place, still unapplied; 1–6 untouched):** new `month_from`, `month_to`, `issue_year`, `issue_month` with constraints (`products_years` extended, `products_issue`) and category trigger checks (`CN_ISSUE_FIELDS`); the 12 `bimoji-monthly-NN` issues get `issue_month` from their slug and no year; details travel as one `p_details jsonb` validated by `private.product_details` (keys and JSON types, kind rules, month pairs, ordered ranges, duration = month span, or within `[(years−2)×12+2, years×12]` for a year range). New signatures `studio_create_product(uuid, text, text, text, integer, integer, jsonb)` and `studio_update_product(text, text, text, text, integer, jsonb)`; `catalog_sale` returns the new columns. `monthly_products_pricing.sql` also sets `issue_month` (no year). **Rollout values superseding session 24:** `checkout_state.sql` unchanged (`false, 0, 0, 2, false` → `true, 4, 23, 0, true`); `verify.sql` → **49** values, adding `authenticated_updates_products true` and `issues_without_month 0` (SUPABASE_SETUP §1.5).
- **Customers:** `/diaries` has 날짜, 연도 and 색상 chips built from published diaries only (query `format`, `year`, `colour`; invalid values ignored; “고른 조건에 맞는 다이어리가 없습니다. 전체 보기”). Diary facts show month ranges (“날짜 있음 · 2027년 1월–6월”) and whole years as “5년(60개월) 분량”; database workbooks with an issue month show “N월호” or “YYYY년 N월호”. Analytics paths unchanged (query strings already stripped; tracking off).
- **Demo:** populated Studio products include three synthetic diaries (2027–2031 sage, January–June 2027 oatmeal, undated 60-month sage) so the filters can be reviewed; issues show their month without a year.
- **Checks (2026-12-11, macOS arm64, Node 24.22.3, Chrome):** `pnpm test` 81/81 (new `tests/filename.test.ts`: five conventions, separators and full-width digits, existing names `N월`/`bimoji-monthly-NN`/`…N月号`/the free workbook, Korean/Japanese diaries, 20 invalid/reversed/ambiguous/conflicting cases, unchanged result under different clocks, duplicates, cover pairing, manual overrides, customer diary filters; detail rules in `checkout.test.ts`; database DETAILS-01: backfill on pre-migration-7 rows, conventions as final values, duration bounds, month pairs/order, issue rules, unknown keys/types `CN_PRODUCT_FIELDS`, constraints on direct writes, `catalog_sale` columns, no number spent by refused creations); `pnpm typecheck` clean; clean `pnpm build` (Google Sans warning only); `pnpm test:browser` 21/21 (PRODUCT-01 now confirms the batch; new PRODUCT-02: analysis table, thumbnails, rows from names, blank duration with reason, issue year never inferred, row removal, manual values kept on re-apply, contradictory duration refused in review and by the server on edit, unconfirmed mappings block saving, lost-response retry → no duplicate or extra number, stored details, Studio format/year/colour filters, publish, `/diaries` chips and empty result, product facts, 360 px); `pnpm test:postgres` on PostgreSQL 17.12 passes A–G with the new signature.
- **Screenshots:** scratchpad `shots29/` (bulk analysis, filename review, filtered Studio products, `/diaries` filters at 360 px). Fixes from review: registration tables wrap instead of pushing columns off-screen; each Studio filter's “all” option names its filter.
- **Not verified:** migration 7 on the live project; production; real Supabase Storage uploads; real phones and screen readers.
- **Owner decisions still open:** unchanged from sessions 23–24.

## Session 24: product categories and automatic product URLs (DEC-053; local, uncommitted)
Builds on session 23 (still uncommitted). Nothing committed, pushed, deployed or applied. No live SQL, uploads, publication, real bank accounts, analytics, price, account, grant or provider change.

- **Migration 7 edited in place** (unapplied anywhere; migrations 1–6 untouched): `product_categories` (handwriting/diary/font seeded), `products.category_id` (existing rows → handwriting) and optional diary columns, `product_requests` (idempotent creation), per-category counters with `allocate_slug`, slug-immutable and category guard triggers, `not_sellable` blocker for font categories, `catalog_sale` with category and diary fields, new `studio_create_product(request, category, …)` returning `{id, slug, replayed}`, `studio_update_product` with category and diary fields, and `studio_categories` / `_save` / `_set_status` / `_delete`. **Supersedes session 23's rollout values:** `checkout_state.sql` after → `true, 4, 23, 0, true` (before unchanged `false, 0, 0, 2, false`); `verify.sql` → **47** values (SUPABASE_SETUP §1.5). `monthly_products_pricing.sql` is unchanged and still valid.
- **Public:** the 12 issues keep `/books/bimoji-monthly-NN`; other products render at `/products/<slug>` from database data (canonical metadata, 308 between `/books` and `/products` only for published products, drafts 404 without redirect). `/books` = handwriting; new `/diaries` (empty state “아직 공개한 다이어리가 없습니다.”). Header adds 다이어리 (5 links; mobile menu unchanged in form). `/free-workbook`, `/fonts/fumiune` unchanged. Footer adds “다른 상품 N개 판매 중” only when such products are orderable. Analytics allowlist adds `/diaries` and generated `/products/<code>-<digits>`; tracking off.
- **Studio:** single and bulk registration have a category per row and no slug input; the format is shown before saving (nothing reserved), the full address with a copy button after; retries reuse the row's request id. 상품: category column and filter, category change with “분류를 바꿔도 상품 주소는 바뀌지 않습니다”, diary fields, address with copy. New 설정 → 상품 분류. Demo: `/demo/studio/<scenario>/settings/categories`, `/products/new` (now the real single form, disabled) and `/products/bulk` with synthetic categories.
- **Checks (2026-12-11, macOS arm64, Node 24.22.3, Chrome):** `pnpm test` 72/72 (new database CATEGORY-01: seeded categories, anon/non-admin refusal, per-category sequences, 999999 → 1000000, counter never decreases, collision skip, code locks, archive/delete rules, diary validation, font not publishable; PRODUCT-01: request idempotency, category change keeps slug, slug immutable, audit; unit tests for product paths, catalog by category, footer, registration review and diary values, analytics allowlist); `pnpm typecheck` clean; clean `pnpm build` (Google Sans warning only); `pnpm test:browser` 20/20 (PRODUCT-01 rewritten: no slug input, review reserves no number, lost-response retry → same URL and no extra number, single registration with a refused save then retry, copy button, publish → `/books` “다른 교재” and `/products/…`, category filter, category change keeps the URL and moves the product to `/diaries`; new CATALOG-03: `/diaries` empty and populated, old routes and FUMIUNE page unchanged, `/products/<issue>` 308, draft 404, canonical links, categories settings add/duplicate/lock/archive, archived category not offered, diary product page with facts, price tamper refused and order placed from `/products`, `/books/<db slug>` 308; UI-05 with `/diaries`; forged `saveCategory` refused before any RPC); `pnpm test:postgres` on PostgreSQL 17.12 passes A–G (G: 25 simultaneous registrations → 25 distinct consecutive `diary-000001…025`; 25 simultaneous retries of one request → 1 product, 1 number).
- **Screenshots:** scratchpad `shots28/` (bulk review and partial result, single registration, Studio products, categories, `/diaries` and a diary product at 1440 and 360 px, header routes). The diary product screenshot uses a monthly-issue cover as a synthetic stand-in set directly in the mock.
- **Not verified:** migration 7 on the live project; production; real Supabase Storage uploads; real phones and screen readers.
- **Owner decisions still open:** everything listed under session 23, plus which diaries and font products to create and when a font file/licence workflow should be built.

## Session 23: pricing, bank-transfer checkout, payment accounts, product registration (DEC-052; local, uncommitted)
Nothing committed, pushed, deployed or applied. No live SQL, no real orders, no uploads, no publication, no real bank accounts anywhere in the repository, no analytics, no grant or provider change.

- **Release a7e8ad0 (session 22):** pushed to `origin/main` as a fast-forward from `278265e`; Vercel reported the production deployment completed. Live checks by Claude (plain requests and headless Chrome, 1440 and 360 px): `/`, `/books`, the 12월호 page, `/free-workbook`, `/fonts/fumiune`, `/login` 200, every issue “판매 준비 중”, no horizontal overflow, no page errors; no Umami script, `window.umami` undefined, only coconenne.net contacted; `/admin`, `/admin/orders`, `/admin/mfa` 404 without redirect or mention of studio; `/studio`, `/studio/analytics`, `/studio/settings/security`, `/studio/orders`, `/studio/mfa` 307 to `/login?next=…`; `/library` to login; `/samples` 308; demo Studio 404; free PDF 20,082,209 bytes, SHA-256 `418e2caf7a9a786e…`, unchanged.
- **Owner-reported (not seen by Claude):** the owner reviewed the signed-in production Studio dashboard and 설정 → 보안 after that deployment.
- **Database (migration 7, `20261217000000_bank_transfer_checkout.sql`):** see DEC-052 and SUPABASE_SETUP §1.5. New check `supabase/checks/checkout_state.sql` (before `false, 0, 0, 2, false`; after `true, 2, 17, 0, true`); `verify.sql` now 40 values. Draft `supabase/drafts/monthly_products_pricing.sql` (Korean titles, ₩1,500, descriptions, covers, order; never publishes).
- **Storefront:** `catalog_sale` drives prices, availability and the footer (“월간 교재 12권 판매 준비 중” / “N권 판매 중 · M권 준비 중” / unknown → “판매 정보 확인 중”); a price without the other requirements stays “판매 준비 중”. Database products other than the 12 issues appear on `/books` (“다른 교재”) and `/books/<slug>`.
- **Checkout:** issue page shows the workbook, exact price, bank choice (names only), depositor name and the active purchase notice; signed-out visitors get a login step. The order page shows order number, amount, bank, account number and holder with copy buttons, plus “입금했습니다” (notice only). Library lists unpaid orders with the amount and a link back to the instructions. No deadline or confirmation time is shown.
- **Studio:** 설정 → 입금 계좌 (add, edit, order, activate/deactivate, archive or delete-if-unused); 주문·입금 shows bank and depositor, the customer notice, and requires the received amount to confirm; 상품 has readiness, price, details, cover/PDF upload and verification, **상품 등록** and **여러 상품 등록** (explicit file mapping, review table, per-item results, retry without duplicates).
- **Demo (synthetic only):** `/demo/studio/<populated|empty|error>/settings/payment-accounts`, `/products`, `/products/bulk` (review works, saving disabled), `/orders` with synthetic bank and depositor columns. Customer checkout states are reviewed on the mock-backed preview (port 3400; mock seeded with two synthetic accounts and a ₩1,500 synthetic 1월호).
- **Docs:** DEC-052; SUPABASE_SETUP §1.5 and §7 (how to add products, change prices, manage accounts, publish, confirm); COMMERCE; ADMIN; SECURITY_PRIVACY and PRIVACY_POLICY_DRAFT (depositor name, payment snapshots, seller accounts); new `PURCHASE_NOTICE_DRAFT.md` (Korean purchase/download notice drafts, not for publication, gaps marked); TASKS CHECKOUT-01; INDEX.
- **Checks (2026-12-11, macOS arm64, Node 24.22.3, Chrome):** `pnpm test` 70/70 (database CHECKOUT-01–03, PRODUCT-01, pricing draft, checkout state, verify.sql 40 values; unit tests for readiness, footer, form values, covers, bulk review); `pnpm typecheck` clean; clean `pnpm build` (known Google Sans warning only); `pnpm test:browser` 19/19 including new CHECKOUT-01 (order → instructions/copy → notice stays pending → account edits leave the order unchanged → wrong amount refused → confirmation → verified download; price tamper, double click, repeat submission, no active account, 360 px) and PRODUCT-01 (bulk mapping, review errors, partial failure and retry, single registration, publish gating, catalog/detail from database data); `pnpm test:postgres` on PostgreSQL 17.12 passes A–F (F: 25 duplicate submissions → 1 order; orders racing a deactivation → none after it; 25 simultaneous confirmations → 1).
- **Screenshots:** scratchpad `shots27/` (checkout 1440/360, Studio payment accounts, bulk review and partial result, products; demo accounts populated/empty/error and 360 px, demo products, orders, bulk 360). No horizontal overflow at 360 px.
- **Not verified:** migration 7 on the live project; signed uploads to real Supabase Storage (mock only); the real-Supabase `order_payments` embed in the Studio orders query; production; real phones and screen readers.
- **Launch decisions and prerequisites (owner; no values invented):** apply migration 7 then deploy; run the pricing draft; enter the real accounts by hand in Studio → 설정 → 입금 계좌 and activate them; upload and verify the 12 PDFs in Studio; finalize and activate purchase and download notices (`PURCHASE_NOTICE_DRAFT.md`: seller information, refund method and timing, confirmation-time wording, usage scope) after legal review; decide unpaid-order expiry; set a rule for `evidence_ref`/payer data and its retention; publish the products one by one.

## Session 22: release of sessions 17–21
- **Owner-observed (2026-12-11, not seen by Claude):** production migrations 5 (`20261215000000_studio_metrics.sql`) and 6 (`20261216000000_studio_factor_replacement.sql`) applied in order; all 26 `supabase/verify.sql` values matched exactly (`functions 19`, `studio_tables 4`, `authenticated_begins_replacement false`, …).
- **Release:** sessions 17–21 committed together and pushed to `origin/main` (commit and live results recorded with the next change). Umami tracking stays off (no `COCONENNE_ANALYTICS_TRACKING`); no prices, publication, bank details, grants or authenticators changed. The owner checks the signed-in dashboard and 설정 → 보안; authenticator replacement is not exercised on production.
- **Next task (not started):** workbook pricing and manual bank-transfer checkout.

## Session 21: Umami Hobby mode, metric wording, repository tracking (local, uncommitted)
- **Follow-up (same session):** new browser test ANALYTICS-02 runs the real protected `/studio/analytics` on a Hobby-mode server (port 3278: website ID and dashboard URL set, script URL missing, API URL set but no key): signed-out 307, no grant 403, aal1 → `/studio/mfa`, aal2 → status page with configured/missing/optional settings, the private dashboard link (new tab, `noopener noreferrer`, no iframe), no figures, no summary country card, and **zero** Umami API requests or collection sends. API mode no longer derives “그 밖의 국가” or “알 수 없음” by subtraction (additivity of per-country distinct counts is not documented); only listed countries are shown, each ÷ total visitors on a fixed scale. New `supabase/checks/studio_metrics_state.sql` for checking migration 5 before 6 (verify.sql needs migration 6; tested 4 → 5 → 6 on PGlite). Checks: `pnpm test` 56/56, typecheck clean, build passes, `pnpm test:browser` 17/17.
- **Owner decision (DEC-051):** Umami Cloud Hobby, no paid plan. Production Studio → 방문 분석 shows configuration status, Hobby limits, counted pages and a link to the owner's Umami dashboard (`UMAMI_DASHBOARD_URL`; https; `/share/` refused; nothing embedded). No summary country card, no server Umami requests. API views kept as API mode (only with a reader key). Tracking stays off.
- **Definitions checked:** the docs' `openapi.json` (stats `visitors` = “Unique visitor counts”; metrics `y` = “Count of views/events or unique visitors”, no per-type list) and Umami v3.5.1 source (country/device/path/referrer `count(distinct session_id)`, empty values excluded; events `count(*)`). UI: visitors as plain numbers (no 명, not called sessions); country bars on a fixed 0–100% scale of total visitors (derived rows later removed, see follow-up); device/page/referrer tables marked 잠정 (the old “많이 본 페이지 · 페이지뷰” label was wrong per the source).
- **Demo:** `/demo/studio/<scenario>/analytics` = Hobby with synthetic settings; `?analytics=hobby-off` = nothing set; `?analytics=api` = API mode with synthetic figures (populated/empty/error).
- **Repository tracking:** reviewed `supabase/`, `tests/`, `test-results/`. Nothing generated was tracked (`git ls-files -ci` empty); `test-results/` and `playwright-report/` were already ignored. `.gitignore` now also ignores `blob-report/`, `playwright/.cache/`, `*.trace.zip`, `supabase/.temp/`, `supabase/.branches/`, `supabase/.env`, `tests/**/pgdata/`, `tests/**/*.sqlite|*.db`. Migrations, `verify.sql`, checks, drafts, test sources, the mock, the Postgres stub and the vendored tracker stay tracked. Scan: only synthetic identifiers (`example.test`, test UUIDs), no keys, tokens, sessions or personal paths.
- **Checks:** `tests/analytics.test.ts` 8/8; typecheck clean; build passes; final full runs: `pnpm test` 55/55, `pnpm test:browser` 16/16. Postgres tests not rerun (no SQL change).

## Session 20: Umami visitor analytics, off by default (DEC-050; local, uncommitted)
Builds on the uncommitted sessions 17–19. No Umami account or paid service created, no production collection, nothing committed, pushed, deployed or applied.

- **Research (official sources, 2026-12-11):** umami.is/pricing and docs.umami.is. Cloud Hobby US$0 (100K events, 6-month retention, **no API**); Pro US$20/month (1M events, API, 2-year retention); region US or EU fixed at sign-up; no cookies; visitors = hash(website, IP, User-Agent, monthly salt); country from IP geolocation, IP not stored as a field. Self-hosting: v3.5.1, Node 20.19+, PostgreSQL ≥ 12.14, `DATABASE_URL` + `APP_SECRET`. Not confirmed from docs: the exact Cloud script URL (copy it from the dashboard) and the per-type meaning of metrics `y`.
- **Recommendation:** Umami Cloud Pro; setup steps in ANALYTICS “Setup steps”.
- **Code:** `lib/analytics/policy.ts` (allowlist, sanitizer, config), `lib/analytics/umami.ts` (reader: Seoul windows, 5 s timeout, error codes without the key), `lib/analytics/server.ts`, `components/visitor-tracker.tsx` (root layout; loads only on countable pages), `components/free-pdf-link.tsx`, `components/studio-visitors.tsx` (Studio → 방문 분석 and the summary card), `lib/demo/visitor-fixtures.ts` (populated/empty/error, `?analytics=off`). New Studio section `analytics` (nav, skeleton, demo). Test-only: the mock serves the real Umami tracker (`tests/support/vendor/`, MIT, hash recorded) plus collection and read endpoints.
- **Bug found by the browser test and fixed:** with auto-tracking off, the real tracker keeps the URL/referrer from page load after client navigation, so events were attributed to the wrong page; the site now supplies the current path for every payload and drops the referrer after the first pageview.
- **Checks:** `pnpm test` 53/53; typecheck clean; clean build (known Google Sans warning only); `pnpm test:browser` 16/16 including new ANALYTICS-01 and analytics parts of STUDIO-UI and STUDIO-REVIEW. Postgres tests not rerun (no SQL change).
- **Docs:** ANALYTICS (hosting comparison, definitions, configuration, setup), SECURITY_PRIVACY (inventory section), PRIVACY_POLICY_DRAFT (marked inputs for analytics; still not for publication), SUPABASE_SETUP §4, DECISIONS DEC-050, TASKS METRIC-01.
- **Not verified:** a real Umami account, API responses from Umami Cloud (the reader was tested against a local stand-in shaped from the docs), production behaviour, ad-blocker effects.

## Session 19: compact Studio, authenticator replacement, navigation feedback (local, uncommitted)
Builds on the uncommitted sessions 17–18. Nothing committed, pushed, deployed or applied; no live data, authenticators, grants, enrolment window, prices or provider settings changed. Deployed state is still `278265e` (session 16).

- **Studio layout (DEC-049):** ≈28 px titles, 14 px body, 28/32 px metric values, one content grid. The summary reads: current queues (입금 대기, 환불 검토, **다운로드 미해결**; “현재 기준 · 기간과 무관”) → period toolbar (7일 / 30일 / 직접 선택, dates only for custom) → one statistics row → charts → recent orders. The download card no longer mixes current and period counts: migration 5's `queue` gained `download_unresolved` / `download_oldest` (ANALYTICS). Status pills with text, issue-first product cells, right-aligned tabular amounts, short times with the exact KST time in `title`/`datetime`, server-side paging (25) and sorting for orders, attempts and audit (totals independent of the page), chart read-outs on hover/focus/touch (tables kept), definitions in “?” help. The “관리자 ·” prefix is gone from page headings (browser titles keep it).
- **Authenticator replacement (DEC-048):** 설정 → 보안 → 이 인증 앱 교체, verified with the code of the app that is kept; 15-minute single-use authorization bound to the session; revoke → Supabase unenroll → database confirmation → one new factor. Partial failure leaves the old factor unapproved and shows 제거 다시 시도 (never expires); cancel never restores approval; leftovers can be removed from the same page; the last factor is never offered. New migration 6, `supabase/migrations/20261216000000_studio_factor_replacement.sql`, **not applied** (rollout SUPABASE_SETUP §1.4; `verify.sql` now 26 values, `functions 19`, `studio_tables 4`). Runbook: ADMIN “Replacing an authenticator”.
- **Navigation feedback (DEC-049):** `instrumentation-client.ts` (`onRouterTransitionStart`) → `components/navigation-progress.tsx` (180 ms delay, indeterminate, ends when the committed URL changes, reduced motion, one announcement). Studio data streams in a Suspense boundary after `requireAdmin` (`components/studio-skeleton.tsx`); prices (`components/issue-price.tsx`) and the issue page's purchase panel stream after `notFound`, so 307/403/404 are unchanged (no `loading.tsx` above those routes). `components/pending-button.tsx` on Studio actions, filters (`next/form`), the order and refund forms.
- **Mock:** `tests/support/mock-supabase.mjs` mirrors migration 6 (begin/revoke/removed/cancel/leftover, provider unenroll with an injectable failure and session downgrade), audit paging with `Content-Range`, and the new queue fields.
- **Checks (2026-12-11, macOS arm64, Node 24.22.3, Chrome):** `pnpm test` 47/47 (incl. PGlite STUDIO-08 queue scope and STUDIO-09 replacement lifecycle); `pnpm typecheck` clean; clean `pnpm build` (only the known Google Sans warning, MAINT-02); `pnpm test:browser` 15/15, new NAV-01 (delayed RSC responses: no bar on fast navigation, bar only after ≥150 ms, failed navigation falls back without a stuck bar, rapid clicks, back/forward, query-only, modifier-click, pending filter sends one request, reduced motion) and NAV-02 (status codes), STUDIO-UI extended with the replacement flow (wrong code, provider failure while the kept app works, two simultaneous retries → one removal, expiry, single use, other-session refusal, cancel, leftover removal, audit ids only), STUDIO-REVIEW extended (queue identical for 7d/30d, chart keyboard read-out, page 2 without overlap, amount sort with `aria-sort`, tabular right-aligned amounts, exact KST titles, demo security states). `pnpm test:postgres` on a fresh local PostgreSQL 17.12 (private Unix socket, no TCP; stopped cleanly afterwards): sections A–D unchanged and new section E — 25 simultaneous begins → exactly 1; 25 simultaneous revokes → all “revoked”, one audit row; 25 simultaneous registrations → exactly 1 approval, 2 approved factors.
- **Screenshots** (demo, 1440 and 360 px, all three scenarios, no horizontal overflow): scratchpad `shots24/`.
- **Not verified:** migrations 5 and 6 on the live project; this code on production; the replacement flow against real Supabase and a real authenticator app; real phones, screen readers, Windows/Android.
- **Owner next steps:** review at the local preview; then apply migrations 5 and 6 (SUPABASE_SETUP §1.3, §1.4) before deploying; after deployment, rename the two authenticators in 설정 → 보안 if not yet done.

## Session 18: Studio operational dashboard (DEC-047), local, uncommitted
Includes the uncommitted session 17 work (authenticators under 설정 → 보안). Nothing committed, pushed, deployed or applied; no live data, prices, grants or provider settings changed. No tracker added.

- **Data:**
  - New migration 5, `20261215000000_studio_metrics.sql`: `public.studio_metrics(from, to, product)`. It aggregates all rows on Asia/Seoul days, is SECURITY INVOKER (row-level security still applies), refuses non-operators with `CN_ADMIN_REQUIRED`, and is read-only.
  - `verify.sql` now returns 22 values.
  - Rollout and recovery are in SUPABASE_SETUP §1.3. **Not applied.** Until it is, the dashboard shows an error panel (`PGRST202`) in place of the numbers, and order handling keeps working.
- **Definitions:** ANALYTICS “Studio metrics v1”.
  - 입금 확인액 is labelled as such, never revenue, because there is no refund ledger.
  - Download attempts and verified receipts are counted separately.
  - Unverified outcomes are only the categories the stored state can tell apart.
  - Free-workbook clicks are not tracked.
- **Pages:**
  - 요약: queues for pending payments and refund reviews (current state, oldest waiting), unverified downloads, confirmed payments by day, top products, recent orders.
  - 주문·입금: status counts, filters, waiting time; the "open queue" view ignores the date range.
  - 상품: readiness checklist and per-product results; verify and status actions moved into a 관리 disclosure.
  - 다운로드: cards, a stacked daily chart, outcome table and attempt list.
  - 감사 기록: date and event filters, expandable details.
  - 설정 → 보안.
  - Layout: sidebar on desktop, disclosure menu under 900 px; `/studio/mfa` unchanged.
- **Review copy:** with `COCONENNE_DEMO=1` on loopback, `/demo/studio/populated|empty|error/...` shows the same views with synthetic fixtures (`lib/demo/studio-fixtures.ts`). Buttons are disabled and no database is read. It returns 404 in production mode (tested on both non-demo servers).
- **Checks:**
  - `pnpm test`: 45/45. STUDIO-08 checks aggregate correctness on real SQL: the 10,000 + 12,000 + 8,000 fixture, the 23:59:59 and 00:00 KST edges, month rollover, 245 rows beyond any 200-row sample, cohort rate, waiting times, download outcomes, the product filter, invalid ranges, and refusal for anon, customers and aal1. New `tests/studio-dashboard.test.ts` covers ranges, wording, readiness, navigation and fixture consistency.
  - Typecheck clean; clean build (only the known Google Sans warning).
  - `pnpm test:browser`: 13/13.
    - STUDIO-UI now checks the `studio_metrics` arguments for the default, 7-day, custom, invalid and product-filtered ranges, unknown product values being dropped, the error panel with order handling still working, and the mobile menu.
    - New STUDIO-REVIEW checks every section in all three scenarios at 1440 and 360 px (200, heading, no sideways scroll, disabled buttons, error panels), that the chart table matches its card total, the 7-day preset, the empty-state wording and expandable audit details.
  - `pnpm test:postgres` was not rerun; the throttle is unchanged.
- **Next:** Umami or other visit analytics needs a hosting decision and a privacy review first (ANALYTICS “Next step”, TASKS METRIC-01). A refund ledger is needed before net figures.

## Session 17: authenticators moved to Studio Settings → Security (local, uncommitted)
- **Session 16 deployment:** commit `278265e` (authenticator labels and the centred `/studio/mfa`) was pushed to `origin/main` and Vercel reported "Deployment has completed". Agent-observed signed-out checks:
  - `/`, `/login` and `/free-workbook` return 200;
  - `/admin` and `/admin/mfa` return 404 with no redirect;
  - `/studio`, `/studio/orders` and `/studio/mfa` redirect to `/login?next=…`.
  - The signed-in MFA page and rename were not checked by the agent; the owner renames through Studio.
- **Change:** the 인증 앱 section left the summary for a new page, `/studio/settings/security` (title "관리자 · 보안 설정"), reached from a new 설정 item in the Studio navigation. The summary now shows only operations.
  - `/studio/settings` runs `requireAdmin` first and then redirects to the security page, so it reveals nothing to visitors without access.
  - Viewing and renaming work as before (rename by factor id through `studio_factor_rename`). After a rename, the page returns to the security page.
  - "예비 인증 앱 추가" appears only on the security page, and only while the enrolment window is open and fewer than two authenticators are approved. With the window open and two approved, the page says so instead. The link carries `next=/studio/settings/security`, so enrolment returns there.
  - Shared frame: `components/studio-shell.tsx` (heading, Studio navigation, error line, unapproved-factor warning) is used by both pages. It authorizes nothing itself; each page calls `requireAdmin` first.
  - No change to SQL, migrations, MFA, grants or the attempt limit.
- **Checks:**
  - `pnpm test` 39/39; the path test covers the security path, the 설정 nav item and its current-page rule.
  - Typecheck clean; clean build.
  - `pnpm test:browser` 12/12. STUDIO-UI now checks:
    - the security page signed out (to login), without a grant (403), at aal1 (to `/studio/mfa?next=/studio/settings/security`, including from `/studio/settings`), and after revocation (403);
    - nothing about authenticators on the summary;
    - the 설정 link, its `aria-current` and the `/studio/settings` redirect;
    - the spare link appearing only while the window is open and fewer than two are approved;
    - rename on the new page; no sideways scrolling at 360 px.

## Session 16: administrator account changed (DEC-044); authenticator labels and MFA page layout (DEC-045)
**Owner-observed (2026-12-11; reported by the owner, not observed by the agent):** migration 4 applied in production. All 19 `verify.sql` values matched, including `functions 13`, `studio_tables 3`, `api_privileges_on_studio_tables 0`, `authenticated_renames_factors true` and `anon_renames_factors false`. The owner will rename the two authenticators through `/studio` after deployment; the agent changes no live label or authentication setting.

**Authenticator labels and `/studio/mfa` layout (committed and pushed at the end of session 16; commit and live results in the next session's entry)**
- **Why:** Supabase can't rename a factor, so labels are app-side. Enrolment asks for a name, which becomes the factor's `friendly_name`. Renames go to `private.studio_factors.label` through `public.studio_factor_rename(factor id, label)`.
  - Rename requires full studio authentication and ownership of an approved, verified factor, checked in SQL and in the `renameFactor` action.
  - Labels must be distinct (case-insensitive), 1–40 characters, with no control characters.
  - Renames are audited by factor id.
  - The selector shows labels with enrolment times and submits factor ids.
- **No re-enrolment:** existing factors keep their ids and secrets. Until renamed, they show their enrolment names.
- **The owner's two factors:** they currently show "coconenne studio …07:51" and "…07:53". The owner renames them in Studio 설정 → 보안 (`/studio/settings/security`) after migration 4 and this deployment. The agent changed no live label.
- **Layout:** `/studio/mfa` now uses the login page's centred frame, with a 440 px block and the heading "관리자 2단계 인증". The same frame covers the closed, enrolment (name, then QR code), verification and lockout states.
- **Migration 4:** `20261214000000_studio_factor_labels.sql`, rollout in SUPABASE_SETUP §1.2. It was applied by the owner before this deployment (above).
- **Checks:**
  - `pnpm test` 39/39, including STUDIO-07 for labels and rename by id and STUDIO-06 extended to the new functions.
  - Typecheck clean; clean build.
  - `pnpm test:browser` 12/12. STUDIO-UI now covers:
    - a required name at enrolment and refusal of a duplicate name;
    - cleanup of an abandoned enrolment;
    - renaming both factors by id;
    - choosing "Oracle" submits the Oracle factor's id: the Microsoft app's code fails and the Oracle app's code registers the session with that factor id;
    - a forged rename action at aal1 reaching no RPC;
    - frame checks in the closed, enrolment (1440, 1280×600, 360×740), verification, error and lockout states.

- **Decision:** the single operator is the owner's existing Google account, the one first used to sign in. This replaces DEC-036's administrator part. There is no automatic or email-based admin access. The owner runs the grant SQL for that account's User UID, with a one-hour enrolment window, and closes the window after enrolling two authenticators (ADMIN runbook). The email and UID are not in the repository.
- **Not done:** no SQL executed and no grant made by the agent.

**Session 15 results (observed after the push)**
- **Commit:** `681c8ea`, a fast-forward from `d8e415b`, with the owner's noreply identity and no trailer. Vercel status `success`.
- **Live checks** (plain requests and headless Chrome, signed out):
  - `/`, `/books`, the 12월호 page, `/free-workbook`, `/fonts/fumiune` and `/login` return 200. `/samples` returns 308 to `/free-workbook`, and `/library` redirects to `/login?next=%2Flibrary`.
  - `/admin`, `/admin/orders` and `/admin/mfa` are 404s with no `Location` and no "studio" in the body.
  - `/studio`, `/studio/orders` and `/studio/mfa` redirect to `/login?next=…`.
  - The login page shows the name/email notice, with no consent or "nothing collected" wording, no header image and no overflow at 1440 or 360.
  - OAuth start, stopped at Supabase's authorize step: Google provider, redirect `https://coconenne.net/auth/callback`, S256, return path in an HttpOnly cookie scoped to `/auth/callback`.
  - The free PDF link is unchanged, with the same bytes and SHA-256.
- **Not verified:** `SUPABASE_SECRET_KEY` in Vercel Production. There is no Vercel CLI access here; the owner's earlier report of four Production variables matches the documented four, but the agent didn't observe it. Signed-in pages after this deployment are also unverified.

## Session 15: `/studio` operator console with database-enforced MFA and audit (AUTH-02 steps 1–2; committed and deployed together with session 14)
The agent applied nothing to the live Supabase project; the owner applied migration 3 (owner-observed checks below). The work was committed and pushed together with session 14 at the end of the session. No grants were made, and the intended administrator account is unchanged. No provider settings, live users, prices or Node version changed. The session 14 PRIV-01 work was committed with it (`681c8ea`).

**What changed**
- **Routes:**
  - `app/admin` moved to `app/studio`; paths are centralized in `lib/admin/paths.ts`.
  - `/admin` and `/admin/*` are plain 404s with no redirect.
  - The login return allowlist now has `/studio` instead of `/admin`.
- **Migration `supabase/migrations/20261213000000_studio_mfa_audit.sql`:**
  - `admin_grants.enroll_until`, at most 24 h ahead.
  - Private tables `studio_factors`, `studio_sessions` and `studio_throttle`.
  - `is_admin()` now requires a grant, an aal2 token and a live aal2 session upgraded with an approved TOTP factor, registered by the app within 12 h.
  - `studio_access()` (authenticated, own state only); `studio_mfa_attempt(user, session)` and `studio_mfa_register()` (secret key only: API roles can neither record nor reset attempts).
  - Append-only audit, including truncate; grant changes are audited by trigger, and revoking a grant clears studio sessions.
- **App:**
  - `requireAdmin()` sends signed-out users to login, gives 403 without a grant, and sends granted users who aren't verified to `/studio/mfa`.
  - `/studio/mfa` handles enrolment (QR code and key shown once, never stored or logged) and verification (count, then verify, then register).
  - New read-only `/studio/audit` tab.
- **Security model and runbooks:** ADMIN "Studio access and MFA" covers what each limit protects, first grant, lost device, revocation and lockout. Also DEC-043, SECURITY_PRIVACY, SUPABASE_SETUP §1 and §5, ARCHITECTURE, DESIGN and TASKS.

**Direct Auth API bypasses (summary)**
- An aal2 session obtained by calling Supabase directly is refused by the database, which needs the app's secret-key registration.
- Factors enrolled directly are never approved, and the studio warns about them.
- Direct verify guesses are **not** counted by the app throttle. They're bounded only by Supabase's 15/min/IP limit, and a correct guess still yields a refused session.
- Anyone holding the operator's aal1 session can trigger the 15-minute lockout. That's a denial of service, not access.

**Checks**
- `pnpm test`: 36/36, including PGlite STUDIO-01…05 and the studio path unit test.
- Typecheck clean; clean `pnpm build` with only the known Google Sans warning.
- `pnpm test:browser`: 12/12, including the new STUDIO-UI. All of it ran against the mock, which mirrors the SQL contract; PGlite is the authority for the SQL.

STUDIO-UI covers:
- `/admin` 404s
- signed-out, no-grant and aal1 routing
- direct server-action calls at aal1 reaching no operator RPC
- enrolment, a wrong code that is counted, and audit filtering
- an expired window refusing a started enrolment
- a directly raised aal2 session refused, and a direct rogue factor flagged
- lockout after 5 attempts, even with the right code
- grant revocation giving 403

**Real PostgreSQL 17.12 concurrency check** (follow-up the same day)
- **Setup:** a disposable local server in a scratch folder outside the repo, on a private Unix socket with TCP off. It loaded the test stub plus all three migrations into a throwaway database, then was stopped.
- **Results** (read committed, 25 separate server connections):
  - 10 rounds starting with no throttle row, and 10 starting from an expired window. Every round allowed exactly 5 attempts (numbers 1–5) and counted all 25.
  - A second attempt waited on the first attempt's row lock until it committed, then counted as attempt 2.
  - A committed attempt survived a failed registration on another connection.
- **Boundary:** an attempt inside a transaction its caller rolls back is not kept. The app never does that: each Supabase RPC call commits on its own.
- **Script:** that first run used a scratch script. A sanitized version is now in the repository as `tests/postgres/studio-throttle.mjs` (see the follow-up below).

**Not verified**
- The live project: the migration isn't applied, and the provider settings weren't read.
- Real authenticator apps scanning the QR code: only RFC 6238 test codes were used.
- Screen readers.

**Migration review follow-up (same day)**
- **Hardening:** `studio_mfa_attempt` was executable by `authenticated`, so a signed-in caller could record attempts directly. It is now `studio_mfa_attempt(user, session)`, secret key only. The server calls it with the session it has just verified, as its own committed RPC, before Supabase checks the code. The function checks that the session is live and belongs to that user. API roles can't record or reset attempts; the only reset is `studio_mfa_register`, also secret key only.
- **Explicit revokes:** private studio tables and functions are revoked from `anon` and `authenticated` explicitly as well as `PUBLIC`, so projects whose default privileges grant to the API roles are covered too.
- **New tests:**
  - STUDIO-02 now covers select, insert, update and delete on every private table, the private functions, and truncate on the audit log.
  - STUDIO-06 runs the migrations under Supabase-style default privileges. It failed when I removed the explicit revokes and passed with them.
  - STUDIO-04 covers refusals for a foreign, unknown or ended session.
  - The browser test adds a user token calling the counter and its reset directly (both refused, counter unchanged).
  - A new test checks `supabase/checks/studio_mfa_state.sql`.
- **Real PostgreSQL test in the repo:** `tests/postgres/studio-throttle.mjs` (`pnpm test:postgres`, needs a disposable local cluster; see VALIDATION). It refuses non-local hosts and clusters that already have Supabase roles, and cleans up its database and roles. Adds dev dependency `pg` 8.23.1.
  - Re-run against the secret-key-only function on PostgreSQL 17.12 over a private socket: all checks passed. It was run twice to confirm cleanup, both guards were checked, and the cluster was stopped.
  - No binaries, local paths or secrets are in the repository.
- **Rollout:** compatibility review, exact order, expected values and recovery are in SUPABASE_SETUP §1.1. `verify.sql` now has 17 expected values, and `supabase/checks/studio_mfa_state.sql` tells "not applied", "applied" and "partial" apart.
- **Checks after these changes:** `pnpm test` 38/38, typecheck clean, clean build (known Google Sans warning only), `pnpm test:browser` 12/12, `pnpm test:postgres` passed on 17.12.

**Owner-observed live migration (2026-12-11; reported by the owner, not observed by the agent)**
- The owner applied `20261213000000_studio_mfa_audit.sql` in the production SQL Editor.
- `supabase/checks/studio_mfa_state.sql` returned `true, 3, 3, 3, true, 0`, the "applied" values with no admin grants.
- The `verify.sql` permission values matched the expected ones, per the owner's screenshots.
- No admin grant was made.

**Deployment:** the PRIV-01 and studio changes were committed and pushed together after this (commit and live results in the next session's entry).

**Next for the owner:** grant the existing Google account by its User UID and enrol two authenticators (DEC-044, ADMIN runbook).

## Session 14: PRIV-01, personal-data inventory, name and email only (committed and deployed with session 15)
Nothing was committed, pushed or deployed. No live users, database rows, provider settings, admin access, prices or Node version were changed. No real user data or secrets were read.

**Session 13 results (observed after the push).** `d8e415b` was pushed as a fast-forward from `41304b6`, with the owner's noreply identity and no trailer. Vercel status `success`. Live checks, signed out, headless Chrome on macOS at 1440×900 and 360×740, on `/`, `/free-workbook`, `/books`, the 12월호 page, `/fonts/fumiune`, `/login?next=%2Flibrary` and `/library` (which redirects to login):
- Ivory background and the same text colour and header line everywhere.
- Identical header (height, container, wordmark, menu type) on all routes. Header, homepage content and footer span 128–1312 px at 1440 and 19–341 px at 360; the homepage heading starts at the wordmark's edge.
- Current-route marks correct: none on home; `page` on 무료 체험, 손글씨 교재 and 폰트; `true` for 손글씨 교재 on the issue page; only 로그인 on login and the `/library` redirect.
- No border or underline under 내 서재; no horizontal overflow.
- Footer at the viewport bottom on short inner pages. On the homepage the order is header, content, footer, notice and, on phones, the CTA, with no overlap.
- `/samples` 308 → `/free-workbook`; the free PDF hash is unchanged.
- Not verified live: hover and focus styles, signed-in pages, real phones, Windows and Android.

**Inventory.** `docs/SECURITY_PRIVACY.md` now has a “Personal data inventory”. It separates what coconenne receives, persists and displays from what providers manage, and marks each claim as verified in code, read in Supabase Auth's source, or unverified provider behaviour. Key facts:
- Supabase always requests Google's `email` and `profile` scopes and stores the name, photo URL, email, email-verified flag and Google account id in `auth.users` and `auth.identities`.
- Access tokens carry that metadata, and the HttpOnly `sb-<ref>-auth-token` cookie holds the session, photo URL included.
- The app's own tables hold the user id, `profiles.display_name` (the name, copied at sign-up), orders, payment confirmations (operator free-text `evidence_ref`), consent and download records, and audit events. They hold no email copy, phone, address or card data.

**Name and email only (DEC-042).**
- `viewerFromUser()` in `lib/auth/policy.ts` projects the user onto `{ id, name, email }`; `googleAvatar()` and every photo read are gone.
- The account menu shows the initial only, with no image and no `src`.
- Unit test AUTH-03/PRIV-01 feeds Google-shaped metadata with photo fields and asserts the result has exactly id, name and email.
- The local Supabase mock now returns Google-shaped metadata with a synthetic photo URL. Browser test AUTH-01/T18 checks that no rendered page or app response (HTML, RSC, JSON, JS) contains the photo URL, `avatar_url`, `"picture"` or the Google account id, that no request goes to `googleusercontent.com`, and that the avatar has no `img`.
- Provider-side photo metadata remains and is documented as such.

**Login disclosure.** Below “처음 이용하시면 계정이 함께 만들어집니다.” the page now says “coconenne은 Google 계정의 이름과 이메일 주소를 로그인 확인과 내 서재 서비스에 사용합니다. Google 비밀번호는 coconenne에 전달되지 않습니다.”
- It is one short centred paragraph, each sentence wrapped on its own; the approved layout is otherwise unchanged.
- It has no consent wording and no claim that nothing is collected; LOGIN-01 checks both.

**Policy draft.** `docs/PRIVACY_POLICY_DRAFT.md` (Korean) covers items and purposes, retention, deletion, third parties, processors and overseas transfer, cookies, rights, safeguards, the privacy officer and the effective date. It is grounded in the inventory, with every missing input marked `[입력 필요]`. It invents no retention periods or business details, is marked not for publication and not legal advice, and is not linked from the site.

**Checks:** `pnpm test` 30/30, `pnpm typecheck` passed, clean `pnpm build` passed (only the known Google Sans warning, MAINT-02), `pnpm test:browser` 11/11, with LOGIN-01 re-run after the final wrapping change. Login screenshots at 1440×900 and 360×568 and the signed-in header were reviewed.

## Session 13: one palette and one header on every route
The owner reviewed and approved the homepage width, the ivory palette and the unified header and navigation. These changes and their docs were committed on top of `41304b6` with the owner's noreply identity and no co-author trailer, pushed normally to `origin/main` and deployed (authorized). The hash, deployment status and live results were reported to the owner and will be recorded here with the next change (no docs-only commits). Pre-commit scan: in-scope files only, no secrets, personal data or binaries; Node, Google Sans loading, the live database, prices and admin access were not changed.

**Session 12 results (observed after the push).** `41304b6` was pushed as a fast-forward from `c5c2c54`, with the owner's noreply identity and no trailer. Vercel status `success` (“Deployment has completed”). Live checks, signed out, headless Chrome on macOS, no accounts used:
- `/login` at 1440×900, 1280×600, 360×740 and 360×568: the block is centred (400 px wide, 322 px at 360) with centred text, a two-line balanced description and a centred free-workbook link. No horizontal overflow.
- Google button computed styles: white fill, 1 px `#747775`, `#1F1F1F`, 500 14/20, 20×20 G with a 10 px gap, G and text centred together, Google Sans loaded.
- `?error=oauth`: the alert is left-aligned inside the block at all four sizes.
- The footer sits at the viewport bottom on short pages (`/login`, `/fonts/fumiune` at 1440×900 and 360×740) and follows the content on taller ones.
- OAuth start, stopped at Supabase's authorize request so it never reached Google: provider `google`, `redirect_to=https://coconenne.net/auth/callback`, PKCE S256 challenge, return path `/books/bimoji-monthly-12` in an HttpOnly cookie scoped to `/auth/callback`, HttpOnly verifier cookies.
- Unverified: a full Google sign-in through the new button, signed-in pages after the change, iOS Safari, Windows/Android, screen readers.

**Palette and layout tokens** (`app/base.css`): `--color-page` (ivory `#faf9f5`), `--color-text`, `--color-muted`, `--color-border`, `--color-ink`, `--color-surface`/`-hover`, `--color-accent`, `--color-focus`; `--page-max` 1184 px, `--page-gutter` 32 px (19 px at ≤780 px), `--page-inset` (puts a full-width block's content on the container edges), `--header-height` 74 px. A low-specificity default focus ring (`:where(a, button, summary, [tabindex]):focus-visible`, 2 px green outline) applies where a component has no ring of its own.

**Homepage.**
- It now uses the shared ivory background, text, muted text and subtle borders. The F structure is unchanged: its sections inset to the shared container, so they line up with the header and footer (at 1440 px the content now starts at 128 px rather than 72 px).
- The green and neutral feature panels keep their fills. The dark panel frame and section rules stay, now using the ink token.
- Cover backdrops use the same surface as the catalog. The homepage's orange focus ring was replaced by the shared ring.
- All homepage-specific header and footer overrides are gone (81 px height, 5% padding, dark bottom border, 14 px/400 links, 26 px phone wordmark, hidden ↗, permanent underline under 내 서재, footer width, colours and link styles). What remains is content only: the full-width shell, the extra footer lines, the sample-content notice and the phone CTA, which now has an ivory background.

**Header states.**
- Current route: `aria-current` from the path only, `"page"` on the page itself and `"true"` for a page inside a section (an issue under 손글씨 교재). It shows as green text with a 2 px bar under it, or a 3 px left bar in the open phone menu. `/login?next=/library` does not mark 내 서재; the header 로그인 is `aria-current="page"` on `/login` (new client component `login-link.tsx`).
- Hover: a thin underline. Keyboard focus: an outline ring. A focused current link shows both, ring and bar.
- The Google button styling is unchanged.

**Checks:**
- New browser test UI-05 (local mock) runs at 1440×900 and 360×740 on `/`, `/free-workbook`, `/books`, the 12월호 page, `/fonts/fumiune` and `/login?next=%2Flibrary`. It checks:
  - the page and text colours and the header border
  - that header height, container edges, wordmark size, font and position, nav type, nav gap and the footer are identical to `/`
  - no border or underline under 내 서재, and the expected `aria-current` on each route
  - no horizontal overflow, and that the homepage heading lines up with the wordmark and the panels keep their fills
  - the current, hover and focus styles on desktop, and the left bar in the phone menu
- `pnpm test` 30/30, `pnpm typecheck` passed, clean `pnpm build` passed, `pnpm test:browser` 11/11. Screenshots reviewed.

**Follow-up recorded, not done (MAINT-01, MAINT-02 in TASKS):** the Node version alignment and the Google Sans fallback-metrics warning seen in Vercel's build. Node was not upgraded in this session.


## Session 12: full-height page frame and the login page
The owner approved the centred login design and the page frame. These changes and their docs were committed on top of `c5c2c54` with the owner's noreply identity and no co-author trailer, pushed normally to `origin/main`, and deployed (authorized). The commit hash, deployment status and live checks were reported to the owner and will be recorded here with the next change (no docs-only commits). Pre-commit review: in-scope files only; the secret, personal-data and binary scan found nothing; the G SVG has no scripts or external links. Profile-data handling, prices, product status, admin access and the live database were not changed.

**Pending follow-up (PRIV-01):** a personal-data inventory and an accurate login disclosure, requested by the owner and not started. No statement that no personal information is collected may be made.

**Session 11 results (observed after the push).** `c5c2c54` was pushed as a fast-forward from `4ceae4d`, with the owner's noreply identity and no trailer. Vercel status `success` (“Deployment has completed”). Live checks, signed out, headless Chrome on macOS:
- `/`, `/books`, the 12월호 page, `/free-workbook`, `/fonts/fumiune` and `/login` return 200.
- `/samples` returns 308 to `/free-workbook`, keeping the query string, and `/library` returns 307 to `/login?next=%2Flibrary`.
- Header order and 로그인 are correct, with 메뉴 at 360 px; Pretendard 400/500/600 loads; there is no horizontal overflow.
- The viewer fits the whole page at 1440 and 360 px with 6 thumbnails, and ArrowRight moves to 2/6.
- The free PDF is 20,082,209 bytes with SHA-256 `418e2caf…3e3e` (unchanged).

**Owner-observed in production (not automated):** the signed-in header account menu and logout from it work.

**Page frame.**
- `body` is a flex column at least `100dvh` tall (`100vh` fallback), and `main` takes the spare height (`app/base.css`). Short pages end with the footer at the viewport bottom; long pages put it right after the content. Nothing is fixed or absolutely positioned and there are no spacer heights.
- `viewport-fit=cover` (layout `viewport` export) enables safe-area insets. `body` pads left and right; the footer, the F homepage notice (above 650 px) and the sticky mobile CTA pad the bottom.
- Before the fix, `/login` at 1440×900 ended its footer at 529 px.
- Browser test UI-04 checks `/`, `/login`, `/fonts/fumiune`, the 12월호 page and `/free-workbook` at 1440×900, 1280×600, 360×740 and 360×568. The page height must equal max(viewport, natural content height), measured by briefly turning off `main`'s growth. Blocks must not overlap, the last block must end the page, and on short pages it must sit at the viewport bottom. On the phone homepage the sticky CTA must end up below the notice. AUTH-01/T18 checks the empty library at four sizes. UI-04 failed on the old build and passes now.

**Login page.**
- Content: a borderless, shadow-free block, at most 400 px wide and centred in the space between header and footer. Eyebrow “MY LIBRARY”, h1 “내 서재로 들어가기” (28–32 px, 600), the description, a full-width Google button, “처음 이용하시면 계정이 함께 만들어집니다.” and “무료 워크북 먼저 둘러보기 ↗” → `/free-workbook`. No terms link or consent wording.
- Errors (`role="alert"`) and the not-configured message appear inside the block. The return path (`next`, allowlisted), the signed-in redirect and the Supabase OAuth/PKCE server action are unchanged.
- Google button, following Google's branding guidelines (developers.google.com/identity/branding-guidelines, Light theme):
  - Style: white fill, 1 px `#747775` border, `#1F1F1F` Google Sans Medium 14/20 (self-hosted by `next/font/google` at build time; the Korean part falls back to Pretendard), at least 40 px tall, 12 px before the G, 10 px after it.
  - The G is the standard multicolor G from Google's `signin-assets.zip` (bundle dated 2026-04-15). Only the SVG's size and viewBox were changed, to drop the 40 px outline; provenance is in `assets/brand/google/README.md`. It renders identically to Google's `g-logo.png`. The G is never faded or recolored.
- Pending: `useFormStatus` disables the button, sets `aria-busy`, changes the label to “Google로 이동하는 중…” and announces it in a polite status.
- Browser test LOGIN-01 (local mock) checks:
  - layout at 1440×900, 1280×600, 360×740 and 360×568 (≤400 px, centred, borderless, heading size and weight, full-width button, page frame, no overflow)
  - the button's computed colors, border, font, padding, G size and 10 px gap, and that Google Sans loads
  - the error alert staying inside the block
  - Tab reaching the button and Enter starting OAuth, with the server action held back so the pending state shows; a second Enter and a forced click are ignored and the mock records exactly one authorize request
  - the return to `/books/bimoji-monthly-12`, and a signed-in visit to `/login?next=/library` going straight on
- Results: `pnpm test` 30/30, `pnpm typecheck` passed, `pnpm build` (clean) passed, `pnpm test:browser` 10/10. Screenshots reviewed.
- **Alignment refinement.** The eyebrow, heading, description, sign-up hint and free-workbook link are centred. The Google button stays full width with its G and text centred, and error messages stay left-aligned inside the block. The description wraps with `text-wrap: balance` (no hard break): two even lines at 1440, 1280 and 360 px. LOGIN-01 checks centred text, the centred link and button group, a two-line description whose shorter line is at least 75% of the longer, and a left-aligned error at 1440 and 360 px with the page frame intact. Vertical position, the footer fix and OAuth behaviour are unchanged.
- **Unverified:** production; a real Google sign-in through the new button; iOS Safari safe areas, the toolbar and `dvh`; Windows and Android fonts. Google Sans has no fallback metrics in next/font (build warning), so the button text can shift slightly when the font arrives.

## Session 11: header navigation and sign-in state; commit and deploy of sessions 6–11
- **Header (DEC-041).** `components/site-nav.tsx` (client) renders 무료 체험 → 손글씨 교재 → 폰트 → 내 서재 with `aria-current` on the current section. At ≤720 px it collapses to a “메뉴” disclosure button (`aria-expanded`/`aria-controls`); Escape or an outside click closes it and returns focus, and the panel links are 16 px. `components/header-auth.tsx` (server) shows the bordered “로그인” link after 내 서재 when signed out. When signed in, `components/account-menu.tsx` shows an avatar button (`계정 메뉴: <name>`, Mantine Menu) whose menu lists the name, email and a POST 로그아웃. The avatar is the Google photo when its URL is an https `lh*.googleusercontent.com` address (`googleAvatar` in `lib/auth/policy.ts`, unit-tested), loaded with `referrerPolicy=no-referrer`; otherwise it's the initial. `getSession()` is React-`cache`d, so the header and footer share one verified check per request. The home-only “글씨 이야기” header link was removed to follow the requested order.
- **Checks.**
  - T01 at 1440 and 360 px: link order, the 폰트 and 내 서재 destinations, 로그인 after 내 서재, the compact menu opened by keyboard with links in view and closed by Escape with focus returned, and no overflow.
  - AUTH-01/T18 (local Auth mock): signed-in header with no 로그인, 내 서재 present, an avatar with the initial “S”, and a menu opened by keyboard showing the name and email that closes on Escape with focus returned. It also checks for no token-like strings in the HTML, and at 360 px that the account button and 메뉴 fit, then logs out from the account menu (header back to 로그인, `/library` → login).
  - `pnpm test` 30/30, `pnpm typecheck`, a clean `pnpm build` and `pnpm test:browser` 8/8.
- **Commit and deploy.** Sessions 6–11 go out together in one commit on top of `4ceae4d` (owner's noreply identity, no co-author trailer, normal push to `origin/main`; production deploy authorized by the owner). The commit hash, Vercel status and live checks were reported to the owner after the push; per the owner's no-docs-only-commit rule they are recorded here with the next change.
- **Before the push (agent):** 94 files. No PDF, archive or env file; `public/` holds only cover and preview JPEGs with no EXIF, comment or XMP metadata; the font files are the official ones (hash test). The secret and personal-data scan of the diff found no keys, tokens, project URLs, personal emails or local paths.

## Session 10b: free-workbook route renamed (uncommitted)
- **Route (DEC-040).** `/samples` is now `/free-workbook` (`app/free-workbook/page.tsx`). Header nav “무료 체험”, the homepage free panel, `/books` and the issue-page links all point there. `next.config.ts` returns a permanent 308 from `/samples` to `/free-workbook`, keeping the query string. The PDF URL, the direct-download behaviour and the viewer and typography work are unchanged. Session entries below this one record `/samples` as it was then.
- **Checks.** T01 checks the 308 and its `Location` (with and without a query), that a browser following `/samples` lands on the free-workbook page, and that the nav link points to `/free-workbook`. All browser tests now use the new path.

## Session 10: preview viewer (uncommitted)
Nothing was committed, pushed or deployed; all session 6–9 changes are kept. One shared component (`components/preview-gallery.tsx`) serves `/free-workbook` (formerly `/samples`) and all 12 issue pages. The inline preview grid, images, captions and the free download are unchanged.
- **Fit page by default.** The viewer fills the viewport minus a 16 px margin on desktop, and the full screen (`100dvh`) at ≤700 px. The page image is sized from the stage with container units (`min(100cqw, 100cqh × 1241/1754)`), so the whole uncropped A4 page shows without scrolling under the header. The image is not sized from the loaded file: that made the page shrink after zooming out, because srcset density changed the intrinsic size. The browser test caught it before the fix.
- **Thumbnails.** A left rail (136 px) on desktop with a thumbnail, page number and a two-line label per page; the selected one has a green border and `aria-current="page"`. At ≤700 px it becomes a horizontal strip under the page with thumbnails and page numbers. The selected thumbnail is scrolled into view on every change.
- **Keys.** Left/Right change the page only while the viewer is open and focus is inside it, and stop at the first and last page without wrapping. Keys are ignored with modifier keys and in inputs, textareas, selects and contenteditable elements. Escape closes, focus returns to the link that opened the viewer, and focus is trapped while open (Mantine). Initial focus is on the selected thumbnail.
- **Header.** Title, “N쪽 중 M쪽 · 미리 보기 i/n” (`aria-live`), “확대해서 읽기” ↔ “전체 쪽 보기” (`aria-pressed`), “원본 이미지” (new tab; hidden on narrow screens, where zoom covers reading) and 닫기. The “이전 쪽 / 다음 쪽” buttons are removed. Zoom fills the stage width (at least 900 px) and scrolls; every page change returns to fit-page.
- **Checks.** New browser test UI-02 at 1440×900 (issue page), 1280×600 and 360×740 (free-workbook page). It checks the whole page inside the viewport and the stage, A4 ratio, no scrolling, at least 45% of the viewport height, title and close visible, and the thumbnail count. It checks that a thumbnail click changes the image and selection, the last thumbnail stays in view, Left at the first page and Right at the last do nothing, and zoom scrolls and resets on a page change. It checks that keys typed into an input inside the dialog are ignored, Escape closes and restores focus, and arrows do nothing after closing. T01 and CAT-01 check the fit on both pages at 1440 and 360 px. Results: `pnpm test` 29/29, `pnpm typecheck` passed, `pnpm build` (clean) passed, `pnpm test:browser` 8/8. I reviewed desktop, short-desktop, mobile and zoomed screenshots.
- **Unverified.** Real phones (iOS Safari `dvh` with the toolbar, touch scrolling of the strip), Windows, and screen readers.

## Session 9: Pretendard as the interim UI typeface (uncommitted)
Nothing was committed, pushed or deployed; the live database, prices and admin access are unchanged. All session 6–8 changes are kept.
- **Font (DEC-039).** Pretendard 1.3.9, downloaded from the official GitHub release (`Pretendard-1.3.9.zip`, SHA-256 `04be351a…c428a`). The official, unmodified static WOFF2 subsets for 400/500/600 (801 KB together) and the OFL notice are in `assets/fonts/pretendard/`; `lib/typography.ts` loads them with `next/font/local` (`display: swap`, Arial metric fallback, preloaded). Files are served from `/_next/static/media`, not `public/`. The subset was chosen over the 2 MB full variable font: it covers Latin and 2,780 Hangul syllables (every Hangul syllable in the site's source is covered), and it has no kana or kanji, so Japanese text renders wholly in a Japanese font instead of mixing Pretendard kana with fallback kanji.
- **Tokens.** `app/base.css` holds every stack: `--font-ui` (Pretendard; the one token to change for FUMIUNE), `--font-ja` (Hiragino Sans, Hiragino Kaku Gothic ProN, Yu Gothic UI/Yu Gothic, Meiryo, Noto Sans JP/CJK JP), `--font-ko` (rare Hangul), `--font-sans`, `--font-sans-ja` (used for `:lang(ja)`), `--font-wordmark` (Georgia), `--font-specimen` (FUMIUNE placeholder serif), plus weight tokens 400/500/600. The Mantine theme uses `var(--font-sans)` for body and headings. Removed: the `-apple-system`/`system-ui` stacks in the theme, the F homepage wrapper, the F header wordmark, and the F headings.
- **Wordmark.** Georgia bold with the green dot on every page, header and footer, including the F homepage (previously a sans wordmark without the dot there). 36 px header and 30 px footer on desktop. On mobile it's 30 px, and 26 px in the F header so the nav fits at 360 px.
- **Spacing and weights.** Negative tracking reduced from −0.055…−0.078 em to −0.02…−0.03 em on headings (F hero −2.5 px at 63 px → −0.03 em at 60 px). Headings are line-height 1.3 and body 1.7. Korean uses `word-break: keep-all` (normal for Japanese). Hierarchy: 400 body, 500 nav, hero and buttons, 600 headings, eyebrows, table heads and `strong`; nothing heavier.
- **Kept.** PDF covers and interior images are unchanged. The FUMIUNE specimen and journal glyphs still use the labelled system-font placeholder (`data-specimen`). The demo-only synthetic cover title keeps its serif.
- **Checks.** `pnpm test` 29/29, including a new test that the font files match the official release hashes, that the OFL notice is present, and that no CSS module hard-codes a system stack. `pnpm typecheck` passed; `pnpm build` (clean) passed; `pnpm test:browser` 7/7. T01 now checks at 1440 and 360 px on home, an issue page and `/samples` that Pretendard 400/500/600 are loaded, body and headings use Pretendard, the header and footer wordmarks use Georgia, `lang="ja"` text uses the Japanese font first, and there's no horizontal overflow. A separate headless Chrome run against the local production build saw the three WOFF2 files return 200 on home, `/books`, an issue, `/samples`, `/login` and `/fonts/fumiune`, with `document.fonts` reporting them loaded. A 360 px overflow in the preview captions, caused by long Japanese quotes under `keep-all`, was fixed by giving the preview figure and caption columns `minmax(0, 1fr)`. T01 now checks all 12 issue pages for overflow at both widths; this check failed on the unfixed build (12월호 at 360 px) and passes now.
- **Unverified.** Production; Windows and Android rendering of the Japanese fallback (checked on macOS Chrome only); signed-in library and admin screens (they share the same tokens and Mantine theme, but I didn't take screenshots signed in).


## Session 8: pre-deployment review of the detail pages (uncommitted)
- **Comparison caption corrected.** The free workbook prints body page numbers (body = PDF page − 2; its contents list starts “01 교정 전 기록”). PDF p.74 “これからの文字” says “첫 페이지와 비교하고…”: that is body p.01 = **PDF p.3 “はじめの記録”** (before record), not PDF p.1 (the cover). PDF p.73 “最後の記録” repeats the same five expressions with the same instruction. The p.74 caption and alt text, the p.3 alt text and the first usage line now name 3쪽 / 73쪽 / 74쪽 explicitly (labels use PDF page numbers). No other caption refers to a “first page”.
- **Local preview for owner copy review:** production build with no Supabase settings (no admin or customer data), and `COCONENNE_FREE_WORKBOOK_URL` set to the already-public free PDF so the download buttons look as in production.
- **Admin hardening** recorded as follow-up only (TASKS AUTH-02). No admin route, permission or grant was changed.
- Checks after the copy fix: `pnpm test` 28/28, `pnpm typecheck` passed, `pnpm build` (clean) passed, `pnpm test:browser` 7/7.

## Session 7: Korean display titles and interior previews (uncommitted)
Starts from deployed `4ceae4d`. Per the owner, the session 6 notes below were **not** committed separately; they go out with this feature change. Nothing was committed, pushed, deployed or uploaded; the live database, prices, product status and admin access are unchanged.

**Titles (DEC-038).** Monthly issues are shown as “365일 일본어 바른 글씨 습관 — N월호” and the free workbook as “하루 한 장, 일본어 손글씨 교정” on the homepage panels, `/books`, issue pages, `/samples` and in `<title>`/description metadata. Detail pages name the printed cover title (365日の美文字習慣 N月号 / 大人の美文字練習帳) because the covers are unchanged. Slugs, file names, covers and hashes are unchanged (`lib/catalog.ts`: `seriesTitle`, `printedSeriesTitle`, `freeWorkbook.printedTitle`).

**SQL (drafts only, not applied).** `monthly_products_draft.sql` now inserts the Korean titles. New `monthly_products_retitle.sql` renames rows that still carry the old Japanese titles (title only; skips rows the owner retitled; idempotent; tested in PGlite). Production still holds the old titles (owner-registered in session 6); the admin product list shows them until the owner runs the retitle draft, and it must run **before the first real order** because receipts and the library show `title_snapshot`.

**Interior previews.** `lib/previews.ts` + `components/preview-gallery.tsx`; 54 JPEGs in `public/previews/` (5.1 MB; 1241×1754, 150 dpi MuPDF render of the whole page, no crop or edit, rendered from the originals read-only).
| Book | PDF pages | Content |
|---|---|---|
| Free workbook (83 pp.) | 3, 5, 9, 47, 53, 74 | はじめの記録 (before record + self-rating) · 横線と縦線 (basic strokes) · ひらがな あ〜た · 時間 (kanji–kana words) · 朝 (4 conversation sentences) · これからの文字 (comparison with page 1, goals, 12 review expressions) |
| Each monthly issue | 2, 3, 4, 5 | study guide + the month's day themes · day 1 言葉の練習 (5 words) · 日常表現の練習 (3 expressions with 말투/사용) · 短い文章と自由練習 (sentence, 오늘의 문법 in 2–12월호, 今日のひとこと, checklist) |

All 66 candidate renders (12 free, 48 monthly) were inspected on contact sheets, and the chosen pages at full size: complete pages, no missing glyphs; furigana, romaji, Korean glosses and pale tracing text are legible at 1241 px. The 3-page day structure and every element named in the captions were checked in the text layer of all 12 issues. Day-1 expressions, sentences and grammar points were extracted from the text layer and matched against the images. Captions describe only what each page shows. Labels use the PDF page number (“95쪽 중 3쪽”); the free workbook's printed body numbers are PDF page − 2. The 13 source PDFs still match the archive manifest SHA-256 values.

**Pages.** `/samples`: title, facts and the download card near the top, then 6 previews, “이렇게 사용하세요” (from the workbook's own guide page), and a repeated download band. Customer copy no longer mentions storage. Each issue page: summary and sale status as before, then 4 previews, a usage list and the free-workbook link. Previews are two columns on desktop and one on mobile; click opens an enlarged dialog with previous/next and “원본 크기로 열기”; without JavaScript the link opens the image. `next.config.ts` allows `/previews/**`, and `proxy.ts` skips it. Ordering is unchanged: no order form without a published price and an active purchase notice.

**Checks (local).** `pnpm test` 28/28 (new: preview inventory/size, Korean titles with unchanged identifiers, retitle draft); `pnpm typecheck` passed; `pnpm build` (clean) passed; `pnpm test:browser` 7/7. T01 checks at 1440 and 360 px that previews decode, keep the A4 ratio, are at least 300 px wide, have alt text and page labels, and that enlarge/next/close work. CAT-01 checks two download links, both direct to storage. Screenshots (home, books, issue, free workbook, enlarged views, ready state) were reviewed. The secret and path scan found nothing; `public/` holds only `covers/` and `previews/` JPEGs.

**Unverified / for the owner.** Production (not deployed); real phones (the enlarged view on a 360 px screen is barely larger than the inline image, so “원본 크기로 열기” is the zoom path there); the wording of captions and usage text (owner copy review); Vercel image-optimization usage with 54 more images.

---

## Session 6: owner live setup, commit and production deploy of sessions 4–5
**Owner-reported (not observed by the agent before deploy):** public `free-workbooks` bucket created and the optimized free PDF uploaded; all 12 monthly products registered as drafts with NULL prices (`supabase/drafts/monthly_products_draft.sql`); `COCONENNE_FREE_WORKBOOK_URL` added to Vercel Production. No product was published, no price set and no admin granted by the agent.

**Pre-commit checks (agent):** reviewed all pending changes. No PDF, archive or env file is staged; `public/` holds only the 13 cover JPEGs with no readable metadata; `.env.example` holds names only. The secret scan found no keys, tokens, project URLs or personal emails. `pnpm install --frozen-lockfile` up to date; `pnpm test` 25/25; `pnpm typecheck` passed; `pnpm build` (clean) passed; `pnpm test:browser` 7/7 (local mocks). Node 24.22.3, pnpm 11.25.0.

**Commit and deploy (observed):** `4ceae4d` (“Show the real monthly catalog and free workbook; session-aware footer”), authored with the owner's noreply identity and no co-author trailer. It was pushed as a normal fast-forward `7cdf2fb..4ceae4d` to `origin/main`. The GitHub commit status from Vercel went from pending to `success`, “Deployment has completed”, about 40 s after the push.

**Live checks on https://coconenne.net (observed by the agent 2026-12-11, read-only: curl and headless Chrome at 1440 and 360 px):**
- `/`, `/books`, `/books/bimoji-monthly-01`, `/books/bimoji-monthly-12` and `/samples` return 200. `/books/spring`, `/api/sample` and `/demo/books` return 404.
- **Covers:** the home page shows the 12월호, 1월호 and 2월호 covers plus the free workbook (5/5 decoded). `/books` shows 12 distinct monthly covers, 12/12 decoded. The issue and `/samples` pages decode 1/1. `/covers/*.jpg` serve as JPEG, and `/_next/image` serves AVIF (about 20–35 KB at w=384). No page errors and no horizontal overflow. Screenshots were inspected: the F layout matches local.
- **Footer** on all checked pages: “월간 교재 12권 판매 준비 중 (가격 미정) · 무료 교정 워크북 배포 중”, plus the signed-out “로그인” link.
- **Monthly ordering unavailable:** every issue tile and page shows “판매 준비 중”. Issue pages say “가격이 정해지지 않아 아직 주문을 받지 않습니다.” There is no ₩ amount, no 주문 button and no consent/order form. This is consistent with the owner-reported 12 unpriced drafts, which RLS hides from anonymous visitors.
- **Free workbook:** `/samples` says “로그인 없이 무료로 받을 수 있습니다.” and links “무료 워크북 PDF 받기 (20.1 MB)” directly to `https://<project-ref>.supabase.co/storage/v1/object/public/free-workbooks/Bimoji_Vol01_83p_Free_Optimized.pdf`, not through Vercel. HEAD returns 200 with `application/pdf`, `content-length: 20082209` and `access-control-allow-origin: *`. The downloaded file is **20,082,209 bytes, SHA-256 `418e2caf7a9a786eb887dd3dd80633072ada214f1ad46a5937d62a7af6103e3e`, byte-identical (`cmp`) to the local optimized copy.**

**Not verified:**
- The database itself: product rows, drafts and NULL prices were inferred from the storefront, not queried.
- Calling the order server action or `place_order` against production. Local tests cover the refusal.
- Signed-in footer and library on production after this deploy.
- Downloading the free PDF in real Safari, iOS or Android browsers.
- Vercel image-optimization usage and quota.

Admin access, prices and product status were not changed.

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
