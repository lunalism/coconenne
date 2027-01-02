# Analytics and graph specification
Owner explicitly requested graphs for multiple kinds of analysis on 2026-12-06.
No real analytics exist yet. All mock charts must say “예시 데이터”.

## Shared dimensions and filters
UTC event storage; Asia/Seoul calendar boundaries; interval [start, end). KRW integer values. Granularity day/week/month appropriate to range.
Filters: date, equal-length comparison period, product/edition, acquisition source/medium/campaign, device class. Every chart documents unsupported filters; filter does not silently change meaning.
Default timezone and exclusion settings visible; exclude owner/test traffic where identified. Unknown channel remains “알 수 없음”, never redistributed.
Tables available for all graphs; CSV contains active filters, metric version, timezone and generated_at.

## Mandatory chart catalog
| ID | Graph | Measure / question | Interaction |
|---|---|---|---|
| CH-01 | Daily/weekly sales line | confirmed KRW, refunds, net receipts; did cash receipts grow? | period comparison and ledger drilldown |
| CH-02 | Product horizontal bars | paid units and net receipts by edition; which workbook sells? | metric toggle, archived editions retained |
| CH-03 | Visits & CTA lines | sessions and unique workbook/sample clickers; does traffic engage? | placement/product/device filters |
| CH-04 | Signup trend line | verified first-time members; are readers joining? | day/week, comparison, member list with permission |
| CH-05 | Purchase funnel | sessions → product-detail visitors → order creators → paid customers → verified recipients | counts, stage rates, coverage label |
| CH-06 | Acquisition bars | sessions, paid orders and conversion by channel | source/medium/campaign drilldown |
| CH-07 | Download stacked columns | verified/failed/interrupted/ambiguous attempts over time | product/version and failure drilldown |
| CH-08 | Sample-to-order cohort chart | sample recipients who later create orders/pay within chosen window | 7/30d cohorts; mature vs incomplete |
| CH-09 | Orders by status bars | awaiting payment, review, paid, cancelled, refund pending/completed | count and underlying records |
| CH-10 | Not planned (DEC-024: F confirmed). Former E/F/G comparison | Only with a new owner decision and randomized assignment | sample size and uncertainty; no winner by impression |
| CH-11 | Weekday/hour heatmap (later) | sessions or orders by Korea weekday/hour | metric toggle, low-volume suppression |
| CH-12 | Repeat-customer cohort (later) | first paid cohort returning for another order | cohort maturity and date filter |

CH-01–07 and CH-09 are launch targets. CH-08/10 need attribution maturity and real experiment consent/configuration; CH-11/12 may follow.
Revenue and counts use separate axes/charts or a clear toggle, never misleading shared scales. Use bars for source comparison; donut only for small, meaningful part-of-whole groups.

## Metric dictionary
- confirmed_receipts: sum immutable payment confirmations by confirmed_at, excluding duplicate confirmations, not order-created amounts.
- refunds: sum completed refund ledger entries by completed_at; pending requests excluded.
- net_receipts = confirmed_receipts − completed_refunds for cash ledger period. Not accounting profit; no tax/cost deduction implied.
- paid_units: quantities tied to confirmed orders, with gross/refunded/net units separately labeled.
- verified_signups: distinct first verified user IDs by verified_at, not email submissions.
- sessions: proposed 30-minute inactivity session, consent-respecting anonymous ID; cross-device person deduplication is not claimed.
- CTA click-through: unique eligible exposed session IDs clicking a placement / unique session IDs exposed to that placement. Event click count is separate.
- order→paid: same order cohort paid within stated window / orders created in cohort; do not divide period-paid orders by unrelated period-created orders.
- success_downloads: distinct receipt_verified attempt IDs; sample receipt tracked separately.
- sample→paid: consenting/known sample cohort that pays within stated window / trackable sample recipients. Unlinked anonymous receipts reported as unattributed.
- purchase funnel uses ordered steps, cohort/window and consistent unit (trackable visitor/account as labeled), never mixes session and user counts in one funnel. Unknown cross-device links stay unknown.
- traffic channels: proposed last non-direct eligible source before order, 30-day window, preserve first source separately; document direct and unknown explicitly.

