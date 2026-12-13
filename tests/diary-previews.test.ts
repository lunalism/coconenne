// Diary interior previews (DEC-075): manifest ↔ editions, colour labelling and the committed page images. No PDF is read.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { preferredColour } from '../lib/commerce/diary-series.ts';
import {
  diaryPreviewAssets, diaryPreviewColours, diaryPreviewGroup, diaryPreviewGroups, diaryPreviewSet, diarySourceSha256, previewSrc, sourceStem,
  contentLine,
} from '../lib/diary-previews.ts';

const root = new URL('..', import.meta.url).pathname;
const dated = (years: number) => ({ durationMonths: years * 12, dated: true, yearFrom: 2027, yearTo: 2026 + years, monthFrom: 1, monthTo: 12 });
const undated = (months: number) => ({ durationMonths: months, dated: false, yearFrom: null, yearTo: null, monthFrom: null, monthTo: null });
const editions = [undated(6), ...[1, 2, 3, 4, 5].flatMap((y) => [dated(y), undated(y * 12)])];

test('DPREV-01: each of the 11 editions maps to exactly its own preview group; nothing else maps', () => {
  assert.equal(diaryPreviewGroups.length, 11);
  assert.equal(new Set(diaryPreviewGroups.map((g) => g.key)).size, 11);
  const found = editions.map((e) => diaryPreviewGroup(e));
  assert.ok(found.every(Boolean));
  assert.equal(new Set(found.map((g) => g!.key)).size, 11, 'no two editions share a group');
  for (const [i, e] of editions.entries()) {
    const g = found[i]!;
    assert.equal(g.months, e.durationMonths);
    assert.equal(g.dated, e.dated);
    if (e.dated) assert.deepEqual([g.yearFrom, g.yearTo], [e.yearFrom, e.yearTo]);
  }
  // A different record period, missing months, another year, an odd duration or unknown format gets no previews.
  assert.equal(diaryPreviewGroup({ ...dated(1), yearFrom: 2028, yearTo: 2028 }), null);
  assert.equal(diaryPreviewGroup({ ...dated(3), yearTo: 2030 }), null);
  assert.equal(diaryPreviewGroup({ ...dated(2), monthFrom: null, monthTo: null }), null);
  assert.equal(diaryPreviewGroup({ ...dated(2), monthFrom: 3, monthTo: 2 }), null);
  assert.equal(diaryPreviewGroup(undated(30)), null);
  assert.equal(diaryPreviewGroup({ ...undated(12), dated: null }), null);
  assert.equal(diaryPreviewGroup({ ...dated(1), durationMonths: 6 }), null, 'there is no dated 6-month edition');
});

test('DPREV-02: page selection — 4–6 real interior pages per edition, never the cover, in page order, within the book', () => {
  for (const g of diaryPreviewGroups) {
    assert.ok(g.pages.length >= 4 && g.pages.length <= 6, g.key);
    assert.ok(g.pages.every((p) => p.page > 1 && p.page < g.total), `${g.key}: no cover, no last (licence) page`);
    assert.deepEqual(g.pages.map((p) => p.page), [...g.pages.map((p) => p.page)].sort((a, b) => a - b));
    assert.equal(g.pages.filter((p) => p.everyColour).length, 1, `${g.key}: one daily page in every colour`);
    assert.ok(g.pages.every((p) => p.expect.length > 0 && p.caption.length > 20 && p.alt.length > 10));
    // Leap-day page exactly for the dated multi-year editions (2028 is inside their period).
    assert.equal(g.pages.some((p) => p.title.includes('2월 29일')), g.dated && g.months > 12, g.key);
    // Daily-page count stated in the contents matches the inspected structure: cover, guide, contents, closing and
    // licence pages plus one index page per month.
    const months = g.months === 6 ? 6 : 12;
    const daily = g.total - 4 - months - 1;
    assert.ok(contentLine(g.contents[0]).includes(`${daily}장`), `${g.key}: ${daily} daily pages`);
  }
});

test('DPREV-03: dates and durations in captions match the edition — undated never names a year, dated only its own years', () => {
  for (const g of diaryPreviewGroups) {
    const text = [...g.contents.map(contentLine), ...g.pages.flatMap((p) => [p.title, p.caption, p.alt])].join('\n');
    const years = [...text.matchAll(/20\d\d/g)].map((m) => Number(m[0]));
    if (!g.dated) assert.deepEqual(years, [], `${g.key} names no year`);
    else assert.ok(years.every((y) => y >= g.yearFrom! && y <= g.yearTo!), `${g.key}: ${years.filter((y) => y < g.yearFrom! || y > g.yearTo!)}`);
    assert.ok(!/저장소|supabase|storage|\.pdf/i.test(text), `${g.key}: no storage path or file name in customer text`);
  }
});

