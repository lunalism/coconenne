# Handoff

Updated 2026-12-06 (Asia/Seoul).

## Current outcome

The first runnable COCONENNE prototype is in the working tree. The checkout started clean and `git pull --ff-only` reported it was already up to date with `origin/main` at `dd8ce84`. This session had local write access. No remote publication or deployment was performed.

- Next.js App Router, strict TypeScript, Mantine theme and CSS Modules. The F layout places the sample and workbook side by side on desktop and stacks them on mobile. E/G, the final layout and actual source assets are open.
- Catalog, product detail, open sample PDF, FUMIUNE development page, local login, customer library, order detail and receipt history. The PDF, covers, page counts and prices are synthetic placeholders.
- Admin sections cover orders with simulated statement matching and confirmation, product visibility, synthetic member orders and access, and download history. The dashboard charts show confirmed KRW by Seoul date, paid quantity by workbook, attempt outcomes and order status. They use the demo records, filter by date and product and include accessible tables.
- Demo state persists in local SQLite. Demo customers use fixed profiles. The operator uses a randomly generated local key. A single mock outbox record is created on simulated confirmation, with no delivery worker.
- The protected transfer requires ownership, confirmed payment, an eligible order and an authenticated session-bound attempt. Full response byte length and SHA-256 are checked before a distinct attempt counts. The PDF save button hands the received blob to the browser. The prototype has no evidence of permanent storage on the user device.
- A refund request suspends new transfers and prevents an in-flight acknowledgement from being recorded as verified if the refund request won first. Failure, interruption or ambiguity does not automatically exclude a refund. Required-remedy review remains available after verified receipt. The app records requests and does not settle refunds.

See [README](../README.md) to run the prototype and [DECISIONS](DECISIONS.md) for the version and provider boundaries.

## F storefront revision

The homepage follows the F variant in the supplied LUNALISM_CD_Hybrids.html file. The comparison excluded the reference toolbar and note, which belong to the variant viewer. The prototype retains the existing seasonal catalog and routes. It presents the reference journal cards as content examples and keeps the demo login available in the footer.

Visually inspected reference, before and after screenshots in Chrome at 1440 × 900 and 390 × 900. The storefront uses the F section sequence, panel dimensions, neutral palette, artwork treatment, and mobile catalog shortcut. FR-01 / T01 covers viewport behavior and the sample and featured workbook links in the local build. FR-02–06 had browser and store regression coverage. Physical mobile devices and other browsers remain unverified.

## Verification and requirement trace

Environment: macOS arm64, standalone Node.js 24.22.3, pnpm 11.25.0, Google Chrome 158.0.8127.108. The ChatGPT-bundled Node rejected Next.js native SWC on macOS due to differing signing teams. The standalone Node distribution built the app successfully.

| Check | Actual result and coverage |
|---|---|
| `pnpm install --frozen-lockfile`, `pnpm build`, `pnpm typecheck` | Passed. Builds the App Router routes and checks generated route types and TypeScript. |
| `pnpm test` | 4 passed. FR-02/03/04/05/06/07/09. Ownership and role checks, server price, repeated confirmation through two SQLite connections, archive behavior, receipt counting and replay, and both receipt/refund orderings. T02–T04, T06–T10, T12, T21 covered at prototype scope. |
| `pnpm test:browser` | 3 passed against the local build. FR-01/02/03/04/05/06/07/08/10. Storefront and sample at 1440 px and 360 px with no horizontal overflow, keyboard skip link, FUMIUNE, failed operator-key login, customer 403/404, mock confirmation, PDF download event, receipt history, remedy request, admin chart table reconciliation for one product, and cross-origin/second-session denial. T01/02/04/06/07/12/17/21 and parts of T13/D05. |
| `pnpm dev` smoke check | Home and sample routes returned HTTP 200. The sample was identified as a one-page PDF 1.4 file. |
| Storefront screenshots | Visually inspected the 1440 px and 360 px Playwright screenshots under ignored `test-results/`. |

These checks do not cover verified email identity, provider failure/delivery, actual refund settlement, local disk save, real-size PDFs, all interruptions or network fault cases, production transaction races, Safari/Firefox/Android/iOS, full keyboard and assistive technology coverage, or the full analytic catalog. FR-11/12 remain release work. D01–D06 remain open as a release matrix.

## Next work and operational dependencies

Run the DOWNLOADS matrix with representative largest files on the target browsers. Evaluate production hosting, database, authentication, private storage and notification providers. Real cover and interior assets, release prices, production domain, bank configuration, seller/support details, retention and published terms are still outstanding. Complete settlement, audit/export and attribution workflows before operating a live storefront.
