// Pictures of the product pages in the sizes they are shown in, named after their content (P4.12, docs/IMAGES.md).
//
//   node scripts/shop-pictures.mjs make [--covers <folder>]   writes public/shop-pictures/ and lib/shop/pictures.json; what is there is kept
//   node scripts/shop-pictures.mjs check [--release]          every file of the list is there and is what its name says; --release: nothing that waits for the owner
//   node scripts/shop-pictures.mjs plan                       what would be sent to the storage, and how much it is
//   node scripts/shop-pictures.mjs upload --to <https://…supabase.co> --yes    sends what is missing (key: SHOP_PICTURES_KEY), then reads every file back
//   node scripts/shop-pictures.mjs verify --to <…>            reads every file back
//   node scripts/shop-pictures.mjs fetch [--from <…>]         for a build made from GitHub, which has no pictures: takes them from the public bucket (COCONENNE_PICTURES_FROM); without an address it does nothing
//
// `waitingFolders` below: pictures that were never public. They are not sent, a build does not ask for them, and pages do without them.
// `testFolders`: the same, but the owner approved them for the test database (DEC-173). A test deployment that confirmed its own database asks for
// them; `plan`, `upload` and `verify` take them with --test, which refuses the real database. Production goes on without them until it is approved too.
//
// Nothing is ever overwritten or deleted, here or there. A run that stopped is run again and goes on where it was.
// Sources: covers and inside pages in public/, which are only read; --covers: diary covers as the shop's database has them.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = join(root, 'public/shop-pictures'), listFile = join(root, 'lib/shop/pictures.json');
export const bucket = 'shop-pictures', folder = 'p', waitingFolders = ['/previews/workbook-ja/'], testFolders = ['/previews/workbook-en/', '/previews/workbook-ko/', '/previews/diary-en-covers/'];
const [command, ...rest] = process.argv.slice(2), flag = (name) => rest.includes(`--${name}`), value = (name) => (rest.includes(`--${name}`) ? rest[rest.indexOf(`--${name}`) + 1] : undefined);
const read = () => (existsSync(listFile) ? JSON.parse(readFileSync(listFile, 'utf8')) : {});
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const kinds = { cover: { avif: [160, 320, 360, 480, 640, 680, 900], webp: [320, 640] }, page: { avif: [160, 400, 640, 960, 1600], webp: [400, 960] } };
/** Names of one entry's files: {hash}-{width}.{type}. */
export const filesOf = (entry) => [...entry.avif.map((w) => `${entry.id}-${w}.avif`), ...entry.webp.map((w) => `${entry.id}-${w}.webp`)];
async function pool(items, size, work) { let at = 0; await Promise.all(Array.from({ length: size }, async () => { while (at < items.length) { const item = items[at]; at += 1; await work(item); } })); }