test('DPREV-04: sample colour is the edition’s default card colour; colour labels say which colour each page shows', () => {
  for (const g of diaryPreviewGroups) {
    assert.equal(g.sample, preferredColour({ months: g.months, dated: g.dated, yearFrom: g.yearFrom }), g.key);
    const own = diaryPreviewSet(g, g.sample);
    assert.ok(own.allExact && own.items.every((i) => i.exactColour && i.colourNote.startsWith('고른 색상')), `${g.key}: default colour is exact throughout`);
    for (const colour of diaryPreviewColours.filter((c) => c !== g.sample)) {
      const set = diaryPreviewSet(g, colour);
      assert.equal(set.allExact, false);
      const exact = set.items.filter((i) => i.exactColour);
      assert.equal(exact.length, 1);
      assert.equal(exact[0].src, previewSrc(g, colour, g.pages.find((p) => p.everyColour)!.page));
      assert.ok(exact[0].colourNote.includes(set.selectedLabel!));
      for (const item of set.items.filter((i) => !i.exactColour)) {
        assert.ok(item.src.includes(`-${g.sample.replace('_', '-')}-p`), 'shared pages come from the sample colour file');
        assert.equal(item.colourNote, `${set.sampleLabel} 색상 견본`);
        assert.ok(item.alt.includes(`(${set.sampleLabel} 색상)`));
      }
    }
    // Unknown colour code: nothing claims to be the selected colour.
    const unknown = diaryPreviewSet(g, 'lavender');
    assert.equal(unknown.selectedLabel, null);
    assert.ok(unknown.items.every((i) => !i.exactColour && i.colourNote.endsWith('색상 견본')));
  }
});

test('DPREV-05: every manifest image is committed once, 1200×1600 JPEG, and no page is shared between editions', () => {
  const dir = join(root, 'public/previews/diary');
  const assets = diaryPreviewAssets();
  const files = readdirSync(dir).sort();
  assert.deepEqual(files, assets.map((a) => a.src.slice('/previews/diary/'.length)).sort());
  assert.equal(new Set(assets.map((a) => a.src)).size, assets.length);
  assert.equal(assets.length, 103);
  for (const g of diaryPreviewGroups) assert.ok(assets.filter((a) => a.group === g).every((a) => a.src.includes(`diary-${g.key}-`)));
  for (const file of files) {
    const bytes = readFileSync(join(dir, file));
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff', `${file} is a JPEG`);
    const sof = bytes.indexOf(Buffer.from([0xff, 0xc0]));
    assert.ok(sof > 0, file);
    assert.deepEqual([bytes.readUInt16BE(sof + 7), bytes.readUInt16BE(sof + 5)], [1200, 1600], file);
    assert.ok(bytes.length < 250_000, `${file} is a page image`);
    assert.ok(!bytes.includes(Buffer.from('%PDF')), `${file} carries no PDF`);
  }
});

test('DPREV-06: every source the manifest renders has a recorded SHA-256 (55 files, 5 colours × 11 editions)', () => {
  assert.equal(Object.keys(diarySourceSha256).length, 55);
  for (const g of diaryPreviewGroups) for (const c of diaryPreviewColours) {
    assert.match(diarySourceSha256[sourceStem(g, c)] ?? '', /^[0-9a-f]{64}$/, sourceStem(g, c));
  }
});

test('DPREV-CONTENTS: “안에 담긴 구성” items have stable ids in reading order; none is full-width (DEC-080)', () => {
  for (const g of diaryPreviewGroups) {
    const ids = g.contents.map((c) => c.id);
    assert.equal(new Set(ids).size, ids.length, `${g.key}: unique ids`);
    // Desktop rows: 기록 페이지 | 하루·해마다, 시작할 때 | 마지막에, 페이지 이동 | 2월 29일 (dated multi-year only).
    const leap = g.dated && g.months > 12;
    assert.deepEqual(ids, leap ? ['pages', 'daily', 'start', 'end', 'navigation', 'leap'] : ['pages', 'daily', 'start', 'end', 'navigation'], g.key);
    for (const c of g.contents) {
      assert.ok(c.label && c.text && !c.text.startsWith(' '), `${g.key} ${c.id}: label and text`);
      assert.ok(!('wide' in c), `${g.key} ${c.id}: no full-width flag`);
    }
  }
});
