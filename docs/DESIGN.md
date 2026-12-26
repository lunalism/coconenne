# Store design and navigation
## Brand
COCONENNE is the public brand. The GitHub owner remains lunalism. Do not redirect or rename the existing lunalism.com domain by assumption. The COCONENNE production URL is https://coconenne.net (DEC-036).

## Design baseline
**Homepage and menu since DEC-090 (Preview, not released):** the creator portfolio replaces variant F, the header order and the home section order described below. Current structure: HANDOFF, sessions 62 and 64.

C = free-trial-first onboarding; D = domestic modern editorial layout.
E = trial-first hybrid; F = balanced side-by-side trial and workbook; G = workbook-first editorial hero.
Owner decision DEC-024 (2026-12-11): the homepage follows the F variant in the owner-supplied LUNALISM_CD_Hybrids.html with coconenne branding. Preserve the reviewed F layout. E and G remain documented history only.
References inspected: TPK (learning path), Workroom Press (covers/space), OIMU (fine rules and content/product split), Point of View (editorial commerce), AG Font (type specimens). See RESEARCH.

## Visual system proposal
Warm ivory canvas (`#faf9f5`) on every public page, the homepage included; ink text, restrained green accent. Colours, the page container and header height are tokens in `app/base.css`; one header everywhere, with the current route as green text plus a 2 px bar (`aria-current`), hover as an underline and keyboard focus as an outline ring. Typography (DEC-039): Pretendard for all UI text until FUMIUNE is ready. Japanese uses a Japanese system sans fallback. The wordmark is Georgia bold with the green dot on every page. FUMIUNE specimens use a labelled system-font placeholder. Stacks and weights (400/500/600) are tokens in `app/base.css`. Keep heading tracking near −0.02…−0.03 em. Consistent cover proportions, straight product placement, thin section rules and few competing calls to action. At least 16px body, readable labels; maintain contrast and visible focus.
Do not use a serif font everywhere, low-contrast beige overload or decorative claims.
Use authentic licensed cover/interior assets when available. Current HTML previews contain illustrative artwork and synthetic history; they are not product sources.