function sources() {
  const found = [], walk = (dir) => { for (const name of readdirSync(dir).sort()) { const path = join(dir, name); if (statSync(path).isDirectory()) walk(path); else if (/\.(jpe?g|png)$/i.test(name)) found.push(path); } };
  walk(join(root, 'public/covers')); walk(join(root, 'public/previews'));
  const list = found.map((path) => { const key = `/${relative(join(root, 'public'), path)}`; return { key, path, kind: /^\/covers\/|\/diary-en-covers\/|\/korean-handwriting\//.test(key) ? 'cover' : 'page' }; });
  const covers = value('covers');
  if (covers) for (const name of readdirSync(covers).sort()) if (/\.(jpe?g|png|webp)$/.test(name)) list.push({ key: `products/${name.replace('__', '/')}`, path: join(covers, name), kind: 'cover' });
  return list;
}
async function make() {
  const need = createRequire(join(root, 'node_modules/next/package.json')), pnpm = join(root, 'node_modules/.pnpm'), at = readdirSync(pnpm).find((name) => name.startsWith('sharp@')), sharp = need(join(pnpm, at, 'node_modules/sharp'));
  mkdirSync(out, { recursive: true });
  const before = read(), list = {}, seen = new Map(); let made = 0;
  await pool(sources(), 5, async ({ key, path, kind }) => {
    const bytes = readFileSync(path), source = digest(bytes), id = digest(`${kind === 'cover' ? 'v2' : 'v1'}|${kind}|${source}`).slice(0, 16), { width, height } = await sharp(bytes).metadata(), widths = (type) => [...new Set(kinds[kind][type].map((w) => Math.min(w, width)))];
    const entry = { id, w: width, h: height, avif: widths('avif'), webp: widths('webp') };
    if (seen.has(id)) seen.get(id).push(key); else seen.set(id, [key]);
    list[key] = entry;
    if (seen.get(id).length > 1) return;
    for (const name of filesOf(entry)) {
      const file = join(out, name); if (existsSync(file)) continue;
      const small = sharp(bytes).resize(Number(/-(\d+)\./.exec(name)[1]), null, { withoutEnlargement: true });
      // Full colour resolution for pages: their red and green lines stay as sharp as the black ones. Covers are paintings and photographs,
      // sent at half colour resolution as before; the time spent on them keeps more of their detail (docs/IMAGES.md).
      const data = await (name.endsWith('.avif') ? small.avif(kind === 'cover' ? { quality: 56, effort: 7, chromaSubsampling: '4:2:0' } : { quality: 56, effort: 5, chromaSubsampling: '4:4:4' }) : small.webp({ quality: 78, effort: 6, smartSubsample: true })).toBuffer();
      writeFileSync(`${file}.part`, data); renameSync(`${file}.part`, file); made += 1;
    }
  });
  // Entries of pictures this computer does not have now are kept: the list is the record of what was made.
  writeFileSync(listFile, `${JSON.stringify(Object.fromEntries(Object.entries({ ...before, ...list }).sort(([a], [b]) => (a < b ? -1 : 1))), null, 0).replaceAll('},"', '},\n"')}\n`);
  console.log(`${Object.keys(list).length} pictures, ${made} files made, ${[...seen.values()].filter((keys) => keys.length > 1).length} pictures used under two names`);
}
const realDatabase = '6254ab2921740d8cd929a72545a28b98af0428b461ede9554427710d772fe0ad'; // lib/site/database-guard.ts; a test keeps the two equal
const isReal = (address) => createHash('sha256').update(new URL(address).hostname.toLowerCase()).digest('hex') === realDatabase;
/** A test deployment with a database of its own; never the real site, a production deployment or the real database. */
export const testBuild = (env, from) => env.COCONENNE_ISOLATED_DATABASE?.trim() === 'confirmed' && !env.COCONENNE_SERVICE?.trim() && env.VERCEL_ENV === 'preview' && !isReal(from);
let forTest = false;
/** Files that may go out: without the pictures the owner has not approved for this place. */
const held = (key) => [...waitingFolders, ...(forTest ? [] : testFolders)].some((path) => key.startsWith(path));
function wanted() { const list = Object.entries(read()), waiting = new Set(list.filter(([key]) => held(key)).flatMap(([, entry]) => filesOf(entry))), open = new Set(list.filter(([key]) => !held(key)).flatMap(([, entry]) => filesOf(entry))); return { open: [...open], waiting: [...waiting].filter((name) => !open.has(name)) }; }
const megabytes = (names) => (names.reduce((sum, name) => sum + (existsSync(join(out, name)) ? statSync(join(out, name)).size : 0), 0) / 1024 / 1024).toFixed(1);
function check() {
  const { open, waiting } = wanted(), problems = [];
  const good = (name) => { const file = join(out, name); if (!existsSync(file)) return 'missing'; const head = readFileSync(file).subarray(0, 12).toString('latin1'); return (name.endsWith('.avif') ? head.slice(4, 12) === 'ftypavif' : head.slice(0, 4) === 'RIFF' && head.slice(8) === 'WEBP') ? '' : 'not a picture'; };
  for (const name of open) { const wrong = good(name); if (wrong) problems.push(`${name}: ${wrong}`); }
  const known = new Set([...open, ...waiting]);
  for (const name of existsSync(out) ? readdirSync(out) : []) { if (!known.has(name)) problems.push(`${name}: not on the list`); if (flag('release') && waiting.includes(name)) problems.push(`${name}: waits for the owner`); }
  console.log(`${open.length} files (${megabytes(open)} MB), ${waiting.length} waiting for the owner (${megabytes(waiting)} MB), ${problems.length} problems`);
  if (problems.length) { console.log(problems.slice(0, 10).join('\n')); process.exitCode = 1; }
}
const picture = (name, bytes) => { const head = bytes.subarray(0, 12).toString('latin1'); return name.endsWith('.avif') ? head.slice(4, 12) === 'ftypavif' : head.slice(0, 4) === 'RIFF' && head.slice(8) === 'WEBP'; };
/** Kept in .next/cache too, which a host keeps between builds: the next build asks only for what is new. One missing picture stops the build. */
async function fetchAll(from) {
  if (!from) { console.log('Pictures: no address given, nothing fetched'); return; }
  if (!/^https?:\/\/[^/]+$/.test(from)) throw new Error('COCONENNE_PICTURES_FROM: the address of the project alone');
  forTest = testBuild(process.env, from);
  const kept = join(root, '.next/cache/shop-pictures'), { open } = wanted(), bad = []; let got = 0; mkdirSync(out, { recursive: true }); mkdirSync(kept, { recursive: true });
  await pool(open, 12, async (name) => {
    const file = join(out, name), copy = join(kept, name); if (existsSync(file) || bad.length > 4) return;
    if (!existsSync(copy)) {
      let bytes = null; for (let n = 0; n < 3 && !bytes; n += 1) { const answer = await fetch(address(from, name), { signal: AbortSignal.timeout(20000) }).catch(() => null), body = answer?.ok ? await answer.arrayBuffer().catch(() => null) : null; if (body && picture(name, Buffer.from(body))) bytes = Buffer.from(body); }
      if (!bytes) { bad.push(name); return; }
      writeFileSync(`${copy}.part`, bytes); renameSync(`${copy}.part`, copy); got += 1;
    }
    copyFileSync(copy, file);
  });
  console.log(`Pictures: ${open.length} needed, ${got} fetched, ${bad.length} missing`); if (bad.length) { console.log(bad.join('\n')); process.exitCode = 1; }
}
const address = (to, name) => `${to}/storage/v1/object/public/${bucket}/${folder}/${name}`;
async function verify(to, names) {
  const wrong = [];
  await pool(names, 6, async (name) => { const answer = await fetch(address(to, name)).catch(() => null); if (!answer?.ok || digest(Buffer.from(await answer.arrayBuffer())) !== digest(readFileSync(join(out, name)))) wrong.push(name); });
  console.log(`${names.length - wrong.length} of ${names.length} files read back and equal`); if (wrong.length) { console.log(wrong.slice(0, 10).join('\n')); process.exitCode = 1; }
}
async function upload(to) {
  const key = process.env.SHOP_PICTURES_KEY, { open } = wanted(), problems = [];
  if (!to || !/^https?:\/\/[^/]+$/.test(to)) throw new Error('--to <address of the project>');
  if (!flag('yes')) { console.log(`Would send up to ${open.length} files (${megabytes(open)} MB) to ${to}. Add --yes to send.`); return; }
  if (!key) throw new Error('SHOP_PICTURES_KEY is not set');
  let sent = 0, there = 0, stop = false;
  await pool(open, 6, async (name) => {
    if (stop) return;
    const answer = await fetch(`${to}/storage/v1/object/${bucket}/${folder}/${name}`, { method: 'POST', headers: { authorization: `Bearer ${key}`, apikey: key, 'content-type': name.endsWith('.avif') ? 'image/avif' : 'image/webp', 'cache-control': 'max-age=31536000', 'x-upsert': 'false' }, body: readFileSync(join(out, name)) }).catch(() => null);
    if (answer?.ok) sent += 1; else if (answer && (answer.status === 409 || /Duplicate|already exists/i.test(await answer.text()))) there += 1; else { problems.push(`${name}: ${answer?.status ?? 'no answer'}`); if (problems.length > 4) stop = true; }
  });
  console.log(`${sent} sent, ${there} were there, ${problems.length} failed${stop ? ' (stopped; run it again to go on)' : ''}`);
  if (problems.length) { console.log(problems.join('\n')); process.exitCode = 1; } else await verify(to, open);
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (flag('test') && ['plan', 'upload', 'verify'].includes(command)) { if (value('to') && isReal(value('to'))) throw new Error('--test: this is the real database'); forTest = true; }
  if (command === 'make') await make(); else if (command === 'check') check(); else if (command === 'upload') await upload(value('to')); else if (command === 'fetch') await fetchAll((value('from') ?? process.env.COCONENNE_PICTURES_FROM)?.trim().replace(/\/+$/, '')); else if (command === 'verify') await verify(value('to'), wanted().open);
  else if (command === 'plan') { const { open, waiting } = wanted(); console.log(JSON.stringify({ files: open.length, megabytes: Number(megabytes(open)), waiting: waiting.length, waitingMegabytes: Number(megabytes(waiting)) })); } else { console.log('make | check | plan | upload | verify | fetch'); process.exitCode = 1; }
}