## Event contract proposal
event_id UUID, event_name, occurred_at UTC, received_at UTC, schema_version, source(client/server), session_id nullable, user_id nullable (protected), product_id, order_id nullable, placement, concept, campaign, consent_mode, test_flag.
Client events: page_view, cta_exposed, cta_clicked, product_viewed, sample_requested.
Server events: signup_verified, order_created, payment_confirmed, refund_completed, download_receipt_verified, sample_receipt_verified.
Never accept client-submitted revenue, payment/refund success or administrator flags.
Allowed dimensions only; never send email, phone, bank fields, freeform query text, tokens or full URLs with query strings to analytics. Validate campaign parameters against length and allowlist; prevent PII leakage.
Deduplicate by event_id; payment/order business keys additionally unique. Attribution loss from blockers/consent is disclosed.

## Exposure definition and quality
Proposed: CTA 50% visible for ≥1 second, once/session/placement/concept; automate test. Assign stable randomized variant to an eligible visitor before exposure; record experiment version. Self-selected prototype tabs are not A/B evidence.
Bot/test filtering version recorded; late events and freshness lag displayed. Reconciliation job compares server-event ledger to business ledger. Low traffic means descriptive metrics, not confident winner claims.

## Graph acceptance
Known fixture: 3 confirmed payments 10000+12000+8000, 1 completed refund 8000 → receipts 30000, refunds 8000, net 22000. A repeated payment event does not change totals.
100 exposed eligible sessions, 12 unique clickers, 18 click events → CTR 12%, click events 18.
A zero denominator shows “해당 없음”, not 0% or Infinity. Ten successes plus five failed attempts → count 10, attempt success rate 10/15 only if all terminal states and denominator definition are stated.
Date-edge tests include midnight Korea, month rollover and late-arriving events. Each graph's table must match plotted totals.

## Studio metrics v1 (implemented locally, session 18, DEC-047)
`public.studio_metrics(from, to, product)` in migration `20261215000000_studio_metrics.sql`. Computed in the database over **all rows** (not the newest 200), for a fully authenticated operator only (`is_admin()`; SECURITY INVOKER, so row-level security still applies). Read-only.

**Range:** Asia/Seoul calendar days, `[from 00:00 KST, to + 1 day 00:00 KST)`; presets 7 days and 30 days (including today) or a custom range of up to 367 days. Malformed, reversed or over-long custom ranges fall back to 30 days and the page says so. Korea has no DST, so +09:00 is exact.

| Metric | Timestamp | Rule | Denominator |
|---|---|---|---|
| 입금 확인액 / 입금 확인 건수 | `payment_confirmations.confirmed_at` | Sum/count of confirmations (one per order by primary key, so never double-counted) | — |
| 이 중 현재 환불 검토 | same | Confirmations in range whose order is now `refund_requested` | — |
| 새 주문 and status counts | `orders.created_at` | Orders created in range, grouped by **current** status | — |
| 입금 확인 비율 | `orders.created_at` | Same cohort: created in range and `paid_at` set (by now) | orders created in range; null → “해당 없음” |
| 입금 확인까지 걸린 시간 | `confirmed_at` | Median and maximum of `confirmed_at − created_at` over confirmations in range | — |
| 처리할 일: 입금 대기 / 환불 검토 | none (current state) | Orders now `awaiting_payment` / `refund_requested`; oldest by `created_at` / `refund_requested_at`. Not affected by the period or product filter | — |
| 처리할 일: 다운로드 미해결 | none (current state) | Paid orders (`status = paid`) with **no** `receipt_verified` attempt ever, at least one attempt that ended without confirmation (`failed`, `ambiguous`, or expired `issued`/`transferring`), and no attempt still in progress (`issued`/`transferring` not yet expired). Oldest = earliest among those orders' latest attempt. Not affected by the period (session 19 fixed the earlier card that mixed this with period counts) | — |
| 다운로드 시도 | `download_attempts.created_at` | Paid-workbook attempts issued in range | — |
| 전체 파일 수신 확인 | `created_at` of the attempt | `state = receipt_verified` (size and SHA-256 matched); distinct orders shown alongside | — |
| 확인 없이 종료 | `created_at` | `failed`, `ambiguous`, and expired `issued` (시작 전 만료) or `transferring` (전송 중 만료) | — |
| 수신 확인 비율 | `created_at` | verified / (all − still-pending) | null → “해당 없음” |
| 교재별 성과 | as above per metric | Every product, independent of the product filter | — |
| 공개 준비 | none | Price set, current asset, latest verification of that asset passed, active purchase and download notices | — |

