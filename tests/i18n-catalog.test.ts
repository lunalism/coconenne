// i18n Phase 2: locale availability (publication and preview), catalog routing per configuration, edition and
// language mapping, unavailable editions, diary wording, translated catalog copy. Pure modules only (node --test).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freeWorkbook, issues, won } from '../lib/catalog.ts';
import { diarySummary, koDiaryWords } from '../lib/commerce/diary.ts';
import { catalogCards, editionName, editionSummary, formatLabel, type Choice } from '../lib/commerce/diary-series.ts';
import type { SaleItem } from '../lib/commerce/readiness.ts';
import { diaryIntro } from '../lib/diary-intros.ts';
import { diaryPreviewGroups } from '../lib/diary-previews.ts';
import {
  loadLocaleAvailability, resolveAvailability, staticPublicationSource, switcherLocales, type LocaleAvailability, type LocalePublication,
} from '../lib/i18n/availability.ts';
import { bimojiCopy } from '../lib/i18n/catalog/bimoji-copy.ts';
import { diaryCopy } from '../lib/i18n/catalog/diary-copy.ts';
import { diaryFactsIn, diaryWordsFor } from '../lib/i18n/catalog/diary-words.ts';
import { findKoreanIssue, koreanFreeEntry, koreanJaEntries, koreanJaFreeEntry, koreanIssueSlug, koreanSeriesEntries, koreanSeriesText } from '../lib/i18n/catalog/korean-series.ts';
import { koreanSeriesSource } from '../lib/i18n/catalog/korean-series-data.ts';
import { locales, switchLocaleHref, type Locale } from '../lib/i18n/config.ts';
import { canSell, editions, editionServed } from '../lib/i18n/editions.ts';
import { priceIn } from '../lib/i18n/format.ts';
import { routeRequest } from '../lib/i18n/routing.ts';

const root = join(import.meta.dirname, '..');
const pub = (published: Partial<Record<Locale, boolean>>): LocalePublication[] =>
  (['en', 'ja'] as const).map((locale) => ({ locale, published: published[locale] ?? false }));

test('availability: the four public configurations, Korean always first and never disabled', () => {
  const cases: [Partial<Record<Locale, boolean>>, Locale[]][] = [
    [{}, ['ko']],
    [{ en: true }, ['ko', 'en']],
    [{ ja: true }, ['ko', 'ja']],
    [{ en: true, ja: true }, ['ko', 'en', 'ja']],
  ];
  for (const [settings, expected] of cases) {
    const availability = resolveAvailability(pub(settings), { env: {} });
    assert.deepEqual(availability.public, expected);
    assert.deepEqual(availability.served, expected);
    assert.deepEqual(availability.preview, []);
    // The header lists exactly the public languages, and nothing at all with Korean alone.
    assert.deepEqual(switcherLocales(availability), expected.length > 1 ? expected : []);
  }
  // A setting can never switch Korean off.
  assert.deepEqual(resolveAvailability([{ locale: 'ko', published: false }], { env: {} }).public, ['ko']);
});

test('availability: without a database (static source) English and Japanese are off by default', async () => {
  assert.deepEqual((await staticPublicationSource.load()).map((entry) => entry.published), [false, false]);
  const availability = await loadLocaleAvailability(staticPublicationSource, { env: {} });
  assert.deepEqual(availability.public, ['ko']);
  assert.equal(availability.source, 'static');
});

test('availability: unreadable settings mean Korean-only public availability', async () => {
  const failing = { name: 'database' as const, load: async () => { throw new Error('database unavailable'); } };
  const availability = await loadLocaleAvailability(failing, { env: {} });
  assert.deepEqual(availability.public, ['ko']);
  assert.deepEqual(availability.served, ['ko']);
  assert.equal(availability.source, 'fallback');
  // A deployment preview still works for the reviewer, but stays a preview (never public, never cached publicly).
  const preview = await loadLocaleAvailability(failing, { env: { COCONENNE_PREVIEW_LOCALES: 'en' } });
  assert.deepEqual(preview.public, ['ko']);
  assert.deepEqual(preview.preview, ['en']);
});

