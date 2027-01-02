# Search, crawlers and sharing

DEC-087 and DEC-088 (2026-12-16), rewritten for DEC-152 to DEC-155 (P4.11, 2026-12-31). **Search is still closed in production** and P4.11 is not released: it needs migration 36, one deploy and the owner's approval of each.

## Modules
| File | Role |
|---|---|
| `lib/seo/settings.ts`, `settings-server.ts` | What Studio decides: search, AI search, AI training, Google-Extended, the questions page, verification codes. Closed defaults |
| `lib/seo/indexing.ts` | The fail-closed switch: `disabled`, `enabled` or `simulated` |
| `lib/seo/listed.ts` | Which monthly workbooks are on sale, and the diary page that stands for its colours |
| `lib/seo/offers.ts` | Offers made from the buttons the page shows |
| `lib/seo/search-copy.ts` | Search titles and descriptions, per language |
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
4. Is search open? Studio and `lib/seo/indexing.ts`.

Pages that do not call `pageMetadata()` keep the layout's `noindex, nofollow`. Examples: checkout, library, orders, studio, demo and `korean-only`.

## The indexing switch
- **enabled** only on the real site **and** with 검색 노출 switched on in Studio (`private.search_settings`, migration 36). The real site is decided by `lib/site/environment.ts`, never by a setting in the database, so a copy of the database opens nothing.
- **No deploy** is needed to open or close search. A change makes the stored pages, robots.txt and sitemaps out of date together (tag `search`).
- **Emergency:** `COCONENNE_SEARCH_INDEXING=off` keeps search closed whatever Studio says. No value of it opens search.
- **simulated**, on a developer machine only: `COCONENNE_SEO_SIMULATE_INDEXING=1` (open) or `settings` (as Studio says; tests/search.spec.ts, port 3286).
- **Before migration 36, or when the settings cannot be read:** closed. A stored page keeps its last state while the database is down.

## Canonical and hreflang
- **Canonical origin:** `https://coconenne.net` (apex, https).
  - It is `metadataBase` and the origin of every canonical, hreflang and `og:url`, also on previews and local servers.
  - Canonical URLs are self-referencing and contain no query or fragment.
  - Filtered diary views (`/diaries?duration=…`) share the canonical `/diaries`, are not in a sitemap, and robots.txt asks crawlers to leave them out: there are hundreds, and each would be paid for.
- **Language equivalence is explicit (the registry in `policy.ts`), never inferred from matching paths.**

| Page family | ko | en | ja | hreflang group |
|---|---|---|---|---|
| Home `/`, `/en`, `/ja` | primary | primary | primary | `home` (x-default `/`) |
| Workbook catalog `/books` | primary | primary | primary | none: Japanese handwriting in Korean ≠ Korean handwriting in English |
| 365일 일본어 바른 글씨 습관 issue `/books/bimoji-monthly-NN` | primary while on sale | secondary | secondary | none |
| Korean Handwriting issue, English `/books/korean-handwriting-NN` | secondary | primary while on sale | secondary | none |
| Korean Handwriting issue, Japanese `/books/korean-handwriting-ja-NN` | secondary | secondary | primary while on sale | none |
| Free workbook (Japanese, Korean explanations) `/free-workbook` | primary | secondary | secondary | none |
| Free workbook (Korean, English explanations) `/free-workbook/korean-handwriting` | secondary | primary if its download is public in Storage | secondary (準備中) | none |
| Diary catalog `/diaries` | primary | primary | primary | `diaries` |
| Diary page that stands for its kind (11) | primary | primary | primary | `product:<slug>` |
| Diary page of another colour (44) | canonical to that page | the same | the same | none |
| Questions `/faq`, while switched on | primary | primary | primary | `faq` |
| Other products `/products/<slug>` | primary | secondary | secondary | none |
| FUMIUNE `/fonts/fumiune` | primary | primary | primary | `fumiune` |
| Sign-in `/login` | secondary | secondary | secondary | none |

