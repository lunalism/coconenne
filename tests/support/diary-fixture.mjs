// TEST ONLY: 55 synthetic published diaries (series coconenne-diary: 1–5 years dated and undated, 6 months undated,
// five colours each) for the local mock (tests/support/mock-supabase.mjs `shop.addProducts`). Synthetic titles, SKUs,
// hashes and object paths; no real file or customer. Used by the local review servers and tests/i18n-catalog.test.ts.
//
// Covers: a product gets one of the five real diary covers in public/covers only when that cover is of exactly its
// own edition (duration, dated or undated, record years) and colour. Every other product gets its own synthetic
// cover, an SVG labelled TEST ONLY with its edition and colour, which the mock serves as a public product-cover
// object (products/<id>/test-cover.svg). A cover is never borrowed from another edition: a 1-year dated diary must
// not show the 6-month undated cover (the earlier fixtures picked one real cover per colour).
export const diaryColours = ['aqua_2027', 'sage', 'oatmeal', 'dusty_blue', 'rose_beige'];
const prices = { 6: 5000, 12: 10000, 24: 15000, 36: 20000, 48: 25000, 60: 30000 };

/** The real cover file for an exact edition and colour, or null: diary-<N>year|6month-dated-<from>[-<to>]|undated-<colour>.jpg. */
export function diaryCoverFor({ months, dated, from, to, colour }) {
  const length = months === 6 ? '6month' : `${months / 12}year`;
  const period = dated ? `dated-${from}${to !== from ? `-${to}` : ''}` : 'undated';
  const file = `diary-${length}-${period}-${colour.replace(/_/g, '-')}.jpg`;
  return diaryCoverFiles.includes(file) ? `/covers/${file}` : null;
}
/** The diary covers in public/covers (checked against the folder by the unit test). */
export const diaryCoverFiles = [
  'diary-1year-dated-2027-sage.jpg', 'diary-2year-undated-dusty-blue.jpg', 'diary-3year-dated-2027-2029-rose-beige.jpg',
  'diary-5year-dated-2027-2031-aqua-2027.jpg', 'diary-6month-undated-oatmeal.jpg',
];

export const testCoverFile = 'test-cover.svg';
/** The cover a synthetic product uses: the exact real cover, or its own TEST ONLY cover in the mock's Storage. */
export const diaryCoverPath = (edition, id) => diaryCoverFor(edition) ?? `products/${id}/${testCoverFile}`;

const swatch = { aqua_2027: '#9fd3cf', sage: '#b7c4a8', oatmeal: '#e6dccb', dusty_blue: '#a9b9c9', rose_beige: '#dcc3b8' };
/** TEST ONLY cover for a synthetic diary product (mock `products` row): 3:4 frame (900×1200) like the real diary covers, its colour, its edition in words. */
export function testCoverSvg(product) {
  const length = product.duration_months === 6 ? '6 months' : `${product.duration_months / 12} year${product.duration_months > 12 ? 's' : ''}`;
  const period = product.dated ? `dated ${product.year_from}${product.year_to !== product.year_from ? `–${product.year_to}` : ''}` : 'undated';
  const escape = (text) => String(text).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200" viewBox="0 0 900 1200">`
    + `<rect width="900" height="1200" fill="${swatch[product.colour] ?? '#dddddd'}"/>`
    + `<rect x="60" y="60" width="780" height="1080" fill="none" stroke="#5c6b3c" stroke-width="4"/>`
    + `<g font-family="Georgia, serif" fill="#3b3b33" text-anchor="middle">`
    + `<text x="450" y="420" font-size="54">TEST ONLY</text>`
    + `<text x="450" y="560" font-size="64">${escape(length)}</text>`
    + `<text x="450" y="650" font-size="48">${escape(period)}</text>`
    + `<text x="450" y="760" font-size="44">${escape(product.colour ?? 'no colour')}</text>`
    + `<text x="450" y="1080" font-size="30">${escape(product.slug)}</text></g></svg>`;
}

export function syntheticDiaries() {
  const editions = [];
  for (let years = 1; years <= 5; years += 1) for (const colour of diaryColours) editions.push({ months: years * 12, dated: true, from: 2027, to: 2026 + years, colour });
  for (let years = 1; years <= 5; years += 1) for (const colour of diaryColours) editions.push({ months: years * 12, dated: false, from: null, to: null, colour });
  for (const colour of diaryColours) editions.push({ months: 6, dated: false, from: null, to: null, colour });
  return editions.map((e, i) => {
    const n = String(i + 1).padStart(6, '0');
    const id = `5e5e5e5e-0000-4000-8000-${String(i + 1).padStart(12, '0')}`;
    return {
      id, slug: `diary-${n}`,
      title: `TEST ONLY 다이어리 ${e.months}개월 ${e.dated ? `날짜 있음 ${e.from}-${e.to}` : '날짜 없음'} ${e.colour}`,
      description: 'TEST ONLY 합성 다이어리 소개', cover_path: diaryCoverPath(e, id), sort_order: 1000 + i,
      price_krw: prices[e.months], status: 'published', category: 'diary', duration_months: e.months, dated: e.dated, year_from: e.from,
      month_from: e.dated ? 1 : null, year_to: e.to, month_to: e.dated ? 12 : null, colour: e.colour, issue_year: null, issue_month: null,
      series: 'coconenne-diary', verified: true,
      asset: { id: `6f6f6f6f-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, object_path: `test/diary-${n}.pdf`, byte_length: 1000, sha256: 'a'.repeat(64) },
    };
  });
}

/** Seeds the running mock: reset shop, the two standard test products, and the 55 diaries (node tests/support/diary-fixture.mjs). */
export async function seedDiaries(mock = 'http://127.0.0.1:54329') {
  const control = (body) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
  const products = syntheticDiaries();
  await control({ shop: 'reset', consent: true });
  await control({ shop: { seed: 'two', product: false } });
  await control({ shop: { addProducts: products } });
  return products.length;
}

if (import.meta.url === `file://${process.argv[1]}`) console.log('seeded', await seedDiaries(process.argv[2]));
