// Diary series (DEC-069, DEC-073): edition grouping, colour options, availability, price ranges and Studio review/preview. Synthetic data only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalogCards, choiceOf, defaultMember, diaryOptions, groupCatalog, preferredColour, priceRange, seriesMembers, type EditionView } from '../lib/commerce/diary-series.ts';
import { matchesDiary, parseDiaryFilter, saleItems, type SaleRow } from '../lib/commerce/readiness.ts';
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

const names = (cards: { title: string }[]) => cards.map((card) => card.title);
const won = (v: number) => `${v.toLocaleString('en-US')}원`;
const colourSlugs = (view: EditionView) => view.colours.filter((o) => o.slug).map((o) => o.slug);

test('SERIES-UNIT-01: 55 published SKUs form 11 editions (duration + format + record period); colours stay inside; unrelated diaries stay separate', () => {
  const all = items([
    ...editions.map((e) => row(e)),
    // Same details as a member but no series (an unrelated future diary): never grouped.
    { ...row(editions[0]), slug: 'diary-000900', series: null },
    // An unknown series code: shown as its own product.
    { ...row(editions[1]), slug: 'diary-000901', series: 'other-series' },
    // A member with incomplete details: its own card, never merged.
    { ...row(editions[2]), slug: 'diary-000902', colour: null, series: 'coconenne-diary' },
    // A workbook.
    { slug: 'handwriting-000001', title: 'TEST ONLY workbook', price_krw: 1000, orderable: true, reason: null, category: 'handwriting' },
  ]);
  const entries = groupCatalog([...all.values()]);
  const groups = entries.filter((e) => e.kind === 'edition');
  assert.equal(groups.length, 11);
  assert.ok(groups.every((g) => g.kind === 'edition' && g.members.length === 5), 'five colours each');
  assert.deepEqual(entries.filter((e) => e.kind === 'item').map((e) => e.kind === 'item' && e.item.slug).sort(),
    ['diary-000900', 'diary-000901', 'diary-000902', 'handwriting-000001']);
  const cards = catalogCards([...all.values()].filter((i) => i.series === 'coconenne-diary' && i.diary.colour), won, () => '');
  assert.deepEqual(names(cards).sort(), [
    '하루를 모으는 다이어리 1년 · 2027 날짜형', '하루를 모으는 다이어리 1년 · 만년형',
    '하루를 모으는 다이어리 2년 · 2027–2028 날짜형', '하루를 모으는 다이어리 2년 · 만년형',
    '하루를 모으는 다이어리 3년 · 2027–2029 날짜형', '하루를 모으는 다이어리 3년 · 만년형',
    '하루를 모으는 다이어리 4년 · 2027–2030 날짜형', '하루를 모으는 다이어리 4년 · 만년형',
    '하루를 모으는 다이어리 5년 · 2027–2031 날짜형', '하루를 모으는 다이어리 5년 · 만년형',
    '하루를 모으는 다이어리 6개월 · 만년형'].sort());
  // Six months: undated only.
  assert.deepEqual(cards.filter((c) => c.title.includes('6개월')).map((c) => c.title), ['하루를 모으는 다이어리 6개월 · 만년형']);
  // Summaries state the format and period plainly; prices come from the listed SKUs.
  const dated = cards.find((c) => c.title === '하루를 모으는 다이어리 1년 · 2027 날짜형')!;
  assert.deepEqual([dated.summary, dated.price, dated.series], ['날짜형 · 2027년 1월–12월 · 색상 5가지', '10,000원', true]);
  assert.equal(cards.find((c) => c.title.endsWith('3년 · 2027–2029 날짜형'))!.summary, '날짜형 · 2027년 1월–2029년 12월 · 색상 5가지');
  assert.equal(cards.find((c) => c.title.endsWith('1년 · 만년형'))!.summary, '만년형 · 날짜를 직접 적어 씁니다 · 색상 5가지');
  assert.ok(cards.every((c) => !/날짜 있음|날짜 없음/.test(`${c.title} ${c.summary}`)));
  assert.equal(seriesMembers(all.values(), 'coconenne-diary').length, 55);
  assert.equal(seriesMembers(all.values(), 'other-series').length, 0, 'unknown series are not presented as options');
  // Two members claiming the same choice are left out of options and never merged into a card.
  const twice = items([row(editions[0]), { ...row(editions[0]), slug: 'diary-000999' }, row(editions[1])]);
  assert.deepEqual(seriesMembers(twice.values(), 'coconenne-diary').map((m) => m.item.slug), [editions[1].slug]);
  assert.deepEqual(groupCatalog([...twice.values()]).map((e) => (e.kind === 'item' ? `item:${e.item.slug}` : `edition:${e.members.map((m) => m.slug)}`)),
    [`item:${editions[0].slug}`, 'item:diary-000999', `edition:${editions[1].slug}`]);
});

