// Studio → 미디어 (lib/admin/media.ts): the state of a file, filters, and the room files take from what the storage lists.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { StudioMedia } from '../lib/admin/content.ts';
import { alike, kindsInUse, mediaQuery, noMediaFilter, pickMedia, readMediaFilter, roomOf, sizesGuess, stateOfFile, storageOf, withVisible } from '../lib/admin/media.ts';
import { sizeText } from '../lib/admin/size.ts';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const file = (n: number, more: Partial<StudioMedia> = {}): StudioMedia => ({ id: id(n), kind: 'image', name: `그림 ${n}.webp`, mime: 'image/webp', bytes: 1000 * n, width: 1600, height: 1200, paths: { original: `${id(n)}/original.webp`, '800': `${id(n)}/800.webp` }, alt: {}, archived: false, created_at: `2027-01-0${n}T00:00:00Z`, used: [], ...more });
const use = (kind: string, key: string, state: string) => ({ kind, key, state }) as StudioMedia['used'][number];

test('MEDIA-U-01 what the database calls public is public only when a visitor is given both the entry and the file', () => {
  const files = [file(1, { used: [use('item', 'a', 'public'), use('item', 'a', 'draft')] }), file(2, { used: [use('pdf', 'b--ko', 'public')] }), file(3, { used: [use('project', 'c', 'scheduled')] })];
  assert.deepEqual(kindsInUse(files), ['item', 'pdf']);
  const seen = withVisible(files, { entries: new Set(['item/a']), files: new Set([id(1), id(2)]) });
  assert.deepEqual(seen.map(stateOfFile), ['public', 'hidden', 'scheduled']); assert.deepEqual(seen[0].used.map((one) => one.state), ['public', 'draft']);
  assert.equal(stateOfFile(withVisible(files, { entries: new Set(['item/a']), files: new Set() })[0]), 'hidden');
  assert.deepEqual(withVisible(files, null).map(stateOfFile), ['unknown', 'unknown', 'scheduled'], 'not known is not called private');
  assert.deepEqual([stateOfFile(file(4)), stateOfFile(file(4, { archived: true })), stateOfFile(file(4, { used: [use('item', 'x', 'draft')] }))], ['unused', 'archived', 'draft']);
});

test('MEDIA-U-02 search, filters and order; files put away only when asked for', () => {
  const files = [file(1, { name: 'Cover 10.webp' }), file(2, { kind: 'video', name: 'cover 2.mp4' }), file(3, { archived: true, name: 'cover old' }), file(4, { used: [use('item', 'sample-four', 'public')], alt: { ko: '노을' } })], pick = (more: object) => pickMedia(files, { ...noMediaFilter, ...more }).map((one) => one.id.at(-1));
  assert.deepEqual(pick({}), ['4', '2', '1']); assert.deepEqual(pick({ sort: 'old' }), ['1', '2', '4']); assert.deepEqual(pick({ sort: 'small' }), ['1', '2', '4']); assert.deepEqual(pick({ q: 'COVER', sort: 'name' }), ['2', '1']);
  assert.deepEqual(pick({ state: 'archived' }), ['3']); assert.deepEqual(pick({ kind: 'video' }), ['2']); assert.deepEqual(pick({ q: '노을' }), ['4']); assert.deepEqual(pick({ q: 'sample-four' }), ['4']); assert.deepEqual(pick({ state: 'unused', kind: 'image' }), ['1']);
  const filter = { q: '가 나', kind: 'video', state: 'hidden', sort: 'big', open: id(1) }; assert.deepEqual(readMediaFilter(new URLSearchParams(mediaQuery(filter))), filter); assert.deepEqual(readMediaFilter({ state: 'constructor', sort: 'x', kind: 'exe', open: '../' }), noMediaFilter);
});

