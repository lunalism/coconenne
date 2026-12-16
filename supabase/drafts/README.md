# Draft SQL (not migrations)

Files here are **not** applied by `supabase db push` and must not be run until the owner decides to. Each is idempotent and is exercised in PGlite by `tests/database.test.ts`.

| File | Purpose | Run when |
|---|---|---|
| `monthly_products_draft.sql` | Registers the 12 monthly issues as `draft` products with **no price**. Drafts are invisible to customers (RLS), cannot be ordered (`place_order` → `CN_PRODUCT_UNAVAILABLE`) and cannot be published without a price and a verified file (`set_product_status`). | Optional, before uploading paid files, so the admin product list matches the catalog |
| `monthly_products_retitle.sql` | Renames drafts registered with the earlier Japanese display titles (`365日の美文字習慣 — N월호`) to the Korean display titles. Title only, only where the old title is still set; status, price and assets unchanged. | Once, if `monthly_products_draft.sql` was already applied with the old titles (it was, live, 2026-12-11) |
| `monthly_products_pricing.sql` | Sets the 12 Korean titles and the approved price (KRW 1,500 each). **Status stays `draft`**; publishing still needs a verified file, active notices and an active payment account. Logs one audit row. Needs migration 7. | After migration 7, when the owner is ready to show prices in Studio. Later price changes go through Studio → 상품 |
| `free_workbook_bucket.sql` | Creates a public `free-workbooks` bucket (PDF only, 25 MiB limit) for the free workbook distribution copy. | When the owner approves free public distribution from Supabase Storage |
| `free_workbook_pages_bucket.sql` | Creates a public `free-workbook-pages` bucket (JPEG only, 2 MiB per image) for the page viewer of the English-explained free workbook (166 images, v1.1). The PDF goes into `free-workbooks`. | When the owner approves publishing the English free workbook (SUPABASE_SETUP §7.2) |

Slugs and titles must match `lib/catalog.ts`; the test enforces it.
