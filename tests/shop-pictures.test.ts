// Product pictures: which address each place asks for, in the four ways of sending them, and the way back when one does not answer.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { approvedFor, onSite, placeOf } from '../lib/shop/approved.ts';
import { ownersOf } from '../lib/shop/picture-owners.ts';
import { standIn } from '../lib/shop/picture-twin.ts';
import { pagesShown, pictureMode, siteCover, sourcesOf, storageBase, withSources } from '../lib/shop/pictures.ts';

const url = 'https://project.example.test', env = { SUPABASE_URL: `${url}/` }, base = storageBase(env)!, cover = '/covers/bimoji-monthly-01.jpg';
const local: Record<string, string> = { SUPABASE_URL: url }, onVercel = { ...local, VERCEL: '1' }, trial = { ...onVercel, VERCEL_ENV: 'preview', COCONENNE_ISOLATED_DATABASE: 'confirmed' };
test('PIC-01: from the storage where there is one, else from this repository; one setting goes back', () => {
  assert.equal(pictureMode(env), 'storage'); assert.equal(pictureMode({}), 'host', 'no database, no storage');
  assert.equal(pictureMode({ ...env, COCONENNE_PICTURES: 'host' }), 'host'); assert.equal(pictureMode({ ...env, COCONENNE_PICTURES: 'nonsense' }), 'storage');
});
test('PIC-02: every address is direct, in both types, and named after the content', () => {
  const direct = sourcesOf(cover, 'storage', base)!;
  assert.match(direct.avif, new RegExp(`^${url}/storage/v1/object/public/shop-pictures/p/[0-9a-f]{16}-160\\.avif 160w, `)); assert.match(direct.srcSet, /\.webp 320w, /);
  assert.ok(!JSON.stringify(direct).includes('_next/image') && !JSON.stringify(direct).includes('/api/'));
  assert.equal(sourcesOf(cover, 'host', base), null); assert.equal(sourcesOf('/covers/not-there.jpg', 'storage', base), null);
  const studio = { src: '/x', width: 1, height: 1, srcSet: 'a 1w' }; assert.equal(withSources(studio), studio, 'a picture from Studio has its own sizes');
});
test('PIC-03: what stands in for a picture that did not come: the original of this repository, or the address that asks Studio', () => {
  const id = '01234567-89ab-cdef-0123-456789abcdef', address = sourcesOf(cover, 'storage', base)!.src;
  assert.equal(standIn(address, cover), `/api/shop-picture${cover}`); assert.equal(standIn(address), null, 'nothing is made up');
  assert.equal(standIn(`${base}/media/${id}/640.webp`), `/api/media/${id}/640`); assert.equal(standIn(`${base}/media/${id}/original.jpg?again=1`, cover), `/api/media/${id}/original`);
  assert.equal(standIn(address, 'https://elsewhere.example/x.jpg'), null);
  const list = JSON.parse(readFileSync('lib/shop/pictures.json', 'utf8')) as Record<string, unknown>, kept = Object.keys(list).find((key) => key.startsWith('products/'))!;
  assert.equal(siteCover(`${url}/storage/v1/object/public/product-covers/${kept}`, 'diary-000001'), '/covers/diary-000001.jpg');
  assert.equal(siteCover(`${url}/storage/v1/object/public/product-covers/products/${id}/${id}.jpg`, 'diary-000001'), undefined, 'a cover changed later has no old one standing in');
  for (const key of Object.keys(list).filter(onSite)) { assert.ok(existsSync(join('public', key)), key); assert.ok(ownersOf(key) || /^\/covers\/diary-\dyear|^\/covers\/diary-6month/.test(key), `${key}: whose is it?`); }
  for (const other of ['/covers/x.jpg', '/covers/../x.jpg', '/previews/workbook-en/en-01-p002.jpg', '/previews/diary/diary-x-sage-p005.jpg']) assert.equal(ownersOf(other), null, other);
});
test('PIC-04: the list has every built-in cover and inside page this computer has, and names nothing private', () => {
  const list = JSON.parse(readFileSync('lib/shop/pictures.json', 'utf8')) as Record<string, { id: string; avif: number[]; webp: number[] }>;
  for (const [key, entry] of Object.entries(list)) { assert.match(key, /^(\/(covers|previews)\/[\w./-]+|products\/[0-9a-f-]{36}\/[0-9a-f-]{36})\.(jpg|png|webp)$/); assert.match(entry.id, /^[0-9a-f]{16}$/); assert.ok(entry.avif.length && entry.webp.length); }
  if (existsSync('pictures/made')) for (const { id, webp } of Object.values(list)) assert.ok(existsSync(`pictures/made/${id}-${webp.at(-1)}.webp`), id);
});
test('PIC-05: the upload stops when the storage fails, goes on where it was, reads every file back, and never sends what waits for the owner', { skip: !existsSync('pictures/made') }, async () => {
  const held = new Map<string, Buffer>(), seen: string[] = []; let failAfter = 300;
  const server = createServer(async (request, response) => {
    const name = request.url!.split('/').at(-1)!, parts: Buffer[] = []; for await (const part of request) parts.push(part as Buffer);
    if (request.method === 'GET') { const file = held.get(name); response.writeHead(file ? 200 : 400); return response.end(file); }
    seen.push(`${request.method} ${request.url} ${request.headers.apikey}`);
    if (held.has(name)) { response.writeHead(400); return response.end('{"statusCode":"409","error":"Duplicate"}'); }
    if (held.size >= failAfter) { response.writeHead(500); return response.end(); }
    held.set(name, Buffer.concat(parts)); response.writeHead(200); response.end('{}');
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const to = `http://127.0.0.1:${(server.address() as AddressInfo).port}`, run = (...args: string[]) => new Promise<[number, string]>((done) => execFile(process.execPath, ['scripts/shop-pictures.mjs', ...args, '--to', to], { env: { ...process.env, SHOP_PICTURES_KEY: 'test-key' }, maxBuffer: 1e7 }, (error, out) => done([error ? 1 : 0, out])));
  try {
    assert.match((await run('upload'))[1], /Add --yes/); assert.equal(seen.length, 0, 'nothing leaves without --yes');
    const [failed, first] = await run('upload', '--yes'); assert.equal(failed, 1); assert.match(first, /stopped; run it again/); assert.equal(held.size, 300);
    failAfter = Infinity; const [ok, second] = await run('upload', '--yes'); assert.equal(ok, 0, second); assert.match(second, /, 300 were there, 0 failed/); assert.match(second, new RegExp(`${held.size} of ${held.size} files read back and equal`));
    const list = JSON.parse(readFileSync('lib/shop/pictures.json', 'utf8')) as Record<string, { id: string }>, open = new Set(Object.entries(list).filter(([key]) => !/^\/previews\/(workbook-(ja|en|ko)|diary-en-covers)\//.test(key)).map(([, { id }]) => id));
    for (const name of held.keys()) assert.ok(open.has(name.slice(0, 16)), `${name} waits for the owner`);
    assert.ok(seen.every((line) => /^POST \/storage\/v1\/object\/shop-pictures\/p\/[\w.-]+ test-key$/.test(line)), 'only additions: nothing replaced or deleted');
    held.set([...held.keys()][7], Buffer.from('changed')); assert.equal((await run('verify'))[0], 1, 'a file that differs is noticed');
  } finally { server.close(); server.closeAllConnections(); }
});

test('PIC-APPROVED: what may be shown depends on the approval and on where the site runs, never on files; whatever is not named stays away', () => {
  for (const [place, given] of [
    ['review', { ...local }], ['public', { ...onVercel, VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }], ['public', { ...onVercel, VERCEL_ENV: 'production' }], ['public', { ...onVercel, VERCEL_ENV: 'preview' }],
    ['test', trial], ['public', { ...trial, SUPABASE_URL: '' }], ['public', { ...trial, SUPABASE_URL: 'nonsense' }], ['public', { ...trial, VERCEL_ENV: 'production' }],
    ['public', { ...local, NETLIFY: 'true', CONTEXT: 'production', COCONENNE_SERVICE: 'production' }], ['public', { ...local, SITE_ID: 'x', COCONENNE_ISOLATED_DATABASE: 'confirmed' }], ['public', { ...local, K_SERVICE: 'x', COCONENNE_ISOLATED_DATABASE: 'confirmed' }],
  ] as const) assert.equal(placeOf(given), place === 'review' ? 'test' : place, JSON.stringify(given));
  const seen = (place: 'public' | 'test' | 'review') => ['/previews/diary-en/', '/previews/diary-en-covers/', '/previews/workbook-en/', '/previews/workbook-ko/', '/previews/workbook-ja/'].map((path) => approvedFor(`${path}a.jpg`, place));
  assert.deepEqual(seen('public'), [true, false, false, false, false]); assert.deepEqual(seen('test'), [true, true, true, true, false]); assert.deepEqual(seen('review'), [true, true, true, true, true]);
  for (const key of ['/previews/new-series/a.jpg', '/covers/../previews/workbook-en/a.jpg', 'https://x.example/covers/a.jpg', '']) assert.equal(approvedFor(key, 'review'), false, key);
  assert.equal(pagesShown('workbook-en', trial), true); assert.equal(pagesShown('workbook-en', { ...trial, COCONENNE_PICTURES: 'host' }), false, 'not in the repository, so only the storage has them');
  assert.equal(pagesShown('workbook-en', { ...onVercel, VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }), false); assert.equal(pagesShown('workbook-ja', trial), false);
  const list = Object.keys(JSON.parse(readFileSync('lib/shop/pictures.json', 'utf8')) as object); for (const key of list) assert.ok(approvedFor(key, 'review'), `${key} is on no line`);
  const page = list.find((key) => key.startsWith('/previews/workbook-en/'))!; assert.equal(sourcesOf(page, 'storage', base, 'public'), null, 'not even its address'); assert.ok(sourcesOf(page, 'storage', base, 'test'));
});
test('PIC-SEND: what the tool sends is what the list approves', async () => {
  const hash = (path: string) => /realDatabase = '([0-9a-f]{64})'/.exec(readFileSync(path, 'utf8'))?.[1]; assert.ok(hash('lib/site/database-guard.ts')); assert.equal(hash('scripts/shop-pictures.mjs'), hash('lib/site/database-guard.ts'));
  const plan = (...args: string[]) => new Promise<{ files: number; waiting: number }>((done) => execFile(process.execPath, ['scripts/shop-pictures.mjs', 'plan', ...args], (_, out) => done(JSON.parse(out))));
  const [real, other] = await Promise.all([plan(), plan('--test')]); assert.equal(other.files - real.files, 1041); assert.equal(other.waiting, 462); assert.equal(real.waiting, 1503);
});
test('PIC-ZERO: a build asks nobody for a product picture, does not look for any, and sends out none that is not in the repository', () => {
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts as Record<string, string>;
  assert.equal(scripts['vercel-build'], undefined, 'Vercel and Netlify build the same way'); assert.doesNotMatch(scripts.build, /picture|fetch/);
  for (const file of ['next.config.ts', 'vercel.json', 'netlify.toml']) if (existsSync(file)) assert.doesNotMatch(readFileSync(file, 'utf8'), /shop-pictures|builtPictures|SHOP_PICTURES|PICTURES_FROM/, file);
  for (const name of readdirSync('lib/shop')) if (name.endsWith('.ts')) assert.doesNotMatch(readFileSync(`lib/shop/${name}`, 'utf8'), /node:fs/, name);
  assert.doesNotMatch(readFileSync('scripts/shop-pictures.mjs', 'utf8'), /fetchAll|PICTURES_FROM/); assert.match(readFileSync('.gitignore', 'utf8'), /^\/pictures\/$/m);
  assert.ok(!existsSync('public/shop-pictures')); for (const name of readdirSync('public/previews', { withFileTypes: true })) assert.ok(!name.isDirectory() || onSite(`/previews/${name.name}/`), `${name.name} would be sent out`);
});
test('HOST-01: Vercel does not build main by itself and runs beside the database', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual([vercel.regions, vercel.git.deploymentEnabled.main], [['icn1'], false]);
  const route = readFileSync(new URL('../app/api/media/[id]/[size]/route.ts', import.meta.url), 'utf8'); for (const host of ['Netlify', 'Vercel']) { assert.match(route, new RegExp(`'${host}-CDN-Cache-Control', 'public, s-maxage=`)); assert.match(route, new RegExp(`'${host}-Cache-Tag', mediaTag`)); }
});