- **What each label means once indexing is on:**
  - **primary:** `index, follow`, in that language's sitemap and in hreflang.
  - **secondary:** `noindex, follow`; the page is real but written for another audience or not available yet.
  - A language served only as an operator preview: `noindex, nofollow`, with no hreflang.
- **One page for each kind of diary (DEC-153).** The five colours are one file at one price, so their pages were near-copies. The page the catalogue card opens stands for them: 000003, 07, 14, 20, 23, 27, 34, 40, 43, 47, 55. It does not move when a colour is paused. The other pages stay open, can be shared and sell; they say `index, follow` with the canonical of the first, without hreflang and outside the sitemap.
- **hreflang rules:**
  - Emitted only among published languages where the page is primary, and only when there are at least two.
  - Reciprocal and self-referencing; the codes are language-only (`ko`, `en`, `ja`).
  - `x-default` is the Korean page, and only when Korean is one of the alternates.
  - Hreflang and canonical tags are emitted even while indexing is off; they describe the pages and are harmless under `noindex`.

## robots.txt
```
User-Agent: *
Allow: /, /api/media/ (the second only while indexing is on)
Disallow: /api/, /auth/, /studio … (also under /en and /ja), /*?*duration= and the other three diary filters

User-Agent: (the refused ones)
Disallow: /
```
- **Public pages stay crawlable**, including `/login`, so crawlers can read their `noindex`. A page blocked in robots.txt can still be indexed from links without its noindex ever being seen.
- **Pictures from Studio** are under `/api/media/`. The longer rule counts, so crawlers may fetch them while the rest of `/api/` stays shut. The route gives only files of public texts; an operator's view of another file says `noindex` (DEC-186).
- **The sitemap line** is added only when indexing is on.
- **Access control:** robots.txt is not access control. Private pages are protected by sign-in, MFA, RLS and signed URLs.
- **How it is served:** robots.txt is worked out from the environment and the kept settings; when they cannot be read it falls back to the closed defaults, never to a 5xx. Naver reads a robots.txt 5xx as "disallow everything".

### Crawlers
The registry in `lib/seo/robots.ts` holds 27 names with their purpose, each checked on 2026-12-31. Three switches in Studio decide:

| Switch | At first | Who |
|---|---|---|
| AI 검색 수집 | allowed | OAI-SearchBot, Claude-SearchBot, PerplexityBot, DuckAssistBot, Amzn-SearchBot, meta-webindexer, MistralAI-Index |
| AI 학습 수집 | refused | GPTBot, ClaudeBot, Applebot-Extended, Amazonbot, meta-externalagent, MistralAI-Training, CCBot, Bytespider, `__usage_ai-training` |
| Google-Extended | refused | Gemini training **and** grounding of Gemini app answers. Not Google Search, AI Overviews or AI Mode |

- **Never refused:** search engines whose crawler also feeds AI answers (Googlebot, Bingbot, Applebot), and pages opened because a person asked (ChatGPT-User, Claude-User, Perplexity-User).
- **An allowed crawler is not named:** an agent with its own group reads only that group. Exception: Google-Extended is named when it is allowed while training is refused, because Google reads the shared mark as a refusal.
- **`__usage_ai-training`** is honoured by Microsoft from 2027-02-01 and by Google from early 2027.
- **Not confirmed:** whether Bytespider follows robots.txt; a separate control for Naver's AI briefing.
- **Sources:** developers.google.com/crawling/docs/google-extended, developers.google.com/search/blog/2026/10/ai-training-control, developers.google.com/search/docs/fundamentals/ai-optimization-guide, developers.openai.com/api/docs/bots, support.claude.com/en/articles/8896518, docs.perplexity.ai/guides/bots, blogs.bing.com/search/2026/10/your-content-your-choice-clearer-preferences-for-training-and-grounding/, support.apple.com/en-us/119829, developer.amazon.com/amazonbot, developers.facebook.com/docs/sharing/webmasters/web-crawlers, docs.mistral.ai/robots, commoncrawl.org/ccbot, duckduckgo.com/duckduckgo-help-pages/results/duckassistbot, cs.daum.net/faq/15/4118.html.

