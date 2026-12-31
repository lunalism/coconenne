# One code, two hosts
P4.13, DEC-169 to DEC-171. The same commit runs on Vercel and on Netlify; a move changes settings and DNS, not code. Netlify's own limits: [NETLIFY](NETLIFY.md).

## Which deployment is the real site
Both must hold: the host calls it a production deployment, **and** it has `COCONENNE_SERVICE=production`. Set that variable on one host at a time, in the production scope only.

| Deployment | Database | Writes | Drafts | Search |
|---|---|---|---|---|
| Real site | the real one | yes | no | as Studio says |
| Vercel production without the variable | none | refused (403) | no | closed |
| Vercel preview, any Netlify test deploy | none, unless it is a separate one and `COCONENNE_ISOLATED_DATABASE=confirmed` | only with that | Vercel preview only | closed |
| A computer | what it is given | yes | yes | simulation only |

The real database's address is refused on every test deployment even with `confirmed` (`lib/site/database-guard.ts`).

## Settings
| Name | Real site | Vercel preview |
|---|---|---|
| `COCONENNE_SERVICE` | `production` | never |
| `COCONENNE_SITE_URL` | `https://coconenne.net` | the fixed address of the branch |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` | the real project | the test project, or none |
| `COCONENNE_ISOLATED_DATABASE` | unset | `confirmed`, only with the test project |
| `COCONENNE_SALES_MODE` | `external` | `external` |
| `COCONENNE_PAGE_CACHE` | `on` | `on` |
| `COCONENNE_PUBLIC_LOCALES` | as on Netlify now | the same |
| `COCONENNE_FREE_WORKBOOK_URL`, `COCONENNE_KOREAN_FREE_URL`, `COCONENNE_KOREAN_FREE_PAGES_URL` | the same on both | the same |
| `COCONENNE_PICTURES_FROM` | address of the project with the bucket `shop-pictures`; read by a build from Git only | the same |

## What differs
| | Vercel | Netlify |
|---|---|---|
| Settings file | `vercel.json` (Seoul, no build of `main`) | `netlify.toml` |
| Build | `vercel-build`: fetches the made pictures, then `next build` | `pnpm build` on the owner's computer, which has the pictures |
| Pictures kept at the edge | `Vercel-CDN-Cache-Control`, `Vercel-Cache-Tag` | `Netlify-CDN-Cache-Control`, `Netlify-Cache-Tag` |
| Longest function | 300 s | 60 s |
| Host named in the footer | Vercel Inc., unless Studio has a name saved | Netlify, Inc., likewise |

A build from Git has no inside pages and no made sizes. With `COCONENNE_PICTURES_FROM` it takes them from the public bucket and stops if one is missing; without it, it offers what the repository has and Next.js resizes (Vercel Hobby: 5,000 a month).

## Moving the public site
Before any move to Vercel: its Hobby plan is for personal or non-commercial use (Terms §4), and this site leads to paid products. Pro, or Vercel's written answer, comes first. The published privacy policy and app documents name the host; a new version has to be in force on the day.

1. Backup, and a tried restore. 2. Database changes, if the code needs them. 3. Deploy to the new host with its settings, not yet on the domain; look at it. 4. Policies naming the host. 5. DNS: apex `A`, `www` `CNAME`, TTL 600; nothing else in the zone changes. 6. Certificate. The site sends HSTS, so a browser refuses it until the certificate is there. 7. Google sign-in, MFA, three languages, buy links. 8. The old host keeps its project and settings. Its own address (`*.netlify.app`) is closed with the team sign-in, which needs no deploy; taking `COCONENNE_SERVICE` away there would need one.
Way back at every step from 5: the earlier two DNS records. Values are read from the host's own page on the day, never from an old note.

## Checking without a host
`STACK_APP_ENV` gives the stack suites the marks of a host, e.g. `{"VERCEL":"1","VERCEL_ENV":"production","COCONENNE_SERVICE":"production"}` ([tests/stack](../tests/stack/README.md)). `vercel build` in a fresh clone, with a made-up `.vercel/project.json`, builds without an account.
