# Product pictures: how they are made, sent and moved (P4.12, DEC-161 to DEC-163)

## In short
Every picture of a product page exists in the sizes it is shown in, named after its content. The browser asks the public storage bucket `shop-pictures` for it directly: no host function, no image service, no Next.js optimizer. **No build downloads, looks for or contains one of these files** (F-1, DEC-174); Vercel and Netlify both run `pnpm build`. If the storage does not answer, see “When a picture does not come”. The home page is not part of this.

## Which pictures may be shown
`lib/shop/approved.ts` is the one list. Each folder is `public`, `test` or `never`; the place the site runs in decides the rest. A folder on no line is not shown and not sent, so forgetting one hides it. Files on a computer change nothing.

| Place | What counts as it | Shows |
|---|---|---|
| public | the real site, every production deployment, every Netlify deploy, a preview without a confirmed database of its own, anything not recognised | `public` |
| test | a Vercel preview with `COCONENNE_ISOLATED_DATABASE=confirmed` and a database that is not the real one; somebody's own computer | `public`, `test` |
| review | a local build with `COCONENNE_PENDING_PREVIEWS=1` | all |

`test`: `workbook-en` (66 pages), `workbook-ko` (12), English diary covers (55); 1,041 files, approved for the test database (DEC-173). `never`: `workbook-ja` (66 pages, 462 files). To approve a folder for production, send its files first, then change its word in the list and deploy.

## Ways of sending (`COCONENNE_PICTURES`)
Default: the bucket. `host`, or no database: the originals in this repository through `next/image`; pages whose originals are not in the repository are then left out. On this computer without a database: `node scripts/shop-pictures.mjs serve` and `COCONENNE_PICTURES_URL=http://127.0.0.1:8977`.

## Commands
`node scripts/shop-pictures.mjs make [--covers <folder>] | check [--release] | plan | upload --to <address> --yes | verify --to <address> | serve`
- `make` keeps what is there and writes `pictures/made/` and `lib/shop/pictures.json` (in Git). Sources: `public/covers`, `public/previews`, and `pictures/previews` for those that may not be in this public repository. `/pictures/` is Git-ignored and outside `public/`, so no build sends it out.
- `upload` only adds. After five failures it stops; run it again to go on. It then reads every file back and compares SHA-256. The key is given as `SHOP_PICTURES_KEY` in the shell and is never stored. It sends what the list approves; with `--test`, which refuses the real database, also what is approved for the test database.
- `--covers`: diary covers as the shop's database has them, named `<product>__<file>.jpg`. All 55 are made (2026-12-31).

## Sizes
Covers: AVIF 160, 320, 360, 480, 640, 680, 900 and WebP 320, 640. Pages: AVIF 160, 400, 640, 960, own width up to 1600 and WebP 400, 960. AVIF quality 56. Pages keep full colour resolution, so small letters and thin red and green lines stay sharp. Covers are paintings and photographs: half colour resolution and more time to compress (effort 7) make them 7 to 8 % smaller with a slightly higher likeness to the original (SSIM 0.9606 → 0.9634 for the January cover). 360 and 680 are what a phone with a double-density screen shows.

## Pictures registered in Studio
They are private in `content-media` until publication. Publishing copies those of public goods into `shop-pictures/media/<id>/`; taking goods back removes the copies (`lib/goods/share.ts`, `media_share_plan`, `media_shared`, both for the server's key alone). After a removal the storage is asked what is left, and Studio says gone, waiting, failed or not known, with a retry (`lib/goods/share-state.ts`). A picture another public product shows stays. A copy someone already has, or one still in a cache, cannot be called back: uploads say one hour. When the network in front of the storage still answers after a removal, Studio says so; how long that lasts on the free plan is not in Supabase's documents. Visitors can read by exact address and cannot list, add, change or delete.

## When a picture does not come
`components/picture-guard.tsx`. Each picture: once as the page came, its file once more after 1.5 seconds, then its stand-in, then a card. The repeat is one request for a file, also when several places show it: it is made apart from the page, because Safari starts anew at each change of a `<picture>`, and the page then takes the picture that came. Never more. After three different failures on a page the storage is taken to be down and the repeat is left out.

| What happens | What the visitor gets |
|---|---|
| Refused, missing, server error, free limit reached, spoiled copy | after the repeat: the original JPEG of this repository, where there is one and the product is public |
| No answer at all | after 6 seconds the original beside the first request; whichever comes first is shown |
| Slow but coming | the first request goes on |
| No original, or it does not come either | a card as large as the picture, with the name of the shop and “this picture did not load; you can still read about it and buy it” in the page's language |
| The connection returns | the cards ask again |

Nothing on the page moves (the card is made as large as the picture), and text, price and purchase links never wait for a picture.

**Permission comes first.** The original is asked for at `/api/shop-picture/…`, which sends the browser on to the file only while a product that shows it is public, by the same stored answers as the pages. If that cannot be told, the answer is no. Pictures from Studio have `/api/media/…`, which asks the database. So a product taken back does not return, also in a page that was open before.

**What cannot be closed.** Files of `public/covers` and `public/previews` are plain files of the site and of the public GitHub repository, and made pictures stay in the public bucket: who knows the exact address can open them while the product is hidden. No page links to them then. Closing this needs F-2 (approval in the database, copies removed when hidden) and F-3; the public repository's history keeps them in any case.

**Without an original:** English diary pages and covers, pages of the workbooks explained in English and Korean, covers changed in Studio later. In an outage they show the card.

Tests: PIC-*, EXT-WEB-20 to 26, CMS-WEB-06, GOODS-J.

## Moving to production, each step with the owner's approval
1. Backup and a restore of it in isolation. 2. Migration 38 (makes the bucket). 3. `check --release`, `upload`, `verify`. 4. One deploy. 5. Studio → 상품 등록 shows how many registered pictures wait; let it finish.

The upload comes before the deploy without exception: no build brings pictures along any more, so an empty bucket means originals or cards on every page.

**Way back:** `COCONENNE_PICTURES=host` and a deploy, or the earlier Netlify deploy (no build, no credits). Migration 38 has a rollback file; it closes the bucket and deletes no file. Old addresses (`/covers/…`, `/previews/…`, `product-covers`) stay as they are.
