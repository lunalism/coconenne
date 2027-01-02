// The new Studio: the menu, the one list, the registration draft, folders and the calculator, without a browser or a database.
import assert from 'node:assert/strict';
import { restText, type StudioItem } from '../lib/admin/content.ts';
import { test } from 'node:test';
import { allOpen } from '../lib/commerce/controls.ts';
import { howMany, filterQuery, keptLink, noFilter, onSale, pausedRow, pick, readFilter, type CatalogRow } from '../lib/admin/catalog.ts';
import { safeStudioPath } from '../lib/admin/paths.ts';
import { menuPlace, studioMenu } from '../lib/admin/studio-menu.ts';
import { firstLayout, moveWidget, readLayout, turnWidget } from '../lib/admin/widgets.ts';
import { filled } from '../lib/admin/content.ts';
import { blankContent, compare, parseContent, reviewed, sparse, type Content } from '../lib/content/content.ts';
import { fieldsOf } from '../lib/content/fields.ts';
import { introduction, readInfo, seriesFor, sortFolder } from '../lib/goods/folder.ts';
import { inWon, leftOf, priceFor, units } from '../lib/goods/money.ts';
import { addPage, changed, contentsOf, copyOf, fieldOf, gaps, heldEntry, isChanged, joinSeries, movePage, newEntry, otherFile, paste, settle, shape, verdictOf, wanted, write, wrongs, type Entry, type Held } from '../lib/goods/register.ts';

const A = '00000000-0000-4000-8000-00000000000a', B = '00000000-0000-4000-8000-00000000000b';
const set = (entry: Entry, field: string, text: string | boolean, code: 'ko' | 'en' | 'ja' = 'ko') => write(entry, fieldOf(field), text, code, '2027-01-01');

