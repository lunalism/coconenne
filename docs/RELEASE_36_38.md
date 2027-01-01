# Migrations 36, 37 and 38: purpose, order and way back

Not applied to production. Tried on a restored copy of production on 2026-12-31 ([VALIDATION](VALIDATION.md)). Applying needs the owner's approval and an unchanged database since that backup.

| | 36 search settings | 37 goods in Studio | 38 product pictures |
|---|---|---|---|
| File | `20270115000000_search_settings.sql` | `20270116000000_studio_goods.sql` | `20270117000000_shop_pictures.sql` |
| Purpose | search and AI switches kept in Studio | series, products and PDF languages without code | pictures sent straight from the public bucket; a third set per series |
| Adds | 2 tables, 6 functions, 1 trigger | 4 kinds of text, 9 functions, 1 trigger | 1 bucket, 1 empty column, 3 functions |
| Replaces | nothing | 4 functions of the texts (`content_kinds`, `content_public`, `media_used`, `studio_content_show`) | 2 functions (`media_public`, `goods_missing`) |
| Rows that exist | not touched | not touched | not touched; `media_files.shared_at` starts empty |
| Visible at once | nothing, search stays closed | nothing, no goods yet | nothing, the bucket is empty |
| Needs | 1–35 | 36 applied before it | 37 |
| Way back | `supabase/rollback/20270115…`: settings put aside under another name | `supabase/rollback/20270116…`: goods archived, rows kept | `supabase/rollback/20270117…`: bucket closed, files kept |

## Order
1. Backup, restore in isolation, compare counts. 2. Check that 36–38 are not in the list of applied migrations. 3. 36, 37, 38, one at a time, in one transaction each; stop at the first error (nothing of that one is kept). 4. After each: the site answers, products and prices are the same. 5. Pictures: `check --release`, `upload`, `verify`. 6. One deploy.

The live code works on a database after all three: they only add, and replaced functions answer the old questions as before.

## Way back
- **First choice: no database change.** Go back to the earlier Netlify deploy. The additions stay unused.
- **If the database must go back:** the old deploy first, then the rollback files in the order 38, 37, 36. Take the migration out of the list of applied ones only after its file succeeded.
- 37 archives everything registered in Studio. After applying it again each is shown again by hand. Between the two, new products are not on the site.
- 36 applied again starts closed, without the earlier settings; they are in `private.search_settings_put_aside`. A second rollback of 36 needs that table renamed first.
- **Rows destroyed: none.** GOODS-DB-06, 07 and 08 run this on a throwaway database: all three back and forward again, the same rows before and after.

## Migration 39: speed only (written 2027-01-01; on the test database since that day, not on production)

`20270118000000_goods_speed.sql` gives the same answers faster: `public.content_public`, `private.media_used`, `public.media_public`, `public.media_share_plan`, `public.studio_media`, and two private helpers. No table, row, policy, bucket, file or permission changes.

- **Why before many products:** the old functions grow with products times products. On PostgreSQL 17 with invented books of 7 pictures: 210 pictures 12 s for Studio's look at the public pictures, 700 pictures 4 s for the pictures of one visitor page. New: under 0.1 s for 10,000 pictures.
- **Order:** any time after 38; before or after a deploy, as old code works with it and new code works without it. In one transaction.
- **Way back:** `supabase/rollback/20270118000000_goods_speed.sql`. Nothing to restore, as no row was touched. When 37 or 38 is undone as well, undo 39 first.
- **Check after it:** `media_public` and `content_public` answer for a visitor, `media_share_plan` only for the server's key, and the two helpers for nobody.
