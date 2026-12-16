# Search, crawlers and sharing (SEO Phase 2)

DEC-087, 2026-12-16; owner-approved and released to production with indexing off. Production state: Korean and English public, Japanese off. Phase 1's audit and design report (outside the repository) is the background. This page describes what the code does now.

**Search indexing is off.** Every page says `noindex, nofollow`, and robots.txt advertises no sitemap. The sitemaps return 404. Turning indexing on is an owner decision with a documented procedure, described below.

## Modules
| File | Role |
|---|---|
| `lib/seo/indexing.ts` | The fail-closed switch: `disabled`, `enabled` or `simulated` |
| `lib/seo/policy.ts` | Page families, the equivalence registry, canonical and hreflang rules, and sitemap candidates (pure module) |
| `lib/seo/metadata.ts` | `pageMetadata()`: Next.js metadata for a page from the policy (canonical, hreflang, robots, Open Graph, X card) |
| `lib/seo/robots.ts` | robots.txt rules and the crawler registry |
| `lib/seo/sitemap.ts` | Sitemap and sitemap-index XML (pure module) |
| `lib/seo/sitemap-data.ts`, `lib/seo/catalog.ts` | Sitemap data: the cached language publication read, plus the cached `catalog_sale` read (tag `catalog-sale`) |
| `lib/seo/cards.ts` | The social cards (see BRAND_ICONS.md) |
| `app/robots.ts` | `/robots.txt` |
| `app/sitemap.xml/route.ts` | `/sitemap.xml` |
| `app/sitemap/[file]/route.ts` | `/sitemap/ko.xml`, `/sitemap/en.xml`, `/sitemap/ja.xml` |

These questions are answered in separate places, and a page is indexable only when all of them say yes:
1. Is the storefront language public? Studio publication, migration 17. Previews are never public.
2. Is the product published? `catalog_sale`.
3. Is the page meant for searchers in that language? The equivalence registry.
4. Is indexing on? `lib/seo/indexing.ts`.

Pages that do not call `pageMetadata()` keep the layout's `noindex, nofollow`. Examples: checkout, library, orders, studio, demo and `korean-only`.

## The indexing switch
- **enabled** only when `VERCEL_ENV=production` **and** `COCONENNE_SEARCH_INDEXING=enabled`, exactly.
  - Any other value means disabled, and so does a preview deployment, local development or a missing variable.
  - The variable does not exist yet; it is a proposal.
- **simulated** with `COCONENNE_SEO_SIMULATE_INDEXING=1`, but only when neither `VERCEL` nor `VERCEL_ENV` is set (a developer machine).
  - It shows what pages, robots.txt and sitemaps would say once indexing is on.
  - The browser tests use it on port 3281.
- Unpublished languages, unpublished products and failed reads can only remove pages from search; they can never add one.
- Vercel preview deployments: `VERCEL_ENV=preview` always means disabled. Vercel says it adds `X-Robots-Tag: noindex` to preview URLs by default; that was not measured here, because the previews sit behind Vercel sign-in. The canonical URLs of previews point to `https://coconenne.net`.

## Canonical and hreflang
- **Canonical origin:** `https://coconenne.net` (apex, https).
  - It is `metadataBase` and the origin of every canonical, hreflang and `og:url`, also on previews and local servers.
  - Canonical URLs are self-referencing and contain no query or fragment.
  - Filtered diary views (`/diaries?duration=…`) share the canonical `/diaries` and are not in a sitemap.
- **Language equivalence is explicit (the registry in `policy.ts`), never inferred from matching paths.**

| Page family | ko | en | ja | hreflang group |
|---|---|---|---|---|
| Home `/`, `/en`, `/ja` | primary | primary | primary | `home` (x-default `/`) |
| Workbook catalog `/books` | primary | primary | secondary | none: Japanese handwriting in Korean ≠ Korean handwriting in English |
| 365일 일본어 바른 글씨 습관 issue `/books/bimoji-monthly-NN` | primary if published | secondary | secondary | none |
| Korean Handwriting issue `/books/korean-handwriting-NN` (preview edition) | secondary | secondary (`previewEditionsIndexable` = false) | secondary | none |
| Free workbook (Japanese, Korean explanations) `/free-workbook` | primary | secondary | secondary | none |
| Free workbook (Korean, English explanations) `/free-workbook/korean-handwriting` | secondary | primary if its download is public in Storage | secondary (準備中) | none |
| Diary catalog `/diaries` | primary | primary | primary | `diaries` |
| Diary product `/products/<slug>` (category `diary`) | primary | primary | primary | `product:<slug>` |
| Other products `/products/<slug>` | primary | secondary | secondary | none |
| FUMIUNE `/fonts/fumiune` | primary | primary | primary | `fumiune` |
| Sign-in `/login` | secondary | secondary | secondary | none |

