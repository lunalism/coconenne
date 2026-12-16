// Structured data builders and free-workbook guide content (SEO Phase 3, DEC-088).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entityId, faqPage, graph, ids, itemList, offer, organization, pageId, product, serializeJsonLd, typeface, webPage, website, workbook } from '../lib/seo/jsonld.ts';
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

test('an Offer needs a positive whole-won price and is always KRW', () => {
  assert.throws(() => offer({ price: 0, url: 'https://coconenne.net/x' }));
  assert.throws(() => offer({ price: -1, url: 'https://coconenne.net/x' }));
  assert.throws(() => offer({ price: 1.5, url: 'https://coconenne.net/x' }));
  const made = offer({ price: 4900, url: 'https://coconenne.net/products/diary-000001' });
  assert.equal(made.priceCurrency, 'KRW');
  assert.equal(made.availability, 'https://schema.org/InStock');
});

test('a paid workbook without an offer is not a Product', () => {
  const node = workbook({ path: '/books/bimoji-monthly-01', name: 'n', description: 'd', url: 'https://coconenne.net/books/bimoji-monthly-01', cover: '/c.jpg', teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: 93, topics: ['x'], free: false, offer: null });
  assert.deepEqual(node['@type'], ['Book', 'LearningResource']);
  assert.equal(node.offers, undefined);
  assert.equal(node.isAccessibleForFree, undefined);
  const sold = workbook({ path: '/books/bimoji-monthly-01', name: 'n', description: 'd', url: 'https://coconenne.net/books/bimoji-monthly-01', cover: '/c.jpg', teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'], pages: 93, topics: ['x'], free: false, offer: { price: 9900, url: 'https://coconenne.net/books/bimoji-monthly-01' } });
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

test('the owner-approved usage policy, verbatim, in both free workbooks', () => {
  const en = englishFreeGuide.faq.find((entry) => /share/i.test(entry.q))!;
  assert.equal(en.q, 'Can I share the workbook with others?');
  assert.equal(en.a, 'This workbook is free for personal study and home printing. Unauthorized sharing, resale, or redistribution of the PDF is not permitted.\n\nIf you’d like to recommend it to someone, please share the link to this page. Anyone can download the workbook for free without creating an account.');
  const ko = koreanFreeGuide.faq.find((entry) => entry.q.includes('공유'))!;
  assert.equal(ko.q, '다른 사람에게 워크북을 공유해도 되나요?');
  assert.equal(ko.a, '이 워크북은 개인 학습 및 가정에서의 인쇄를 위해 무료로 제공됩니다. PDF 파일의 무단 공유, 재판매 및 재배포는 허용되지 않습니다.\n\n주변 분들에게도 소개하고 싶으시다면 이 페이지의 링크를 공유해 주세요. 누구나 회원가입 없이 무료로 다운로드할 수 있습니다.');
  // The English policy agrees with the licence line printed in the English PDF.
  assert.match(en.a, /personal study and home printing/);
});
