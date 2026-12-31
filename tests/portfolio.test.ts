// Creator portfolio (DEC-090): published assets, menu logic, Journal visibility, copy.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { locales } from '../lib/i18n/config.ts';
import { messages } from '../lib/i18n/messages/index.ts';
import { journalVisible, publishedArticles } from '../lib/journal.ts';
import { files, footage, pictures } from '../lib/portfolio/assets.ts';
import { portfolio } from '../lib/portfolio/copy.ts';
import { about } from '../lib/portfolio/about-copy.ts';
import { completedFilm } from '../lib/portfolio/film.ts';
import { captionColors, mellow, tracks } from '../lib/portfolio/mellow-copy.ts';
import { previewGaps, refusedOnPreview } from '../lib/preview-settings.ts';
import { navCurrent } from '../lib/portfolio/nav.ts';

const dir = join(import.meta.dirname, '../public/portfolio');
const names = readdirSync(dir).sort();
const listed = [
  ...Object.values(pictures).flatMap((picture) => [...Object.values(picture.avif), ...Object.values(picture.webp)]),
  ...footage.flatMap((scene) => [...Object.values(scene.video), ...Object.values(scene.takeVideo)]), ...Object.values(files),
].map((url) => url.replace('/portfolio/', ''));

test('PORT-01 public/portfolio holds exactly the listed files, each named by its own content', () => {
  assert.deepEqual(names, [...new Set(listed)].sort());
  for (const name of names) {
    const hash = createHash('sha256').update(readFileSync(join(dir, name))).digest('hex').slice(0, 8);
    assert.match(name, /^[a-z0-9-]+\.[0-9a-f]{8}\.(avif|webp|mp4|svg)$/);
    assert.equal(name.split('.')[1], hash, name);
  }
});

test('PORT-02 no published picture or video carries EXIF, location or sound', () => {
  let total = 0;
  for (const name of names) {
    const data = readFileSync(join(dir, name)), text = data.toString('latin1');
    total += data.length;
    assert.ok(data.length < (/^mellow-film-\d+\./.test(name) ? 4_000_000 : 1_500_000), `${name}: ${data.length} bytes`);
    assert.doesNotMatch(text, /Exif\0\0|<x:xmpmeta|com\.apple\.quicktime|\xa9xyz|GPSLatitude/, name);
    if (name.endsWith('.webp')) assert.doesNotMatch(text.slice(0, 64), /EXIF|XMP /, name);
    if (name.endsWith('.mp4')) {
      assert.ok(!text.includes('mp4a') && !text.includes('soun'), `${name} has an audio track`);
      assert.ok(text.indexOf('moov') < text.indexOf('mdat'), `${name}: starts before it is complete`);
    }
  }
  assert.ok(total < 15_000_000, String(total));
});

test('PORT-03 the only videos are the three reel scenes and the finished film of the owner', () => {
  assert.equal(footage.length, 3);
  assert.deepEqual(names.filter((name) => name.endsWith('.mp4')).filter((name) => !/^(scene-(kamakura|surf|shore)(-take)?|mellow-film)-\d+\./.test(name)), []);
});

test('PORT-04 menu: one entry per section, store catalogs together, no anchors', () => {
  assert.equal(navCurrent('/apps/mellow', '/apps/mellow'), 'page');
  assert.equal(navCurrent('/books', '/books'), 'page');
  for (const path of ['/books/bimoji-monthly-01', '/diaries', '/free-workbook', '/free-workbook/korean-handwriting']) assert.equal(navCurrent('/books', path), 'true', path);
  assert.equal(navCurrent('/books', '/products/diary-000003', '/diaries'), 'true');
  assert.equal(navCurrent('/books', '/products/diary-000003'), undefined);
  assert.equal(navCurrent('/projects', '/fonts/fumiune'), 'true');
  assert.equal(navCurrent('/about', '/'), undefined);
  assert.equal(navCurrent('/books', '/booksellers'), undefined);
});

