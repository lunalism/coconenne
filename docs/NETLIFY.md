# Netlify hosting test
Test only (DEC-110). The real site stays on Vercel. No domain, database or secret is connected to the test project.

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
