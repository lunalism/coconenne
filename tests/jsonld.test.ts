// Structured data builders and free-workbook guide content (SEO Phase 3, DEC-088).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { viewOffers } from '../lib/seo/offers.ts';
import type { Offer, OfferView } from '../lib/commerce/offers.ts';
import { entityId, faqPage, graph, ids, itemList, offer, organization, pageId, product, serializeJsonLd, typeface, webPage, website, workbook } from '../lib/seo/jsonld.ts';
import { builtInPolicy } from '../lib/policies/index.ts';
import { englishFreeGuide, koreanFreeGuide } from '../lib/i18n/catalog/free-guides.ts';

const freeKo = () => workbook({
  path: '/free-workbook', name: '하루 한 장, 일본어 손글씨 교정', alternateName: '大人の美文字練習帳', description: '설명', url: 'https://coconenne.net/free-workbook',
  cover: '/covers/bimoji-free-workbook.jpg', teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: 83, topics: ['히라가나'], free: true,
  download: { url: 'https://example.supabase.co/storage/v1/object/public/free/x.pdf', size: '20.1MB', name: 'x.pdf' },
});

test('ids are absolute, stable and locale-independent', () => {
  assert.equal(ids.organization, 'https://coconenne.net/#organization');
  assert.equal(ids.website, 'https://coconenne.net/#website');
  assert.equal(entityId('/books/bimoji-monthly-01', 'workbook'), 'https://coconenne.net/books/bimoji-monthly-01#workbook');
  assert.equal(pageId('https://coconenne.net/en'), 'https://coconenne.net/en#webpage');
});

test('organization adds legalName only when it is known and different', () => {
  assert.equal(organization({ legalName: null }).legalName, undefined);
  assert.equal(organization({ legalName: 'coconenne' }).legalName, undefined);
  assert.equal(organization({ legalName: '코코넨네(coconenne)' }).legalName, '코코넨네(coconenne)');
  const org = organization({ legalName: null });
  for (const key of ['sameAs', 'address', 'telephone', 'email', 'founder', 'foundingDate', 'aggregateRating', 'review']) assert.equal(org[key], undefined, key);
});

test('a free workbook is free and has no Offer, price or invented facts', () => {
  const node = freeKo();
  assert.deepEqual(node['@type'], ['Book', 'LearningResource']);
  assert.equal(node.isAccessibleForFree, true);
  assert.equal(node.offers, undefined);
  assert.equal(node.numberOfPages, 83);
  // A suggested schedule is not a working time: no timeRequired (schema.org: “typical time it takes to work through”).
  assert.equal(node.timeRequired, undefined);
  assert.deepEqual(node.inLanguage, ['ja', 'ko']);
  assert.equal((node.about as { alternateName: string }).alternateName, 'ja');
  for (const key of ['isbn', 'author', 'datePublished', 'aggregateRating', 'review', 'award', 'price']) assert.equal(node[key], undefined, key);
  const text = JSON.stringify(node);
  assert.doesNotMatch(text, /"price"/);
});

test('without a public download the workbook names no file', () => {
  const node = workbook({ ...{ path: '/free-workbook', name: 'n', description: 'd', url: 'https://coconenne.net/free-workbook', cover: '/c.jpg', teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: 83, topics: [], free: true }, download: null });
  assert.equal(node.encoding, undefined);
});

test('an Offer says exactly what the button shows: amount, currency, address and store', () => {
  const store = { name: 'Gumroad', url: 'https://gumroad.com' }, url = 'https://chrisholic.gumroad.com/l/x';
  for (const priceMinor of [0, -1, 1.5]) assert.throws(() => offer({ priceMinor, currency: 'USD', url, store }));
  const usd = offer({ priceMinor: 599, currency: 'USD', url, store });
  assert.deepEqual([usd.price, usd.priceCurrency, usd.url, usd.availability], [5.99, 'USD', url, 'https://schema.org/InStock']);
  assert.equal((usd.seller as { name: string }).name, 'Gumroad');
  assert.equal(offer({ priceMinor: 4900, currency: 'KRW', url, store: null }).price, 4900, 'won have no smaller unit');
  for (const key of ['priceValidUntil', 'inventoryLevel', 'aggregateRating', 'discount', 'shippingDetails']) assert.equal(usd[key], undefined, key);
});