- **What each label means once indexing is on:**
  - **primary:** `index, follow`, in that language's sitemap and in hreflang.
  - **secondary:** `noindex, follow`; the page is real but written for another audience or not available yet.
  - A language served only as an operator preview: `noindex, nofollow`, with no hreflang.
- **hreflang rules:**
  - Emitted only among published languages where the page is primary, and only when there are at least two.
  - Reciprocal and self-referencing; the codes are language-only (`ko`, `en`, `ja`).
  - `x-default` is the Korean page, and only when Korean is one of the alternates.
  - Hreflang and canonical tags are emitted even while indexing is off; they describe the pages and are harmless under `noindex`.

## robots.txt
```
User-Agent: *
Allow: /
Disallow: /api/
Disallow: /auth/
Disallow: /studio   (and /checkout, /library, /orders, /demo, each also under /en and /ja)
```
- **Public pages stay crawlable**, including `/login`, so crawlers can read their `noindex`. A page blocked in robots.txt can still be indexed from links without its noindex ever being seen.
- **The sitemap line** is added only when indexing is on.
- **Access control:** robots.txt is not access control. Private pages are protected by sign-in, MFA, RLS and signed URLs.
- **How it is served:** robots.txt is computed per request from the environment alone, with no database involved, so it cannot fail into a 5xx. Naver reads a robots.txt 5xx as "disallow everything".

### Crawlers (verified 2026-12-16; registry in `lib/seo/robots.ts`)
| Agent | Purpose | Policy now |
|---|---|---|
| Googlebot | Search, including AI Overviews and AI Mode | `*` (allowed) |
| Google-Extended | Token for Gemini training and grounding; does not affect Search | not set: owner decision |
| Bingbot | Bing index, also Copilot | allowed |
| Yeti | Naver Search | allowed |
| Applebot | Siri, Spotlight and Safari search | allowed |
| Applebot-Extended | Token for Apple model training | not set: owner decision |
| OAI-SearchBot | ChatGPT search | allowed |
| ChatGPT-User | User-requested fetch (robots.txt may not apply) | allowed |
| GPTBot | OpenAI training | not set: owner decision |
| Claude-SearchBot | Claude search | allowed |
| Claude-User | User-requested fetch | allowed |
| ClaudeBot | Anthropic training | not set: owner decision |
| PerplexityBot | Perplexity search | allowed |
| Perplexity-User | User-requested fetch (generally ignores robots.txt) | allowed |
| CCBot | Common Crawl corpus, widely used for training | not set: owner decision |

- **Training policy:** `trainingPolicy = 'unspecified'` emits nothing, which is today's behaviour. Setting it to `'disallow'` adds one group blocking the five training agents and tokens above. The owner has not decided.
- **Candidates not added:** Meta's and ByteDance's agents are not in the registry, because their purposes were not verified for this phase.
- **Not used:**
  - The proposed shared `ai-training` robots token, because its spelling differs between vendors' pages.
  - Bing's `ai-training` and `ai-grounding` meta preferences, which Bing honours from 2027-02-01; they need an owner decision.
- **Sources:**
  - Google crawlers: developers.google.com/crawling/docs; Google-Extended: developers.google.com/crawling/docs/google-extended.
  - OpenAI: developers.openai.com/api/docs/bots.
  - Anthropic: support.claude.com/en/articles/8896518.
  - Perplexity: docs.perplexity.ai/guides/bots.
  - Apple: support.apple.com/en-us/119829.
  - Common Crawl: commoncrawl.org/ccbot.
  - Naver: searchadvisor.naver.com/guide/seo-basic-robots.

## Sitemaps
- `/sitemap.xml` is a sitemap index of `/sitemap/<locale>.xml`, with one file per public language that has at least one primary page.
- Each language file lists only that language's primary pages, with `xhtml:link` hreflang alternates.
- **No `lastmod`:** `catalog_sale` has no reliable modification time, and a build time is not a content change.
- **No `priority` or `changefreq`:** Google ignores both.
- **When the sitemaps answer something other than 200:**
  - **404:** while indexing is off, or for an unknown or unpublished language. Never an empty sitemap, which would be invalid.
  - **503 with `Retry-After`:** when the catalog cannot be read, rather than telling crawlers the product pages are gone.
