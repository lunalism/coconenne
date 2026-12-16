// Korean Handwriting, English-explained edition (owner folder “Base Lang = ENG”): catalog data and free-workbook images.
//
//   node scripts/korean-handwriting.mjs catalog --catalog <product_catalog.json> [--source <folder>]
//     Writes lib/i18n/catalog/korean-series-data.ts. Text (titles, descriptions, topics) comes verbatim from the owner's
//     catalog (product_catalog.json in COCONENNE_Korean_Handwriting_Website_Assets_v1.0.zip); file facts (name, version,
//     bytes, SHA-256, page count) are measured from the PDFs in the source folder. Exactly one PDF per catalog code
//     must be there. A file newer than the catalog's (e.g. 00_Free v1.1 for catalog v1.0) is accepted only with the
//     catalog's page count and a higher version, and is reported; any other difference stops the script.
//
//   node scripts/korean-handwriting.mjs free [--source <folder>] [--out .coconenne/review/korean-handwriting-en-free]
//     Renders the free workbook (the file named in korean-series-data.ts, verified by size and SHA-256) read-only:
//       <out>/<version>/pages/p01.jpg … pNN.jpg   whole pages, 1241 px wide (viewer)
//       <out>/<version>/pages/t01.jpg … tNN.jpg   thumbnails, 240 px wide
//       <out>/<version>/pages/manifest.json       the PDF's identity and every image's bytes and SHA-256
//       public/covers/korean-handwriting-en-free.jpg          page 1, 900 px (cover)
//       public/previews/korean-handwriting/en-free.jpg        page 5, 900 px (interior preview, as the asset pack)
//     The page images are the whole workbook, so they stay outside public/ (git-ignored); they reach visitors only
//     through the gated review route or, after owner approval, the public Storage copy (scripts/korean-free-upload.mjs).
//
// macOS only (Apple PDFKit through scripts/pdf-pages.swift, compiled into a temporary folder). Sources are only read.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const mode = process.argv[2];
const source = resolve(option('source', join(homedir(), 'Documents', '손글씨', '한국어', 'Base Lang = ENG')));
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const fail = (message) => { console.error(`korean-handwriting: ${message}`); process.exit(1); };
const filePattern = /^COCONENNE_Korean_Handwriting_(\d\d_[A-Za-z]+)_v(\d+)\.(\d+)\.pdf$/;
const versionOf = (name) => { const m = filePattern.exec(name); return m ? [Number(m[2]), Number(m[3])] : null; };
const newer = (a, b) => a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);