test('MEDIA-U-03 the room is counted from the list of the storage: each object once, strays and same files told apart', () => {
  const files = [file(1), file(2, { archived: true }), file(3, { kind: 'video', used: [use('project', 'p', 'public')] })], at = '2027-01-01T00:00:00Z', stored = (name: string, size: number | null, tag = '') => ({ name, size, tag, at });
  const room = roomOf(files, [stored(`${id(1)}/original.webp`, 1000, 'aa'), stored(`${id(1)}/800.webp`, 300, 'x'), stored(`${id(2)}/original.webp`, 1000, 'aa'), stored(`${id(3)}/original.mp4`, 5000, 'aa'), stored(`${id(9)}/original.webp`, 70, 'aa'), stored(`${id(9)}/480.webp`, null)], [stored(`media/${id(1)}/original.webp`, 1000), stored('p/book-1.webp', 400)]);
  assert.deepEqual([room.originals, room.sizes, room.videos, room.copies, room.strays, room.shop], [{ n: 2, bytes: 2000 }, { n: 1, bytes: 300 }, { n: 1, bytes: 5000 }, { n: 1, bytes: 1000 }, { n: 2, bytes: 70 }, { n: 1, bytes: 400 }]);
  assert.deepEqual([room.archived, room.unused], [{ n: 1, bytes: 1000 }, { n: 3, bytes: 2300 }]); assert.deepEqual(room.twins, [[id(1), id(2)]], 'the same mark with another length is another file'); assert.equal(room.unknown, 1);
  assert.deepEqual(roomOf(files, [stored(`${id(1)}/original.webp`, 9, 'aa-2'), stored(`${id(2)}/original.webp`, 9, 'aa-2')], []).twins, [], 'the mark of a file sent in pieces says nothing');
  assert.equal(sizesGuess(file(1)), 250);
});

test('MEDIA-U-04 only a file of the same kind, length and measure is worth reading; a name never counts', () => {
  const files = [file(1, { name: 'same.webp' }), file(2, { bytes: 1000, width: 1200 }), file(3, { bytes: 1000, kind: 'video' })];
  assert.deepEqual(alike(files, { kind: 'image', bytes: 1000, width: 1600, height: 1200 }).map((one) => one.id), [id(1)]); assert.deepEqual(alike(files, { kind: 'image', bytes: 1001, width: 1600, height: 1200 }), []);
});

test('MEDIA-U-05 amounts in words: nothing is 0B, and the unit follows the amount', () => {
  assert.deepEqual([0, 1, 1024, 1536 * 1024, 5 * 1024 ** 2, 1024 ** 2 - 1, 1024 ** 3, 20 * 1024 ** 2 * 1000, NaN].map(sizeText), ['0B', '1KB', '1KB', '1.5MB', '5.0MB', '1.0MB', '1.00GB', '19.53GB', '0B']);
});

test('MEDIA-U-06 the whole storage is its four parts, nothing twice and nothing left without a name', () => {
  const at = '2027-01-01T00:00:00Z', stored = (name: string, size: number | null) => ({ name, size, tag: '', at }), files = [file(1, { archived: true }), file(3, { kind: 'video' })];
  const room = roomOf(files, [stored(`${id(1)}/original.webp`, 1000), stored(`${id(3)}/original.mp4`, 5000), stored(`${id(9)}/original.webp`, 70)], [stored(`media/${id(1)}/800.webp`, 30), stored('p/book-1.webp', 400), stored('loose.webp', 9)]);
  assert.deepEqual([room.shop, room.loose], [{ n: 1, bytes: 400 }, { n: 1, bytes: 9 }]);
  const all = storageOf(room, [{ name: 'free-workbooks', sum: { n: 2, bytes: 3000 } }, { name: 'free-workbook-pages', sum: { n: 5, bytes: 1800 } }, { name: 'paid-workbooks', sum: { n: 0, bytes: 0 } }, { name: 'from-tomorrow', sum: { n: 1, bytes: 11 } }], true), sum = (key: string) => all.groups.find((group) => group.key === key)!.sum;
  assert.deepEqual(['base', 'studio', 'other', 'unsorted'].map(sum), [{ n: 1, bytes: 400 }, { n: 4, bytes: 6100 }, { n: 7, bytes: 4800 }, { n: 2, bytes: 20 }]); assert.equal(all.whole, 400 + 6100 + 4800 + 20); assert.equal(all.groups.reduce((total, group) => total + group.sum!.bytes, 0), all.whole);
  assert.ok(room.archived.bytes > 0, 'put away, and counted inside Studio only'); assert.deepEqual(all.groups.find((group) => group.key === 'unsorted')!.lines.map((line) => line.sum!.bytes), [11, 9]);
  const part = storageOf(room, [{ name: 'free-workbooks', sum: null }, { name: 'from-tomorrow', sum: { n: 1, bytes: 11 } }], true); assert.deepEqual([part.whole, part.groups.find((group) => group.key === 'other')!.sum, part.groups.find((group) => group.key === 'base')!.sum?.bytes], [null, null, 400], 'what was not read is not known, never nothing');
  assert.deepEqual(storageOf(room, null, true).groups.map((group) => group.sum === null), [false, false, true, true]); assert.equal(storageOf(room, null, true).whole, null); assert.equal(storageOf(room, [], false).whole, null);
});
