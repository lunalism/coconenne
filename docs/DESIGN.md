# Store design and navigation
## Brand
COCONENNE is the public brand. The GitHub owner remains lunalism. Do not redirect or rename the existing lunalism.com domain by assumption. The COCONENNE production URL is https://coconenne.net (DEC-036).

## Design baseline
C = free-trial-first onboarding; D = domestic modern editorial layout.
E = trial-first hybrid; F = balanced side-by-side trial and workbook; G = workbook-first editorial hero.
Owner decision DEC-024 (2026-12-11): the homepage follows the F variant in the owner-supplied LUNALISM_CD_Hybrids.html with coconenne branding. Preserve the reviewed F layout. E and G remain documented history only.
References inspected: TPK (learning path), Workroom Press (covers/space), OIMU (fine rules and content/product split), Point of View (editorial commerce), AG Font (type specimens). See RESEARCH.

## Visual system proposal
Warm ivory canvas (`#faf9f5`) on every public page, the homepage included; ink text, restrained green accent. Colours, the page container and header height are tokens in `app/base.css`; one header everywhere, with the current route as green text plus a 2 px bar (`aria-current`), hover as an underline and keyboard focus as an outline ring. Typography (DEC-039): Pretendard for all UI text until FUMIUNE is ready. Japanese uses a Japanese system sans fallback. The wordmark is Georgia bold with the green dot on every page. FUMIUNE specimens use a labelled system-font placeholder. Stacks and weights (400/500/600) are tokens in `app/base.css`. Keep heading tracking near −0.02…−0.03 em. Consistent cover proportions, straight product placement, thin section rules and few competing calls to action. At least 16px body, readable labels; maintain contrast and visible focus.
Do not use a serif font everywhere, low-contrast beige overload or decorative claims.
Use authentic licensed cover/interior assets when available. Current HTML previews contain illustrative artwork and synthetic history; they are not product sources.

## Routes and screen content
Header (DEC-041): 무료 체험 → 손글씨 교재 → 폰트 → 내 서재, then 로그인 (signed out) or an avatar account menu with name, email and logout (signed in); a “메뉴” disclosure button at ≤720 px.

| Route | Purpose / primary action |
|---|---|
| / | Understand offer; try sample or inspect workbook |
| /books | List available/planned workbooks; category/status filter |
| /books/:slug | Real cover/interiors, description, difficulty, format, page count, price, use rights, refund disclosure; order |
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

## Measurement
Tag primary CTA with stable placement IDs. No E/F/G experiment is planned (DEC-024); any future comparison needs a new owner decision, randomized equivalent traffic and equal exposure definitions; no “highest click rate” badge without results.
