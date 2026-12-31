// Publishes the English-explained free workbook (Beautiful Korean Handwriting) to public Supabase Storage, checks it,
// and takes it down again. Run by the owner, only after approving publication: uploading IS publication (the buckets
// are public; anyone with an object's address can fetch it, linked or not).
//
//   node scripts/korean-free-upload.mjs plan                       (default; local checks only, no network)
//   node scripts/korean-free-upload.mjs upload --confirm-publication
//   node scripts/korean-free-upload.mjs verify                     (anonymous reads of every public object)
//   node scripts/korean-free-upload.mjs remove --confirm-removal   (rollback: delete this version's objects)
//
// Options: --source <folder with the PDF> (default ~/Documents/손글씨/한국어/Base Lang = ENG)
//          --pages <folder with p01.jpg… and manifest.json> (default .coconenne/review/korean-handwriting-en-free/v<version>/pages)
// Environment: SUPABASE_URL (all but plan), SUPABASE_SECRET_KEY (upload and remove only; read from the environment,
// never printed, never written anywhere).
//
// What goes where (the version folder never changes once published; a new file version gets a new folder):
//   free-workbooks/korean-handwriting-en/v<version>/<file>.pdf          (bucket: supabase/drafts/free_workbook_bucket.sql)
//   free-workbook-pages/korean-handwriting-en/v<version>/pNN.jpg, tNN.jpg  (bucket: free_workbook_pages_bucket.sql)
// Then set in Vercel (Production) and redeploy:
//   COCONENNE_KOREAN_FREE_URL=<SUPABASE_URL>/storage/v1/object/public/free-workbooks/korean-handwriting-en/v<version>/<file>.pdf
//   COCONENNE_KOREAN_FREE_PAGES_URL=<SUPABASE_URL>/storage/v1/object/public/free-workbook-pages/korean-handwriting-en/v<version>/
// Every file is checked before upload (size and SHA-256 against the generated catalog and the page manifest) and after
// (anonymous download from the public address, compared byte for byte by SHA-256). Existing objects are never
// overwritten. Objects are cached by browsers and the Storage CDN for at most one hour (Cache-Control: max-age=3600),
// which bounds how long a removed version can still be served from a cache.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import { koreanSeriesSource } from '../lib/i18n/catalog/korean-series-data.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const option = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const flag = (name) => process.argv.includes(`--${name}`);
const mode = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'plan';
const fail = (message) => { console.error(`korean-free-upload: ${message}`); process.exit(1); };
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

const free = koreanSeriesSource.find((entry) => entry.code === '00_Free');
const folder = `korean-handwriting-en/v${free.version}`;
const buckets = { pdf: 'free-workbooks', pages: 'free-workbook-pages' };
const cacheControl = '3600';
const source = resolve(option('source', join(homedir(), 'Documents', '손글씨', '한국어', 'Base Lang = ENG')));
const pagesDir = resolve(root, option('pages', `.coconenne/review/korean-handwriting-en-free/v${free.version}/pages`));

/** Every object of this version, checked locally: { bucket, key, path, type, bytes, sha256 }. */
function localObjects() {
  const pdf = join(source, free.file);
  if (!existsSync(pdf)) fail(`missing ${pdf}`);
  const pdfBytes = readFileSync(pdf);
  if (pdfBytes.length !== free.bytes || sha(pdfBytes) !== free.sha256) fail(`${free.file} does not match the catalog (${free.bytes} bytes, SHA-256 ${free.sha256})`);
  const manifestPath = join(pagesDir, 'manifest.json');
  if (!existsSync(manifestPath)) fail(`missing ${manifestPath} (render with: node scripts/korean-handwriting.mjs free)`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.source?.sha256 !== free.sha256 || manifest.source?.file !== free.file) fail('the page images were rendered from another file version');
  const expected = Array.from({ length: free.pages }, (_, i) => String(i + 1).padStart(2, '0')).flatMap((n) => [`p${n}.jpg`, `t${n}.jpg`]).sort();
  const names = manifest.images.map((image) => image.name).sort();
  if (JSON.stringify(names) !== JSON.stringify(expected)) fail(`the manifest must list exactly ${expected.length} images (p01–p${free.pages}, t01–t${free.pages})`);
  const objects = [{ bucket: buckets.pdf, key: `${folder}/${free.file}`, path: pdf, type: 'application/pdf', bytes: free.bytes, sha256: free.sha256 }];
  for (const image of [...manifest.images].sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(pagesDir, image.name);
    const bytes = readFileSync(path);
    if (bytes.length !== image.bytes || sha(bytes) !== image.sha256) fail(`${image.name} differs from its manifest entry`);
    if (bytes.length > 2097152) fail(`${image.name} is over the 2 MiB bucket limit`);
    objects.push({ bucket: buckets.pages, key: `${folder}/${image.name}`, path, type: 'image/jpeg', bytes: image.bytes, sha256: image.sha256 });
  }
  if (statSync(pdf).size !== free.bytes || sha(readFileSync(pdf)) !== free.sha256) fail(`${free.file} changed while checking`);
  return objects;
}

