// Diary series (DEC-069): grouping, options, availability, price ranges and Studio review/preview. Synthetic data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogCards, choiceOf, diaryOptions, groupCatalog, priceRange, seriesMembers, seriesSummary, type OptionGroup } from '../lib/commerce/diary-series.ts';
import { saleItems, type SaleItem, type SaleRow } from '../lib/commerce/readiness.ts';
import { approvedDiaryPrices, parsePriceTable, pricePreview, reviewSeries, type StudioDiary } from '../lib/admin/series.ts';

const colours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'];
type Edition = { slug: string; months: number; dated: boolean; from: number | null; to: number | null; colour: string };
const editions: Edition[] = [];
let n = 0;
const next = () => `diary-${String(++n).padStart(6, '0')}`;
for (let y = 1; y <= 5; y += 1) for (const colour of colours) editions.push({ slug: next(), months: y * 12, dated: true, from: 2027, to: 2026 + y, colour });
for (let y = 1; y <= 5; y += 1) for (const colour of colours) editions.push({ slug: next(), months: y * 12, dated: false, from: null, to: null, colour });
for (const colour of colours) editions.push({ slug: next(), months: 6, dated: false, from: null, to: null, colour });
const find = (months: number, dated: boolean, colour: string) => editions.find((e) => e.months === months && e.dated === dated && e.colour === colour)!.slug;
const row = (e: Edition, extra: Partial<SaleRow> = {}): SaleRow => ({
  slug: e.slug, title: `TEST ONLY ${e.slug}`, description: 'TEST ONLY', cover_path: `/covers/${e.slug}.jpg`, sort_order: 1000,
  price_krw: approvedDiaryPrices[e.months], orderable: true, reason: null, category: 'diary', category_name: '다이어리',
  duration_months: e.months, dated: e.dated, year_from: e.from, month_from: e.dated ? 1 : null, year_to: e.to, month_to: e.dated ? 12 : null,
  colour: e.colour, issue_year: null, issue_month: null, series: 'coconenne-diary', ...extra,
});
const items = (rows: SaleRow[]) => saleItems(rows);
const current = (groups: OptionGroup[], name: string) => groups.find((g) => g.name === name)!.options.find((o) => o.current)!.label;
const option = (groups: OptionGroup[], name: string, label: string) => groups.find((g) => g.name === name)!.options.find((o) => o.label === label)!;

test('SERIES-UNIT-01: only explicit, complete, known-series members are grouped; unrelated diaries stay separate', () => {
  const all = items([
    ...editions.map((e) => row(e)),
    // Same details as a member but no series (an unrelated future diary): never grouped.
    { ...row(editions[0]), slug: 'diary-000900', series: null },
    // An unknown series code: shown as its own product.
    { ...row(editions[1]), slug: 'diary-000901', series: 'other-series' },
    // A member with incomplete details: never offered as an option.
    { ...row(editions[2]), slug: 'diary-000902', colour: null, series: 'coconenne-diary' },
    // A workbook.
    { slug: 'handwriting-000001', title: 'TEST ONLY workbook', price_krw: 1000, orderable: true, reason: null, category: 'handwriting' },
  ]);
  const entries = groupCatalog([...all.values()]);
  const series = entries.filter((e) => e.kind === 'series');
  assert.equal(series.length, 1);
  assert.equal(series[0].kind === 'series' && series[0].members.length, 55);
  assert.deepEqual(entries.filter((e) => e.kind === 'item').map((e) => e.kind === 'item' && e.item.slug).sort(),
    ['diary-000900', 'diary-000901', 'diary-000902', 'handwriting-000001']);
  assert.equal(seriesMembers(all.values(), 'coconenne-diary').length, 55);
  assert.equal(seriesMembers(all.values(), 'other-series').length, 0, 'unknown series are not presented as options');
  // Two members claiming the same choice are both left out, never guessed between.
  const twice = items([row(editions[0]), { ...row(editions[0]), slug: 'diary-000999' }, row(editions[1])]);
  assert.deepEqual(seriesMembers(twice.values(), 'coconenne-diary').map((m) => m.item.slug), [editions[1].slug]);
});

