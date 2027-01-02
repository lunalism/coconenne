// SEO Phase 3 (DEC-088): structured data (JSON-LD) and the free-workbook guide and questions, in raw server HTML and
// in the browser. 3277: production-like (indexing off, both free workbooks offered from the mock's Storage addresses).
// Pure builders: tests/jsonld.test.ts.
import { expect, test, type APIRequestContext } from './support/browser-test';

const app = 'http://127.0.0.1:3277';
const mock = 'http://127.0.0.1:54329';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });

type Node = Record<string, unknown> & { '@type': string | string[]; '@id'?: string };
const types = (node: Node) => (Array.isArray(node['@type']) ? node['@type'] : [node['@type']]);

/** Every JSON-LD document of a page, parsed from the raw server HTML (no JavaScript). */
async function jsonLd(request: APIRequestContext, path: string) {
  const response = await request.get(`${app}${path}`, { maxRedirects: 0 });
  const html = await response.text();
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const docs = blocks.map((block) => JSON.parse(block) as { '@context': string; '@graph': Node[] });
  return { status: response.status(), html, docs, nodes: docs.flatMap((doc) => doc['@graph']) };
}
const ofType = (nodes: Node[], type: string) => nodes.filter((node) => types(node).includes(type));

const seller = { business_name: 'TEST ONLY 합성상점', representative: 'TEST ONLY 대표', business_number: '000-00-00009', address: 'TEST ONLY 주소 1', email: 'test-only@example.invalid', phone: '000-0000-0009' };

test.beforeAll(async () => {
  await control({ shop: 'reset', consent: true, locales: 'reset' });
  await control({ shop: { seed: 'two', product: false, seller } });
  await control({ shop: { addProducts: [
    { id: '5e5e5e5e-0000-4000-8000-0000000000d3', slug: 'diary-000003', title: 'TEST ONLY 다이어리 12개월 sage',
      description: 'TEST ONLY 합성 다이어리 소개', cover_path: '/covers/diary-1year-dated-2027-sage.jpg', sort_order: 1000, price_krw: 12000,
      status: 'published', category: 'diary', duration_months: 12, dated: true, year_from: 2027, month_from: 1, year_to: 2027, month_to: 12,
      colour: 'sage', issue_year: null, issue_month: null, series: 'coconenne-diary', verified: true,
      asset: { id: '6f6f6f6f-0000-4000-8000-0000000000d3', object_path: 'test/diary-000003.pdf', byte_length: 1000, sha256: 'a'.repeat(64) } },
    // A product whose text tries to end the script element.
    { id: '5e5e5e5e-0000-4000-8000-0000000000d4', slug: 'diary-000004', title: 'TEST ONLY </script><script>window.__pwned=1</script>',
      description: 'TEST ONLY <!-- </script> & \u2028', cover_path: null, sort_order: 1001, price_krw: 9000,
      status: 'published', category: 'diary', duration_months: 6, dated: false, year_from: null, month_from: null, year_to: null, month_to: null,
      colour: null, issue_year: null, issue_month: null, series: null, verified: true,
      asset: { id: '6f6f6f6f-0000-4000-8000-0000000000d4', object_path: 'test/diary-000004.pdf', byte_length: 1000, sha256: 'b'.repeat(64) } },
    // Unpublished: never described.
    { id: '5e5e5e5e-0000-4000-8000-0000000000d5', slug: 'diary-000005', title: 'TEST ONLY 비공개 다이어리', description: 'x', cover_path: null,
      sort_order: 1002, price_krw: 5000, status: 'draft', category: 'diary', duration_months: 6, dated: false, year_from: null, month_from: null,
      year_to: null, month_to: null, colour: null, issue_year: null, issue_month: null, series: null, verified: true,
      asset: { id: '6f6f6f6f-0000-4000-8000-0000000000d5', object_path: 'test/diary-000005.pdf', byte_length: 1000, sha256: 'c'.repeat(64) } },
  ] } });
});
test.afterAll(async () => { await control({ locales: 'reset', shop: 'reset' }); });

const koreanPages = ['/', '/free-workbook', '/books', '/books/bimoji-monthly-01', '/diaries', '/products/diary-000003', '/fonts/fumiune'];

