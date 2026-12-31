// Product pictures: which address each place asks for, in the four ways of sending them, and the way back when one does not answer.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { builtPictures } from '../lib/shop/built.ts';
import { localSet, localTwin } from '../lib/shop/picture-twin.ts';
import { pictureMode, sourcesOf, storageBase, withSources } from '../lib/shop/pictures.ts';

const url = 'https://project.example.test', env = { SUPABASE_URL: `${url}/` }, base = storageBase(env)!, cover = '/covers/bimoji-monthly-01.jpg';
test('PIC-01: the way is chosen by one setting, and falls back to what this build can do', () => {
  assert.equal(pictureMode(env, false), 'host', 'a build without the made files');
  assert.equal(pictureMode({}, true), 'static', 'no database, no storage');
  for (const mode of ['host', 'static', 'hybrid', 'storage'] as const) assert.equal(pictureMode({ ...env, COCONENNE_PICTURES: mode }, true), mode);
  assert.equal(pictureMode({ ...env, COCONENNE_PICTURES: 'nonsense' }, true), pictureMode(env, true));
});
test('PIC-02: every address is direct, in both types, and named after the content', () => {
  const direct = sourcesOf(cover, true, 'storage', base)!, near = sourcesOf(cover, true, 'hybrid', base)!, far = sourcesOf(cover, false, 'hybrid', base)!;
  assert.match(direct.avif, new RegExp(`^${url}/storage/v1/object/public/shop-pictures/p/[0-9a-f]{16}-160\\.avif 160w, `)); assert.match(direct.srcSet, /\.webp 320w, /);
  assert.match(near.avif, /^\/shop-pictures\/[0-9a-f]{16}-160\.avif/); assert.deepEqual(far, direct);
  for (const set of [direct, near, far]) assert.ok(!JSON.stringify(set).includes('_next/image') && !JSON.stringify(set).includes('/api/'));
  assert.equal(sourcesOf(cover, true, 'host', base), null); assert.equal(sourcesOf('/covers/not-there.jpg', true, 'storage', base), null);
  const studio = { src: '/x', width: 1, height: 1, srcSet: 'a 1w' }; assert.equal(withSources(studio), studio, 'a picture from Studio has its own sizes');
});
test('PIC-03: a picture that did not come has the same file on this site', () => {
  const direct = sourcesOf(cover, false, 'storage', base)!, near = sourcesOf(cover, false, 'static', base)!;
  assert.equal(localTwin(direct.src), near.src); assert.equal(localSet(direct.avif), near.avif); assert.equal(localSet(direct.srcSet), near.srcSet);
  const id = '01234567-89ab-cdef-0123-456789abcdef';
  assert.equal(localTwin(`${base}/media/${id}/640.webp`), `/api/media/${id}/640`); assert.equal(localTwin(`${base}/media/${id}/original.jpg`), `/api/media/${id}/original`);
  for (const other of ['https://elsewhere.example/p/x.avif', `${base}/../product-covers/x.jpg`, near.src]) assert.equal(localTwin(other), null);
});
test('PIC-04: the list has every built-in cover and inside page this computer has, and names nothing private', () => {
  const list = JSON.parse(readFileSync('lib/shop/pictures.json', 'utf8')) as Record<string, { id: string; avif: number[]; webp: number[] }>;
  for (const [key, entry] of Object.entries(list)) { assert.match(key, /^(\/(covers|previews)\/[\w./-]+|products\/[0-9a-f-]{36}\/[0-9a-f-]{36})\.(jpg|png|webp)$/); assert.match(entry.id, /^[0-9a-f]{16}$/); assert.ok(entry.avif.length && entry.webp.length); }
  if (existsSync('public/shop-pictures')) for (const { id, webp } of Object.values(list)) assert.ok(existsSync(`public/shop-pictures/${id}-${webp.at(-1)}.webp`), id);
});
test('PIC-05: the upload stops when the storage fails, goes on where it was, reads every file back, and never sends what waits for the owner', { skip: !existsSync('public/shop-pictures') }, async () => {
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

test('PIC-TEST: pictures approved for the test database reach nothing else', async () => {
  const { testBuild, waitingFolders, testFolders } = await import('../scripts/shop-pictures.mjs' as string) as { testBuild: (env: Record<string, string>, from: string) => boolean; waitingFolders: string[]; testFolders: string[] };
  const from = 'https://aaaaaaaaaaaaaaaaaaaa.supabase.co', good = { COCONENNE_ISOLATED_DATABASE: 'confirmed', VERCEL_ENV: 'preview' };
  assert.equal(testBuild(good, from), true);
  for (const env of [{}, { VERCEL_ENV: 'preview' }, { COCONENNE_ISOLATED_DATABASE: 'confirmed' }, { ...good, VERCEL_ENV: 'production' }, { ...good, COCONENNE_SERVICE: 'production' }]) assert.equal(testBuild(env as Record<string, string>, from), false, JSON.stringify(env));
  const hash = (path: string) => /realDatabase = '([0-9a-f]{64})'/.exec(readFileSync(path, 'utf8'))?.[1]; assert.ok(hash('lib/site/database-guard.ts')); assert.equal(hash('scripts/shop-pictures.mjs'), hash('lib/site/database-guard.ts'));
  assert.deepEqual(waitingFolders, ['/previews/workbook-ja/'], 'these wait everywhere'); assert.equal(testFolders.length, 3);
  const plan = (...args: string[]) => new Promise<{ files: number; waiting: number }>((done) => execFile(process.execPath, ['scripts/shop-pictures.mjs', 'plan', ...args], (_, out) => done(JSON.parse(out))));
  const [real, trial] = await Promise.all([plan(), plan('--test')]); assert.equal(trial.files - real.files, 1041); assert.equal(trial.waiting, 462); assert.equal(real.waiting, 1503);
});

test('PIC-GIT: a build from GitHub offers a set of inside pages only when all of its made pictures were fetched', () => {
  const root = mkdtempSync(join(tmpdir(), 'built-')), one = (id: string) => ({ id, avif: [160, 640], webp: [400] });
  const entries = { '/previews/workbook-ko/a.jpg': one('aa'), '/previews/workbook-ko/b.jpg': one('bb'), '/previews/workbook-ja/c.jpg': one('cc'), '/previews/diary-en/d.jpg': one('dd'), '/previews/diary-en-covers/e.jpg': one('ee') };
  const put = (id: string) => { for (const name of [`${id}-400.webp`, `${id}-640.avif`]) writeFileSync(join(root, 'public/shop-pictures', name), 'x'); };
  assert.deepEqual(builtPictures(root, entries), { DIARY_EN_PREVIEWS: '', WORKBOOK_PREVIEWS: '', SHOP_PICTURES: '' });
  mkdirSync(join(root, 'public/shop-pictures'), { recursive: true }); put('aa'); put('dd');
  assert.deepEqual(builtPictures(root, entries), { DIARY_EN_PREVIEWS: '', WORKBOOK_PREVIEWS: '', SHOP_PICTURES: '1' }, 'half of a set is none');
  put('bb'); put('ee'); assert.deepEqual(builtPictures(root, entries), { DIARY_EN_PREVIEWS: '1', WORKBOOK_PREVIEWS: 'ko', SHOP_PICTURES: '1' }, 'pages that wait for the owner stay out');
  mkdirSync(join(root, 'public/previews/workbook-en'), { recursive: true }); assert.equal(builtPictures(root, entries).WORKBOOK_PREVIEWS, 'ko,en', 'a folder on the owner\'s computer is enough');
});
test('HOST-01: Vercel does not build main by itself, runs beside the database, and fetches the pictures before a build', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')), scripts = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts;
  assert.deepEqual([vercel.regions, vercel.git.deploymentEnabled.main], [['icn1'], false]); assert.equal(scripts['vercel-build'], `node scripts/shop-pictures.mjs fetch && ${scripts.build}`);
  const route = readFileSync(new URL('../app/api/media/[id]/[size]/route.ts', import.meta.url), 'utf8'); for (const host of ['Netlify', 'Vercel']) { assert.match(route, new RegExp(`'${host}-CDN-Cache-Control', 'public, s-maxage=`)); assert.match(route, new RegExp(`'${host}-Cache-Tag', mediaTag`)); }
});