## Routes and screen content
Header (DEC-041, DEC-053, DEC-055): 무료 체험 → 손글씨 교재 → 다이어리 → 폰트 → 내 서재, then 스튜디오 only for a signed-in user with an active operator grant (current on `/studio` and below; also in the mobile 메뉴 panel) (a `/products` page marks its category's catalog as current), then 로그인 (signed out) or an avatar account menu with name, email and logout (signed in); a “메뉴” disclosure button at ≤720 px.

| Route | Purpose / primary action |
|---|---|
| / | Understand offer; try sample or inspect workbook |
| /books | List available/planned workbooks; category/status filter |
| /books/:slug | The 12 monthly issues (canonical): real cover/interiors, description, format, page count, price, use rights, refund disclosure; order |
| /diaries | Published diary PDFs from the database (shared catalog grid); 날짜/연도/색상 chips built from published diaries only (DEC-054); honest empty and no-match states |
| /products/:slug | Any other database product, `/products/<code>-<NNNNNN>` (DEC-053): cover, description, diary facts, price, order |
| /free-workbook | Free workbook (nav label “무료 체험”; `/samples` redirects here permanently, DEC-040) 大人の美文字練習帳 (real cover and metadata; direct download when configured); no forced signup |
| /journal and /journal/:slug | Reviewed educational articles linked to relevant product |
| /fonts/fumiune | Accurate development status, future multilingual scope |
| /login | Google sign-in only (DEC-025); fixed error messages; allowlisted return path |
| /library | Entitled workbooks, count, most recent receipt time and re-download |
| /orders/:id | Status, bank instructions if relevant, cancellation/refund/support |
| /library/:id/history | Successful/failed/interrupted/ambiguous attempts, Korea time |
| /help, /terms, /privacy, /refunds | Operational and legal information |
| /studio | Operator workspace for admin_grants holders after a TOTP second factor (`/studio/mfa`); no public indexing. `/admin` is a 404 |
| /demo/* | Local synthetic demo only (DEC-027); not part of the production site |

## Key UI states
- Library: empty, awaiting payment, ready/no successful download, downloading, verified received, failed, uncertain, refund review, refunded.
- Ready is not the same as successful download.
- Only verified outcomes contribute to count. Label receipt precisely; do not promise local disk-save detection.
- Refund request remains accessible through support for required remedies after a first successful download.
- An admin-only menu is not authorization; every API enforces access.

## Home section order (F proposal)
Header → short offer → free sample / workbook dual panels → print/tablet/library strip → catalog → library callout → journal preview → FUMIUNE development → footer. The mobile catalog shortcut remains visible at the bottom.
Header: 교재 / 무료 체험 / 글씨 이야기 / FUMIUNE / 내 서재.
Mobile stacks the sample and workbook cards; no hidden primary action. Keep admin links separate from customer navigation.

## Studio dashboard (DEC-047)
Same ivory canvas, Pretendard and green accent. Compact heading (1.5–1.9 rem), 184 px sidebar with a green current-item bar; below 900 px a single “운영 메뉴” disclosure (44 px targets). Metric cards in an auto-fill grid (two columns under 520 px; a lone last card spans). Charts are server-rendered: ≤ 24 px columns with 4 px rounded tops and 2 px gaps, a dashed max line, first/middle/last date labels, values on hover, and a data table under every chart. Single series use the accent; the download outcome stack uses a validated set (green #2f7d4a / violet #6a4ce2 / orange #e0752e, CVD- and contrast-checked on #fffefb) with a legend. Status is text (pills, ✓/✕ with words), never colour alone. Long titles wrap in tables; other cells stay on one line and tables scroll sideways inside their container. `/studio/mfa` keeps the login page's centred frame.

**Session 19 refinement (DEC-049).** Page titles ≈ 28 px (1.75 rem, weight 600), body and tables 14 px, secondary text 12–13 px, metric values 28 px (the primary one 32 px; 24/28 px on phones), all on one content grid. Order on the summary: a compact queue strip marked “현재 기준 · 기간과 무관” (입금 대기, 환불 검토, 다운로드 미해결 with oldest age and an action link) → the period toolbar (segmented 7일 / 30일 / 직접 선택; date inputs only inside 직접 선택; filters with 필터 적용; the range in words) → one bordered statistics row (columns = number of items, two on phones) → charts → recent activity. Status pills carry text plus a tone (ok green, warn amber, danger red, info violet, muted grey; each checked for contrast). Table product cells show the issue (N월호) in bold with the series title small below; amounts right-aligned with tabular figures; times as “12.11 14:05” with the exact “2026-12-11 14:05:33 KST” in the title and `datetime`. Long lists page on the server (25 rows, 이전 / numbers / 다음) and sort by the column header (`aria-sort`). Charts: one focusable plot per chart; values appear in a read-out on hover, tap or arrow keys (Home/End, Escape clears). Definitions sit behind a “?” help disclosure next to each metric.


**Edit drawer (DEC-056).** Studio lists edit items in a right-side modal drawer, never inside a table cell: `min(560px, 100vw)` wide at full height, full screen at ≤ 720 px; short numeric and related fields share rows of narrow columns (never the full drawer width), title and description stay full width; tabs fit at 640 and 360 px and scroll horizontally if they ever do not; ivory surface, left rule and a soft shadow over a 36 % ink backdrop; fixed header (title, status pill, category, square close button), underline tabs in the accent green, a scrolling body, and a fixed footer for the tab's main save (accent button). Confirmation for unsaved changes is an inline warm notice inside the drawer (계속 편집 / 변경 버리고 닫기), not a second modal. Slide-in 180 ms only without reduced motion, and only when opened from the list (not again after a save).
## Navigation feedback (DEC-049)
A 3 px accent bar fixed at the top edge, indeterminate (a 40 % segment sliding), shown only when a client navigation is still running after 180 ms; it takes no layout space and never blocks input. Reduced motion: a static bar. A hidden polite status announces “페이지를 불러오는 중입니다.” once; skeletons are `aria-hidden` and their region is `aria-busy`. Streaming placeholders keep the final shape: Studio skeletons mirror the queue strip, toolbar, statistics row, charts and table; prices read “가격 확인 중” on the same line; the issue page's purchase panel keeps its box. Submit buttons switch to a pending label (“적용 중…”, otherwise “처리 중…”) at once and ignore repeat presses while staying focusable.

## Measurement
Tag primary CTA with stable placement IDs. No E/F/G experiment is planned (DEC-024); any future comparison needs a new owner decision, randomized equivalent traffic and equal exposure definitions; no “highest click rate” badge without results.