### Wording
Titles and descriptions use the words people search with in each language (`lib/seo/search-copy.ts`; observed 2026-12-31, search volume not measured; `.claude/skills/coconenne-seo/references/wording.md`). The diaries are a “digital journal” in English, and Japanese pages say that the file itself is Korean or English. No other company's app is named, because none was tested.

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
- **Japanese:** `/ja/books` and the free Japanese-explained workbook are primary for Japanese readers (DEC-121); unused until the Japanese storefront is public.

## Portfolio pages (DEC-090)
`/apps/mellow`, `/projects` and `/about` are page kinds in `lib/seo/policy.ts` with the same canonical, hreflang, sitemap and noindex rules as the rest. The Mellow page describes a `MobileApplication` (free Offer, App Store address, no rating or review) and its visible questions; the homepage and about page name the creator as `Person` “Chris” (`#chris`), without a legal name. Cards: `mellow-{ko,en,ja}` and new `home-*`, generated by `scripts/` like the others. The Journal has no address until an article is published.

## Structured data (SEO Phase 3, DEC-088)
**Modules.**
- `lib/seo/jsonld.ts`: pure, typed builders (Organization, WebSite, WebPage/ItemPage/CollectionPage, workbook = Book + LearningResource, Product, Offer, CreativeWork, ItemList, FAQPage), stable ids, value cleaning, and `serializeJsonLd`.
- `lib/seo/image.ts`: the one address of a picture for structured data, Open Graph and X (DEC-186).
- `lib/seo/structured-data.tsx`: the server component a page renders. It takes the **same policy decision** as the page's metadata (`decide()`), so a page an operator previews in an unpublished language (audience private) gets **no** structured data; 404s, sign-in, protected and checkout pages render none.
- `lib/i18n/catalog/free-guides.ts`: the guide and question text of the two free workbook pages; `components/free-guide.tsx` renders it.

**Entities and ids** (absolute, on `https://coconenne.net`, the same from every language):

```mermaid
graph LR
  ORG["Organization<br/>/#organization<br/>name coconenne · legalName from Studio seller details"]
  WS["WebSite /#website<br/>(home pages only)"]
  PG["WebPage / ItemPage / CollectionPage<br/>{canonical}#webpage"]
  WB["Book + LearningResource<br/>{Korean path}#workbook"]
  PR["Product {path}#product<br/>(own SKU and colour)"]
  OF["Offer (KRW)<br/>only orderable, Korean page"]
  TF["CreativeWork /fonts/fumiune#typeface"]
  IL["ItemList {canonical}#items"]
  FAQ["FAQPage {canonical}#faq"]
  WS -->|publisher| ORG
  PG -->|isPartOf| WS
  PG -->|publisher| ORG
  PG -->|mainEntity| WB
  PG -->|mainEntity| PR
  PG -->|mainEntity| IL
  PG -->|about| TF
  WB -->|publisher| ORG
  PR -->|offers| OF
  OF -->|seller| ORG
  FAQ -->|isPartOf| PG
```

**Page eligibility.**

