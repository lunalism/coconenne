// Pure rules for bank-transfer checkout and Studio product registration (DEC-052). Synthetic values only.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverIssue, detailsPayload, doubleMapped, draftIssues, emptyDetails, parseOrder, parsePrice, pdfIssue, productDetails, type ProductDraft } from '../lib/admin/products.ts';
import { readiness } from '../lib/admin/metrics.ts';
import { safeStudioPath, settingsNavFor, studioNavFor } from '../lib/admin/paths.ts';
import { auditLabel } from '../lib/admin/audit.ts';
import { countablePath } from '../lib/analytics/policy.ts';
import { issues } from '../lib/catalog.ts';
import {
  availabilityLine, catalogPathFor, coverUrl, depositorName, diaryFacts, extraProducts, generatedSlug, productPath, saleItems, saleReasonText, saleReasons,
  urlExample, validSlug, wonAmount,
} from '../lib/commerce/readiness.ts';

const row = (slug: string, extra: Partial<{ price_krw: number | null; orderable: boolean; reason: string | null; sort_order: number; title: string; category: string }> = {}) =>
  ({ slug, title: extra.title ?? slug, description: null, cover_path: null, sort_order: extra.sort_order ?? 1000,
    price_krw: 'price_krw' in extra ? extra.price_krw! : 1500, orderable: extra.orderable ?? false, reason: 'reason' in extra ? extra.reason! : 'no_payment_account',
    category: extra.category ?? 'handwriting' });

test('sale items: a price alone never makes a product orderable', () => {
  const items = saleItems([row('a', { orderable: true, reason: null }), row('b'), row('c', { orderable: true, reason: null, price_krw: null })]);
  assert.equal(items.get('a')!.orderable, true);
  assert.deepEqual([items.get('b')!.orderable, items.get('b')!.reason], [false, 'no_payment_account']);
  assert.equal(items.get('c')!.orderable, false, 'no price → never orderable even if the row says so');
  assert.equal(saleReasonText(items.get('b'), true), saleReasons.no_payment_account);
  assert.equal(saleReasonText(undefined, true), saleReasons.no_price);
  assert.match(saleReasonText(undefined, false), /확인할 수 없어/);
});

test('footer counts orderable issues and other orderable products, and never says “price undecided” for priced drafts', () => {
  const slugs = issues.map((issue) => issue.slug);
  assert.equal(availabilityLine(slugs, new Map(), true, true), '월간 교재 12권 판매 준비 중 · 무료 교정 워크북 배포 중');
  const two = saleItems([row(slugs[0], { orderable: true, reason: null }), row(slugs[1], { orderable: true, reason: null }), row(slugs[2])]);
  assert.equal(availabilityLine(slugs, two, true, false), '월간 교재 2권 판매 중 · 10권 준비 중 · 무료 교정 워크북 배포 준비 중');
  const all = saleItems(slugs.map((slug) => row(slug, { orderable: true, reason: null })));
  assert.equal(availabilityLine(slugs, all, true, true), '월간 교재 12권 판매 중 · 계좌이체 · 무료 교정 워크북 배포 중');
  assert.equal(availabilityLine(slugs, all, false, true), '월간 교재 판매 정보 확인 중 · 무료 교정 워크북 배포 중');
  // Orderable Studio products outside the issues are counted; drafts and blocked ones are not.
  const extra = saleItems([row('diary-000001', { orderable: true, reason: null, category: 'diary' }), row('handwriting-000001'), row('bimoji-monthly-01')]);
  assert.equal(availabilityLine(slugs, extra, true, true), '월간 교재 12권 판매 준비 중 · 다른 상품 1개 판매 중 · 무료 교정 워크북 배포 중');
});

test('form values: depositor name, whole-won amounts and slugs', () => {
  assert.equal(depositorName('  홍  길동 '), '홍 길동');
  assert.equal(depositorName(' '), null);
  assert.equal(depositorName('x'.repeat(41)), null);
  assert.equal(wonAmount('1,500원'), 1500);
  for (const bad of ['0', '-1', '1.5', '', 'abc', '100000000']) assert.equal(wonAmount(bad), null, bad);
  assert.ok(validSlug('test-new-1'));
  for (const bad of ['ab', 'Bad', 'a--b', '-ab', 'ab-', 'a b', 'x'.repeat(64)]) assert.equal(validSlug(bad), false, bad);
});