**What these are not:**
- 입금 확인액 is not revenue or net revenue: there is no completed-refund ledger yet, so refunds are not subtracted.
- Download failure reasons are only the categories the stored state can tell apart; finer causes (network, storage) are not recorded.
- Free-workbook PDF clicks are not tracked and are never counted as downloads; the file is served straight from public storage.
- Visits, sessions, sign-ups, CTA clicks and acquisition channels (CH-03–06) are not collected.

Tests: `tests/database.test.ts` STUDIO-08 runs the SQL on PGlite with the fixture above (3 confirmations 10,000 + 12,000 + 8,000 = 30,000 in range; one stuck and one still-busy order for 다운로드 미해결, with the queue identical across ranges; boundary rows at 23:59:59 KST and 00:00 KST; month rollover; 240 awaiting orders, more than any 200-row sample), and checks refusals for anon, customers and aal1 operators.

## Visitor analytics: Umami (implemented locally, sessions 20–21, DEC-050/051; collection OFF)
Built behind configuration that is off by default. No Umami account exists yet and no production collection happens.

### Plan: Umami Cloud Hobby (owner decision, DEC-051; no paid plan)
| | **Cloud Hobby (chosen)** | Cloud Pro (not chosen) | Self-hosted (not chosen) |
|---|---|---|---|
| Cost | US$0 | US$20/month, 1M events, then $0.00003/event | Umami free (MIT); you pay hosting + Postgres |
| Limit | **100,000 events/month** (each pageview and each `free_pdf_click` is one event); collection pauses for the rest of the month when reached | 1M included | Your capacity |
| Retention | **6 months** | 2 years | Your database |
| API | **None**: Studio shows status + a dashboard link only | Yes | Yes |
| Data location | US or EU, chosen at sign-up and **not changeable**; Umami notes CDN routing, security, support and operational logging may involve services outside the region | same | Your host |
Sources: umami.is/pricing and docs.umami.is (read 2026-12-11), the docs' `openapi.json` and the Umami v3.5.1 source (umami-software/umami). Hobby limits per the pricing page; re-check them at sign-up.

### Studio modes
- **Dashboard mode (Hobby, the default):** no `UMAMI_API_KEY`. Studio → 방문 분석 shows the collection switch and which settings are present (never their values beyond present/missing/invalid, never a key), the Hobby limits, the counted pages, and a button to the owner's own Umami dashboard (`UMAMI_DASHBOARD_URL`, https only; `/share/…` public links are refused). Nothing is embedded; the link needs the owner's Umami sign-in. The summary has **no** country card. No Umami request is made by the server.
- **API mode (kept for a later paid or self-hosted setup):** only when `UMAMI_API_URL`, `UMAMI_API_KEY` and `UMAMI_WEBSITE_ID` are all valid. Then 방문 분석 shows the figures below and the summary shows the top-five countries. Tested against a local stand-in; not used in production.