test('availability: previews are granted only server-side, never on Vercel production, never from a URL', () => {
  const local = resolveAvailability(pub({}), { env: { COCONENNE_PREVIEW_LOCALES: 'en,ja' } });
  assert.deepEqual(local.served, ['ko', 'en', 'ja']);
  assert.deepEqual(local.preview, ['en', 'ja']);
  assert.deepEqual(resolveAvailability(pub({}), { env: { COCONENNE_PREVIEW_LOCALES: 'en,ja', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' } }).served, ['ko']);
  // Phase 4: a Studio operator with verified MFA (decided by the server) may preview every unpublished language.
  const operator = resolveAvailability(pub({ en: true }), { env: { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }, operator: true });
  assert.deepEqual(operator.public, ['ko', 'en']);
  assert.deepEqual(operator.preview, ['ja']);
  // The availability interface takes no request URL or query: there is no way to ask for a preview by parameter.
  const source = readFileSync(join(root, 'lib/i18n/availability.ts'), 'utf8');
  assert.doesNotMatch(source, /searchParams|nextUrl|URLSearchParams|cookies/);
});

test('availability: an unpublished language is a Korean 404 at every depth; a published one serves its catalog', () => {
  const served = (settings: Partial<Record<Locale, boolean>>) => resolveAvailability(pub(settings), { env: {} }).served;
  const paths = ['/en', '/en/books', '/en/books/bimoji-monthly-01', '/en/products/diary-000123', '/en/diaries?duration=12', '/en/free-workbook/korean-handwriting'];
  for (const path of paths) {
    const off = routeRequest(path.split('?')[0], { enabled: served({ ja: true }) });
    assert.equal(off.kind === 'rewrite' && off.route, 'ko-unavailable', path);
    const on = routeRequest(path.split('?')[0], { enabled: served({ en: true }) });
    assert.equal(on.kind, 'next', path);
  }
  const ja = routeRequest('/ja/diaries', { enabled: served({ en: true }) });
  assert.equal(ja.kind === 'rewrite' && ja.route, 'ko-unavailable');
  // A saved choice of a language that is no longer published does not redirect the home page.
  assert.equal(routeRequest('/', { enabled: served({}), preferred: 'en' }).kind, 'rewrite');
});

test('availability: the proxy keeps preview responses out of shared caches', () => {
  const proxy = readFileSync(join(root, 'proxy.ts'), 'utf8');
  assert.match(proxy, /const privateResponse = availability\.preview\.length > 0;/);
  assert.match(proxy, /if \(privateResponse\) response\.headers\.set\('Cache-Control', 'private, no-store'\)/);
  assert.match(proxy, /enabled: availability\.served/);
});

test('editions: preview editions are served only for their audience; planned editions never; sale editions always', () => {
  const configs: Locale[][] = [['ko'], ['ko', 'en'], ['ko', 'ja'], ['ko', 'en', 'ja']];
  for (const served of configs) {
    assert.equal(editionServed('bimoji-ko', served), true);
    assert.equal(editionServed('korean-handwriting-en', served), served.includes('en') || served.includes('ja'), served.join());
    assert.equal(editionServed('korean-handwriting-ja', served), served.includes('ja'), served.join());
  }
  // This site itself sells neither Korean handwriting edition; both are bought on Gumroad.
  assert.equal(canSell('korean-handwriting-en'), false);
  assert.equal(canSell('korean-handwriting-ja'), false);
});

test('editions: language facts of each workbook line are independent of the storefront language', () => {
  assert.deepEqual([editions['bimoji-ko'].learning, editions['bimoji-ko'].explanation, [...editions['bimoji-ko'].pdfLanguages]], ['ja', 'ko', ['ja', 'ko']]);
  assert.deepEqual([editions['korean-handwriting-en'].learning, editions['korean-handwriting-en'].explanation, [...editions['korean-handwriting-en'].pdfLanguages]], ['ko', 'en', ['ko', 'en']]);
  for (const edition of Object.values(editions)) assert.equal(edition.currency, 'KRW');
  // Switching language keeps the exact product: same slug, never a sibling edition.
  assert.equal(switchLocaleHref('en', '/books/bimoji-monthly-03', '', ''), '/en/books/bimoji-monthly-03');
  assert.equal(switchLocaleHref('ko', '/ja/books/korean-handwriting-03', '', ''), '/books/korean-handwriting-03');
  assert.equal(switchLocaleHref('ja', '/en/free-workbook', '', ''), '/ja/free-workbook');
});

test('Korean Handwriting edition: verified catalog facts, its own slugs, no price or file', () => {
  assert.equal(koreanSeriesSource.length, 13);
  assert.equal(koreanFreeEntry.pages, 83);
  assert.equal(koreanFreeEntry.days, 30);
  // v1.1 replaced v1.0 of the free workbook (same 83 pages and bookmarks; contents links and a few re-spaced pages).
  assert.equal(koreanFreeEntry.source.sha256, '76e6b37e29d3a8b3da543faf5d89385f7270dd8992e9ad53aed3903dc70d859f');
  assert.equal(koreanFreeEntry.source.bytes, 11388887);
  assert.equal(koreanFreeEntry.source.file, 'COCONENNE_Korean_Handwriting_00_Free_v1.1.pdf');
  for (const entry of koreanSeriesEntries) {
    assert.equal(entry.slug, koreanIssueSlug(entry.issue!.month));
    assert.equal(findKoreanIssue(entry.slug!), entry);
    assert.equal(entry.source.topicsEn.length, entry.days, entry.slug!);
    assert.match(entry.source.descriptionEn, new RegExp(`${entry.pages}-page`));
    // Never collides with the Korean-explained issues.
    assert.equal(issues.some((issue) => issue.slug === entry.slug), false);
  }
  assert.equal(findKoreanIssue('korean-handwriting-13'), null);
  assert.equal(findKoreanIssue('bimoji-monthly-01'), null);
  for (const locale of locales) {
    const text = koreanSeriesText(locale, koreanSeriesEntries[0]);
    assert.ok(text.title && text.description && text.month, locale);
    assert.doesNotMatch(JSON.stringify(text), /price|₩|KRW|\.pdf/i);
  }
  // The data module carries no URL or file path that could deliver the PDF.
  assert.doesNotMatch(readFileSync(join(root, 'lib/i18n/catalog/korean-series-data.ts'), 'utf8'), /https?:|\/Users\/|storage/);
});

test('diary wording: Korean output is unchanged; English and Japanese describe the same SKU', () => {
  const choice: Choice = { months: 36, dated: true, yearFrom: 2027, yearTo: 2029, monthFrom: 1, monthTo: 12, colour: 'rose_beige' };
  assert.equal(formatLabel(choice), '2027–2029 날짜형');
  assert.equal(editionName('coconenne-diary', choice), '하루를 모으는 다이어리 3년 · 2027–2029 날짜형');
  assert.equal(editionName('coconenne-diary', { ...choice, dated: false, yearFrom: null, yearTo: null, monthFrom: null, monthTo: null }), '하루를 모으는 다이어리 3년 · 만년형');
  assert.equal(editionName('coconenne-diary', choice, diaryWordsFor.en), 'Gathered Days Diary · 3 years · Dated 2027–2029');
  assert.equal(editionName('coconenne-diary', choice, diaryWordsFor.ja), '日々をあつめるダイアリー 3年・2027–2029年・日付入り');
  const diary = { durationMonths: 12, dated: true, yearFrom: 2027, yearTo: 2027, monthFrom: 1, monthTo: 12, colour: 'dusty_blue' } as SaleItem['diary'];
  assert.equal(diarySummary(diary), '1년 · 2027 날짜형 · 더스티 블루');
  assert.equal(diarySummary(diary, diaryWordsFor.en), '1 year · Dated 2027 · Dusty Blue');
  assert.equal(diarySummary(diary, diaryWordsFor.ja), '1年・2027年・日付入り・ダスティブルー');
  assert.equal(editionSummary(choice, []), '날짜형 · 2027년 1월–2029년 12월 · 색상 0가지');
  assert.deepEqual(diaryFactsIn('en', diary), ['Dated · January 2027 – December 2027', '1 year of pages', 'Colour: Dusty Blue']);
  for (const locale of ['en', 'ja'] as const) {
    const words = diaryWordsFor[locale];
    for (const code of ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027']) assert.doesNotMatch(words.colour(code), /[가-힣_]/);
    assert.doesNotMatch(`${words.notOnSale}${words.colourPreparing}${words.format}${words.series['coconenne-diary']}`, /[가-힣]/);
  }
  assert.equal(koDiaryWords.notOnSale, '판매 준비 중');
});

test('diary catalog cards: the same products, links and prices in every language', () => {
  const item = (slug: string, colour: string, price: number | null): SaleItem => ({
    slug, title: `TEST ONLY ${slug}`, category: 'diary', categoryName: '다이어리', series: 'coconenne-diary', coverPath: null, sortOrder: 1,
    price, orderable: price !== null, description: null, issue: { year: null, month: null },
    diary: { durationMonths: 12, dated: false, yearFrom: null, yearTo: null, monthFrom: null, monthTo: null, colour },
  } as unknown as SaleItem);
  const items = [item('diary-900001', 'sage', 12000), item('diary-900002', 'oatmeal', 12000)];
  const ko = catalogCards(items, won, () => '');
  for (const locale of ['en', 'ja'] as const) {
    const cards = catalogCards(items, (amount) => priceIn(locale, amount), () => '', {}, diaryWordsFor[locale]);
    assert.deepEqual(cards.map((card) => [card.key, card.slug, card.colours]), ko.map((card) => [card.key, card.slug, card.colours]));
    assert.match(cards[0].price, /12,000/);
    assert.doesNotMatch(cards[0].title + cards[0].summary, /[가-힣]/);
  }
  assert.equal(priceIn('ko', 12000), won(12000));
  assert.equal(priceIn('en', 12000), '₩12,000');
});

test('translated catalog copy: complete for every issue, free workbook and diary edition; facts unchanged', () => {
  for (const locale of ['en', 'ja'] as const) {
    const copy = bimojiCopy[locale];
    for (const issue of issues) {
      assert.ok(copy.issueTitle(issue) && copy.issueShort(issue) && copy.theme(issue).text, `${locale} ${issue.slug}`);
      assert.equal(copy.previews(issue).length > 0, true);
      assert.ok(copy.facts(issue).some((fact) => fact.includes(String(issue.pages))), `${locale} ${issue.slug} pages`);
    }
    assert.equal(copy.free.topics.length, freeWorkbook.topics.length);
    assert.doesNotMatch(JSON.stringify([copy.summary, copy.usage, copy.free, copy.freeUsage]), /[가-힣]/);
    for (const group of diaryPreviewGroups) {
      const intro = diaryCopy[locale].intro(group);
      assert.equal(intro === null, diaryIntro(group) === null, `${locale} ${group.key}`);
      assert.deepEqual(diaryCopy[locale].contents(group).map((item) => item.id), group.contents.map((item) => item.id));
      assert.deepEqual(diaryCopy[locale].pages(group).map((page) => page.page), group.pages.map((page) => page.page));
    }
  }
});

test('Korean handwriting in Japanese: its own addresses, pages and contents, never the English edition’s', () => {
  assert.equal(koreanJaEntries.length, 12);
  assert.deepEqual([...koreanJaEntries.map((entry) => entry.pages), koreanJaFreeEntry.pages], [95, 86, 95, 92, 95, 92, 95, 95, 92, 95, 92, 95, 83]);
  for (const entry of koreanJaEntries) {
    assert.equal(entry.slug, `korean-handwriting-ja-${String(entry.issue!.month).padStart(2, '0')}`);
    assert.equal(findKoreanIssue(entry.slug!), entry);
    assert.ok(!koreanSeriesEntries.some((other) => other.slug === entry.slug || other.preview === entry.preview));
    assert.equal(entry.topics.length, entry.days, entry.slug!);
    for (const locale of locales) assert.ok(koreanSeriesText(locale, entry).title.includes('月号'), locale);
  }
  assert.equal(findKoreanIssue('korean-handwriting-ja-13'), null);
});

test('Korean Handwriting edition: every cover and preview image exists (resized from the owner asset pack)', async () => {
  const { existsSync } = await import('node:fs');
  for (const entry of [koreanFreeEntry, ...koreanSeriesEntries, koreanJaFreeEntry, ...koreanJaEntries]) {
    for (const src of [entry.cover, entry.preview]) assert.ok(existsSync(join(root, 'public', src)), src);
  }
});

test('diary fixture (TEST ONLY): a product shows a cover only of its own edition and colour; never another edition', async () => {
  const { diaryCoverFiles, diaryCoverFor, syntheticDiaries, testCoverSvg } = await import('./support/diary-fixture.mjs');
  const { readdirSync } = await import('node:fs');
  assert.deepEqual(readdirSync(join(root, 'public/covers')).filter((name: string) => name.startsWith('diary-') && !/^diary-\d{6}\.jpg$/.test(name)).sort(), [...diaryCoverFiles].sort());
  const products = syntheticDiaries();
  assert.equal(products.length, 55);
  for (const product of products) {
    if (!product.cover_path.startsWith('/covers/')) {
      // Its own synthetic cover, naming its own edition and colour.
      assert.equal(product.cover_path, `products/${product.id}/test-cover.svg`, product.slug);
      const svg = testCoverSvg(product);
      assert.match(svg, /TEST ONLY/);
      assert.ok(svg.includes(product.colour) && svg.includes(product.slug), product.slug);
      assert.ok(svg.includes(product.dated ? `dated ${product.year_from}` : 'undated'), product.slug);
      continue;
    }
    const [, length, period, colour] = /^\/covers\/diary-(\d+year|6month)-(dated-\d{4}(?:-\d{4})?|undated)-([a-z0-9-]+)\.jpg$/.exec(product.cover_path)!;
    assert.equal(length, product.duration_months === 6 ? '6month' : `${product.duration_months / 12}year`, product.slug);
    assert.equal(period, product.dated ? `dated-${product.year_from}${product.year_to !== product.year_from ? `-${product.year_to}` : ''}` : 'undated', product.slug);
    assert.equal(colour, product.colour.replace(/_/g, '-'), product.slug);
  }
  // The reported case: the 1-year dated oatmeal diary never shows the 6-month undated oatmeal cover.
  const oatmeal1y = products.find((p: { duration_months: number; dated: boolean; colour: string }) => p.duration_months === 12 && p.dated && p.colour === 'oatmeal')!;
  assert.equal(oatmeal1y.cover_path, `products/${oatmeal1y.id}/test-cover.svg`);
  assert.equal(diaryCoverFor({ months: 12, dated: true, from: 2027, to: 2027, colour: 'sage' }), '/covers/diary-1year-dated-2027-sage.jpg');
  assert.equal(diaryCoverFor({ months: 12, dated: true, from: 2027, to: 2027, colour: 'oatmeal' }), null);
  assert.equal(diaryCoverFor({ months: 6, dated: false, from: null, to: null, colour: 'oatmeal' }), '/covers/diary-6month-undated-oatmeal.jpg');
  assert.equal(products.filter((p: { cover_path: string }) => p.cover_path.startsWith('/covers/')).length, 5);
  assert.equal(new Set(products.map((p: { cover_path: string }) => p.cover_path)).size, 55);
  // The browser tests use the same rule (no per-colour borrowing left).
  const spec = readFileSync(join(root, 'tests/prototype.spec.ts'), 'utf8');
  assert.doesNotMatch(spec, /seriesCover\[e\.colour\]/);
  assert.match(spec, /cover_path: diaryCoverPath\(e, seriesId\(index\)\)/);
});
