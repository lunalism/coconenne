// Brand assets: the official “c.” icon files (Design A) and the 1200 × 630 social sharing cards.
//
//   node scripts/brand-assets.mjs icons
//     From lib/brand/mark.ts (the only source of the drawing) writes
//       public/icon.svg, public/favicon.ico (16, 32, 48), public/favicon-16.png, -32, -48, public/icon-96.png,
//       public/apple-touch-icon.png (180, ivory), public/icon-192.png, public/icon-512.png (ivory),
//       assets/brand/icon/coconenne-c.svg and coconenne-c-1024.png (transparent masters, 1024 px),
//       assets/brand/icon/manifest.json (every file's size, bytes and SHA-256).
//
//   node scripts/brand-assets.mjs cards
//     From lib/seo/cards.ts (titles and covers) writes public/og/<name>.jpg, 1200 × 630, and public/og/manifest.json.
//     Text is set in Pretendard (assets/fonts/pretendard, OFL) and the wordmark in Georgia as installed on the machine
//     (macOS and Windows ship it): the cards are raster images of set text, no font file is copied into them.
//
// Rendering uses the Playwright Chromium already installed for the browser tests (no new dependency). Same inputs and
// the same Chromium build give byte-identical files; the manifests record the result for review.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';
import { faviconIcoSizes, iconFiles, markSvg } from '../lib/brand/mark.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sha256 = (buffer) => createHash('sha256').update(buffer).digest('hex');
const mode = process.argv[2];

/** Renders an SVG string to a square PNG of `size` px, transparent where the SVG paints nothing. */
async function renderSvg(page, svg, size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:transparent">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}</body></html>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** ICO container with PNG-encoded images (supported by every current browser and by Windows Vista and later). */
function icoFrom(images) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(images.length, 4);
  let offset = 6 + 16 * images.length;
  const entries = images.map(({ size, png }) => {
    const entry = Buffer.alloc(16);
    entry.writeUInt8(size >= 256 ? 0 : size, 0); entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); entry.writeUInt8(0, 3); entry.writeUInt16LE(1, 4); entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(png.length, 8); entry.writeUInt32LE(offset, 12);
    offset += png.length;
    return entry;
  });
  return Buffer.concat([header, ...entries, ...images.map(({ png }) => png)]);
}

async function icons() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  const manifest = [];
  const write = (path, buffer, size) => {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, buffer);
    manifest.push({ path, size, bytes: buffer.length, sha256: sha256(buffer) });
  };
  const pngs = new Map();
  for (const entry of iconFiles) {
    const svg = markSvg({ fill: entry.fill, background: entry.background, scheme: entry.scheme ?? 'light' });
    if (entry.size === null) { write(`public/${entry.file}`, Buffer.from(svg + '\n'), null); continue; }
    const png = await renderSvg(page, svg, entry.size);
    pngs.set(entry.file, png);
    write(`public/${entry.file}`, png, entry.size);
  }
  write('public/favicon.ico', icoFrom(faviconIcoSizes.map((size) => ({ size, png: pngs.get(`favicon-${size}.png`) }))), null);
  const master = markSvg({ fill: 0.84, background: 'transparent' });
  write('assets/brand/icon/coconenne-c.svg', Buffer.from(master + '\n'), null);
  write('assets/brand/icon/coconenne-c-1024.png', await renderSvg(page, master, 1024), 1024);
  // Dark-scheme reference (what the adaptive icon.svg shows on a dark browser theme).
  write('assets/brand/icon/coconenne-c-dark.svg', Buffer.from(markSvg({ fill: 0.84, background: 'transparent', scheme: 'dark' }) + '\n'), null);
  write('assets/brand/icon/coconenne-c-dark-1024.png', await renderSvg(page, markSvg({ fill: 0.84, background: 'transparent', scheme: 'dark' }), 1024), 1024);
  write('assets/brand/icon/coconenne-c-ivory-1024.png', await renderSvg(page, markSvg({ fill: 0.76, background: 'ivory' }), 1024), 1024);
  const chromiumVersion = browser.version();
  await browser.close();
  writeFileSync(join(root, 'assets/brand/icon/manifest.json'), JSON.stringify({ design: 'A (owner-approved 2026-12-16)', source: 'lib/brand/mark.ts', chromium: chromiumVersion, files: manifest }, null, 2) + '\n');
  for (const item of manifest) console.log(`${item.path}  ${item.size ?? '-'}  ${item.bytes} B`);
}

async function cards() {
  const { cardList } = await import(pathToFileURL(join(root, 'lib/seo/cards.ts')).href);
  const { cardHtml } = await import(pathToFileURL(join(root, 'scripts/card-template.mjs')).href);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  const manifest = [];
  const tmp = mkdtempSync(join(tmpdir(), 'coconenne-cards-'));
  for (const card of cardList) {
    // A file page (not setContent's about:blank) so the local Pretendard files and covers may load.
    const htmlFile = join(tmp, `${card.name}.html`);
    writeFileSync(htmlFile, cardHtml(card, root));
    await page.goto(pathToFileURL(htmlFile).href, { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    // Title lines never wrap (no orphaned に。 or 습관); a line too long for the column shrinks the title instead.
    await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      let size = parseFloat(getComputedStyle(h1).fontSize);
      const fits = () => [...h1.children].every((line) => line.scrollWidth <= h1.clientWidth);
      while (!fits() && size > 34) { size -= 1; h1.style.fontSize = `${size}px`; }
    });
    const overflow = await page.evaluate(() => [...document.querySelectorAll('h1 span, .eyebrow, .note')].some((el) => el.scrollWidth > el.parentElement.clientWidth + 1));
    if (overflow) throw new Error(`${card.name}: text does not fit`);
    const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`));
    const wanted = card.locale === 'ja' ? 'Klee One' : 'Pretendard';
    if (!fonts.some((f) => f.startsWith(wanted))) throw new Error(`${card.name}: ${wanted} did not load`);
    const png = await page.screenshot({ type: 'jpeg', quality: 88, clip: { x: 0, y: 0, width: 1200, height: 630 } });
    const path = `public/og/${card.name}.jpg`;
    mkdirSync(join(root, 'public/og'), { recursive: true });
    writeFileSync(join(root, path), png);
    manifest.push({ path, width: 1200, height: 630, bytes: png.length, sha256: sha256(png), cover: card.cover ?? null });
    console.log(`${path}  ${png.length} B`);
  }
  await browser.close();
  writeFileSync(join(root, 'public/og/manifest.json'), JSON.stringify({ source: 'lib/seo/cards.ts', files: manifest }, null, 2) + '\n');
}

if (mode === 'icons') await icons();
else if (mode === 'cards') await cards();
else { console.error('usage: node scripts/brand-assets.mjs icons|cards'); process.exit(2); }