test('REG-01: fees: $10 less 10% and $0.70 leaves $8.30, which is 11,620 won at 1,400', () => {
  const left = leftOf(units('10', 2), { rate: units('10', 2), fixed: units('0.70', 2) });
  assert.deepEqual(left, { ok: true, left: 830 });
  assert.equal(inWon(830, units('1400', 2), 100), 11_620);
  assert.equal(inWon(600, units('9.5', 2), 1), 5_700);
});
test('REG-02: a blank is never nought, and a rate of 100% stops the sum', () => {
  for (const blank of ['', ' ', 'x', '-1', '1.234']) assert.equal(units(blank, 2), null, blank);
  assert.deepEqual(leftOf(1000, { rate: null, fixed: 0 }), { ok: false, why: 'missing' });
  assert.deepEqual(leftOf(1000, { rate: 10_000, fixed: 0 }), { ok: false, why: 'rate' });
  assert.deepEqual(leftOf(50, { rate: 1000, fixed: 70 }), { ok: false, why: 'loss' });
  assert.deepEqual(leftOf(0, { rate: 1000, fixed: 70 }), { ok: true, left: 0 });
  assert.equal(inWon(830, null, 100), null);
});
test('REG-03: the price for a goal leaves at least the goal, and one step less does not', () => {
  for (const goal of [1, 99, 830, 12_345]) for (const rate of [0, 333, 1000, 9_999]) { const fee = { rate, fixed: 70 }, found = priceFor(goal, fee); assert.ok(found.ok); const left = leftOf(found.price, fee), less = leftOf(found.price - 1, fee); assert.ok(left.ok && left.left >= goal); assert.ok(!less.ok || less.left < goal, `${goal} ${rate}`); }
});
test('REG-04: a folder gives its PDFs with their own information; sources and archives are left alone', () => {
  const file = (path: string) => ({ file: path, path });
  const { infos, problems } = readInfo('{"schemaVersion":1,"file":"Product.pdf","series":"sample-workbook","volume":2,"title":"시험 교재 2권","learningLanguage":"ko","explanationLanguage":"ja","previewPages":[2,3]}', 'a/product.json');
  assert.deepEqual(problems, []);
  const found = sortFolder([file('a/Product.pdf'), file('a/product.json'), file('a/Description_KO.txt'), file('a/Cover.png'), file('a/Preview/1.png'), file('a/Source/Old.pdf'), file('a/all.zip'), file('b/One.pdf')], new Map([['a/product.json', infos]]));
  assert.deepEqual(found.books.map((book) => book.path), ['a/Product.pdf', 'b/One.pdf']);
  assert.deepEqual(found.books[0].info?.pages, [2, 3]); assert.equal(found.books[0].texts.ko, 'a/Description_KO.txt'); assert.equal(found.books[0].cover?.path, 'a/Cover.png');
  assert.equal(found.books[1].info, null);
  assert.deepEqual(found.skipped.map((one) => one.path).sort(), ['a/Preview/1.png', 'a/Source/Old.pdf', 'a/all.zip']);
});
test('REG-05: two that fit are not guessed between', () => {
  const file = (path: string) => ({ file: path, path }), { infos } = readInfo('{"volume":1}', 'a/product.json');
  const found = sortFolder([file('a/1.pdf'), file('a/2.pdf'), file('a/Cover.png')], new Map([['a/product.json', infos]]));
  assert.ok(found.books.every((book) => book.info === null && book.cover === null)); assert.equal(found.problems.length, 1);
  const series = [{ key: 'korean-talk', explanation: 'ja' }, { key: 'korean-talk-en', explanation: 'en' }];
  assert.equal(seriesFor('korean_talk_01.pdf', null, series).key, 'korean-talk'); assert.equal(seriesFor('korean_talk_en_01.pdf', null, series).key, null);
});
test('REG-06: wrong information is left out by name, and never publishes or prices', () => {
  const { infos, problems } = readInfo('{"schemaVersion":1,"volume":"two","explanationLanguage":"xx","previewPages":[0],"title":"A","price":1,"published":true}', 'p.json');
  assert.equal(problems.length, 3); assert.equal(infos[0].title, 'A'); assert.equal(infos[0].volume, null); assert.deepEqual(infos[0].pages, []); assert.ok(!('price' in infos[0]) && !('published' in infos[0]));
  assert.equal(readInfo('{', 'p.json').problems.length, 1);
  assert.deepEqual(introduction('\ufeff하나\r\n\r\n둘'), { text: '하나\n\n둘', cut: false }); assert.equal(introduction(`첫 문단\n\n${'가'.repeat(700)}`).text, '첫 문단');
});
test('REG-07: another PDF drops pages and approvals; the same PDF keeps them', () => {
  let entry = otherFile(newEntry('r', { key: 'sample-01' }), { name: 'a.pdf', sha: 'a'.repeat(64), pages: 5, paper: 'A4' }, [2, 3]).entry;
  entry = { ...entry, pages: entry.pages.map((row) => ({ ...row, media: A })) };
  for (const field of ['pdf.original_ok', 'pdf.sale_ok', 'pdf.licence_ok']) entry = set(entry, field, true);
  assert.equal(entry.pdf.content.checked?.sale_seen, '2027-01-01');
  const same = otherFile(entry, { name: 'renamed.pdf', sha: 'a'.repeat(64), pages: 5, paper: 'A4' }, [4]); assert.ok(same.same); assert.equal(same.entry.pdf.content.shared.original_ok, true); assert.deepEqual(same.entry.pages.map((row) => row.page), [2, 3]);
  const other = otherFile(entry, { name: 'b.pdf', sha: 'b'.repeat(64), pages: 3, paper: 'A5' }, [2, 9]); assert.ok(!other.same); assert.deepEqual(other.entry.pages.map((row) => [row.page, row.media]), [[2, null]]);
  for (const name of ['original_ok', 'sale_ok']) assert.equal(other.entry.pdf.content.shared[name], null, name);
  assert.equal(other.entry.pdf.content.checked?.sale_seen, null);
});
test('REG-08: a new address or price takes its check away; nought is a price, a blank is none', () => {
  let entry = set(set(newEntry('r', { key: 'sample-01' }), 'pdf.price_minor', '3.99'), 'pdf.sale_ok', true);
  entry = set(entry, 'pdf.price_minor', '3.99'); assert.equal(entry.pdf.content.shared.sale_ok, true, 'the same price again');
  entry = set(entry, 'pdf.price_minor', '4.99'); assert.equal(entry.pdf.content.shared.sale_ok, null);
  assert.equal(set(entry, 'pdf.price_minor', '0').pdf.content.shared.price_minor, 0); assert.equal(set(entry, 'pdf.price_minor', '').pdf.content.shared.price_minor, null);
  assert.ok(wrongs(set(entry, 'pdf.price_minor', '4.999')).some((one) => one.id === 'pdf.price_minor'));
  assert.ok(wrongs(set(entry, 'pdf.booth_url', 'https://example.com/items/1')).some((one) => one.id === 'pdf.booth_url')); assert.ok(!wrongs(set(entry, 'pdf.booth_url', 'https://shop.booth.pm/items/123')).some((one) => one.id === 'pdf.booth_url'));
  assert.ok(wrongs(set(entry, 'pdf.sale_url', 'https://example.com/l/x')).some((one) => one.id === 'pdf.sale_url'));
});
test('REG-09: a copy keeps words and place, never the address, file, sale or checks', () => {
  let from = set(set(set(newEntry('r', { key: 'sample-01' }), 'item.title', '원래 이름'), 'pdf.sale_url', 'https://a.gumroad.com/l/x'), 'pdf.sale_ok', true); from = { ...from, pages: [{ page: 2, media: A, text: { ko: '|', en: '|', ja: '|' } }], pdf: { ...from.pdf, stored: true, draft: { id: A, revision: 3 } } };
  const copy = copyOf('s', from); assert.equal(copy.key, ''); assert.equal(copy.item!.content.ko.title, '원래 이름'); assert.ok(!copy.pdf.stored && !copy.pdf.draft && !copy.pages.length);
  for (const name of ['sale_url', 'sale_ok', 'original_ok', 'licence_ok', 'source_sha256']) assert.ok(!copy.pdf.content.shared[name], name);
  assert.ok(!copy.pdf.content.checked?.sale_seen);
  assert.equal(from.item!.content.ko.title, '원래 이름');
});
test('REG-10: what an attempt left behind is read from the database, not guessed', () => {
  const sent = { item: 'i', pdf: 'p' }, before = { item: '', pdf: '' };
  assert.equal(verdictOf(sent, { item: 'i', pdf: 'p' }, before), 'saved'); assert.equal(verdictOf(sent, { item: 'i', pdf: null }, before), 'partial'); assert.equal(verdictOf(sent, { item: null, pdf: null }, before), 'none'); assert.equal(verdictOf(sent, null, before), 'unknown');
  assert.equal(verdictOf({ item: null, pdf: 'p2' }, { item: 'x', pdf: 'theirs' }, { item: 'x', pdf: 'p' }), 'conflict'); assert.equal(verdictOf({ item: null, pdf: 'p2' }, { item: 'x', pdf: 'p' }, { item: 'x', pdf: 'p' }), 'none');
});
test('REG-11: after storing nothing counts as changed, and words typed meanwhile do', () => {
  let entry = set(otherFile(newEntry('r', { key: 'sample-01' }), { name: 'a.pdf', sha: 'a'.repeat(64), pages: 5, paper: 'A4' }, [2]).entry, 'item.title', '이름'); assert.deepEqual(wanted(entry), [1, 2]);
  const sent = contentsOf(entry, (page) => (page === 1 ? A : B)), held = (kind: 'item' | 'pdf', content: Content): Held => ({ kind, key: 'sample-01', content: JSON.parse(JSON.stringify(content)), draft: { id: A, revision: 1 }, planned: false, live: false, shown: 'shown' });
  const pictures = new Map([[1, A], [2, B]]), both = { item: held('item', sent.item!), pdf: held('pdf', sent.pdf) };
  assert.equal(isChanged(settle(entry, both, pictures)), false); assert.deepEqual(wanted(settle(entry, both, pictures)), []);
  entry = set(entry, 'item.title', '고친 이름'); const after = settle(entry, both, pictures); assert.deepEqual(changed(after), { item: true, pdf: false }); assert.equal(after.item!.content.ko.title, '고친 이름');
  const again = heldEntry('x', both.item, both.pdf, 'sample-01', 'ko'); assert.equal(isChanged(again), false); assert.equal(shape('pdf', contentsOf(again, () => null).pdf), again.pdf.saved);
});
test('REG-12: a stored address and language stay; pages move and go; a series fills only what was not written', () => {
  const stored = { ...newEntry('r', { key: 'sample-01' }), pdf: { ...newEntry('r').pdf, stored: true } }; assert.equal(set(stored, 'row.key', 'other').key, 'sample-01'); assert.equal(set(stored, 'row.language', 'ja').language, 'ko');
  let entry = addPage(addPage(newEntry('r'), 2), 3); entry = movePage(entry, 1, -1); assert.deepEqual(entry.pages.map((row) => row.page), [3, 2]); assert.deepEqual(addPage(entry, 3).pages.map((row) => row.page), [2]); assert.equal(movePage(entry, 0, -1), entry);
  const series = { key: 'talk', name: '회화', titles: { ko: '회화', ja: '会話' }, explanation: 'ja' as const }; const joined = joinSeries(newEntry('r'), series, 3); assert.equal(joined.key, 'talk-03'); assert.equal(joined.language, 'ja'); assert.equal(joined.item!.content.ko.title, '회화 3권');
  assert.equal(joinSeries(set(newEntry('r'), 'item.title', '내 이름'), series, 3).item!.content.ko.title, '내 이름');
  assert.ok(gaps(joined, () => null).length > 0);
});
test('REG-13: cells of a sheet: known choices only', () => {
  const options = { series: [], categories: [] }, entry = newEntry('r');
  assert.equal(paste(entry, fieldOf('row.language'), '일본어', 'ko', options).language, 'ja'); assert.equal(paste(entry, fieldOf('row.language'), '화성어', 'ko', options), entry); assert.equal(paste(entry, fieldOf('pdf.price_minor'), '$4.50', 'ko', options).pdf.content.shared.price_minor, 450);
});
const row = (more: Partial<CatalogRow>): CatalogRow => ({ id: 'goods/a', key: 'a', name: '가', also: '', series: '', type: 'book', language: 'ko', state: 'live', status: '공개', draft: false, sale: 'on_sale', link: true, store: 'Gumroad', price: '$1', cover: null, updated: '2027-01-01', edit: '/studio', missing: '', ...more });
test('REG-14: the list and its figures follow one rule; an address takes only known filters', () => {
  const rows = [row({}), row({ id: 'product/b', key: 'b', name: '나', also: 'Korean 会話', type: 'diary', sale: 'none' }), row({ id: 'goods/c', key: 'c', state: 'draft', draft: true })];
  assert.equal(onSale(rows).length, howMany(rows, { state: 'live', sale: 'on_sale' })); assert.deepEqual(pick(rows, { ...noFilter, q: 'KOREAN 会話' }).map((one) => one.key), ['b']); assert.equal(howMany(rows, { state: 'waiting' }), 0, 'a first draft is no change beside something public'); assert.equal(howMany([...rows, row({ id: 'goods/d', draft: true })], { state: 'waiting' }), 1);
  assert.deepEqual(readFilter({ type: 'evil', state: 'draft', sort: 'x', lang: 'KO', view: 'cards' }), { ...noFilter, state: 'draft', view: 'cards' }); const filter = { ...noFilter, q: '가 나', sale: 'check' }; assert.deepEqual(readFilter(new URLSearchParams(filterQuery(filter))), filter);
});
test('REG-15: every page of the menu is named once, and its editors know their place', () => {
  const menu = studioMenu(true), all = menu.flatMap((entry) => entry.pages.map((page) => page.href)); assert.equal(new Set(all).size, all.length);
  assert.equal(menuPlace(menu, '/studio/goods/item/x')?.page.href, '/studio/goods'); assert.equal(menuPlace(menu, '/studio')?.entry.name, '대시보드'); assert.equal(menuPlace(menu, '/studio/unknown'), null);
  assert.ok(!studioMenu(false).some((entry) => entry.earlier)); assert.equal(menu.filter((entry) => !entry.earlier).length, 13);
  for (const path of ['/studio/catalog', '/studio/register', '/studio/pricing', '/studio/register?edit=sample-01--ja']) assert.equal(safeStudioPath(path), path); assert.equal(safeStudioPath('/studio/register?edit=//evil'), '/studio');
});
test('REG-16: a stored dashboard keeps its order, and a part added later is not lost', () => {
  const layout = readLayout({ order: ['recent', 'evil', 'recent'], hidden: ['stats', 'evil'] }); assert.equal(layout.order[0], 'recent'); assert.equal(layout.order.length, firstLayout.order.length); assert.deepEqual(layout.hidden, ['stats']);
  assert.equal(moveWidget(firstLayout, 'stats', -1), firstLayout); assert.equal(moveWidget(firstLayout, 'stats', 1).order[1], 'stats'); assert.deepEqual(turnWidget(turnWidget(firstLayout, 'tasks'), 'tasks'), firstLayout);
});
test('REG-17: records for the operator alone are stored only where no visitor can read, and every screen keeps them', () => {
  const fields = fieldsOf('pdf'), names = ['booth_url', 'booth_price', 'sale_seen'], values = { booth_url: 'https://a.booth.pm/items/123', booth_price: 600, sale_seen: '2027-01-01' };
  assert.deepEqual(fields.filter((field) => field.inner).map((field) => field.key).sort(), [...names].sort());
  const entry = set(set(set(newEntry('r', { key: 'sample-01' }), 'pdf.booth_url', values.booth_url), 'pdf.booth_price', '600'), 'pdf.sale_ok', true), sent = contentsOf(entry, () => null).pdf;
  // As the server does it: reduced to known fields, then to what differs.
  const stored = sparse(fields, blankContent, parseContent(fields, { ...sent, checked: { ...sent.checked, en: 'abc', evil: 1 } })!); assert.deepEqual(stored.checked, { en: 'abc', ...values });
  const { checked: _, ...visible } = stored; for (const name of names) assert.ok(!JSON.stringify(visible).includes(name), name);
  assert.ok(!('booth_url' in parseContent(fields, { shared: values })!.shared), 'not taken in the public part either');
  // The other editor: everything filled in, one field changed, a translation marked as read, stored again.
  const full = filled(fields, blankContent, stored), next = sparse(fields, blankContent, parseContent(fields, reviewed(fields, blankContent, { ...full, shared: { ...full.shared, memo: 'x' } }, 'en'))!);
  for (const name of names) assert.equal(next.checked?.[name], values[name as keyof typeof values], name); assert.deepEqual(compare(fields, full, next).map(({ field }) => field.key), ['memo']);
  // The registration screen sees a change of such a record alone.
  const held: Held = { kind: 'pdf', key: 'sample-01--ko', content: stored, draft: null, planned: false, live: true, shown: 'shown' }, again = heldEntry('x', null, held, 'sample-01', 'ko');
  assert.equal(changed(again).pdf, false); assert.equal(changed(set(again, 'pdf.booth_price', '700')).pdf, true); assert.equal(changed(set(again, 'pdf.booth_price', '')).pdf, true);
});