test('covers: site assets as they are, uploads from the public bucket, nothing else', () => {
  const id = '0a0a0a0a-0000-4000-8000-000000000001';
  assert.equal(coverUrl('/covers/bimoji-monthly-01.jpg', 'https://x.supabase.co'), '/covers/bimoji-monthly-01.jpg');
  assert.equal(coverUrl(`products/${id}/c.jpg`, 'https://x.supabase.co/'), `https://x.supabase.co/storage/v1/object/public/product-covers/products/${id}/c.jpg`);
  for (const bad of ['https://evil.test/a.jpg', '/covers/../x', `products/${id}/../c.jpg`, 'javascript:alert(1)']) assert.equal(coverUrl(bad, 'https://x.supabase.co'), null, bad);
  assert.equal(coverUrl(`products/${id}/c.jpg`, undefined), null);
});

test('catalog lists: each category shows its own published products beyond the built-in issues, in display order', () => {
  const items = saleItems([row('bimoji-monthly-01'), row('handwriting-000002', { sort_order: 2 }), row('handwriting-000001', { sort_order: 2 }),
    row('handwriting-000003', { sort_order: 1 }), row('diary-000001', { category: 'diary' }), row('font-000001', { category: 'font' })]);
  assert.deepEqual(extraProducts(items, 'handwriting').map((item) => item.slug), ['handwriting-000003', 'handwriting-000001', 'handwriting-000002']);
  assert.deepEqual(extraProducts(items, 'diary').map((item) => item.slug), ['diary-000001']);
  assert.equal(saleItems([{ ...row('x'), category: undefined }]).get('x')!.category, 'handwriting'); // legacy rows default to handwriting
  assert.deepEqual([catalogPathFor('handwriting'), catalogPathFor('diary'), catalogPathFor('font')], ['/books', '/diaries', null]);
});

test('product URLs: issues keep /books, everything else is /products; generated slugs never wrap', () => {
  assert.equal(productPath('bimoji-monthly-07'), '/books/bimoji-monthly-07');
  assert.equal(productPath('diary-000001'), '/products/diary-000001');
  assert.equal(urlExample('diary'), '/products/diary-000001');
  for (const ok of ['diary-000001', 'handwriting-999999', 'diary-1000000']) assert.ok(generatedSlug.test(ok), ok);
  for (const bad of ['diary-00001', 'Diary-000001', 'bimoji-monthly-01', 'diary-000001-x']) assert.ok(!generatedSlug.test(bad), bad);
  assert.ok(validSlug('diary-1000000'));
  // Analytics: the new public routes count; query strings never; non-generated product slugs and other pages never.
  assert.equal(countablePath('/diaries'), '/diaries');
  assert.equal(countablePath('/products/diary-000001?ref=a#x'), '/products/diary-000001');
  for (const excluded of ['/products/test-workbook', '/products/diary-000001/x', '/products/', '/studio/products', '/demo/studio/populated/products', '/library', '/orders/abc'])
    assert.equal(countablePath(excluded), null, excluded);
});

const draft = (patch: Partial<ProductDraft> = {}): ProductDraft => ({ request: '0a0a0a0a-0000-4000-8000-000000000001', category: 'handwriting', title: 'Synthetic',
  description: '', price: '', order: '', ...emptyDetails, ...patch });