### What is collected (enforced in code, `lib/analytics/policy.ts`, tested)
- **Where (DEC-185):** only on the real site (`COCONENNE_SERVICE=production` in a production deployment) and only when the address in the browser is `coconenne.net`. Not on a computer, a preview, a test deployment or the host's own address, whatever the settings say. Not for an automated browser, a page with drafts, or a browser that is taken out (below).
- **Pages (deny by default):** the home page, `/books`, `/diaries`, the product pages under `/books/` and `/products/`, the three free workbooks, `/fonts/fumiune`, `/apps/mellow`, `/projects`, `/about`, in every language under its own address. A page counts only when it was sent as public and says so itself (`data-countable`, from `lib/seo/structured-data.tsx`, present only while collection is on), so a hidden, unpublished or missing product never names itself. Never: `/studio/*`, `/demo/*`, `/login`, `/auth/*`, `/library/*`, `/orders/*`, `/api/*`, redirects, 404s. The tracker script is not even loaded until a countable page is shown.
- **Payload (rebuilt from an allowlist before sending, via the tracker's `data-before-send`):** website id, hostname, page URL as origin + path (no query string, no hash), screen size, browser language, and for the first pageview of a visit an external referrer reduced to its origin (e.g. `https://www.google.com`). Dropped: page title, tags, distinct/user ids, query strings and hashes, same-site referrers, event data other than below. `identify`, performance and error payloads are cancelled.
- **Events:** only `free_pdf_click` with `placement` `top`|`bottom` — a **button click**, never a completed download (completion of the free PDF is not observable; paid downloads are measured in the database).
- **The operator's own browser:** opening Studio writes `cn-visit-count=off` into that browser's localStorage, and the tracker is not loaded there. Studio → 방문 분석 and `/visit-settings`, which needs no sign-in, show and change it (`deviceState`). Nothing is asked of the database or the session, and a visitor's browser gets nothing.
- **Devices that do not sign in, and checks by a program (DEC-187):** open `/visit-settings` in that browser once. No customer page links to it, and it is out of search.
  - Never counted without doing anything: computers, previews, requests without a browser, and browsers that say they are driven by a program (`navigator.webdriver`).
  - Not recognised by itself: an assistant that works in a person's own browser, or in a browser of its own in the cloud. It has to be taken out on that page first, a cloud browser again whenever its data is gone.
  - The mark belongs to one address and one browser. Clearing site data removes it, and Safari may after 7 days without a tap or a key on the site. Nobody is recognised by IP address or fingerprint, so a browser without the mark is a visitor.
- **Tests never reach a real service (DEC-187):** every automated browser starts with a proxy on this computer that refuses all other addresses (`tests/support/no-outside.mjs`), and analytics settings found in the environment are emptied. VISITS-09 and VISITS-11 fail when a suite goes around it.
- **One view, one record:** a reload, the way back and a change of language each count once. The language of a view is that of its address (`/books`, `/en/books`, `/ja/books`); the browser's language and the country are different things. Pageviews of the languages add up; visitors do not.
- **Not used:** cookies, localStorage writes in a visitor's browser, user identification (`umami.identify`), cross-device linking, session replay, heatmaps, performance or error capture. `data-do-not-track="true"` is set (honoured where browsers still send DNT; Umami notes DNT is deprecated).
- The tracker runs with `data-auto-track="false"`; the site sends each pageview itself (the real tracker otherwise keeps a stale URL after client navigation — found by the browser test).

### Definitions (API mode; the same meanings apply when reading the Umami dashboard)
| Metric | What the API says | Checked further | Shown as |
|---|---|---|---|
| 추정 방문자 | stats `visitors`: “Unique visitor counts for the selected period” | v3.5.1 source: `count(distinct session_id)`; the docs describe the id as a hash of website id, IP, User-Agent and a monthly (UTC) salt | Plain number, no 명; “사람 수 아님”. Not called sessions in the UI |
| 방문 | `visits`: “Visit counts” | `count(distinct visit_id)` | 회 |
| 페이지뷰 | `pageviews`: “Pageview counts” | — | 회 |
| 방문 국가 | metrics row `y`: “Count of views/events or unique visitors”; the endpoint “counts pageviews or events for activity dimensions and unique visitors for visitor dimensions” (which types are which is not listed) | v3.5.1: country is a session column, `count(distinct session_id)`, empty values excluded | Fixed 0–100% bars: each listed country ÷ total visitors. No “rest” or “unknown” row: per-country distinct counts are not documented as additive, so nothing is derived by subtraction and the listed shares may sum to less than 100% |
| 기기 · 페이지별 · 유입 경로 | same ambiguous `y` | v3.5.1 counts distinct visitors for device, path and referrer (not pageviews), but Cloud was not checked | **잠정** badge, unit-less “값”, no percentages |
| 무료 PDF 버튼 클릭 | event metrics | v3.5.1: `count(*)` | 회; never a completed download |
Country is IP-based (VPN, proxy, corporate network and carrier routing can mislead). Ranges are the shared Studio ranges in Seoul days (`startAt` = from 00:00 KST, `endAt` = to+1 00:00 KST − 1 ms, `timezone=Asia/Seoul`).

### Configuration (all optional; absent or invalid = off)
| Variable | Purpose | Hobby |
|---|---|---|
| `COCONENNE_ANALYTICS_TRACKING` | `1` turns collection on; anything else = off | Leave unset until the privacy policy is ready |
| `UMAMI_WEBSITE_ID` | Website UUID from the Umami tracking snippet | Yes |
| `UMAMI_SCRIPT_URL` | The `src` of the official tracking snippet (https) | Yes |
| `UMAMI_HOST_URL` | Only if the snippet has `data-host-url`. On a computer it is required and must be that computer: without it the tracker reports to Umami itself | Usually no |
| `UMAMI_DASHBOARD_URL` | Your website's page in the Umami dashboard (https; not a `/share/` link) | Yes |
| `UMAMI_API_URL`, `UMAMI_API_KEY` | API mode only (secret key, server-only) | **No: not set on Hobby** |

### Setup steps (owner; nothing done yet)
1. Choose the region (US or EU; permanent) together with the privacy-policy wording (PRIV-01).
2. Sign up for Umami Cloud on the free Hobby plan, pick that region, add the website `coconenne.net`.
3. Open the website's tracking code. Copy exactly: the `data-website-id` value → `UMAMI_WEBSITE_ID`; the `src` URL → `UMAMI_SCRIPT_URL`; `data-host-url` only if present → `UMAMI_HOST_URL`. Do not paste the snippet into the code; the site adds its own privacy attributes.
4. Open the website's dashboard page and copy its address → `UMAMI_DASHBOARD_URL`. Do not create or use a share link.
5. Vercel → Production: set those variables, **not** `COCONENNE_ANALYTICS_TRACKING`, no API key. Redeploy. Studio → 방문 분석 should show 사이트 ID / 스크립트 / 대시보드 “설정됨”, 수집 꺼짐, and the dashboard button.
6. Publish the privacy-policy update (analytics item, Umami as provider, region, 6-month retention) after legal review.
7. Set `COCONENNE_ANALYTICS_TRACKING=1`, redeploy. Open Studio once in each of your own browsers; that takes them out. Studio should show 수집 중.
8. Check in Umami realtime: `/` and `/free-workbook` appear without `?…`; `/login`, `/library`, `/studio` never appear.
9. Watch the monthly event count in Umami; at 100,000 Hobby stops collecting until the next month. To stop at any time: remove `COCONENNE_ANALYTICS_TRACKING` and redeploy.

Tests: unit `tests/analytics.test.ts` (allowlist, payload sanitization, configuration, Hobby status and dashboard-link rules, fixed-scale country rows, Seoul windows, failures without leaking the key, fixtures); browser ANALYTICS-01 (real tracker served locally: private pages load nothing, query/hash/ids never sent, client navigation, PDF click as click, external referrer reduced to origin, off-by-default servers render no tracker, no Umami read without Studio access), STUDIO-UI (operator view, ranges, outage, empty), STUDIO-REVIEW (Hobby with settings, Hobby unset, and API mode populated/empty/error; `/demo/studio/<scenario>/analytics?analytics=hobby-off|api`). The production Studio route is browser-tested in API mode (the mock server has a reader key); the Hobby branch of that route is covered by the unit-tested mode switch and the demo, which renders the same component.