test('SERIES-UNIT-02: list filters — 1 year shows two cards; a colour filter opens that colour; duration/format/year filters keep their URLs', () => {
  const all = [...items(editions.map((e) => row(e))).values()];
  const list = (query: Record<string, string>) => catalogCards(all.filter((i) => matchesDiary(i, parseDiaryFilter(query))), won, () => '');
  assert.deepEqual(names(list({ duration: '12' })), ['하루를 모으는 다이어리 1년 · 2027 날짜형', '하루를 모으는 다이어리 1년 · 만년형']);
  assert.deepEqual(names(list({ duration: '6' })), ['하루를 모으는 다이어리 6개월 · 만년형']);
  assert.equal(list({ format: 'undated' }).length, 6);
  assert.equal(list({ format: 'dated' }).length, 5);
  assert.equal(list({ year: '2029' }).length, 3, '3-, 4- and 5-year dated editions cover 2029');
  // Colour filter: still 11 products, each card opens exactly that colour's SKU.
  const sage = list({ colour: 'sage' });
  assert.equal(sage.length, 11);
  for (const card of sage) assert.equal(editions.find((e) => e.slug === card.slug)!.colour, 'sage', card.title);
  assert.ok(sage.every((card) => card.summary.endsWith('· 세이지')));
  const oneYearAqua = list({ duration: '12', format: 'dated', colour: 'aqua_2027' });
  assert.deepEqual(oneYearAqua.map((c) => c.slug), [find(12, true, 'aqua_2027')]);
});

test('SERIES-UNIT-03: product page — colours only within the exact edition; other editions are separate related products; aqua_2027 is a colour', () => {
  const all = items(editions.map((e) => row(e)));
  const members = seriesMembers(all.values(), 'coconenne-diary');
  const view = diaryOptions(members, all.get(find(12, true, 'aqua_2027'))!, won)!;
  assert.equal(view.name, '하루를 모으는 다이어리 1년 · 2027 날짜형');
  assert.equal(view.colour, '아쿠아 2027'); // the selected colour, shown apart from the shared name
  assert.deepEqual(view.colours.map((o) => [o.label, o.current]), [['세이지', false], ['오트밀', false], ['더스티 블루', false], ['로즈 베이지', false], ['아쿠아 2027', true]]);
  assert.deepEqual(colourSlugs(view).sort(), colours.map((c) => find(12, true, c)).sort(), 'every colour link stays in 1년 · 2027 날짜형');
  // Other durations and formats are related products, not options; each opens the same colour where published.
  assert.equal(view.related.length, 10);
  assert.deepEqual(view.related.slice(0, 3).map((r) => [r.name, r.slug, r.price]), [
    ['하루를 모으는 다이어리 6개월 · 만년형', find(6, false, 'aqua_2027'), '5,000원'],
    ['하루를 모으는 다이어리 1년 · 만년형', find(12, false, 'aqua_2027'), '10,000원'],
    ['하루를 모으는 다이어리 2년 · 2027–2028 날짜형', find(24, true, 'aqua_2027'), '15,000원']]);
  // Six months: undated only, its colours never reach a 1-year SKU.
  const half = diaryOptions(members, all.get(find(6, false, 'sage'))!, won)!;
  assert.equal(half.name, '하루를 모으는 다이어리 6개월 · 만년형');
  assert.deepEqual(colourSlugs(half).sort(), colours.map((c) => find(6, false, c)).sort());
  // aqua_2027 never sets a year: the undated aqua editions have none.
  const undatedAqua = all.get(find(24, false, 'aqua_2027'))!;
  assert.deepEqual(choiceOf(undatedAqua), { months: 24, dated: false, yearFrom: null, yearTo: null, monthFrom: null, monthTo: null, colour: 'aqua_2027' });
  assert.equal(diaryOptions(members, undatedAqua)!.name, '하루를 모으는 다이어리 2년 · 만년형');
  // A non-member has no colour choice.
  assert.equal(diaryOptions(members, { ...undatedAqua, slug: 'diary-000555', series: null }), null);
});

