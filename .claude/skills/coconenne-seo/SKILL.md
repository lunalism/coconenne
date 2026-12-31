---
name: coconenne-seo
description: Rules and a local audit for search work on this site - titles, descriptions, canonical, hreflang, sitemaps, robots, structured data, product pages, and Korean, Japanese and English wording. Use when adding or changing a public page, a product, its price or its text, or when asked about Google, Naver, Bing or Yahoo! JAPAN search.
---
# Search work

The project's own rules, the owner's approvals and AGENTS.md come before anything here. Facts about this site are in [project.json](project.json); how it works is in the document named there under `policyDoc`. Read that first.

## Never without the owner's approval
Opening search (Studio → 검색·AI 노출), registering or verifying at a search service, sending IndexNow, deploying, changing the production database, adding an outside script, changing how a page looks.

## Every public page
1. **One address.** The canonical is the page itself, or the one page that stands for a group of near-copies. A page that points elsewhere has no hreflang and is not in a sitemap. Do not combine `noindex` with a canonical to another page.
2. **Languages.** hreflang only between pages that say the same thing about the same product, both ways, all indexable. Learning books for different readers are different products.
3. **Title and description** say what this page alone offers, in the words of [wording](references/wording.md). No two pages share one. Never a price, a number or a promise that can go out of date.
4. **Sitemap** lists exactly the pages that are indexable, canonical and answer 200. If the data cannot be read, answer 503; never a shorter list.
5. **Structured data** describes what a visitor sees on that page. A price is the button's own price, currency, seller and address. Leave out what is not known. Nothing from `forbiddenFacts`, no hidden breadcrumbs, no type added only to have it.
6. **Images** have an alternative text that says what is shown, a fixed size, and are never a page of a paid file beyond the approved previews.

## Products
- Same file, same price, other colour: one page stands for all. It is the page the catalogue card opens, so that the choice does not move when something is paused.
- A product that is not on sale leaves search; it comes back by itself. Never decide this from a hand-kept list.

## Check
Build, start the site on this computer with search simulated, then:
```
node .claude/skills/coconenne-seo/scripts/audit.mjs http://127.0.0.1:3377
```
It reads the sitemaps and every page in them and fails on any broken rule above. It refuses an address that is not this computer: the real host charges for every request.

## Where these rules come from
Search engines' own documentation (listed in the policy document with dates). Read as references on 2026-12-31, nothing copied or installed: leopard627/fire-your-seo-agency@1c7bc73, AgriciDaniel/claude-seo@63e1a59, coreyhaines31/marketingskills@47035bb, addyosmani/web-quality-skills@afa8da9 (all MIT, claude-seo partly CC BY).