test('the sale and the address to buy at are two things: an ended sale is told as ended with and without an address', () => {
  const rows = [row({}), row({ id: 'goods/e', key: 'e', sale: 'ended', link: false }), row({ id: 'goods/f', key: 'f', sale: 'ended' }), row({ id: 'goods/g', key: 'g', sale: 'none', link: false }), row({ id: 'product/h', key: 'h', sale: 'stopped', link: null })];
  const keys = (sale: string) => pick(rows, { ...noFilter, sale }).map((one) => one.key).sort();
  assert.deepEqual([keys('ended'), keys('nolink'), keys('none'), keys('stopped'), keys('on_sale')], [['e', 'f'], ['e', 'g'], ['g'], ['h'], ['a']]); assert.equal(readFilter({ sale: 'nolink' }).sale, 'nolink');
});

test('beside the state: never “as published” for what is hidden or was never published', () => {
  const item = (more: object) => ({ kind: 'item', key: 'a', builtin: false, shown: 'shown', current: { id: 'v' }, open: null, ...more }) as unknown as StudioItem;
  assert.equal(restText(item({})), '공개된 내용과 같습니다.'); assert.equal(restText(null), '공개된 내용과 같습니다.');
  assert.equal(restText(item({}), '상품이 비공개라 방문자에게 보이지 않습니다.'), '공개된 내용과 같습니다. 상품이 비공개라 방문자에게 보이지 않습니다.');
  for (const shown of ['hidden', 'archived']) { assert.match(restText(item({ shown })), /^방문자에게 보이지 않습니다\. 다시 보이면/); assert.match(restText(item({ shown, current: null })), /아직 공개한 내용이 없습니다/); assert.match(restText(item({ shown, builtin: true, current: null })), /다시 보이면/); }
  assert.equal(restText(item({ current: null })), '아직 공개한 내용이 없습니다.');
});

test('CATALOG-U a stop of the whole sale counts for what was registered here as well, and a link that waits for its check is no missing link', () => {
  const live = { state: 'live', sale: 'on_sale' } as const, shut = { ...allOpen, all: false };
  assert.deepEqual([pausedRow(live, {}, '', allOpen), pausedRow(live, {}, '', shut), pausedRow(live, { free: true }, '', shut), pausedRow(live, { free: true }, '', { ...allOpen, outside_free: false })], [false, true, false, true]);
  assert.deepEqual([pausedRow(live, {}, 'en', { ...allOpen, en: false }), pausedRow(live, {}, '', { ...allOpen, en: false }), pausedRow({ state: 'live', sale: 'ended' }, {}, '', shut), pausedRow({ state: 'hidden', sale: 'on_sale' }, {}, '', shut)], [true, false, false, false]);
  const offer = (more = {}) => ({ slug: 'a', visible: true, state: 'on_sale', link_state: 'unchecked', ...more });
  assert.deepEqual([keptLink([offer()], 'a'), keptLink([offer({ visible: false })], 'a'), keptLink([offer()], 'b')], [{ link: true, waits: true }, { link: true, waits: false }, null]);
});