- **Freshness:**
  - Language publication: the cached read (tag `storefront-locales`), invalidated by Studio's language switch.
  - Products: the cached `catalog_sale` read (tag `catalog-sale`, at most 5 minutes old), invalidated by every Studio product action (`revalidateCatalog`).
  - A change made directly in SQL shows within 60 seconds for languages and 5 minutes for products.

## Brand icon in browsers
- **Light and dark themes:** `icon.svg` shows Design A on light themes and switches to a light “c.” on dark themes (owner-approved).
- **WebKit and Safari:** WebKit does not pass the colour scheme into an SVG drawn as an image, so it keeps Design A on a dark tab, as before this change.
- **Details:** BRAND_ICONS.md.

## Metadata and sharing
- **Every public page family** sets its own title and a one-line description. Line breaks in product descriptions are collapsed.
- **Open Graph and X card fields:**
  - Open Graph: type, url, title, description, locale (`ko_KR`, `en_US`, `ja_JP`) and alternate locales; for the image, a 1200 × 630 card with its size and alt text.
  - X card: `summary_large_image`.
- **Fixes:**
  - FUMIUNE has its own title and description; it used to inherit the home page's.
  - 404 pages are titled 페이지 없음 / Page not found / ページが見つかりません and carry `noindex`; they used to show the home page's title.
- **Known limitation, unchanged from production:** a 404's server HTML is Next.js's error shell, with no `lang` attribute; the not-found text renders in the browser. The status is 404 and the page carries `noindex`.
- **Japanese:** metadata is ready but unused until the Japanese storefront is public.

## Domains (owner actions in Vercel; nothing changed)
Measured on 2026-12-16:

| Request | Today | Target |
|---|---|---|
| `https://coconenne.net/…` | 200 | unchanged (canonical host) |
| `https://www.coconenne.net/…?q` | 307 → apex, path and query kept | **308** (permanent) |
| `http://www.coconenne.net/…` | 308 → `https://www…`, then 307 → apex (2 hops) | one 308 to `https://coconenne.net/…` |
| `http://coconenne.net/…` | 308 → https | unchanged |
| `https://coconenne.vercel.app/…` | **200**: a full duplicate of the site | 308 → `https://coconenne.net/…` |

**Owner steps (Vercel → Project → Settings → Domains):**
1. Edit `www.coconenne.net`: "Redirect to `coconenne.net`" with status **308 Permanent Redirect**.
2. Add a redirect for `coconenne.vercel.app` to `coconenne.net` (308).
   - Vercel's production alias cannot always be removed. If the dashboard offers no redirect for it, a host-based rule can redirect it instead (a `redirects()` entry with `has: [{ type: 'host', value: 'coconenne.vercel.app' }]`).
   - Leave branch and preview URLs (`coconenne-git-…vercel.app`, `…-lunalisms-projects.vercel.app`) alone, so previews never send people to production.
3. Check that Vercel's bot protection and firewall do not challenge Googlebot, Bingbot or Yeti.

**Compatibility:**
- **Google OAuth and Supabase Auth:** the callback is `https://coconenne.net/auth/callback` (`COCONENNE_SITE_URL`). Redirecting the other hosts sends sign-ins to the apex before they start, so the Supabase redirect allow-list stays as it is.
- **Sessions:** cookies are host-only on the apex. A visitor who signed in on `www` or `vercel.app` (which should not happen) signs in again once.
- **Studio MFA:** follows the session.
- **Links and downloads:**
  - Telegram links and existing bookmarks keep their path and query through a 308.
  - Downloads use signed Supabase Storage URLs, which are unaffected.
- **Rollback:** undo the domain setting in the dashboard.

## Turning indexing on (later, after owner approval)
1. Owner decisions: the list of indexable pages, the training-crawler policy, the domain redirects above, landing-page copy, and a native-speaker review of the English text.
2. Complete the domain steps above and confirm the redirects with `curl -I`.
3. In Vercel → Settings → Environment Variables, for **Production** only, add `COCONENNE_SEARCH_INDEXING=enabled`, then redeploy production.
4. Check as a signed-out visitor:
   - `/robots.txt` has the Sitemap line.
   - `/sitemap.xml` is 200.
   - Primary pages say `index, follow`, and secondary pages `noindex, follow`.
   - Japanese stays 404 while unpublished.
5. Register in Google Search Console, Bing Webmaster Tools and Naver Search Advisor, and submit `https://coconenne.net/sitemap.xml`.

**Rollback:** delete the variable (or set any other value) and redeploy. Every page then says `noindex, nofollow`, and the sitemaps return 404. Already indexed URLs drop out as they are recrawled. To hide something urgently, also use the search engines' removal tools.