test('SERIES-UNIT-02: full publication — changing one option keeps the other two; six months are undated only; aqua_2027 is a colour', () => {
  const all = items(editions.map((e) => row(e)));
  const members = seriesMembers(all.values(), 'coconenne-diary');
  const oneYearAqua = all.get(find(12, true, 'aqua_2027'))!;
  const groups = diaryOptions(members, oneYearAqua)!;
  assert.deepEqual(groups.map((g) => g.name), ['기간', '날짜', '색상']);
  assert.deepEqual([current(groups, '기간'), current(groups, '날짜'), current(groups, '색상')], ['1년', '날짜 있음 (2027)', '아쿠아 2027']);
  assert.deepEqual(groups[0].options.map((o) => o.label), ['6개월', '1년', '2년', '3년', '4년', '5년']);
  // Duration keeps dated + colour: 2년 → the 2027–2028 aqua edition; 6개월 has no dated edition, so no link and no substitution.
  assert.equal(option(groups, '기간', '2년').slug, find(24, true, 'aqua_2027'));
  assert.deepEqual([option(groups, '기간', '6개월').slug, option(groups, '기간', '6개월').note], [null, '날짜 없는 판만 있음']);
  // Format keeps duration + colour; colour keeps duration + format.
  assert.equal(option(groups, '날짜', '날짜 없음').slug, find(12, false, 'aqua_2027'));
  assert.equal(option(groups, '색상', '세이지').slug, find(12, true, 'sage'));
  // Dated labels show the established range where it distinguishes editions.
  assert.equal(current(diaryOptions(members, all.get(find(36, true, 'sage'))!)!, '날짜'), '날짜 있음 (2027–2029)');
  // A six-month edition offers no dated format at all.
  const half = diaryOptions(members, all.get(find(6, false, 'aqua_2027'))!)!;
  assert.deepEqual(half[1].options.map((o) => [o.label, o.current]), [['날짜 없음', true]]);
  assert.equal(option(half, '기간', '1년').slug, find(12, false, 'aqua_2027'));
  // aqua_2027 never sets a year: the undated aqua editions have none.
  const undatedAqua = all.get(find(24, false, 'aqua_2027'))!;
  assert.deepEqual(choiceOf(undatedAqua), { months: 24, dated: false, yearFrom: null, yearTo: null, colour: 'aqua_2027' });
  assert.equal(current(diaryOptions(members, undatedAqua)!, '날짜'), '날짜 없음');
});

test('SERIES-UNIT-03: partial publication — only the published SKU is offered; missing combinations say so without details', () => {
  // As in production: only diary-000001 (1-year dated 2027, aqua_2027) is published, at 10,000.
  const published = editions.filter((e) => e.months === 12 && e.dated && e.colour === 'aqua_2027');
  const all = items(published.map((e) => row(e, { price_krw: 10000 })));
  const members = seriesMembers(all.values(), 'coconenne-diary');
  const groups = diaryOptions(members, all.get(published[0].slug)!)!;
  const linked = groups.flatMap((g) => g.options).filter((o) => o.slug && !o.current);
  assert.deepEqual(linked, [], 'no link to an unpublished product');
  assert.deepEqual(groups[0].options.map((o) => [o.label, o.note]),
    [['6개월', '날짜 없는 판만 있음'], ['1년', null], ['2년', '준비 중'], ['3년', '준비 중'], ['4년', '준비 중'], ['5년', '준비 중']]);
  assert.deepEqual(groups[1].options.map((o) => [o.label, o.note]), [['날짜 있음 (2027)', null], ['날짜 없음', '준비 중']]);
  assert.deepEqual(groups[2].options.filter((o) => !o.current).map((o) => o.note), ['준비 중', '준비 중', '준비 중', '준비 중']);
  // Listing: one card, linking to the published SKU, price from orderable products only.
  const [card] = catalogCards([...all.values()], (v) => `${v.toLocaleString('en-US')}원`, () => '');
  assert.deepEqual([card.slug, card.title, card.price, card.series], [published[0].slug, '하루를 모으는 다이어리', '10,000원 (주문할 수 있는 판)', true]);
  // A published member that is not orderable (e.g. no price) is listed but never priced.
  const notOrderable = items([row(published[0], { orderable: false, reason: 'no_price', price_krw: null })]);
  assert.equal(catalogCards([...notOrderable.values()], String, () => '')[0].price, '판매 준비 중');
});

test('SERIES-UNIT-04: no substitution across formats; ambiguous dated ranges ask first; ranges and summaries come from listed products', () => {
  // 1y dated aqua and 2y undated aqua published, 2y dated aqua not: 2년 from the dated edition has no link.
  const all = items([row(editions.find((e) => e.months === 12 && e.dated && e.colour === 'aqua_2027')!), row(editions.find((e) => e.months === 24 && !e.dated && e.colour === 'aqua_2027')!)]);
  const members = seriesMembers(all.values(), 'coconenne-diary');
  const groups = diaryOptions(members, all.get(find(12, true, 'aqua_2027'))!)!;
  assert.deepEqual([option(groups, '기간', '2년').slug, option(groups, '기간', '2년').note], [null, '준비 중']);
  // Two dated ranges for one duration (a future edition starting 2028): from a 2027 1-year edition, 2년 keeps the 2027 start.
  const later = { ...editions.find((e) => e.months === 24 && e.dated && e.colour === 'sage')!, slug: 'diary-000777', from: 2028, to: 2029 };
  const two = items([row(editions.find((e) => e.months === 12 && e.dated && e.colour === 'sage')!), row(editions.find((e) => e.months === 24 && e.dated && e.colour === 'sage')!), row(later)]);
  const options = diaryOptions(seriesMembers(two.values(), 'coconenne-diary'), two.get(find(12, true, 'sage'))!)!;
  assert.equal(option(options, '기간', '2년').slug, find(24, true, 'sage'));
  // From an undated edition both dated 2-year ranges exist only as formats of that duration.
  const twoYear = diaryOptions(seriesMembers(two.values(), 'coconenne-diary'), two.get(later.slug)!)!;
  assert.deepEqual(twoYear[1].options.map((o) => o.label), ['날짜 있음 (2027–2028)', '날짜 있음 (2028–2029)', '날짜 없음']);
  // Price range: orderable products only.
  const mixed = items([row(editions[0], { price_krw: 10000 }), row(editions[5], { price_krw: 15000 }), row(editions[10], { orderable: false, reason: 'no_price', price_krw: null })]);
  assert.deepEqual(priceRange([...mixed.values()]), { min: 10000, max: 15000 });
  assert.equal(priceRange([...mixed.values()].filter((i) => !i.orderable)), null);
  assert.equal(seriesSummary([...items(editions.map((e) => row(e))).values()]), '6개월 · 1년 · 2년 · 3년 · 4년 · 5년 · 날짜 있음 · 없음 · 5가지 색상');
  // A non-member has no options.
  const loose: SaleItem = { ...all.get(find(12, true, 'aqua_2027'))!, slug: 'diary-000555', series: null };
  assert.equal(diaryOptions(members, loose), null);
});