test('offers come only from a sale that is open at an exact price', () => {
  const row = { platform: 'gumroad', url: 'https://chrisholic.gumroad.com/l/x', priceMode: 'exact', priceMinor: 599, currency: 'USD', buttonLabel: null } as unknown as Offer;
  const on = (over: Partial<Offer> = {}, state = 'on_sale') => viewOffers({ state, offers: [{ ...row, ...over }] } as OfferView, 'en');
  assert.equal(on().length, 1);
  for (const priceMode of ['from', 'about', 'hidden'] as const) assert.equal(on({ priceMode }).length, 0, priceMode);
  for (const state of ['stopped', 'ended', 'preparing']) assert.equal(on({}, state).length, 0, state);
  assert.equal(viewOffers(undefined, 'en').length, 0);
  const both = viewOffers({ state: 'on_sale', offers: [{ ...row, language: 'en' }, { ...row, language: 'ko' }] } as OfferView, 'en');
  assert.deepEqual(both.map((item) => item.name), ['English edition', 'Korean edition']);
});

test('a paid workbook without an offer is not a Product', () => {
  const node = workbook({ path: '/books/bimoji-monthly-01', name: 'n', description: 'd', url: 'https://coconenne.net/books/bimoji-monthly-01', cover: '/c.jpg', teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: 93, topics: ['x'], free: false, offers: [] });
  assert.deepEqual(node['@type'], ['Book', 'LearningResource']);
  assert.equal(node.offers, undefined);
  assert.equal(node.isAccessibleForFree, undefined);
  const sold = workbook({ path: '/books/bimoji-monthly-01', name: 'n', description: 'd', url: 'https://coconenne.net/books/bimoji-monthly-01', cover: '/c.jpg', teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: 93, topics: ['x'], free: false, offers: [{ priceMinor: 399, currency: 'USD', url: 'https://chrisholic.gumroad.com/l/x', store: { name: 'Gumroad', url: 'https://gumroad.com' } }] });
  assert.ok((sold['@type'] as string[]).includes('Product'));
});

test('a product keeps its own SKU and colour; image is absolute', () => {
  const node = product({ path: '/products/diary-000003', name: 'Diary · Aqua', description: 'd', url: 'https://coconenne.net/products/diary-000003', image: '/covers/x.jpg', sku: 'diary-000003', category: '다이어리', color: 'Aqua' });
  assert.equal(node.sku, 'diary-000003');
  assert.equal(node.color, 'Aqua');
  assert.equal(node.image, 'https://coconenne.net/covers/x.jpg');
  assert.equal(node.offers, undefined);
  assert.equal(node['@id'], 'https://coconenne.net/products/diary-000003#product');
});

test('the typeface states its status and offers nothing', () => {
  const node = typeface({ path: '/fonts/fumiune', name: 'FUMIUNE', description: 'd', status: '검토 중' });
  assert.equal(node['@type'], 'CreativeWork');
  assert.equal(node.creativeWorkStatus, '검토 중');
  for (const key of ['offers', 'encoding', 'datePublished', 'downloadUrl']) assert.equal(node[key], undefined, key);
});

test('itemList numbers positions from 1', () => {
  const list = itemList('https://coconenne.net/books', [{ url: 'https://coconenne.net/books/a', name: 'A' }, { url: 'https://coconenne.net/books/b', name: 'B' }]);
  assert.equal(list.numberOfItems, 2);
  assert.deepEqual((list.itemListElement as { position: number }[]).map((item) => item.position), [1, 2]);
});