test('SD-1: Korean pages: one parseable graph, one Organization, consistent ids, WebSite only on the home page', async ({ request }) => {
  for (const path of koreanPages) {
    const page = await jsonLd(request, path);
    expect(page.status, path).toBe(200);
    expect(page.docs, path).toHaveLength(1);
    expect(page.docs[0]['@context'], path).toBe('https://schema.org');
    const orgs = ofType(page.nodes, 'Organization');
    expect(orgs, path).toHaveLength(1);
    expect(orgs[0]['@id'], path).toBe('https://coconenne.net/#organization');
    expect(orgs[0].name, path).toBe('coconenne');
    expect(orgs[0].legalName, path).toBe(seller.business_name);
    expect(ofType(page.nodes, 'WebSite').length, path).toBe(path === '/' ? 1 : 0);
    // Every id is absolute on the production origin, and unique within the page.
    const ids = page.nodes.map((node) => node['@id']).filter(Boolean) as string[];
    expect(new Set(ids).size, path).toBe(ids.length);
    for (const id of ids) expect(id, path).toMatch(/^https:\/\/coconenne\.net\//);
    // Each page's own node is at its canonical URL (the root as https://coconenne.net/, the same URL).
    const canonical = new URL(/<link rel="canonical" href="([^"]*)"/.exec(page.html)![1]).href;
    expect(page.nodes.some((node) => node['@id'] === `${canonical}#webpage`), path).toBe(true);
    // Never seller contact details, customers or invented facts.
    const text = JSON.stringify(page.docs);
    for (const value of [seller.representative, seller.business_number, seller.address, seller.email, seller.phone]) expect(text, path).not.toContain(value);
    expect(text, path).not.toMatch(/"(aggregateRating|review|isbn|author|award|sameAs|datePublished|telephone)"/);
    // Indexing stays off.
    expect(page.html, path).toContain('<meta name="robots" content="noindex, nofollow"/>');
  }
});

test('SD-2: Offers only for orderable products at their shown KRW price; free and unreleased work has none', async ({ request }) => {
  const diary = await jsonLd(request, '/products/diary-000003');
  const product = ofType(diary.nodes, 'Product')[0];
  expect(product.sku).toBe('diary-000003');
  expect(product.color).toBeTruthy();
  const offer = product.offers as Record<string, unknown>;
  expect(offer).toMatchObject({ '@type': 'Offer', price: 12000, priceCurrency: 'KRW', availability: 'https://schema.org/InStock', url: 'https://coconenne.net/products/diary-000003' });
  expect(diary.html).toMatch(/12,000/);

  const issue = await jsonLd(request, '/books/bimoji-monthly-01');
  expect(issue.html).not.toContain('"offers"');
  expect(issue.html).not.toContain('"price"');
  const free = await jsonLd(request, '/free-workbook');
  const workbook = ofType(free.nodes, 'Book')[0];
  expect(workbook.isAccessibleForFree).toBe(true);
  expect(workbook.offers).toBeUndefined();
  expect(workbook.numberOfPages).toBe(83);
  expect(workbook.inLanguage).toEqual(['ja', 'ko']);
  const fumiune = await jsonLd(request, '/fonts/fumiune');
  expect(fumiune.html).not.toContain('"offers"');
  expect(ofType(fumiune.nodes, 'CreativeWork')[0].creativeWorkStatus).toBeTruthy();

  // An unpublished product is not found and has no structured data; the catalog list never names it.
  const hidden = await jsonLd(request, '/products/diary-000005');
  expect(hidden.status).toBe(404);
  expect(hidden.docs).toHaveLength(0);
  const catalog = await jsonLd(request, '/diaries');
  expect(JSON.stringify(catalog.docs)).not.toContain('diary-000005');
});

test('SD-3: database text cannot break out of the JSON-LD script', async ({ page, request }) => {
  const raw = await jsonLd(request, '/products/diary-000004');
  expect(raw.status).toBe(200);
  const script = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(raw.html)![1];
  expect(script).not.toMatch(/<|>/);
  expect(ofType(raw.nodes, 'Product')[0].name).toContain('</script><script>window.__pwned=1</script>');
  await page.goto(`${app}/products/diary-000004`);
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
});