| Page | Nodes | Offer |
|---|---|---|
| `/`, `/en` | Organization, WebSite, WebPage | none |
| `/free-workbook` (ko) | ItemPage, Book + LearningResource (teaches ja; PDF ja + ko; 83 pages; free; public PDF as `encoding`), FAQPage when the download is offered | never (isAccessibleForFree) |
| `/en/free-workbook/korean-handwriting` | the same for the English edition (teaches ko; PDF ko + en; Beginner; © notice as printed in the PDF); id `/en/free-workbook/korean-handwriting#workbook`; `encoding` only for the public Storage copy, never a review route | never |
| `/books`, `/en/books` | CollectionPage, ItemList of the workbooks shown | none |
| `/books/<monthly issue>` | ItemPage, workbook, Product | the page's own button: price, currency, address, seller Gumroad |
| Korean-storefront pages of the English-explained editions (`/free-workbook/korean-handwriting`, `/books/korean-handwriting-NN`; secondary audience) | ItemPage, the **same** workbook id as the English page, named as the Korean page shows it | never |
| `/diaries`, `/en/diaries` | CollectionPage, ItemList of the edition cards in view | none |
| `/products/<slug>` in each language | ItemPage, Product. All colours of a diary are one Product, that of the page standing for them | one for each button (Korean and English edition): price, currency, address, seller Gumroad. Own-shop mode: KRW, Korean page only |
| `/fonts/fumiune` | WebPage, CreativeWork with the visible status | none; no download, no date |
| sign-in, Studio, library, orders, checkout, 404, unpublished languages or products | none | none |

**Not used, and why.**
- **BreadcrumbList:** no breadcrumbs are visible on the site; markup must describe visible content. Adding visible breadcrumbs is a design decision (owner).
- **ProductGroup:** one purchase includes every colour, so there are no variants to choose from; it is one Product.
- **AboutPage:** there is no About page.
- **Fake facts:** no author, ISBN, rating, review, award, publication date, social profile (`sameAs`), address or phone. `legalName` is the business name the footer already shows (Studio → 판매자 정보); omitted if it cannot be read.
- **Zero-price Offer** for free workbooks: they say `isAccessibleForFree` instead.
- **llms.txt / llms-full.txt:** not created (no evidence of benefit; Google states AI features need no special files or markup).
- **timeRequired:** schema.org defines it as the “approximate or typical time it usually takes to work with or through the content”. The workbooks state a suggested study *schedule* (30 days, 2–3 pages a day; monthly issues: one lesson a day), not a measured working time, so it is omitted (session 60). The schedule stays in the visible text and in `description`. No daily minutes or total hours are stated anywhere.

**What search engines do with it (official, checked 2026-12):**
- FAQ rich results are no longer shown in Google Search (from 7 May 2026). The FAQPage node only describes the visible questions; expect no rich result.
- Book rich results come only from onboarded book-feed providers; the Book type here is descriptive.
- Product snippets need an Offer (or reviews); merchant listings also need a positive price and currency. Google shows product snippets, not merchant listings, for pages that lead to another store. Eligibility is not guaranteed and nothing is shown while indexing is off.
- Organization and WebSite help Google with the site name and logo (home page; `icon-512.png`, 512 × 512).
- Google states that structured data is not required for AI Overviews or AI Mode; the same visible, crawlable text serves both.

**Safety.** `serializeJsonLd` escapes `<`, `>`, `&`, U+2028 and U+2029, so text from the database (titles, descriptions) cannot close the script element; JSON parsers read the same values back. Tested with a hostile product title (tests/structured-data.spec.ts SD-3).

**Maintenance rules.**
- Every fact must be visible on the same page or verified in the source file. Change the page text and the structured data together; the browser test SD-4 fails if the FAQ markup and the visible questions differ.
- A new page family: add its `SeoPage` kind to the policy first; render `StructuredData` with that page, so publication rules apply automatically.
- Offers come only from the buttons the page shows (`viewOffers`); without a fixed price there is no Offer. Never hard-code a price.
- A new workbook edition gets its own entity id, on its own public landing page (Korean products: the unprefixed page; English-explained editions: the `/en` page); every language's page of that edition uses the same id. Never reuse another edition's id across learning products.
- `name` and `description` of an entity are what that page shows (its heading, its visible introduction); the WebPage `description` is the page's meta description.

## Free workbook pages (SEO Phase 3)
Both pages keep their H1, layout, cover, preview and download card. While the download is offered, they add after the existing usage section, before the closing download band:
1. **워크북 안내 / About this workbook:** who it is for, what is practised, what is inside, printing (A4, actual size), tablet use, the file.
2. **자주 묻는 질문 / Questions:** eight native `<details>` items (keyboard and screen-reader operable, in the server HTML).
3. **함께 보면 좋은 교재 / Keep going:** the monthly series.

