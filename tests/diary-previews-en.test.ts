// The English edition's previews (DEC-125): same pages as the Korean edition, English wording, pictures not in Git.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { diaryCopy } from '../lib/i18n/catalog/diary-copy.ts';
import { diaryPreviewAssets, diaryPreviewColours, diaryPreviewGroups } from '../lib/diary-previews.ts';
import { englishEditionTitle, englishExpected, englishPreviewAssets, englishSourceSha256, englishSourceStem, forEnglishEdition, printedInEnglish } from '../lib/diary-previews-en.ts';

const root = new URL('..', import.meta.url).pathname;

test('DPREV-EN-01: the same 103 pages and colours as the Korean edition, in a folder of their own', () => {
  const ko = diaryPreviewAssets(), en = englishPreviewAssets();
  assert.equal(en.length, 103);
  assert.deepEqual(en.map((a) => [a.group.key, a.colour, a.page.page]), ko.map((a) => [a.group.key, a.colour, a.page.page]));
  assert.ok(en.every((a, i) => a.src === ko[i].src.replace('/diary/diary-', '/diary-en/diary-en-')));
});

test('DPREV-EN-02: all 55 English sources have a recorded SHA-256 and every page has English text to look for', () => {
  assert.equal(Object.keys(englishSourceSha256).length, 55);
  assert.equal(new Set(Object.values(englishSourceSha256)).size, 55);
  for (const g of diaryPreviewGroups) {
    for (const c of diaryPreviewColours) assert.match(englishSourceSha256[englishSourceStem(g, c)] ?? '', /^[0-9a-f]{64}$/);
    for (const p of g.pages) { const texts = englishExpected(g, p); assert.ok(texts.length > 0 && texts.every((t) => !/[가-힣]/.test(t)), `${g.key} p${p.page}`); }
  }
});

test('DPREV-EN-03: captions of the English edition quote English labels only, in all three languages', () => {
  const korean = Object.keys(printedInEnglish);
  for (const g of diaryPreviewGroups) for (const locale of ['ko', 'en', 'ja'] as const) {
    const pages = locale === 'ko' ? g.pages : diaryCopy[locale].pages(g);
    pages.forEach((p, i) => {
      const shown = [englishEditionTitle(g.pages[i], p.title, locale), forEnglishEdition(p.caption, locale), forEnglishEdition(p.alt, locale)];
      for (const text of shown) {
        assert.ok(korean.every((label) => !text.includes(label)), `${g.key} p${p.page} ${locale}: ${text}`);
        if (locale !== 'ko') assert.doesNotMatch(text, /[가-힣]/, `${g.key} p${p.page} ${locale}`);
      }
    });
  }
});

test('DPREV-EN-04: the pictures are kept out of Git; a computer that has them has all of them, whole and without metadata', () => {
  assert.match(readFileSync(join(root, '.gitignore'), 'utf8'), /^\/pictures\/$/m); assert.ok(!existsSync(join(root, 'public/previews/diary-en')), 'not where a build would send it out');
  const dir = join(root, 'pictures/previews/diary-en');
  if (!existsSync(dir)) return;
  assert.deepEqual(readdirSync(dir).filter((n) => !n.startsWith('.')).sort(), englishPreviewAssets().map((a) => a.src.split('/').at(-1)).sort());
  for (const file of readdirSync(dir)) {
    const bytes = readFileSync(join(dir, file)), sof = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    assert.deepEqual([bytes.readUInt16BE(sof + 7), bytes.readUInt16BE(sof + 5)], [1200, 1600], file);
    assert.ok(bytes.length < 250_000 && !bytes.includes(Buffer.from('%PDF')), file);
  }
});