test('registration review: category, fields, diary details and double-mapped files are all reported, never guessed', () => {
  assert.deepEqual(draftIssues(draft(), 'workbook'), []);
  assert.deepEqual(draftIssues(draft({ title: ' ', description: 'x'.repeat(2001), price: '0', order: 'x' }), 'workbook').map((issue) => issue.field),
    ['title', 'description', 'price', 'order']);
  assert.deepEqual(draftIssues(draft({ category: '' }), undefined).map((issue) => issue.message), ['분류 없음']);
  assert.deepEqual(draftIssues(draft({ category: 'gone' }), undefined).map((issue) => issue.message), ['없는 분류']);
  assert.deepEqual(draftIssues(draft(), 'workbook', true).map((issue) => issue.field), ['category']);
  // Diary details only on diaries; not required there; validated when given.
  assert.deepEqual(draftIssues(draft({ duration: '12' }), 'workbook').map((issue) => issue.message), ['다이어리 정보는 다이어리 분류에만']);
  assert.deepEqual(draftIssues(draft({ category: 'diary' }), 'diary'), []);
  assert.deepEqual(draftIssues(draft({ category: 'font' }), 'font'), []); // a font draft may exist; SQL refuses publishing it
  const detail = productDetails(draft({ duration: '12', dated: 'dated', yearFrom: '2027', colour: ' 합성  초록 ' }), 'diary');
  assert.deepEqual(detail.values, { duration_months: 12, dated: true, year_from: 2027, month_from: null, year_to: null, month_to: null, colour: '합성 초록', issue_year: null, issue_month: null });
  assert.deepEqual(detailsPayload(detail.values, 'diary'), { duration_months: 12, dated: true, year_from: 2027, colour: '합성 초록' });
  assert.deepEqual(detailsPayload(detail.values, 'font'), {});
  // Ranges, months, duration consistency and issue fields, as in private.product_details.
  const fieldsOf = (patch: Partial<ProductDraft>, kind: 'diary' | 'workbook' = 'diary') => productDetails(draft(patch), kind).issues.map((issue) => issue.field);
  for (const [patch, field] of [[{ yearFrom: '2027' }, 'dated'], [{ dated: 'dated', yearTo: '2027' }, 'yearFrom'], [{ dated: 'dated', yearFrom: '2027', yearTo: '2026' }, 'yearTo'],
    [{ dated: 'dated', yearFrom: '2027', yearTo: '2040' }, 'yearTo'], [{ duration: '61' }, 'duration'], [{ colour: 'x'.repeat(41) }, 'colour'],
    [{ dated: 'dated', yearFrom: '2027', yearTo: '2027', monthFrom: '3' }, 'monthTo'], [{ dated: 'dated', yearFrom: '2027', monthFrom: '1', monthTo: '6' }, 'yearTo'],
    [{ dated: 'dated', yearFrom: '2027', yearTo: '2027', monthFrom: '6', monthTo: '1' }, 'monthTo'], [{ dated: 'dated', yearFrom: '2027', yearTo: '2027', monthFrom: '13', monthTo: '1' }, 'monthFrom'],
    [{ dated: 'dated', yearFrom: '2027', yearTo: '2027', monthFrom: '1', monthTo: '6', duration: '12' }, 'duration'],
    [{ dated: 'dated', yearFrom: '2027', yearTo: '2031', duration: '61' }, 'duration'], [{ dated: 'dated', yearFrom: '2027', yearTo: '2031', duration: '37' }, 'duration']] as const) {
    assert.deepEqual(fieldsOf(patch), [field], JSON.stringify(patch));
  }
  assert.deepEqual(fieldsOf({ dated: 'dated', yearFrom: '2027', yearTo: '2027', monthFrom: '1', monthTo: '6', duration: '6' }), []);
  assert.deepEqual(fieldsOf({ dated: 'dated', yearFrom: '2027', yearTo: '2031', duration: '60' }), []);
  assert.deepEqual(fieldsOf({ dated: 'dated', yearFrom: '2027', yearTo: '2031', duration: '38' }), []); // Dec 2027 → Jan 2031
  assert.deepEqual(fieldsOf({ dated: 'undated', duration: '60' }), []);
  assert.deepEqual(fieldsOf({ issueMonth: '1' }, 'workbook'), []);
  assert.deepEqual(fieldsOf({ issueYear: '2027', issueMonth: '1' }, 'workbook'), []);
  assert.deepEqual(fieldsOf({ issueYear: '2027' }, 'workbook'), ['issueMonth']);
  assert.deepEqual(fieldsOf({ issueMonth: '13' }, 'workbook'), ['issueMonth']);
  assert.deepEqual(fieldsOf({ issueMonth: '1' }, 'diary'), ['issueMonth']);
  assert.deepEqual(draftIssues(draft({ issueMonth: '1' }), 'workbook'), []);
  assert.deepEqual(diaryFacts({ durationMonths: 12, dated: true, yearFrom: 2027, yearTo: 2028, colour: '합성 초록' }), ['날짜형 · 2027–2028년', '1년(12개월) 분량', '색상 합성 초록']);
  assert.deepEqual(diaryFacts({ durationMonths: 6, dated: true, yearFrom: 2027, monthFrom: 1, yearTo: 2027, monthTo: 6, colour: null }), ['날짜형 · 2027년 1월–6월', '6개월 분량']);
  assert.deepEqual(diaryFacts({ durationMonths: null, dated: false, yearFrom: null, yearTo: null, colour: null }), ['만년형 (날짜를 직접 적어 언제든 시작)']);
  assert.deepEqual([...doubleMapped(['p0', null, 'p0', 'p1'])], ['p0']);
  assert.equal(parsePrice(''), null);
  assert.equal(parsePrice('1,500'), 1500);
  assert.equal(parseOrder(''), 1000);
  assert.equal(coverIssue({ type: 'image/gif', size: 10 }), '표지는 JPEG·PNG·WebP');
  assert.equal(coverIssue({ type: 'image/jpeg', size: 3 * 1024 * 1024 }), '표지 2MB 초과');
  assert.equal(pdfIssue({ type: 'text/plain', size: 10, name: 'a.txt' }), 'PDF 파일이 아님');
  assert.equal(pdfIssue({ type: '', size: 10, name: 'A.PDF' }), null);
});