const studio = (e: Edition, extra: Partial<StudioDiary> = {}): StudioDiary => ({
  slug: e.slug, title: `TEST ONLY ${e.slug}`, status: 'draft', price_krw: null, series: null,
  duration_months: e.months, dated: e.dated, year_from: e.from, year_to: e.to, colour: e.colour, ...extra,
});

test('SERIES-UNIT-05: Studio review lists exact candidates; duplicates, other series and incomplete or out-of-lineup details are blocked', () => {
  const lookalike = studio(editions[0], { slug: 'diary-000900' });
  const products = [...editions.map((e) => studio(e)), lookalike,
    studio(editions[1], { slug: 'diary-000901', series: 'other-series' }),
    studio(editions[2], { slug: 'diary-000902', colour: null }),
    { ...studio(editions[50]), slug: 'diary-000903', dated: true, year_from: 2027, year_to: 2027 }, // 6 months dated: not in the lineup
    studio(editions[3], { slug: 'diary-000904', colour: 'mint' })];
  const before = reviewSeries(products, 'coconenne-diary');
  assert.equal(before.members.length, 0);
  assert.equal(before.candidates.length, 54, 'the edition and its lookalike are both blocked, never one picked');
  const reasons = Object.fromEntries(before.blocked.map((b) => [b.product.slug, b.reasons.join(' / ')]));
  assert.match(reasons['diary-000900'], /같은 선택지의 다른 상품: diary-000001/);
  assert.match(reasons['diary-000001'], /같은 선택지의 다른 상품: diary-000900/);
  assert.match(reasons['diary-000901'], /다른 시리즈\(other-series\)/);
  assert.match(reasons['diary-000902'], /색상 없음/);
  assert.match(reasons['diary-000903'], /6개월은 날짜 없는 판만 있음/);
  assert.match(reasons['diary-000904'], /이 시리즈에 없는 색상 ‘mint’/);
  // Once the 55 are members, the lookalike stays blocked against the member.
  const after = reviewSeries(products.map((p) => (editions.some((e) => e.slug === p.slug) ? { ...p, series: 'coconenne-diary' } : p)), 'coconenne-diary');
  assert.equal(after.members.length, 55);
  assert.equal(after.candidates.length, 0);
  assert.match(after.blocked.find((b) => b.product.slug === 'diary-000900')!.reasons.join(), /diary-000001/);
});

test('SERIES-UNIT-06: price preview shows exact targets, current and proposed prices; missing durations and invalid input are reported', () => {
  const members = editions.map((e) => studio(e, { series: 'coconenne-diary', price_krw: e.slug === find(12, true, 'aqua_2027') ? 10000 : null }));
  const preview = pricePreview(members, approvedDiaryPrices);
  assert.equal(preview.rows.length, 55);
  assert.deepEqual([preview.changes, preview.unchanged, preview.missing.length], [54, 1, 0]);
  assert.equal(preview.expected[find(12, true, 'aqua_2027')], 10000);
  assert.equal(preview.expected[find(60, false, 'sage')], null);
  assert.deepEqual(preview.rows.filter((r) => r.slug === find(6, false, 'sage')).map((r) => [r.current, r.proposed, r.change]), [[null, 5000, true]]);
  const { 60: _drop, ...partial } = approvedDiaryPrices;
  assert.equal(pricePreview(members, partial).missing.length, 10);
  assert.deepEqual(parsePriceTable({ 6: '5,000원', 12: '0', 24: '', 36: 'abc' }), { prices: { 6: 5000 }, errors: ['1년: 1원~1,000만 원 정수', '3년: 1원~1,000만 원 정수'] });
  assert.deepEqual(approvedDiaryPrices, { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 });
});