test('PORT-05 the Journal stays invisible until an article is published', () => {
  assert.equal(publishedArticles.length, 0);
  assert.equal(journalVisible(), false);
});

test('PORT-06 copy: complete in every language, only the announced projects, no source file names', () => {
  assert.equal(tracks.length, 10); assert.equal(captionColors.length, 8);
  for (const locale of locales) {
    const page = mellow[locale], text = JSON.stringify([portfolio[locale], page, about[locale], messages[locale].shell]);
    assert.equal(page.lab.steps.length, 6); assert.equal(page.lab.alts.length, 6); assert.equal(page.lab.tabs.length, 6);
    assert.equal(page.lab.ui.colors.length, captionColors.length); assert.equal(page.lab.media.length, 6);
    assert.equal(page.reel.names.length, 3); assert.equal(page.reel.alts.length, 3);
    assert.equal(portfolio[locale].shelf.order.length, 3);
    // Only the announced projects have an entry.
    assert.deepEqual(Object.keys(portfolio[locale].projects.items).sort(), ['eohang', 'fumiune', 'mellow', 'otf', 'uinela']);
    assert.doesNotMatch(text, /IMG_\d|\.mov\b/i);
    const me = about[locale];
    assert.deepEqual([me.journey.stops.length, me.work.items.length, me.build.steps.length, me.tools.groups.length, me.beyond.topics.length], [8, 8, 6, 7, 6]);
    assert.doesNotMatch(JSON.stringify(me), /@|\+82|linkedin/i); // inquiries use the address saved in Studio
  }
  assert.equal(mellow.ko.cta.title, '오늘의 몇 초부터.');
});

test('PORT-07 the withdrawn film stays gone; the approved one is a single silent file for every place (DEC-093, DEC-096)', () => {
  assert.deepEqual(names.filter((name) => /^journey/.test(name)), []);
  assert.deepEqual(Object.values(completedFilm!.video), [files.film]);
  assert.deepEqual(names.filter((name) => /^mellow-film/.test(name)).sort(), [files.film, files['film-poster']].map((path) => path.split('/').at(-1)!).sort());
  assert.deepEqual(names.filter((name) => /^kasukabe-(day|friends)/.test(name)), [], 'the two withdrawn About photographs (DEC-095)');
  assert.doesNotMatch(JSON.stringify(files), /journey/);
});

test('PORT-08 a Preview deployment names the settings it lacks, never values; production and local say nothing', () => {
  assert.deepEqual(previewGaps({}, false), []);
  assert.deepEqual(previewGaps({ VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }, false), []);
  assert.equal(previewGaps({ VERCEL_ENV: 'preview' }, false).length, 3);
  const set = { VERCEL_ENV: 'preview', SUPABASE_URL: 'https://a.example', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_secretish', COCONENNE_FREE_WORKBOOK_URL: 'https://a.example/f.pdf' };
  assert.deepEqual(previewGaps(set, true), []);
  const half = previewGaps({ ...set, SUPABASE_URL: '' }, true);
  assert.deepEqual(half.map((gap) => gap.names[0]), ['SUPABASE_URL']);
  assert.ok(!JSON.stringify(half).includes('secretish'));
});

test('PREVIEW-WRITE: a Preview whose database is not confirmed as separate only reads; production and local servers are unaffected', () => {
  const preview = { VERCEL: '1', VERCEL_ENV: 'preview' };
  for (const method of ['POST', 'post', 'PUT', 'PATCH', 'DELETE']) assert.equal(refusedOnPreview(method, preview), true, method);
  for (const method of ['GET', 'HEAD', 'OPTIONS']) assert.equal(refusedOnPreview(method, preview), false, method);
  assert.equal(refusedOnPreview('POST', { ...preview, COCONENNE_ISOLATED_DATABASE: 'yes' }), true);
  assert.equal(refusedOnPreview('POST', { ...preview, COCONENNE_ISOLATED_DATABASE: 'confirmed' }), false);
  for (const env of [{}, { VERCEL: '1', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }]) assert.equal(refusedOnPreview('POST', env), false);
});
