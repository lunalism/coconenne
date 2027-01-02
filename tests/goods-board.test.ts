// Publishing goods (P0-01): only what was chosen and agreed to, and what the server finds itself must be the same list.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { agreedOf, agreedStill, amountOf, boardOf, goingPublic, lineName, unseenBy, type BoardLine, type GoodsRows } from '../lib/goods/board.ts';
import type { StudioItem, VersionRow } from '../lib/admin/content.ts';
import type { Content, GoodsKind } from '../lib/content/content.ts';

const version = (id: string, state: VersionRow['state'], revision = 1) => ({ id, state, revision, version: state === 'published' ? 1 : null }) as VersionRow;
const row = (kind: GoodsKind, key: string, content: object, { draft = true, live = false, revision = 1, shown = 'shown' } = {}): StudioItem => ({ kind, key, builtin: false, shown, sort: null, on_home: false, on_list: false, revision: 1, updated_at: '', current: live ? version(`${kind}-${key}-live`, 'published') : null, content: live ? content as Content : null,
  open: draft ? version(`${kind}-${key}`, 'draft', revision) : null, open_content: draft ? content as Content : null }) as StudioItem;
const item = (key: string, volume: number, collection = 'talk', more = {}) => row('item', key, { shared: { collection, volume }, ko: { title: `회화 ${volume}권` } }, more);
const pdf = (key: string, more = {}) => row('pdf', key, { shared: { pages: 20, page_media: ['a'], price_minor: 399 }, ko: {} }, more);
const series = (key: string, more = {}, category = 'conversation') => row('collection', key, { shared: { category }, ko: { title: key } }, more);
const lines = (rows: Partial<GoodsRows>, missing = (_: StudioItem) => '') => boardOf({ category: [], collection: [], item: [], pdf: [], ...rows }, missing, [{ key: '5year-undated', name: '5년 만년형' }]).flatMap((group) => group.lines);
const names = (list: readonly BoardLine[]) => list.map(lineName);
// Three older drafts that are ready, beside the one registered now.
const older = [1, 2, 3].map((n) => `talk-0${n}`), shelf = (more: Partial<GoodsRows> = {}) => lines({ collection: [series('talk', { draft: false, live: true })], item: [...older.map((key, n) => item(key, n + 1)), item('talk-04', 4)], pdf: [...older, 'talk-04'].map((key) => pdf(`${key}--ko`)), ...more });

test('BOARD-01: one new volume takes its product with it and no other draft, however many are ready', () => {
  const all = shelf(), going = goingPublic(all, ['pdf/talk-04--ko']);
  assert.deepEqual([names(going.picked), names(going.along)], [['pdf/talk-04--ko'], ['item/talk-04']]);
  assert.equal(goingPublic(all, []).picked.length + goingPublic(all, []).along.length, 0);
  const [line] = going.picked; assert.deepEqual([line.name, line.volume, line.edition, line.price], ['회화 4권 · 한국어 PDF', '4', '한국어 PDF', '$3.99']);
  assert.deepEqual(agreedStill(all, agreedOf(going)), { ok: true, already: false });
});

test('BOARD-02: a series and a category never shown go along; a half-written change to a public one does not', () => {
  const own = { item: [item('talk-04', 4)], pdf: [pdf('talk-04--ko')], category: [row('category', 'new-shelf', { shared: { shelf: 'books' }, ko: { title: '새 분류' } })] };
  assert.deepEqual(names(goingPublic(lines({ ...own, collection: [series('talk', {}, 'new-shelf')] }), ['pdf/talk-04--ko']).along).sort(), ['category/new-shelf', 'collection/talk', 'item/talk-04']);
  const changing = lines({ ...own, collection: [series('talk', { live: true })] });
  assert.deepEqual(names(goingPublic(changing, ['pdf/talk-04--ko']).along), ['item/talk-04'], 'the series is public already; its open change stays a draft');
  assert.deepEqual(names(goingPublic(changing, ['collection/talk']).picked), ['collection/talk'], 'unless it was chosen itself');
});

