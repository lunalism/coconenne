// Renders the diary interior previews listed in lib/diary-previews.ts (DEC-075) from the owner's local PDFs.
//   node scripts/diary-previews.mjs [--source ~/Documents/다이어리] [--out public/previews/diary] [--quality 0.8]
//   node scripts/diary-previews.mjs --edition en --source <folder of the English PDFs>   (→ public/previews/diary-en, not in Git)
// macOS only (Apple PDFKit through scripts/pdf-pages.swift, compiled into a temporary folder). For every source the
// SHA-256 must equal the manifest, the page count must equal the edition's total and every selected page must contain
// its expected text; otherwise nothing more is written and the script exits non-zero. Sources are only read. Output:
// whole pages as 1200×1600 JPEG, one file per manifest entry, plus a line per file (SHA-256, bytes) on stdout.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { diaryPreviewAssets, diaryPreviewSize, diarySourceSha256, sourceStem } from '../lib/diary-previews.ts';
import { englishExpected, englishPreviewAssets, englishSourceFolder, englishSourceSha256, englishSourceStem } from '../lib/diary-previews-en.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const english = option('edition', 'ko') === 'en';
if (english && !process.argv.includes('--source')) { console.error('diary-previews: --edition en needs --source'); process.exit(1); }
const source = resolve(option('source', join(homedir(), 'Documents', '다이어리')));
const out = resolve(root, option('out', english ? 'public/previews/diary-en' : 'public/previews/diary'));
const quality = option('quality', '0.8');
const sha = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const fail = (message) => { console.error(`diary-previews: ${message}`); process.exit(1); };

const work = mkdtempSync(join(tmpdir(), 'diary-previews-'));
try {
  const tool = join(work, 'pdf-pages');
  execFileSync('swiftc', ['-O', join(root, 'scripts', 'pdf-pages.swift'), '-o', tool], { stdio: 'inherit' });
  const assets = english ? englishPreviewAssets() : diaryPreviewAssets();
  const hashes = english ? englishSourceSha256 : diarySourceSha256;
  // One render call per source file.
  const bySource = new Map();
  for (const asset of assets) {
    const key = `${asset.group.key}|${asset.colour}`;
    bySource.set(key, [...(bySource.get(key) ?? []), asset]);
  }
  const staged = [];
  for (const list of bySource.values()) {
    const { group, colour } = list[0];
    const stem = english ? englishSourceStem(group, colour) : sourceStem(group, colour);
    const folder = english ? englishSourceFolder(group) : group.folder;
    const pdf = join(source, folder, `${stem}.pdf`);
    if (!existsSync(pdf)) fail(`missing source ${folder}/${stem}.pdf`);
    const before = sha(pdf);
    if (before !== hashes[stem]) fail(`${stem}.pdf SHA-256 ${before} differs from the manifest`);
    const lines = execFileSync(tool, [pdf, String(diaryPreviewSize.width), quality, work, stem, ...list.map((a) => String(a.page.page))], { encoding: 'utf8' })
      .trim().split('\n').map((line) => JSON.parse(line));
    for (const [i, rendered] of lines.entries()) {
      const asset = list[i];
      if (rendered.page !== asset.page.page) fail(`${stem}: page order`);
      if (rendered.pages !== group.total) fail(`${stem}: ${rendered.pages} pages, manifest says ${group.total}`);
      if (rendered.width !== diaryPreviewSize.width || rendered.height !== diaryPreviewSize.height) fail(`${stem} p${rendered.page}: ${rendered.width}×${rendered.height}`);
      const missing = (english ? englishExpected(group, asset.page) : asset.page.expect).filter((text) => !rendered.text.includes(text));
      if (missing.length) fail(`${stem} p${rendered.page}: expected text not found: ${missing.join(' / ')}`);
      staged.push({ from: rendered.out, to: join(out, basename(asset.src)), stem, page: rendered.page, bytes: rendered.bytes });
    }
    if (sha(pdf) !== before) fail(`${stem}.pdf changed while rendering`);
  }
  mkdirSync(out, { recursive: true });
  for (const file of staged) copyFileSync(file.from, file.to); // the work folder may be on another volume
  const expected = new Set(staged.map((file) => basename(file.to)));
  const extra = readdirSync(out).filter((name) => !expected.has(name));
  for (const file of staged) console.log(`${basename(file.to)}\t${file.stem}.pdf p${file.page}\t${file.bytes} bytes\tsha256 ${sha(file.to)}`);
  console.log(`diary-previews: ${staged.length} pages from ${bySource.size} sources; ${staged.reduce((sum, f) => sum + f.bytes, 0)} bytes`);
  if (extra.length) console.log(`diary-previews: files not in the manifest (left untouched): ${extra.join(', ')}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
