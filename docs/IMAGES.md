# Product pictures: how they are made, sent and moved (P4.12, DEC-161 to DEC-163)

## In short
Every picture of a product page exists in the sizes it is shown in, named after its content. The browser asks the public storage bucket `shop-pictures` for it directly: no Netlify function, no image service, no Next.js optimizer. If the storage does not answer, the same file is taken from this site (see “When a picture does not come”). The home page is not part of this.

## Ways of sending (`COCONENNE_PICTURES`)
| Value | Pictures come from |
|---|---|
| `storage` (default) | the bucket, all of them |
| `hybrid` | first picture from this site, the rest from the bucket |
| `static` | made files on this site |
| `host` | `next/image` as before P4.12-FINAL |

Without a database the way is `static`; without `public/shop-pictures` in the build it is `host`. Changing the variable needs a new deploy on Netlify, not new code.

## Commands
`node scripts/shop-pictures.mjs make [--covers <folder>] | check [--release] | plan | upload --to <address> --yes | verify --to <address>`
- `make` keeps what is there and writes `public/shop-pictures/` (Git-ignored) and `lib/shop/pictures.json` (in Git).
- `upload` only adds. After five failures it stops; run it again to go on. It then reads every file back and compares SHA-256. The key is given as `SHOP_PICTURES_KEY` in the shell and is never stored.
- Pictures that were never public wait for the owner. `upload` does not send them, a build from GitHub does not ask for them and shows the pages without them, and `check --release` refuses a build that holds them. Two lists in the script:
  - `waitingFolders`: `workbook-ja` (66 pages, 462 files), nowhere yet.
  - `testFolders`: `workbook-en` (66 pages), `workbook-ko` (12) and the English diary covers (55), 1,041 files, approved for the test database only (DEC-173). `plan`, `upload` and `verify` take them with `--test`, which refuses the real database; a build asks for them only on a Vercel preview with `COCONENNE_ISOLATED_DATABASE=confirmed`. Approval for production moves nothing by itself: take the folders out of the list then.
- `--covers`: diary covers as the shop's database has them, named `<product>__<file>.jpg`. All 55 are made (2026-12-31).

## Sizes
Covers: AVIF 160, 320, 360, 480, 640, 680, 900 and WebP 320, 640. Pages: AVIF 160, 400, 640, 960, own width up to 1600 and WebP 400, 960. AVIF quality 56. Pages keep full colour resolution, so small letters and thin red and green lines stay sharp. Covers are paintings and photographs: half colour resolution and more time to compress (effort 7) make them 7 to 8 % smaller with a slightly higher likeness to the original (SSIM 0.9606 → 0.9634 for the January cover). 360 and 680 are what a phone with a double-density screen shows.

## Pictures registered in Studio
They are private in `content-media` until publication. Publishing copies those of public goods into `shop-pictures/media/<id>/`; taking goods back removes the copies (`lib/goods/share.ts`, `media_share_plan`, `media_shared`, both for the server's key alone). A copy someone already has, or one still in a cache, cannot be called back: uploads say one hour. Visitors can read by exact address and cannot list, add, change or delete.

## When a picture does not come
| What happens | What the visitor gets |
|---|---|
| Connection refused, network change, missing file, server error, free limit reached, spoiled copy in a cache | the same picture from this site, at once |
| No answer at all | after 6 seconds this site's picture is fetched beside the first request; whichever comes first is shown, the others follow without waiting |
| Slow but coming | the first request goes on; nothing is thrown away |
| Neither has it | a quiet place of the same size with the description; text, price and purchase stay; asked again when the line is back |

**Permission comes first.** Pictures registered in Studio have no file on this site. Their other address is `/api/media/…`, which asks the database whether the picture is public now and answers 404 if not. So goods taken back do not return by this way, also in a page that was open before. When the storage refuses to delete a copy, it stays counted as waiting in Studio and is tried again; until then someone who kept its exact address can open it.

**What this does not cover.** `/api/media/…` reads from Supabase too. If all of Supabase is down, a new Studio product keeps its place and text but shows no picture, unless the host's cache still has it. Pictures that are part of this site's files (the 36 workbooks, the free ones, the diaries) can be opened by exact address even when Studio hides the product; no page shows them then. A file that must never be seen must not be in the build (`check --release`).

Tests: EXT-WEB-19, 20 and 22, GOODS-J.

## Moving to production, each step with the owner's approval
1. Backup and a restore of it in isolation. 2. Migration 38 (makes the bucket). 3. `check --release`, `upload`, `verify`. 4. One deploy. 5. Studio → 상품 등록 shows how many registered pictures wait; let it finish.

Uploading before the deploy matters: otherwise every picture is asked for twice (storage, then this site).

**Way back:** `COCONENNE_PICTURES=static` and a deploy, or the earlier Netlify deploy (no build, no credits). Migration 38 has a rollback file; it closes the bucket and deletes no file. Old addresses (`/covers/…`, `/previews/…`, `product-covers`) stay as they are.