test('SERIES-UNIT-04: partial publication shows only published colours; different record periods never merge; prices from orderable SKUs', () => {
  // As in production before the series release: only 1년 · 2027 날짜형 아쿠아 2027 published, at 10,000.
  const only = items([row(editions.find((e) => e.months === 12 && e.dated && e.colour === 'aqua_2027')!, { price_krw: 10000 })]);
  const solo = diaryOptions(seriesMembers(only.values(), 'coconenne-diary'), [...only.values()][0])!;
  assert.deepEqual(solo.colours.filter((o) => o.slug && !o.current), [], 'no link to an unpublished SKU');
  assert.ok(solo.colours.filter((o) => !o.current).every((o) => o.note === '준비 중'));
  assert.deepEqual(solo.related, []);
  const [card] = catalogCards([...only.values()], won, () => '');
  assert.deepEqual([card.title, card.summary, card.price], ['하루를 모으는 다이어리 1년 · 2027 날짜형', '날짜형 · 2027년 1월–12월 · 아쿠아 2027', '10,000원']);
  // Two colours of the dated edition and one undated: two cards; each lists only its own published colours.
  const some = items([row(editions.find((e) => e.months === 12 && e.dated && e.colour === 'sage')!), row(editions.find((e) => e.months === 12 && e.dated && e.colour === 'oatmeal')!),
    row(editions.find((e) => e.months === 12 && !e.dated && e.colour === 'sage')!)]);
  assert.deepEqual(catalogCards([...some.values()], won, () => '').map((c) => [c.title, c.summary]), [
    ['하루를 모으는 다이어리 1년 · 2027 날짜형', '날짜형 · 2027년 1월–12월 · 색상 2가지'], ['하루를 모으는 다이어리 1년 · 만년형', '만년형 · 날짜를 직접 적어 씁니다 · 세이지']]);
  const datedSage = diaryOptions(seriesMembers(some.values(), 'coconenne-diary'), some.get(find(12, true, 'sage'))!)!;
  assert.deepEqual(colourSlugs(datedSage), [find(12, true, 'sage'), find(12, true, 'oatmeal')]);
  // A future 1-year edition dated 2028, and one running March 2027 – February 2028: three separate products.
  const y2028 = { ...editions.find((e) => e.months === 12 && e.dated && e.colour === 'sage')!, slug: 'diary-000777', from: 2028, to: 2028 };
  const march = row({ ...y2028, slug: 'diary-000778', from: 2027, to: 2028 }, { month_from: 3, month_to: 2 });
  const periods = items([row(editions.find((e) => e.months === 12 && e.dated && e.colour === 'sage')!), row(y2028), march]);
  assert.deepEqual(catalogCards([...periods.values()], won, () => '').map((c) => c.title), [
    '하루를 모으는 다이어리 1년 · 2027 날짜형', '하루를 모으는 다이어리 1년 · 2028 날짜형', '하루를 모으는 다이어리 1년 · 2027.03–2028.02 날짜형']);
  const view2027 = diaryOptions(seriesMembers(periods.values(), 'coconenne-diary'), periods.get(find(12, true, 'sage'))!)!;
  assert.deepEqual(colourSlugs(view2027), [find(12, true, 'sage')], 'colours never cross into another record period');
  assert.deepEqual(view2027.related.map((r) => r.name), ['하루를 모으는 다이어리 1년 · 2027.03–2028.02 날짜형', '하루를 모으는 다이어리 1년 · 2028 날짜형']);
  // Price range: orderable products only.
  const mixed = items([row(editions[0], { price_krw: 10000 }), row(editions[5], { price_krw: 15000 }), row(editions[10], { orderable: false, reason: 'no_price', price_krw: null })]);
  assert.deepEqual(priceRange([...mixed.values()]), { min: 10000, max: 15000 });
  assert.equal(priceRange([...mixed.values()].filter((i) => !i.orderable)), null);
  const notOrderable = items([row(editions[0], { orderable: false, reason: 'no_price', price_krw: null })]);
  assert.equal(catalogCards([...notOrderable.values()], won, () => '')[0].price, '판매 준비 중');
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

test('SERIES-UNIT-07: card colours (DEC-074) — varied, fixed per edition, only listed SKUs of the exact edition; aqua preview never crosses editions', () => {
  const all = items(editions.map((e) => row(e)));
  const list = [...all.values()];
  const colourOf = (slug: string) => editions.find((e) => e.slug === slug)!.colour;
  const editionOf = (slug: string) => { const e = editions.find((x) => x.slug === slug)!; return `${e.months}|${e.dated}|${e.from}`; };
  const cards = catalogCards(list, won, () => '');
  assert.equal(cards.length, 11);
  // Varied: all four everyday colours appear, no two neighbours share one, aqua is never the default.
  const defaults = cards.map((card) => colourOf(card.slug));
  assert.deepEqual([...new Set(defaults)].sort(), ['dusty_blue', 'oatmeal', 'rose_beige', 'sage']);
  assert.ok(defaults.every((colour, i) => i === 0 || colour !== defaults[i - 1]), defaults.join());
  // The fixed rule: 6개월 sage, 1년 날짜형 oatmeal, 1년 만년형 dusty_blue, 2년 날짜형 rose_beige, …
  assert.deepEqual(['6|false', '12|true', '12|false', '24|true', '24|false'].map((k) => { const [m, d] = k.split('|'); return preferredColour({ months: +m, dated: d === 'true', yearFrom: d === 'true' ? 2027 : null }); }),
    ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'sage']);
  // Stable: reversed order, a duration filter and a format filter give each edition the same default and preview.
  const byTitle = (cs: typeof cards) => new Map(cs.map((c) => [c.title, [c.slug, c.preview?.slug]]));
  const base = byTitle(cards);
  for (const subset of [[...list].reverse(), list.filter((i) => i.diary.durationMonths === 12), list.filter((i) => i.diary.dated === false)])
    for (const [title, value] of byTitle(catalogCards(subset, won, () => ''))) assert.deepEqual(value, base.get(title), title);
  // Every preview is the aqua SKU of the card's own edition; the card link stays the default; title, price and summary are the edition's.
  for (const card of cards) {
    assert.ok(card.preview, card.title);
    assert.equal(colourOf(card.preview!.slug), 'aqua_2027');
    assert.equal(editionOf(card.preview!.slug), editionOf(card.slug));
    assert.notEqual(card.preview!.slug, card.slug);
    assert.equal(card.colours, 5);
  }
  // Previews off (an active colour filter): none. A colour filter shows and links to exactly that colour.
  assert.ok(catalogCards(list, won, () => '', { previews: false }).every((c) => c.preview === null));
  const aquaOnly = catalogCards(list.filter((i) => i.diary.colour === 'aqua_2027'), won, () => '', { previews: false });
  assert.ok(aquaOnly.every((c) => colourOf(c.slug) === 'aqua_2027' && c.colourLabel === '아쿠아 2027' && c.preview === null));
  // Partial publication: preferred colour missing → the next of the four in turn; aqua missing → no preview; only aqua → aqua, no preview.
  const oneYearDated = editions.filter((e) => e.months === 12 && e.dated);
  const pick = (colours: string[]) => catalogCards([...items(oneYearDated.filter((e) => colours.includes(e.colour)).map((e) => row(e))).values()], won, () => '')[0];
  assert.equal(colourOf(pick(['sage', 'dusty_blue', 'aqua_2027']).slug), 'dusty_blue'); // oatmeal preferred, not listed
  assert.equal(pick(['sage', 'dusty_blue', 'aqua_2027']).preview?.slug, find(12, true, 'aqua_2027'));
  assert.equal(pick(['sage', 'rose_beige']).preview, null);
  assert.equal(colourOf(pick(['aqua_2027']).slug), 'aqua_2027');
  assert.equal(pick(['aqua_2027']).preview, null);
  // An unorderable preferred colour is skipped for one that can be ordered.
  const unpriced = items(oneYearDated.map((e) => row(e, e.colour === 'oatmeal' ? { orderable: false, price_krw: null, reason: 'price' } : {})));
  assert.equal(colourOf(defaultMember(choiceOf([...unpriced.values()][0])!, [...unpriced.values()]).slug), 'dusty_blue');
  // A later record period shifts the colour (and stays its own card).
  assert.equal(preferredColour({ months: 12, dated: true, yearFrom: 2028 }), 'dusty_blue');
  // Related products on a product page use the same colour, else the edition's default (never another edition).
  const partial = items(editions.filter((e) => !(e.months === 24 && e.dated && e.colour === 'aqua_2027')).map((e) => row(e)));
  const view = diaryOptions(seriesMembers(partial.values(), 'coconenne-diary'), partial.get(find(12, true, 'aqua_2027'))!, won)!;
  assert.equal(view.related.find((r) => r.name.includes('2년 · 2027–2028'))!.slug, find(24, true, 'rose_beige'));
});