const work = mkdtempSync(join(tmpdir(), 'korean-handwriting-'));
const tool = join(work, 'pdf-pages');
const compile = () => execFileSync('swiftc', ['-O', join(root, 'scripts', 'pdf-pages.swift'), '-o', tool], { stdio: 'inherit' });
/** Renders pages; returns pdf-pages' JSON lines ({ page, pages, out, width, height, bytes }). */
const render = (pdf, width, quality, prefix, pages) => execFileSync(tool, [pdf, String(width), String(quality), work, prefix, ...pages.map(String)],
  { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).trim().split('\n').map((line) => JSON.parse(line));

try {
  if (mode === 'catalog') {
    const catalogPath = option('catalog');
    if (!catalogPath || !existsSync(catalogPath)) fail('pass --catalog <product_catalog.json> (from COCONENNE_Korean_Handwriting_Website_Assets_v1.0.zip)');
    const catalog = JSON.parse(readFileSync(catalogPath, 'utf8')).filter((entry) => /^\d\d_/.test(entry.code));
    if (catalog.length !== 13) fail(`expected 13 workbook entries (free + 12 months), found ${catalog.length}`);
    const files = readdirSync(source).filter((name) => filePattern.test(name));
    compile();
    const rows = [];
    for (const entry of catalog) {
      const matches = files.filter((name) => filePattern.exec(name)[1] === entry.code);
      if (matches.length !== 1) fail(`${entry.code}: expected exactly one PDF in ${source}, found ${matches.length ? matches.join(', ') : 'none'}`);
      const file = matches[0];
      const path = join(source, file);
      const bytes = statSync(path).size;
      const digest = sha(path);
      const [{ pages }] = render(path, 60, 0.5, `${entry.code}-count`, [1]);
      if (pages !== entry.pages) fail(`${file}: ${pages} pages, catalog says ${entry.pages}`);
      const version = versionOf(file);
      if (file === entry.filename) {
        if (bytes !== entry.bytes || digest !== entry.sha256) fail(`${file}: bytes/SHA-256 differ from the catalog for the same file name`);
      } else {
        const catalogVersion = versionOf(entry.filename);
        if (!catalogVersion || !newer(version, catalogVersion)) fail(`${file}: not a newer version of the catalog's ${entry.filename}`);
        console.log(`${entry.code}: ${file} replaces the catalog's ${entry.filename} (same ${pages} pages; ${bytes} bytes, SHA-256 ${digest})`);
      }
      if (sha(path) !== digest) fail(`${file} changed while reading`);
      const topics = String(entry.monthly_topics_en).split(';').map((topic) => topic.trim().replace(/\.$/, '')).filter(Boolean);
      rows.push({ code: entry.code, file, version: `${version[0]}.${version[1]}`, pages, bytes, sha256: digest, titleEn: entry.title_en, titleKo: entry.title_ko,
        subtitleEn: entry.subtitle_en, descriptionEn: entry.description_en, descriptionKo: entry.description_ko, topicsEn: topics });
    }
    const out = join(root, 'lib', 'i18n', 'catalog', 'korean-series-data.ts');
    writeFileSync(out, [
      '// Generated by `node scripts/korean-handwriting.mjs catalog` from the owner\'s English-edition catalog (product_catalog.json in',
      '// COCONENNE_Korean_Handwriting_Website_Assets_v1.0.zip: titles, descriptions, topics, verbatim) and the PDFs in',
      '// ~/Documents/손글씨/한국어/Base Lang = ENG/ (file name, version, bytes, SHA-256 and page count measured from each file).',
      '// Do not edit by hand. Display data only: no price, download location or order.',
      'export const koreanSeriesSource = [',
      ...rows.map((row) => `  ${JSON.stringify(row).replace(/,"/g, ', "').replace(/":/g, '": ')},`),
      '] as const;',
      '',
    ].join('\n'));
    console.log(`korean-handwriting: wrote ${out} (${rows.length} entries)`);
  } else if (mode === 'free') {
    const { koreanSeriesSource } = await import('../lib/i18n/catalog/korean-series-data.ts');
    const free = koreanSeriesSource.find((entry) => entry.code === '00_Free');
    const pdf = join(source, free.file);
    if (!existsSync(pdf)) fail(`missing ${pdf}`);
    const before = sha(pdf);
    if (statSync(pdf).size !== free.bytes || before !== free.sha256) fail(`${free.file} does not match korean-series-data.ts (run the catalog step first)`);
    compile();
    const outRoot = resolve(root, option('out', '.coconenne/review/korean-handwriting-en-free'));
    if (outRoot === join(root, 'public') || outRoot.startsWith(join(root, 'public') + '/')) fail('the page images must not go into public/');
    const pagesDir = join(outRoot, `v${free.version}`, 'pages');
    const all = Array.from({ length: free.pages }, (_, i) => i + 1);
    const pad = (n) => String(n).padStart(2, '0');
    const staged = [];
    for (const [kind, width, quality] of [['p', 1241, 0.8], ['t', 240, 0.75]]) {
      for (const line of render(pdf, width, quality, `free-${kind}`, all)) {
        if (line.pages !== free.pages) fail(`page count ${line.pages}`);
        staged.push({ from: line.out, name: `${kind}${pad(line.page)}.jpg`, page: line.page, width: line.width, height: line.height });
      }
    }
    const [cover] = render(pdf, 900, 0.85, 'free-cover', [1]);
    const [interior] = render(pdf, 900, 0.85, 'free-interior', [5]);
    if (sha(pdf) !== before) fail(`${free.file} changed while rendering`);
    for (const shot of [cover, interior]) if (shot.width !== 900 || shot.height !== 1273) fail(`cover/preview size ${shot.width}×${shot.height}, expected 900×1273`);
    rmSync(pagesDir, { recursive: true, force: true });
    mkdirSync(pagesDir, { recursive: true });
    for (const file of staged) copyFileSync(file.from, join(pagesDir, file.name)); // the work folder may be on another volume
    const images = staged.map((file) => {
      const path = join(pagesDir, file.name);
      return { name: file.name, page: file.page, width: file.width, height: file.height, bytes: statSync(path).size, sha256: sha(path) };
    });
    const manifest = { generator: 'scripts/korean-handwriting.mjs free', source: { file: free.file, version: free.version, pages: free.pages, bytes: free.bytes, sha256: free.sha256 }, images };
    writeFileSync(join(pagesDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    copyFileSync(cover.out, join(root, 'public', 'covers', 'korean-handwriting-en-free.jpg'));
    copyFileSync(interior.out, join(root, 'public', 'previews', 'korean-handwriting', 'en-free.jpg'));
    const total = images.reduce((sum, image) => sum + image.bytes, 0);
    console.log(`korean-handwriting: ${images.length} images (${total} bytes) in ${pagesDir}; manifest.json written`);
    console.log(`  cover   public/covers/korean-handwriting-en-free.jpg  page 1  ${cover.bytes} bytes  sha256 ${sha(join(root, 'public', 'covers', 'korean-handwriting-en-free.jpg'))}`);
    console.log(`  preview public/previews/korean-handwriting/en-free.jpg  page 5  ${interior.bytes} bytes  sha256 ${sha(join(root, 'public', 'previews', 'korean-handwriting', 'en-free.jpg'))}`);
    console.log(`  source  ${free.file} unchanged (sha256 ${before})`);
  } else {
    fail('usage: node scripts/korean-handwriting.mjs catalog --catalog <product_catalog.json> [--source <folder>] | free [--source <folder>] [--out <folder>]');
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
