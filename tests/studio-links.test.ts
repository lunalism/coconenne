// Studio → 판매 링크 as a list (lib/admin/links.ts): what is known of a link, and how things are counted. No store is asked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogRow } from '../lib/admin/catalog.ts';
import { productCount } from '../lib/admin/catalog.ts';
import { checkOf, linkQuery, linkRows, linkTotals, listingFacts, noLinkFilter, pickLinks, readLinkFilter, saleOf, worstOf, type Fact, type LinksInput, type PriceCheck } from '../lib/admin/links.ts';
import { listingViews } from '../lib/admin/listings.ts';
import type { OfferProduct, OfferRow } from '../lib/admin/offers.ts';
import { allOpen } from '../lib/commerce/controls.ts';
import { listedOffers, listingRefs, publicListings } from '../lib/commerce/listings.ts';
import type { OfferView } from '../lib/commerce/offers.ts';

const ok: Fact = { is: 'ok', at: '2026-12-28' }, bad: Fact = { is: 'bad', at: '2026-12-28' }, unknown: Fact = { is: 'unknown', at: null }, none: Fact = { is: 'none', at: null };
const views = listingViews([]), korean = views.find((view) => view.listing.id === 'diary-ko')!, key = '12-dated-2027-2027', option = korean.listing.options.find((one) => one.key === key)!;
const row = (id: string, more: Partial<CatalogRow> = {}) => ({ id, key: id.split('/')[1], type: id.startsWith('product/diary') ? 'diary' : 'book', name: id, also: '', series: '', cover: null, state: 'live', sale: 'none', link: null, price: '', language: '', updated: '', edit: '/studio', ...more }) as CatalogRow;
const diary = (slug: string): OfferProduct => ({ slug, title: slug, status: 'published', visible: true, series: 'coconenne-diary', colour: 'sage', duration_months: 12, dated: true, year_from: 2027, year_to: 2027 }) as unknown as OfferProduct;
const sold = (slug: string) => { const pages = publicListings(null).listings, of = (locale: 'ko' | 'en' | 'ja') => new Map([[slug, { state: 'on_sale', offers: listedOffers(pages, slug, locale, { series: 'coconenne-diary', diary: { durationMonths: 12, dated: true, yearFrom: 2027, yearTo: 2027 } }) } as unknown as OfferView]]); return { ko: of('ko'), en: of('en'), ja: of('ja') }; };
const input = (more: Partial<LinksInput> = {}): LinksInput => ({ rows: [row('product/diary-000001')], products: [diary('diary-000001')], offers: [], listings: views, compared: null, controls: allOpen, views: sold('diary-000001'), pdfs: new Map(), diaryOf: () => null, path: '/studio/links', editGoods: (name) => `/studio/register?edit=${name}`, ...more });
const own = (more: Partial<OfferRow> = {}): OfferRow => ({ id: 'own-1', slug: 'diary-000001', platform: 'gumroad', locale: 'all', url: 'https://example-shop.gumroad.com/l/x?variant=Sage', state: 'on_sale', visible: true, link_state: 'ok', checked_at: '2026-12-30T00:00:00Z', price_mode: 'exact', price_minor: 990, currency: 'USD', ...more }) as OfferRow;

test('LINK-U-01 a link is “정상” only when nothing that could be compared is open; an address that opens is not enough', () => {
  assert.equal(checkOf('on_sale', [ok, ok, ok]), 'ok'); assert.equal(checkOf('on_sale', [ok, none, none]), 'ok');
  assert.equal(checkOf('on_sale', [ok, unknown, ok]), 'unchecked'); assert.equal(checkOf('on_sale', [ok, ok, unknown]), 'unchecked'); assert.equal(checkOf('on_sale', [unknown, ok, ok]), 'unchecked');
  assert.equal(checkOf('on_sale', [ok, bad, ok]), 'option'); assert.equal(checkOf('on_sale', [ok, ok, bad]), 'price'); assert.equal(checkOf('stopped', [ok, bad, ok]), 'stopped'); assert.equal(checkOf('stopped', [bad, ok, ok]), 'link');
});

test('LINK-U-02 a comparison with the store counts for the price it was made with, and only if it is newer than the record', () => {
  const at = '2027-01-01T00:00:00Z', compare = (result: 'same' | 'different' | 'missing' | 'unknown', site = option.priceMinor): PriceCheck => ({ at, rows: korean.listing.options.map((one) => ({ listing: 'diary-ko', option: one.key, site: one.key === key ? site : one.priceMinor, store: null, result: one.key === key ? result : 'same' })) as never });
  const is = (facts: ReturnType<typeof listingFacts>) => [facts.address.is, facts.option.is, facts.price.is];
  assert.deepEqual(is(listingFacts(korean, key, null)), ['ok', 'ok', 'ok']);
  assert.deepEqual(is(listingFacts(korean, key, compare('different'))), ['ok', 'ok', 'bad']);
  assert.deepEqual(is(listingFacts(korean, key, compare('missing')))[1], 'bad');
  assert.equal(listingFacts(korean, key, compare('unknown')).price.at, '2026-12-28', 'a store that did not answer changes nothing');
  assert.equal(listingFacts(korean, key, compare('different', 1)).price.is, 'ok', 'made with another price of ours');
  const saved = { ...korean, stored: true, checkedAt: at, changedAt: '2027-01-02T00:00:00Z' };
  assert.deepEqual(is(listingFacts(saved, key, compare('same'))), ['ok', 'ok', 'unknown'], 'older than the record');
  assert.deepEqual(is(listingFacts({ ...saved, changedAt: '2026-12-31T00:00:00Z' }, key, compare('same'))), ['ok', 'ok', 'ok']);
});