function project() {
  const url = process.env.SUPABASE_URL?.trim();
  if (!url) fail('set SUPABASE_URL');
  const parsed = new URL(url);
  const loopback = parsed.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(parsed.hostname);
  if (parsed.protocol !== 'https:' && !loopback) fail('SUPABASE_URL must use https');
  return parsed.origin;
}
const publicUrl = (origin, object) => `${origin}/storage/v1/object/public/${object.bucket}/${object.key}`;
function settings(origin) {
  return {
    COCONENNE_KOREAN_FREE_URL: `${origin}/storage/v1/object/public/${buckets.pdf}/${folder}/${free.file}`,
    COCONENNE_KOREAN_FREE_PAGES_URL: `${origin}/storage/v1/object/public/${buckets.pages}/${folder}/`,
  };
}
function secretClient(origin) {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!key) fail('set SUPABASE_SECRET_KEY in the environment (it is never printed or stored)');
  if (/^sb_publishable_/.test(key)) fail('SUPABASE_SECRET_KEY must be the secret key, not the publishable key');
  return createClient(origin, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

async function verify(origin, objects) {
  let ok = 0;
  const problems = [];
  for (const object of objects) {
    const response = await fetch(publicUrl(origin, object), { cache: 'no-store' });
    const body = Buffer.from(await response.arrayBuffer());
    if (!response.ok) problems.push(`${object.bucket}/${object.key}: HTTP ${response.status}`);
    else if (body.length !== object.bytes || sha(body) !== object.sha256) problems.push(`${object.bucket}/${object.key}: ${body.length} bytes, SHA-256 ${sha(body)} (expected ${object.bytes}, ${object.sha256})`);
    else if (!String(response.headers.get('content-type')).startsWith(object.type)) problems.push(`${object.bucket}/${object.key}: Content-Type ${response.headers.get('content-type')}`);
    else ok += 1;
  }
  // The page's download link asks Storage for an attachment with the original file name.
  const pdf = objects[0];
  const download = await fetch(`${publicUrl(origin, pdf)}?download=${encodeURIComponent(free.file)}`, { headers: { range: 'bytes=0-0' }, cache: 'no-store' }); // not HEAD: the storage leaves this header out there
  await download.body?.cancel();
  const disposition = download.headers.get('content-disposition') ?? '';
  if (!download.ok || !disposition.includes('attachment') || !disposition.includes(free.file)) problems.push(`download link: HTTP ${download.status}, Content-Disposition "${disposition}"`);
  console.log(`verify: ${ok}/${objects.length} public objects identical to the local files (anonymous GET, SHA-256); download link ${problems.some((p) => p.startsWith('download')) ? 'WRONG' : 'attachment ok'}`);
  for (const problem of problems) console.error(`  ${problem}`);
  return problems.length === 0;
}

const objects = localObjects();
const total = objects.reduce((sum, object) => sum + object.bytes, 0);
console.log(`local: ${free.file} (v${free.version}, ${free.pages} pages, ${free.bytes} bytes, SHA-256 ${free.sha256}) and ${objects.length - 1} page images; ${total} bytes in all; every file matches the catalog and manifest`);

if (mode === 'plan') {
  console.log(`plan (nothing uploaded): ${objects.length} objects`);
  console.log(`  ${buckets.pdf}/${folder}/${free.file}`);
  console.log(`  ${buckets.pages}/${folder}/p01.jpg … p${free.pages}.jpg, t01.jpg … t${free.pages}.jpg`);
  const origin = process.env.SUPABASE_URL ? project() : 'https://<project-ref>.supabase.co';
  console.log('after upload and verify, set in Vercel Production and redeploy:');
  for (const [key, value] of Object.entries(settings(origin))) console.log(`  ${key}=${value}`);
} else if (mode === 'upload') {
  if (!flag('confirm-publication')) fail('uploading makes the workbook publicly downloadable; add --confirm-publication once the owner has approved it');
  const origin = project();
  const storage = secretClient(origin).storage;
  let uploaded = 0;
  for (const object of objects) {
    const { error } = await storage.from(object.bucket).upload(object.key, readFileSync(object.path), { contentType: object.type, cacheControl, upsert: false });
    if (error) fail(`${object.bucket}/${object.key}: ${error.message} (nothing is overwritten; run verify, or remove and upload again)`);
    uploaded += 1;
  }
  console.log(`upload: ${uploaded} objects`);
  if (!(await verify(origin, objects))) fail('verification failed; the page must not link the files (leave the settings unset), then remove and upload again');
  console.log('set in Vercel Production and redeploy:');
  for (const [key, value] of Object.entries(settings(origin))) console.log(`  ${key}=${value}`);
} else if (mode === 'verify') {
  if (!(await verify(project(), objects))) process.exit(1);
} else if (mode === 'remove') {
  if (!flag('confirm-removal')) fail('add --confirm-removal: this deletes the published files of this version (first unset the two Vercel settings and redeploy)');
  const origin = project();
  const storage = secretClient(origin).storage;
  for (const bucket of Object.values(buckets)) {
    const keys = objects.filter((object) => object.bucket === bucket).map((object) => object.key);
    const { data, error } = await storage.from(bucket).remove(keys);
    if (error) fail(`${bucket}: ${error.message}`);
    console.log(`remove: ${data.length}/${keys.length} objects deleted from ${bucket}`);
  }
  const left = [];
  for (const object of objects) if ((await fetch(publicUrl(origin, object), { method: 'HEAD', cache: 'no-store' })).ok) left.push(object.key);
  console.log(left.length ? `still served (CDN cache, at most 1 hour): ${left.length}` : 'no object of this version is served any more');
} else {
  fail(`unknown mode ${mode}`);
}