test('SD-4: Korean free workbook: approved metadata, guide and questions after the download, FAQ markup equals the visible text', async ({ page, request }) => {
  const raw = await jsonLd(request, '/free-workbook');
  expect(raw.html).toContain('<title>일본어 손글씨 교정 무료 PDF | 83쪽·30일 연습장 · coconenne</title>');
  const faq = ofType(raw.nodes, 'FAQPage')[0];
  const entries = faq.mainEntity as { name: string; acceptedAnswer: { text: string } }[];
  expect(entries).toHaveLength(8);
  // Server HTML: the download comes before the new sections.
  expect(raw.html.indexOf('data-free-guide')).toBeGreaterThan(raw.html.indexOf('/free/test-free-workbook.pdf'));

  await page.goto(`${app}/free-workbook`);
  const visible = page.locator('[data-free-faq] details');
  await expect(visible).toHaveCount(8);
  for (const [index, entry] of entries.entries()) {
    const item = visible.nth(index);
    await expect(item.locator('summary')).toHaveText(entry.name);
    // Each paragraph of the answer is its own <p>; together they are the answer text in the markup.
    await expect(item.locator('p')).toHaveText(entry.acceptedAnswer.text.split('\n\n'));
  }
  // Keyboard: a question opens with Enter and closes again.
  const first = visible.first();
  await first.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('open', '');
  await expect(first.locator('p')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(first).not.toHaveAttribute('open', '');
  // The download stays visible without opening anything, ahead of the guide in reading order.
  await expect(page.getByRole('link', { name: /무료로 받기|PDF/ }).first()).toBeVisible();
});

test('SD-5: English: described only while English is public; same workbook id, own page; no Offer on the English diary page', async ({ request }) => {
  await control({ locales: { en: true } });
  try {
    const home = await jsonLd(request, '/en');
    expect(home.status).toBe(200);
    expect(ofType(home.nodes, 'WebSite')[0]['@id']).toBe('https://coconenne.net/#website');
    expect(ofType(home.nodes, 'WebSite')[0].inLanguage).toEqual(['ko', 'en']);

    const free = await jsonLd(request, '/en/free-workbook/korean-handwriting');
    expect(free.status).toBe(200);
    expect(free.html).toContain('<title>Free Korean Handwriting Practice PDF | 83 Pages · coconenne</title>');
    expect(free.html).toContain('<meta property="og:title" content="Free Korean Handwriting Workbook"/>');
    const book = ofType(free.nodes, 'Book')[0];
    expect(book).toMatchObject({ numberOfPages: 83, isAccessibleForFree: true, inLanguage: ['ko', 'en'], educationalLevel: 'Beginner' });
    expect((book.about as { alternateName: string }).alternateName).toBe('ko');
    expect((book.encoding as { contentUrl: string }).contentUrl).toContain('/storage/v1/object/public/free-workbooks/korean-handwriting-en/v1.1/');
    expect(ofType(free.nodes, 'FAQPage')[0].mainEntity).toHaveLength(8);
    // A different learning product from the Korean free workbook: different ids.
    const korean = await jsonLd(request, '/free-workbook');
    expect(ofType(korean.nodes, 'Book')[0]['@id']).not.toBe(book['@id']);

    const diary = await jsonLd(request, '/en/products/diary-000003');
    const product = ofType(diary.nodes, 'Product')[0];
    expect(product['@id']).toBe('https://coconenne.net/products/diary-000003#product');
    expect(product.offers).toBeUndefined();

    const books = await jsonLd(request, '/en/books');
    expect(books.html).not.toContain('Free download coming soon');
  } finally {
    await control({ locales: 'reset' });
  }
  // Unpublished: 404 and nothing described.
  const hidden = await jsonLd(request, '/en/free-workbook/korean-handwriting');
  expect(hidden.status).toBe(404);
  expect(hidden.docs).toHaveLength(0);
  expect((await jsonLd(request, '/ja')).docs).toHaveLength(0);
});

test('SD-6: no structured data on sign-in, protected or error pages', async ({ request }) => {
  for (const path of ['/login', '/library', '/studio', '/checkout/diary-000003', '/no-such-page']) {
    const page = await jsonLd(request, path);
    expect(page.docs, path).toHaveLength(0);
  }
});