test('LINK-U-03 a diary stands on both shared pages; a link of its own takes their place, also while it is held back', () => {
  const [shared] = linkRows(input());
  assert.deepEqual(shared.links.map((link) => [link.edition, link.via, link.sale, link.option, link.check]), [['ko', 'shared', 'on_sale', option.name, 'ok'], ['en', 'shared', 'on_sale', '1 Year Dated 2027', 'ok']]);
  const nothing = { ko: new Map(), en: new Map(), ja: new Map() };
  const [held] = linkRows(input({ offers: [own({ link_state: 'problem' })], views: nothing }));
  assert.deepEqual(held.links.map((link) => [link.via, link.sale, link.check]), [['own', 'check', 'link']]);
  const [open] = linkRows(input({ offers: [own()], views: { ko: new Map([['diary-000001', { state: 'on_sale', offers: [{ url: own().url }] } as unknown as OfferView]]), en: new Map(), ja: new Map() } }));
  assert.deepEqual([saleOf(open), worstOf(open), open.links[0].optionFact.is, open.links[0].priceFact.is], ['on_sale', 'unchecked', 'unknown', 'unknown'], 'nobody compared its option and price');
  const [some] = linkRows(input({ offers: [own({ locale: 'ko' })] })); assert.deepEqual(some.links.map((link) => link.via), ['own', 'shared', 'shared']);
  assert.deepEqual(linkRows(input({ views: nothing }))[0].links.map((link) => link.sale), ['check', 'check'], 'never on sale without a button');
  assert.deepEqual(linkRows(input({ controls: { ...allOpen, all: false }, views: nothing }))[0].links.map((link) => link.sale), ['stopped', 'stopped']);
});

test('LINK-U-04 products, editions, pages and versions are counted once each', () => {
  const colours = [1, 2, 3, 4, 5].map((n) => `diary-00000${n}`), books = ['bimoji-monthly-01', 'korean-handwriting-01', 'korean-handwriting-ja-01'];
  const all = linkRows(input({ rows: [...colours.map((slug) => row(`product/${slug}`)), ...books.map((slug) => row(`book/${slug}`))], products: colours.map(diary) })), sum = linkTotals(all, views);
  assert.deepEqual([sum.products, sum.editions, sum.pages, sum.versions, sum.bundles], [8, 13, 5, 11, 6], 'five colours share two versions; three volumes; two sets on each of the three pages');
  assert.equal(all.find((one) => one.key === 'korean-handwriting-01')!.own, '', 'no place for a link of its own');
  const goods = [row('goods/kit--ko', { key: 'kit--ko', language: 'ko' }), row('goods/kit--en', { key: 'kit--en', language: 'en' })];
  assert.equal(productCount([...goods, row('product/diary-000001'), row('goods/12m--ja', { key: '12m--ja', type: 'diary' })]), 2, 'two editions are one product; an edition added to a diary is none');
  assert.equal(linkRows(input({ rows: goods })).length, 1);
  assert.deepEqual(listingRefs('korean-handwriting-01', 'ja').length, 1);
});

test('LINK-U-05 one and the same link answers every question, and the address keeps the filters', () => {
  const rows = linkRows(input({ rows: [row('product/diary-000001', { name: '세이지 다이어리' }), row('book/korean-handwriting-ja-01')] })), pick = (more: object) => pickLinks(rows, { ...noLinkFilter, ...more }).map((one) => one.key);
  assert.deepEqual(pick({ edition: 'en' }), ['diary-000001']); assert.deepEqual(pick({ edition: 'ja' }), ['korean-handwriting-ja-01']); assert.deepEqual(pick({ q: '세이지', edition: 'ja' }), []); assert.deepEqual(pick({ via: 'own' }), []); assert.deepEqual(pick({ q: '세이지 dated' }), ['diary-000001']);
  const filter = { q: '가 나', edition: 'en', store: 'gumroad', sale: 'on_sale', via: 'shared', check: 'ok', open: 'product/diary-000001' };
  assert.deepEqual(readLinkFilter(new URLSearchParams(linkQuery(filter))), filter); assert.equal(new URLSearchParams(linkQuery(filter)).has('edition'), false, 'that name opens the form for all colours');
  assert.deepEqual(readLinkFilter({ sale: 'constructor', check: '<b>', open: '../x' }), noLinkFilter);
});
