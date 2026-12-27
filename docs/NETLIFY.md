# Netlify hosting test
Test only (DEC-110). The real site stays on Vercel. No domain, database or secret is connected to the test project.

## What the code needs to know
- Build: `netlify.toml`. Node comes from `.nvmrc`. The adapter is Netlify's own and is not pinned.
- A running function is not told its deploy context, so `next.config.ts` writes host and context into the bundle (`buildMarks`).
- `COCONENNE_SERVICE=production` must **not** be set on a test project. Without it every deploy is read-only (POST answers 403), sends no notification and is never indexed.
- A Netlify deploy is open to anyone with its address: drafts, unpublished languages and the demo are off there.
- Without a database: 55 diaries from `lib/commerce/static-catalogue.ts`, all “판매 준비 중”. `COCONENNE_PUBLIC_LOCALES=en` opens English.

## Limits that matter
| Host limit | Consequence here |
|---|---|
| Functions stop after 60 s | Checking a large private PDF (up to 300 s on Vercel) is off with outside sales (`file_checks`) |
| Function answers of about 6 MB | No PDF passes through a function: free files are linked in public storage, paid files by signed address |
| Credits are shared by the team; used up means all its projects stop | Draft deploys for tests; media stays cached |

## Commands
```sh
netlify build --context deploy-preview
netlify deploy --no-build --context deploy-preview   # a draft address, not the production deploy
```