test('BOARD-03: the server refuses every list that is not what it finds: a smuggled draft, one left out, a newer revision, another name, a new dependency', () => {
  const all = shelf(), agreed = agreedOf(goingPublic(all, ['pdf/talk-04--ko', 'item/talk-04'])), other = all.find((line) => lineName(line) === 'item/talk-01')!;
  const refused = (list: typeof agreed, now = all) => { const answer = agreedStill(now, list); assert.ok(!answer.ok && answer.why === 'changed', JSON.stringify(answer)); return answer.names; };
  assert.deepEqual(refused([...agreed, { name: 'item/talk-01', ...other.open!, picked: false }]), ['item/talk-01'], 'said to go along, but nothing needs it');
  assert.deepEqual(refused(agreedOf(goingPublic(all, ['pdf/talk-04--ko'])).filter((one) => one.picked)), ['item/talk-04'], 'what goes along was not shown');
  assert.deepEqual(refused(agreed.map((one) => (one.picked && one.name.startsWith('pdf') ? { ...one, revision: 2 } : one))), ['pdf/talk-04--ko']);
  assert.deepEqual(refused(agreed.map((one) => ({ ...one, id: other.open!.id }))).length, 2, 'the id of another draft');
  assert.equal(refused([...agreed, agreed[0]]).length, 0, 'the same one twice'); refused([]); refused(agreed.map((one) => ({ ...one, picked: false })));
  refused(agreed, shelf({ pdf: [...older.map((key) => pdf(`${key}--ko`)), pdf('talk-04--ko', { revision: 2 })] }));
  refused(agreed, shelf({ collection: [series('talk')] })); // the series was put back to a draft that was never shown
});

test('BOARD-04: something still missing stops all of it; the same request again is told as done', () => {
  const all = lines({ collection: [series('talk', { draft: false, live: true })], item: [item('talk-04', 4)], pdf: [pdf('talk-04--ko')] }, (one) => (one.kind === 'pdf' ? '이용 조건 확인' : ''));
  assert.deepEqual(agreedStill(all, agreedOf(goingPublic(all, ['pdf/talk-04--ko']))), { ok: false, why: 'incomplete', names: ['pdf/talk-04--ko'] });
  const before = agreedOf(goingPublic(shelf(), ['pdf/talk-04--ko'])), published = shelf().map((line) => (before.some((one) => one.name === lineName(line)) ? { ...line, live: line.open!.id, open: null } : line));
  assert.deepEqual(agreedStill(published, before), { ok: true, already: true });
  const half = published.map((line) => (lineName(line) === 'item/talk-04' ? { ...line, live: null } : line)); assert.equal(agreedStill(half, before).ok, false);
});

test('BOARD-05: thousands of volumes are put in order in a moment: the work grows with the list and not with its square', () => {
  const make = (n: number) => { const keys = Array.from({ length: n }, (_, at) => `talk-${String(at + 1).padStart(5, '0')}`); return { collection: [series('talk')], item: keys.map((key, at) => item(key, at + 1)), pdf: keys.map((key) => pdf(`${key}--ko`)) }; };
  const took = (n: number) => { const rows = make(n), start = performance.now(), all = lines(rows); assert.equal(all.length, 2 * n + 1); assert.deepEqual(names(all).slice(0, 3), ['collection/talk', 'item/talk-00001', 'pdf/talk-00001--ko']); assert.equal(goingPublic(all, all.map(lineName)).picked.length, 2 * n + 1); return performance.now() - start; };
  took(200); assert.ok(took(5000) < 1500);
});

test('BOARD: a product and its files are counted apart; what is public but out of sight says why', () => {
  assert.equal(amountOf(['pdf/a--ko', 'item/a', 'pdf/a--en', 'collection/t']), '상품 1개 · PDF 판본 2개 · 시리즈 정보 1개');
  const live = { draft: false, live: true }, of = (rows: Partial<GoodsRows>, name: string, going: string[] = []) => { const all = lines({ collection: [series('talk', live)], ...rows }), line = all.find((one) => lineName(one) === name)!; return unseenBy(all)(line, new Set(going)); };
  const both = { item: [item('talk-04', 4, 'talk', live)], pdf: [pdf('talk-04--ko', live)] };
  assert.deepEqual([of(both, 'item/talk-04'), of(both, 'pdf/talk-04--ko')], ['', '']);
  const hidden = { ...both, item: [item('talk-04', 4, 'talk', { ...live, shown: 'hidden' })] }; assert.match(of(hidden, 'pdf/talk-04--ko'), /상품이 비공개라/); assert.equal(of(hidden, 'item/talk-04'), '', 'its own state says it');
  assert.match(of({ ...both, pdf: [pdf('talk-04--ko', { ...live, shown: 'hidden' })] }, 'item/talk-04'), /공개된 PDF 판본이 없어/);
  for (const name of ['item/talk-04', 'pdf/talk-04--ko']) assert.match(of({ ...both, collection: [series('talk', { ...live, shown: 'hidden' })] }, name), /시리즈가 비공개라/);
  const drafts = { item: [item('talk-04', 4)], pdf: [pdf('talk-04--ko')] }; assert.match(of(drafts, 'item/talk-04', ['item/talk-04']), /공개된 PDF 판본이 없어/); assert.equal(of(drafts, 'item/talk-04', ['item/talk-04', 'pdf/talk-04--ko']), ''); assert.equal(of(drafts, 'item/talk-04'), '', 'a draft is not public');
  assert.equal(of({ pdf: [pdf('5year-undated--ja', live)] }, 'pdf/5year-undated--ja'), '', 'an edition of a diary of this site');
});