**Sources:** the Korean text is checked against `Bimoji_Vol01_83p_Free_Optimized.pdf` (page 2: plan, contents, “필순 도해는 포함하지 않았습니다”; romaji and Korean meanings on sampled pages). The English text is checked against `COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf` (page 2: plan, contents, English explanations, licence line).

**Search and sharing text.** While the download is offered, the search title and description are the owner-approved ones. Sharing (Open Graph, X) uses a short title so messenger previews do not split words: `하루 한 장, 일본어 손글씨 교정` and `Free Korean Handwriting Workbook`. The card images are unchanged. When no download is offered, the earlier title and description return.

**FAQ rules.** Answers must stay consistent with the licence. The sharing answer is the owner-approved usage policy (2026-12-16; text in COMMERCE “Free workbooks: usage policy”), the same for both workbooks. The English PDF prints the matching licence line; the Korean PDF prints none yet and should receive the same notice in its next editorial revision. An answer may have paragraphs (blank line in the data): each is its own `<p>` on the page, and the markup keeps the blank line between them.

## Domains (done by the owner, 2026-12-16)
Both redirects were made in Vercel by the owner and verified in production:

| Request | Now |
|---|---|
| `https://coconenne.net/…` | 200 (canonical host) |
| `https://www.coconenne.net/…?q` | **308** → `https://coconenne.net/…?q` (path and query kept) |
| `https://coconenne.vercel.app/…?q` | **308** → `https://coconenne.net/…?q` (path and query kept) |
| branch and preview URLs | unchanged, never redirected to production |

This was the arrangement on Vercel. Since 2026-12-30 Netlify serves the apex and redirects `www`.

**Compatibility:**
- **Google OAuth and Supabase Auth:** the callback is `https://coconenne.net/auth/callback` (`COCONENNE_SITE_URL`). Redirecting the other hosts sends sign-ins to the apex before they start, so the Supabase redirect allow-list stays as it is.
- **Sessions:** cookies are host-only on the apex. A visitor who signed in on `www` or `vercel.app` (which should not happen) signs in again once.
- **Studio MFA:** follows the session.
- **Links and downloads:**
  - Telegram links and existing bookmarks keep their path and query through a 308.
  - Downloads use signed Supabase Storage URLs, which are unaffected.
- **Rollback:** undo the domain setting in the dashboard.

## Turning search on (after the owner's approval of each step)
1. A fresh backup, then migration 36, then the deploy. Before the migration the new code simply stays closed.
2. Studio → 검색·AI 노출: read the page counts and the robots.txt preview, then switch on 전체 검색 노출.
3. As a signed-out visitor, a few single requests: `/robots.txt` names the sitemap, `/sitemap.xml` is 200, a workbook says `index, follow`.
4. Register at the search services and note it in Studio. `scripts/indexnow.mjs` shows what it would send; `--send` needs its own approval. The key file is in `public/`.

**Back:** switch it off in Studio; every page says `noindex` at its next visit. Pages already in search leave as they are read again. If Studio cannot be reached, set `COCONENNE_SEARCH_INDEXING=off` and redeploy.

**Migration 36 back:** its tables and functions are used by nothing else. The site without them is closed to search, so the way back is to switch off, not to remove tables.

**Check in Studio:** “공개 페이지 점검” opens every candidate page once and lists what is wrong (`lib/seo/page-check.ts`; `tests/search.spec.ts` SEARCH-6 runs the same rules, before and after the scripts).

**Ownership codes** (Google, Naver, Bing) are saved on the same screen and appear in the `<head>` of the home page as it is sent, without a deploy and without opening search (SEARCH-7). The code released before this screen existed cannot take one.

**Check:** `node .claude/skills/coconenne-seo/scripts/audit.mjs http://127.0.0.1:<port>`.
