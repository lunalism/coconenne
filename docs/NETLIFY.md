# Netlify hosting test
Written for the hosting test (DEC-110). Since 2026-12-30 the real site is served by the project `coconenne-net`; what holds for both hosts is in [HOSTING](HOSTING.md).

## What the code needs to know
- Build: `netlify.toml`. Node comes from `.nvmrc`. The adapter is Netlify's own and is not pinned.
- A running function is not told its deploy context, so `next.config.ts` writes host and context into the bundle (`buildMarks`).
- `COCONENNE_SERVICE=production` must **not** be set on a test project. Without it every deploy is read-only (POST answers 403), sends no notification and is never indexed.
- A Netlify deploy is open to anyone with its address: drafts, unpublished languages and the demo are off there.
- Without a database: 55 diaries from `lib/commerce/static-catalogue.ts`, all “판매 준비 중”. `COCONENNE_PUBLIC_LOCALES=en` opens English.

- A public deploy on the free plan gets a comment (with a line break before it) and a badge from Netlify. The line break in `<head>` made React redraw every page (error 418) and dropped the badge; `headWhitespaceFix` removes that blank text only (EXT-WEB-13). The badge itself is never hidden or changed. Draft deploys have neither.

## Limits that matter
| Host limit | Consequence here |
|---|---|
| Functions stop after 60 s | Checking a large private PDF (up to 300 s on Vercel) is off with outside sales (`file_checks`) |
| Function answers of about 6 MB | No PDF passes through a function: free files are linked in public storage, paid files by signed address |
| Credits are shared by the team; used up means all its projects stop | Draft deploys for tests; media stays cached |

## Commands
```sh
netlify deploy --context deploy-preview   # builds, then a draft address; not the production deploy
```
Build and deploy in one command. `netlify build` followed by `netlify deploy --no-build` sends `.next` as it is: pages answer, but every file of `public/` is a 404 (seen 2026-12-27).

A new Free team asks for a team sign-in on every address of the project (Project configuration → Visitor access). Real visitors see nothing until that is off.

## With a separate test database (2026-12-28)
```sh
netlify deploy --context branch-deploy --alias staging
```
- A deploy with `--alias` is recorded as `branch-deploy`. Its variables must be set in that context; values in `deploy-preview` are not seen, and Studio says that sign-in is not set up.
- Variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `COCONENNE_SITE_URL` (the alias address), `COCONENNE_ISOLATED_DATABASE=confirmed`, `COCONENNE_FREE_WORKBOOK_URL`. Never `COCONENNE_SERVICE`.
- New database: revoke the automatic grants to `anon` and `authenticated` first, then the migrations in the order of HANDOFF. Supabase Auth: only Google on, Email off, redirect address of the alias. The first operator signs in once (refused), gets the grant with an open enrolment hour, enrols, then sign-ups are switched off and the hour is closed.
- Publish English in Studio; the variable for languages is not read once a database answers.
- Redirects: see DEC-114.

## Result, 2026-12-27
- Project `coconenne-studio-preview`, Free, no database and no secret. Four drafts and two public deploys (30 credits by the published rate).
- Runs on Node.js 26 with Next.js 16 through adapter 5.16.13, in `us-east-2`. From Korea every page is answered by a function there, because the pages are dynamic.
- Checked there: pages in Korean and English, 404s, POST refused (403), no indexing, pictures, covers, partial video requests (206), the finished film in three places, `tests/portfolio.spec.ts` against the public address.
- Not checked there: sign-in, Studio, policies from the database, 내 서재 (no database is connected on purpose).
- The badge: fixed at the lower right, 202 × 64 px, on every page of a public Free deploy; nobody can hide it on Free.

## Stored pages (2026-12-28)
- `COCONENNE_PAGE_CACHE=on` in the deploy context. `cache-status` tells what happened: `"Netlify Edge"; hit` means no function ran.
- A new deploy starts with nothing stored. The first visit to a page takes seconds; the next ones do not.
- Studio → 설정 → 사이트 운영 → “방문자 화면 새로 고치기” expires every stored page.
- The preview address of one deploy does not share stored pages with another.

## Making it the real site (not done; needs the owner's approval)
- Production context only: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `COCONENNE_SITE_URL`, `COCONENNE_SERVICE=production`, `COCONENNE_FREE_WORKBOOK_URL`, `COCONENNE_KOREAN_FREE_URL`, `COCONENNE_KOREAN_FREE_PAGES_URL`, `COCONENNE_PUBLIC_LOCALES`. Enter values in Netlify's own screen.
- A deploy preview that receives the real database's address refuses it (`lib/site/database-guard.ts`) and runs without a database.
- When the site is built on a computer and uploaded with the CLI, run it with `NETLIFY=true` in the environment. Netlify's own builders set it; the CLI does not. Without it the build carries no mark of its host, and the deploy counts as a preview: every save and sign-in answers 403. Check `COCONENNE_BUILD_HOST=netlify` and `COCONENNE_BUILD_CONTEXT=production` in `.next/required-server-files.json` before a production deploy (found on 2026-12-30).
- The domain stays the same, so the redirect addresses in Supabase and Google do not change.
- Pages are made by a function in Ohio while the database is in Seoul. Stored pages (DEC-117) hide that from most visitors: set `COCONENNE_PAGE_CACHE=on` in the production context too.

## The first visit after a deploy
While indexing is off there is no sitemap; `scripts/warm.mjs` then follows the site's own links. Measured on the private test deploy: the first page after a deploy took 6.0 s (the function starts), the other 29 pages about 0.6 s, every second visit about 0.1 s. A new deploy empties the stored pages. Right after a deploy run `node scripts/warm.mjs https://<site>`; it opens every page of the sitemap once, so visitors meet stored pages.