test('Studio readiness adds description, cover and an active payment account when known', () => {
  const product = { slug: 'p', title: 'P', status: 'draft' as const, price_krw: 1500, has_asset: true, asset_version_id: 'a',
    asset_check: { ok: true, checked_at: '2026-12-11T00:00:00Z' }, orders_created: 0, confirmed_count: 0, confirmed_krw: 0, verified_downloads: 0 };
  const notice = { id: 'n', activated_at: '2026-12-11T00:00:00Z' };
  const notices = { purchase: notice, download: notice };
  assert.equal(readiness(product, notices).ready, true);
  const none = readiness(product, notices, { description: false, cover: false, accounts: 0 });
  assert.deepEqual(none.checks.filter((check) => !check.ok).map((check) => check.missing), ['소개 없음', '표지 없음', '사용 중인 입금 계좌 없음']);
  assert.equal(readiness(product, notices, { description: true, cover: true, accounts: null }).checks.at(-1)!.missing, '입금 계좌 확인 불가');
  assert.equal(readiness(product, notices, { description: true, cover: true, accounts: 1 }).ready, true);
});

test('Studio paths: settings tabs, product registration pages and safe returns', () => {
  assert.deepEqual(settingsNavFor('/studio').map((item) => item.href), ['/studio/settings/site', '/studio/settings/security', '/studio/settings/payment-accounts', '/studio/settings/payments', '/studio/settings/categories', '/studio/settings/seller', '/studio/settings/assistant', '/studio/settings/policies', '/studio/settings/legal', '/studio/settings/notices', '/studio/settings/languages', '/studio/settings/search', '/studio/settings/holidays', '/studio/settings/privacy', '/studio/settings/readiness']);
  const products = studioNavFor('/studio').find((item) => item.href === '/studio/products')!;
  assert.ok(products.current('/studio/products/bulk'));
  assert.ok(!studioNavFor('/studio')[0].current('/studio/products'));
  for (const path of ['/studio/settings/payment-accounts', '/studio/settings/categories', '/studio/products/new', '/studio/products/bulk']) assert.equal(safeStudioPath(path), path);
  // A slug-shaped path is one product's edit route (authorized and looked up on the page); deeper or odd paths are not.
  assert.equal(safeStudioPath('/studio/products/evil'), '/studio/products/evil');
  for (const path of ['/studio/products/evil/x', '/studio/products/', '/studio/products/a%2Fb', '/studio/products/..']) assert.equal(safeStudioPath(path), '/studio');
  assert.equal(auditLabel('payment_account_updated'), '입금 계좌 정보 변경');
});

test('Studio product list state: only known keys survive a drawer save, the path never leaves /studio/products', async () => {
  const { productListQuery, productsReturnUrl, safeStudioPath } = await import('../lib/admin/paths.ts');
  // An open drawer returns to its edit route; the default tab and default period are omitted.
  assert.equal(productsReturnUrl('?category=diary&colour=sage&edit=diary-000001&tab=pdf', { saved: 'price' }),
    '/studio/products/diary-000001?category=diary&colour=sage&tab=pdf&saved=price');
  assert.equal(productsReturnUrl('?category=diary&edit=diary-000001&tab=basic&range=30d'), '/studio/products/diary-000001?category=diary');
  // Forged slugs, tabs, extra keys and reserved page names never reach the path.
  assert.equal(productsReturnUrl('?edit=../../admin&tab=evil&next=https://x.test&range=7d', { error: 'CN_PRICE_INVALID' }),
    '/studio/products?range=7d&error=CN_PRICE_INVALID');
  assert.equal(productsReturnUrl('?edit=bulk'), '/studio/products');
  assert.equal(productsReturnUrl('?edit=//evil.example'), '/studio/products');
  assert.equal(productsReturnUrl(null), '/studio/products');
  assert.equal(productsReturnUrl(`?colour=${'x'.repeat(81)}`), '/studio/products');
  assert.equal(productsReturnUrl('?page=0&status=published'), '/studio/products?status=published');
  assert.equal(productListQuery({ edit: 'a', tab: 'pdf', from: '2026-12-01', to: '2026-12-11' }, ['edit', 'tab']).toString(), 'from=2026-12-01&to=2026-12-11');
  // The second-factor return accepts one product's edit route, never a reserved page as a slug or anything outside Studio.
  assert.equal(safeStudioPath('/studio/products/diary-000001'), '/studio/products/diary-000001');
  assert.equal(safeStudioPath('/studio/products/diary-000001?tab=pdf'), '/studio');
  assert.equal(safeStudioPath('/studio/products/Diary_1'), '/studio');
  assert.equal(safeStudioPath('https://evil.example/studio/products/x'), '/studio');
  assert.equal(safeStudioPath('/studio/products/bulk'), '/studio/products/bulk');
});