test('graph drops empty values and keeps one @context', () => {
  const body = graph([organization({ legalName: null }), website({ languages: ['ko', 'en'] }), webPage({ canonical: 'https://coconenne.net/', name: 'n', description: '  a \n b ', language: 'ko' })]);
  assert.equal(body['@context'], 'https://schema.org');
  const page = body['@graph'][2] as Record<string, unknown>;
  assert.equal(page.description, 'a b');
  assert.doesNotMatch(JSON.stringify(body), /""|null|\[\]/);
});

test('serializeJsonLd cannot close the script element and round-trips', () => {
  const hostile = { name: '</script><script>alert(1)</script> & \u2028 \u2029 <!--' };
  const text = serializeJsonLd(hostile);
  assert.doesNotMatch(text, /[<>&\u2028\u2029]/);
  assert.deepEqual(JSON.parse(text), hostile);
});

test('product text from the database is inert in the serialized graph', () => {
  const node = product({ path: '/products/x', name: '</script><img src=x onerror=alert(1)>', description: '<b>d</b>', url: 'https://coconenne.net/products/x', image: null, sku: 'x', category: 'c' });
  const text = serializeJsonLd(graph([node]));
  assert.doesNotMatch(text, /<\/script|<img|<b>/i);
});

for (const [name, guide] of [['ko', koreanFreeGuide], ['en', englishFreeGuide]] as const) {
  test(`${name} free guide: approved metadata, eight questions, no invented claims`, () => {
    assert.equal(guide.faq.length, 8);
    assert.equal(new Set(guide.faq.map((entry) => entry.q)).size, 8);
    assert.match(guide.search.title, /83/);
    assert.match(guide.search.title, / · coconenne$/);
    assert.ok(guide.search.description.length <= 160, 'description fits a search snippet');
    assert.ok(guide.social.title.length <= 36, 'short sharing title');
    const all = JSON.stringify(guide);
    for (const banned of ['guarantee', '보장', '100% 효과', '최고', 'best', 'ISBN', 'rated', '★']) assert.ok(!all.includes(banned), banned);
    const faq = faqPage('https://coconenne.net/x', name, guide.faq);
    assert.equal((faq.mainEntity as unknown[]).length, 8);
  });
}

test('the approved titles and descriptions are used verbatim', () => {
  assert.equal(koreanFreeGuide.search.title, '일본어 손글씨 교정 무료 PDF | 83쪽·30일 연습장 · coconenne');
  assert.equal(koreanFreeGuide.search.description, '로그인 없이 무료로 받는 일본어 손글씨 교정 워크북. 히라가나부터 가타카나, 한자, 일상 문장과 손편지까지 하루 2~3쪽씩 연습해 보세요.');
  assert.equal(englishFreeGuide.search.title, 'Free Korean Handwriting Practice PDF | 83 Pages · coconenne');
  assert.equal(englishFreeGuide.search.description, 'Learn to write Hangul with a free 30-day Korean handwriting workbook for beginners. 83 printable A4 pages with English explanations. No sign-in required.');
});

test('what a free workbook may be used for is said as the approved licence says it', () => {
  const en = englishFreeGuide.faq.find((entry) => /share/i.test(entry.q))!, ko = koreanFreeGuide.faq.find((entry) => entry.q.includes('공유'))!, licence = builtInPolicy('license', 'external');
  const free = (code: 'ko' | 'en') => JSON.stringify(licence.text[code]);
  // The sentence of the licence itself, and nothing that takes it back.
  assert.ok(free('ko').includes('개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다'));
  assert.ok(ko.a.startsWith('개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다.'));
  assert.match(free('en'), /personal study and non-profit education, and hand out as many copies as your class needs at no charge/);
  assert.match(en.a, /personal study and non-profit education, and hand out as many copies as your class needs at no charge/);
  for (const answer of [ko.a, en.a]) assert.doesNotMatch(answer, /가정에서의 인쇄|home printing/);
});
