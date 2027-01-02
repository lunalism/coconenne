// Account closure, seller phone, refund deadlines, retention and readiness in the browser (DEC-101 to DEC-104), against the local
// mock only: one synthetic Google account, synthetic orders. SQL rules are in database.test.ts and tests/postgres.
import { expect, test, type Browser, type Page } from './support/browser-test';
import { totp } from './support/totp.mjs';

const app = 'http://127.0.0.1:3277', offApp = 'http://127.0.0.1:3278', demo = 'http://127.0.0.1:3275', en = 'http://127.0.0.1:3279';
const mock = 'http://127.0.0.1:54329';
const control = (body: object) => fetch(`${mock}/__control`, { method: 'POST', body: JSON.stringify(body) });
const state = async () => (await fetch(`${mock}/__state`)).json();
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const calls = async (name: string) => ((await state()).rpc as { name: string }[]).filter((call) => call.name === name).length;
const widths = [1440, 1024, 768, 390, 320];

test.beforeEach(async () => {
  await control({ provider: 'google', resetMfa: true, grant: null, withOrder: false, consent: true, products: [], rpc: [], authorize: [], shop: 'reset', compliance: 'reset', locales: 'reset', expireSessions: true });
});
test.afterAll(async () => { await control({ shop: 'reset', compliance: 'reset', consent: false, grant: null, resetMfa: true, expireSessions: true }); });

async function signIn(browser: Browser, next = '/account', base = app) {
  const context = await browser.newContext({ baseURL: base, viewport: { width: 1024, height: 900 } });
  const page = await context.newPage();
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL((url) => url.pathname === next);
  return { context, page };
}
async function operator(browser: Browser) {
  const { context, page } = await signIn(browser, '/library');
  await control({ grant: { enroll_until: new Date(Date.now() + 30 * 60_000).toISOString(), revoked: false } });
  await page.goto('/studio');
  await page.getByLabel('인증 앱 이름').fill('compliance test');
  await page.getByRole('button', { name: '인증 앱 등록 시작' }).click();
  await page.getByLabel('인증 앱의 6자리 코드').fill(totp((await page.getByTestId('totp-secret').innerText()).trim()));
  await page.getByRole('button', { name: '등록 확인' }).click();
  await expect(page).toHaveURL(`${app}/studio`);
  return { context, page };
}
async function confirmClosure(page: Page) {
  const form = page.locator('[data-close-form]');
  const go = form.getByRole('button', { name: '탈퇴 계속하기' });
  await expect(go).toBeDisabled();
  for (const box of await form.getByRole('checkbox').all()) { await expect(box).not.toBeChecked(); await box.check(); }
  await go.click();
  await expect(form.getByRole('heading', { name: '정말 탈퇴할까요?' })).toBeFocused();
}
const seeded = async () => { await control({ shop: { seed: 'two', seedRefunds: true } }); return (await state()).shop.refundSeed as Record<string, string>; };

test('CLOSE-WEB-01: an account without purchases closes; the same Google account then starts empty under a new id', async ({ browser }) => {
  await control({ compliance: { closureSwitch: true } });
  const { context, page } = await signIn(browser);
  await expect(page.locator('main')).toContainText('reader@example.test');
  await expect(page.locator('main')).toContainText('Google 계정');
  await expect(page.getByRole('navigation', { name: '내 계정' }).getByRole('link')).toHaveText(['구매한 상품·주문', '환불 내역', '계정 설정']);
  await page.getByRole('link', { name: '회원 탈퇴 안내 보기' }).click();
  await expect(page.locator('[data-close-account]')).toContainText('이미 내려받은 파일은 이용 라이선스 안에서 계속 쓸 수 있습니다');
  await expect(page.locator('[data-not-received]')).toHaveCount(0);
  await expect(page.locator('main input[type=password]')).toHaveCount(0);
  await confirmClosure(page);
  await page.getByRole('button', { name: '탈퇴하기' }).click();
  await page.waitForURL(/\/account\/closed\?state=done/);
  await expect(page.locator('h1')).toHaveText('탈퇴했습니다');
  const after = await state();
  expect(after.compliance.closures).toHaveLength(1);
  expect(after.compliance.removals).toEqual([{ user: '00000000-0000-4000-8000-000000000001', soft: true, failed: false }]);
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith('sb-') && cookie.value)).toEqual([]);
  await page.goto('/library');
  await expect(page).toHaveURL(/\/login\?next=%2Flibrary/);
  await context.close();
  const again = await signIn(browser, '/library');
  await expect(again.page.locator('main')).toContainText('서재에 표시할 주문이 없습니다');
  expect((await state()).compliance.account.id).not.toBe('00000000-0000-4000-8000-000000000001');
  await again.context.close();
});

test('CLOSE-WEB-02: a buyer sees what is not downloaded and what is open; every device ends; nothing comes back on re-joining', async ({ browser }) => {
  const seed = await seeded();
  await control({ compliance: { closureSwitch: true } });
  const other = await signIn(browser, '/library');
  const { context, page } = await signIn(browser);
  await expect(other.page.locator('[data-library-order]')).toHaveCount(7);
  await page.goto('/account/close');
  await expect(page.locator('[data-not-received]')).toContainText('아직 내려받지 않은 상품이 1개 있습니다');
  await expect(page.locator(`[data-not-received] a[href="/orders/${seed.paid_open}"]`)).toBeVisible();
  await expect(page.locator('main')).toContainText('환불 처리 중인 주문: 탈퇴한 뒤에도 끝까지 처리합니다');
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); expect(await overflow(page), `close ${width}`).toBe(0); }
  await confirmClosure(page);
  // An order changes in the other window: the confirmation no longer matches what was shown, so nothing is closed.
  await other.page.goto(`/orders/${seed.paid_open}`);
  await other.page.locator('[data-refund-form]').getByRole('checkbox').check();
  await other.page.getByRole('button', { name: '환불 요청하기' }).click();
  await expect(other.page.locator('[data-refund-status="requested"]')).toBeVisible();
  await page.getByRole('button', { name: '탈퇴하기' }).click();
  await expect(page.locator('[data-close-form]').getByRole('alert')).toContainText('주문 상태가 바뀌었습니다');
  expect((await state()).compliance.closures).toHaveLength(0);
  await page.getByRole('link', { name: '화면 새로 고침' }).click();
  await expect(page.locator('[data-not-received]')).toHaveCount(0);
  await confirmClosure(page);
  await page.getByRole('button', { name: '탈퇴하기' }).dblclick();
  await page.waitForURL(/\/account\/closed\?state=done&refund=1/);
  await expect(page.locator('main')).toContainText('처리 중이던 환불은 끝까지 진행합니다');
  expect((await state()).compliance.closures).toHaveLength(1);
  // The other device: no library, no order, no download.
  await other.page.goto(`/orders/${seed.paid_received}`);
  await expect(other.page).toHaveURL(/\/login/);
  // Records stay as they were, under the old account.
  const kept = (await state()).shop;
  expect(kept.shopOrders).toHaveLength(7);
  expect(kept.refunds.filter((row: { state: string }) => ['requested', 'reviewing', 'approved'].includes(row.state))).toHaveLength(4);
  await context.close(); await other.context.close();
  const again = await signIn(browser, '/library');
  await expect(again.page.locator('main')).toContainText('서재에 표시할 주문이 없습니다');
  expect((await again.page.goto(`/orders/${seed.paid_received}`))?.status()).toBe(404);
  await again.context.close();
});

test('CLOSE-WEB-06: boxes ticked before the page is ready count once it is', async ({ browser }) => {
  await seeded();
  await control({ compliance: { closureSwitch: true } });
  const { context, page } = await signIn(browser);
  let go = () => {}; const held = new Promise<void>((resolve) => { go = resolve; });
  await page.route('**/_next/static/chunks/*.js', async (route) => { await held; await route.continue(); });
  await page.goto('/account/close', { waitUntil: 'commit' });
  const form = page.locator('[data-close-form]'), boxes = form.getByRole('checkbox');
  await expect(boxes).toHaveCount(3);
  for (const box of await boxes.all()) await box.check();
  go();
  await expect(form.getByRole('button', { name: '탈퇴 계속하기' })).toBeEnabled();
  for (const box of await boxes.all()) await expect(box).toBeChecked();
  await context.close();
});

test('CLOSE-WEB-03: an older sign-in signs in again first; a failed removal ends access anyway and finishes later', async ({ browser }) => {
  await seeded();
  await control({ compliance: { closureSwitch: true, closureFail: true } });
  const { context, page } = await signIn(browser);
  await control({ ageSessions: true, authorize: [] });
  await page.goto('/account/close');
  await expect(page.locator('[data-close-form]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Google로 다시 로그인' }).click();
  await expect.poll(async () => (await state()).authorize[0]?.prompt).toBe('select_account');
  await expect(page.locator('[data-close-form]')).toBeVisible(); // back on the same page, signed in just now
  await confirmClosure(page);
  await page.getByRole('button', { name: '탈퇴하기' }).click();
  await page.waitForURL(/state=pending/);
  await expect(page.locator('h1')).toHaveText('이용을 끝냈습니다');
  expect((await state()).compliance.closures[0]).toMatchObject({ state: 'access_ended', attempts: 1, last_error: 'auth_error' });
  // Signing in again finishes the removal instead of opening the old account.
  await control({ compliance: { closureFail: false } });
  await page.goto('/login?next=%2Flibrary');
  await page.getByRole('button', { name: 'Google로 계속하기' }).click();
  await page.waitForURL(/\/account\/closed\?state=again/);
  expect((await state()).compliance.closures[0]).toMatchObject({ state: 'completed', last_error: null });
  await context.close();
});

test('CLOSE-WEB-04: off by default; refused by the server on a deployment without the switch, for an operator, and signed out', async ({ browser, request }) => {
  await control({ shop: { seller: { support_email: 'help@example.test' } } });
  for (const path of ['/account', '/account/close', '/account/refunds']) {
    const out = await request.get(app + path, { maxRedirects: 0 });
    expect([out.status(), out.headers().location]).toEqual([307, `/login?next=${encodeURIComponent(path)}`]);
  }
  const { context, page } = await signIn(browser, '/account/close');
  await expect(page.locator('[data-close-unavailable]')).toContainText('help@example.test'); // the database switch is off
  await expect(page.locator('[data-close-form]')).toHaveCount(0);
  await control({ compliance: { closureSwitch: true } });
  await page.goto('/account/close');
  await confirmClosure(page);
  // The same request sent to a deployment whose switch is off: the page offers nothing there and the action refuses by itself.
  let sent: { headers: Record<string, string>; body: Buffer } | null = null;
  await page.route('**/account/close', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    sent = { headers: await route.request().allHeaders(), body: route.request().postDataBuffer()! };
    return route.abort();
  });
  await page.getByRole('button', { name: '탈퇴하기' }).click();
  await expect.poll(() => sent !== null).toBe(true);
  const { headers, body } = sent!;
  const replay = await fetch(`${offApp}/account/close`, { method: 'POST', body: new Uint8Array(body), redirect: 'manual',
    headers: { 'content-type': headers['content-type'], 'next-action': headers['next-action'], accept: headers.accept, cookie: headers.cookie, origin: offApp } });
  expect(await replay.text()).toContain('CN_CLOSURE_DISABLED');
  expect(await calls('close_account')).toBe(0);
  await context.close();

  const studio = await operator(browser);
  await studio.page.goto('/account/close');
  await expect(studio.page.locator('[data-close-operator]')).toContainText('운영자 계정은 탈퇴할 수 없습니다');
  await expect(studio.page.locator('[data-close-form]')).toHaveCount(0);
  await studio.context.close();
});

test('SELLER-WEB-01: the phone number is missing until it is saved, then appears everywhere; in every language as it is dialled in Korea', async ({ browser, request }) => {
  await control({ shop: { seed: 'two', seller: { business_name: '합성상점 코코', support_email: 'help@example.test', privacy_officer: '합성 담당자' } } });
  const { context, page } = await operator(browser);
  const footer = async (path: string) => (await request.get(path)).text();
  expect(await footer(`${en}/`)).not.toContain('href="tel:');
  await page.goto('/studio/settings/seller');
  await expect(page.locator('[data-phone-missing]')).toContainText('판매 준비 미완료');
  await page.getByLabel('고객 문의 전화').fill('010-0000-0000');
  await page.getByLabel('고객 문의 전화').blur();
  await expect(page.getByText('예시 번호는 저장할 수 없습니다').first()).toBeVisible();
  await page.getByLabel('고객 문의 전화').fill('07000000001');
  await page.getByLabel('영문 상호 (선택)').fill('Synthetic Shop');
  await page.getByRole('button', { name: '영어 화면' }).click();
  await expect(page.locator('[data-footer-preview="en"]')).toContainText('070-0000-0001');
  await page.getByRole('button', { name: '변경 내용 확인' }).click();
  await expect(page.locator('[data-seller-review]')).toContainText('비어 있음');
  await expect(page.locator('[data-seller-review]')).toContainText('070-0000-0001');
  expect(await calls('studio_seller_settings_save')).toBe(0);
  await page.setViewportSize({ width: 320, height: 900 });
  expect(await overflow(page), 'review 320').toBe(0);
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.getByRole('button', { name: '계속 고치기' }).click();
  await page.getByRole('button', { name: '변경 내용 확인' }).click();
  await page.getByRole('button', { name: '공개 정보 저장' }).click();
  await expect(page.getByRole('status').filter({ hasText: '공개 정보를 저장했습니다' })).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-phone-missing]')).toHaveCount(0);
  await page.locator('[data-seller-history] summary').click();
  await expect(page.locator('[data-seller-history]')).toContainText('070-0000-0001');
  for (const path of ['/', '/terms', '/privacy', '/refund', '/books']) expect(await footer(en + path), path).toContain('070-0000-0001');
  for (const path of ['/en', '/en/terms', '/en/refund']) {
    const html = await footer(en + path);
    expect(html, path).toContain('070-0000-0001');
    expect(html, path).toContain('Synthetic Shop');
    expect(html, path).toContain('href="tel:07000000001"');
  }
  expect(await footer(`${en}/privacy`)).toContain('합성 담당자');
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); 
    expect(await overflow(page), `seller ${width}`).toBe(0);
  }
  await context.close();
  const customer = await signIn(browser, '/library'); // no grant in this session: MFA first, never the settings
  await customer.page.goto('/studio/settings/seller');
  await expect(customer.page).not.toHaveURL(/settings\/seller/);
  await customer.context.close();
  await control({ grant: null, resetMfa: true });
  const plain = await signIn(browser, '/library');
  for (const path of ['seller', 'holidays', 'privacy', 'readiness']) expect((await plain.page.goto(`/studio/settings/${path}`))?.status(), path).toBe(403);
  await plain.context.close();
});

test('SELLER-WEB-02: the operator is told that the mail-order number is missing; once saved, three languages show it with the official check, and a missing phone says so', async ({ browser, request }) => {
  await control({ shop: { seed: 'two', sellerPending: ['support_phone', 'support_email', 'support_hours'], seller: { business_name: '합성상점 코코', business_number: '000-00-00000', support_email: 'help@example.test' } } });
  const { context, page } = await operator(browser);
  const read = async (path: string) => (await request.get(en + path)).text();
  await page.goto('/studio/settings/seller');
  await expect(page.locator('[data-mail-order-missing]')).toContainText('신고증에 적힌 번호');
  expect(await read('/')).not.toContain('ftc.go.kr');
  await page.getByLabel('통신판매업 신고번호').fill('2000-합성구-0001');
  await page.getByRole('button', { name: '변경 내용 확인' }).click();
  await page.getByRole('button', { name: '공개 정보 저장' }).click();
  await expect(page.getByRole('status').filter({ hasText: '공개 정보를 저장했습니다' })).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-mail-order-missing]')).toHaveCount(0);
  for (const [path, phone] of [['/', '대표전화 (준비중)'], ['/en', 'General inquiries (Coming soon)'], ['/ja', '代表電話 （準備中）']]) {
    const html = await read(path);
    expect(html, path).toContain('2000-합성구-0001');
    expect(html, path).toContain('https://www.ftc.go.kr/bizCommPop.do?wrkr_no=0000000000');
    expect(html, path).toContain(phone);
    expect(html, path).toContain('mailto:help@example.test');
  }
  await context.close();
});

test('SELLER-WEB-03: nothing saved about the report is 미확인; a finished report without its number is warned about; 판매 준비 says the same', async ({ browser }) => {
  await control({ shop: { seed: 'two', filing: null, seller: { business_name: '합성상점 코코', support_email: 'help@example.test' } } });
  const { context, page } = await operator(browser), filing = page.locator('[data-filing]'), row = (key: string) => page.locator(`[data-readiness-row="${key}"]`);
  await page.goto('/studio/settings/seller');
  await expect(filing).toHaveAttribute('data-filing', 'unknown');
  await expect(filing.locator('[data-filing-state]')).toHaveText('미확인');
  await expect(filing.locator('select')).toHaveValue('');
  await expect(page.locator('[data-missing]')).toContainText('신고 기관'); await expect(page.locator('[data-missing]')).toContainText('개인정보 보호책임자');
  await filing.getByRole('button', { name: '상태 저장' }).click(); // nothing chosen: the browser asks for a choice
  expect(await calls('studio_seller_filing_save')).toBe(0);
  await page.goto('/studio/settings/readiness');
  await expect(row('신고 기관')).toHaveAttribute('data-state', 'todo');
  await expect(row('통신판매업 신고 진행 상태')).toHaveAttribute('data-state', 'check');
  await expect(row('상호')).toHaveAttribute('data-state', 'check'); await expect(row('상호')).toContainText('시험용으로 보이는 값');
  await expect(row('운영 사이트의 사업자 정보')).toContainText('시험용 화면');
  await page.goto('/studio/settings/seller');
  await filing.locator('select').selectOption('reported');
  await filing.getByRole('button', { name: '상태 저장' }).click();
  await page.waitForURL(/saved=filing/);
  await expect(filing.locator('[data-filing-state]')).toHaveText('신고 완료');
  await expect(filing.locator('[data-filing-number]')).toHaveText('비어 있음');
  await expect(filing.locator('[data-filing-problem]')).toContainText('신고번호와 신고 기관');
  await expect(page.locator('[data-seller-notice="filing"]')).toBeVisible();
  await control({ shop: { seller: { mail_order_number: '2000-합성구-0001', registration_authority: '합성구청' } } });
  await page.reload();
  await expect(page.locator('[data-filing-problem], [data-seller-notice="filing"]')).toHaveCount(0);
  await control({ shop: { seller: { representative: '합성 대표자', business_number: '000-00-00001', address: '합성시 1', support_phone: '02-000-0001', privacy_officer: '합성 담당자', privacy_email: 'privacy@example.test' } } });
  await page.reload();
  await expect(page.getByText('필수 공개 항목을 모두 입력했습니다.')).toBeVisible(); await expect(page.locator('[data-seller-made]')).toContainText('판매 준비에서는 완료로 세지 않습니다');
  await page.goto('/studio/settings/readiness');
  await expect(row('통신판매업 신고 진행 상태')).toHaveAttribute('data-state', 'done'); await expect(row('사업자등록번호')).toHaveAttribute('data-state', 'check');
  await expect(page.locator('[data-readiness]')).toHaveAttribute('data-readiness', 'open');
  await context.close();
});

test('SELLER-WEB-04: the whole footer before it is public: three languages, whose words stand in, the assistant beside the main number, and a phone’s width', async ({ browser, request }) => {
  const number = '070-0000-0002', words = { visible: true, phone: number, name_ko: '코코', name_en: 'COCO', name_ja: 'ココ', hours_ko: null, hours_en: null, hours_ja: null, notice_ko: '합성 안내', notice_en: 'Synthetic notice', notice_ja: '合成のご案内' };
  await control({ shop: { seed: 'two', filing: null, ai: [{ id: 1, data: words, note: null, restored_from: null, at: new Date().toISOString() }], seller: { business_name: '합성상점 코코', business_name_en: 'Synthetic Shop', business_number: '000-00-00001', mail_order_number: '2000-합성구-0001',
    registration_authority: '합성구청', address: '합성시 1', support_phone: '02-000-0001', support_email: 'help@example.test', support_hours: '평일 10시 | Weekdays 10:00 | 平日10時', closed_days: '주말' } } });
  const { context, page } = await operator(browser), shown = page.locator('[data-footer-preview]'), from = (key: string, n: number) => page.locator(`[data-language-source="${key}"] td`).nth(n);
  await page.goto('/studio/settings/seller');
  for (const [name, code, business, hours] of [['한국어 화면', 'ko', '합성상점 코코', '평일 10시'], ['영어 화면', 'en', 'Synthetic Shop', 'Weekdays 10:00'], ['일본어 화면', 'ja', 'Synthetic Shop', '平日10時']] as const) {
    await page.getByRole('button', { name }).click();
    await expect(shown).toHaveAttribute('data-footer-preview', code);
    for (const text of [business, hours, '주말', '2000-합성구-0001', '합성구청', number, words[`notice_${code}`]]) await expect(shown, code).toContainText(text);
    await expect(shown.locator('a[href="tel:020000001"]')).toHaveCount(1); await expect(shown.locator('a[href="tel:07000000002"]')).toHaveCount(1); await expect(shown.locator('a[href="mailto:help@example.test"]')).toHaveCount(1);
    await expect(shown.locator('[data-business-check]')).toHaveAttribute('href', 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=0000000001');
  }
  await expect(from('business_name', 0)).toHaveText('입력한 값'); await expect(from('business_name', 1)).toHaveText('영어로 대신');
  await expect(from('address', 0)).toHaveText('한국어로 대신'); await expect(from('address', 1)).toHaveText('한국어로 대신'); await expect(from('representative', 1)).toHaveText('나오지 않음');
  await page.getByRole('button', { name: '휴대전화 너비' }).click();
  expect((await shown.boundingBox())!.width).toBeLessThanOrEqual(320);
  // The number is public and no published policy speaks of it; the other switch is named, and is not touched.
  await expect(page.locator('[data-seller-notice="ai-policy"]')).toContainText('개인정보 처리방침');
  await expect(page.locator('[data-ai-lookup]')).toContainText('번호 공개: 켜짐');
  for (const width of widths) { await page.setViewportSize({ width, height: 900 }); expect(await overflow(page), String(width)).toBe(0); }
  await page.goto('/studio/settings/assistant');
  await expect(page.locator('[data-mcp-number="on"]')).toContainText('켜짐');
  expect(await calls('studio_seller_settings_save')).toBe(0);
  // Hidden: the number is gone from every language, the main number stays.
  await control({ shop: { ai: [{ id: 2, data: { ...words, visible: false }, note: null, restored_from: null, at: new Date().toISOString() }] } });
  await page.goto('/studio/settings/seller');
  await expect(shown).not.toContainText(number); await expect(shown).toContainText('02-000-0001'); await expect(page.locator('[data-seller-notice="ai-policy"]')).toHaveCount(0);
  for (const path of ['/', '/en', '/ja']) expect(await (await request.get(en + path)).text(), path).not.toContain(number);
  await context.close();
});

test('DEADLINE-WEB-01: urgent refunds first; a withdrawal before receipt cannot be refused; the delay reason keeps the deadline', async ({ browser }) => {
  const seed = await seeded();
  const { context, page } = await operator(browser);
  // The defect report needs a decision.
  await page.goto('/studio');
  await expect(page.locator('[data-refund-metrics]')).toContainText('기한 초과');
  await page.goto('/studio/refunds?state=needs_check');
  await expect(page.locator('[data-refund-row]')).toHaveCount(1);
  await page.goto(`/studio/orders/${seed.requested}`);
  await expect(page.locator('#refund [data-deadline]').first()).toContainText('부터 3영업일 (환불을 요청한 날)');
  await expect(page.locator('[data-refund-must]')).toContainText('거절할 수 없습니다');
  await expect(page.locator('[data-refund-op="reject"]')).toHaveCount(0);
  const due = await page.locator('#refund [data-deadline] strong').first().innerText();
  await page.locator('[data-refund-op="hold"] textarea').fill('TEST ONLY 계좌 확인 중');
  await page.getByRole('button', { name: '사유 저장' }).click();
  await expect(page.getByRole('status').filter({ hasText: '지연 사유를 저장했습니다' })).toBeVisible();
  await expect(page.locator('#refund')).toContainText('TEST ONLY 계좌 확인 중');
  await expect(page.locator('#refund [data-deadline] strong').first()).toHaveText(due);
  await page.goto(`/studio/orders/${seed.reviewing}`);
  await expect(page.locator('[data-refund-op="reject"]')).toHaveCount(1); // a defect report after receipt is decided on its merits
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/studio', '/studio/refunds', `/studio/orders/${seed.requested}`]) { await page.goto(path); expect(await overflow(page), `${path} ${width}`).toBe(0); }
  }
  await context.close();
});

test('CLOSED-REFUND-WEB: a former customer\u2019s refund asked for by message is recorded from the day it arrived', async ({ browser }) => {
  const seed = await seeded();
  await control({ compliance: { closureSwitch: true } });
  const customer = await signIn(browser, '/account/close');
  await confirmClosure(customer.page);
  await customer.page.getByRole('button', { name: '탈퇴하기' }).click();
  await customer.page.waitForURL(/account\/closed/);
  await customer.context.close();
  const { context, page } = await operator(browser);
  await page.goto(`/studio/orders/${seed.paid_open}`);
  const form = page.locator('[data-refund-op="open-closed"]');
  await form.getByLabel('요청을 받은 시각 (한국 시간)').fill(new Date(Date.now() + 9 * 3600_000 - 60_000).toISOString().slice(0, 16));
  await form.getByLabel(/요청 내용/).fill('TEST ONLY 이메일 요청, 주문번호와 입금자 확인');
  await form.getByRole('checkbox').check();
  await form.getByRole('button', { name: '환불 요청 등록' }).click();
  await expect(page.getByRole('status').filter({ hasText: '탈퇴한 회원의 환불 요청을 등록했습니다' })).toBeVisible();
  await expect(page.locator('#refund')).toContainText('탈퇴 후 요청을 받은 날');
  await page.goto('/studio/settings/privacy');
  await expect(page.locator('[data-closure="completed"]')).toHaveCount(1);
  await context.close();
});

test('SETTINGS-WEB-01: holidays, retention check without deletion, closure retry and the readiness list', async ({ browser }) => {
  await control({ shop: { seed: 'two', seedRefunds: true, seller: { support_email: 'help@example.test' } }, compliance: { closureSwitch: true, closureFail: true } });
  const customer = await signIn(browser, '/account/close');
  await confirmClosure(customer.page);
  await customer.page.getByRole('button', { name: '탈퇴하기' }).click();
  await customer.page.waitForURL(/state=pending/);
  await customer.context.close();
  // The operator is another synthetic account: the closed one can no longer sign in.
  await control({ compliance: { closureFail: false, account: { id: '00000000-0000-4000-8000-0000000000aa', created_at: '2026-11-01T00:00:00.000Z' } } });
  const { context, page } = await operator(browser);
  await page.goto('/studio/settings/privacy');
  await expect(page.locator('[data-retention="off"]')).toContainText('파기 기능 꺼짐');
  await expect(page.locator('[data-privacy]')).toContainText('자동 점검은 등록하지 않았습니다');
  await page.getByRole('button', { name: '지금 점검하기 (삭제 없음)' }).click();
  await expect(page.getByRole('status').filter({ hasText: '지운 자료는 없습니다' })).toBeVisible();
  await page.getByRole('button', { name: '이어서 처리' }).click();
  await expect(page.getByRole('status').filter({ hasText: '탈퇴 처리를 마쳤습니다' })).toBeVisible();
  await expect(page.locator('[data-closure="completed"]')).toHaveCount(1);

  await page.goto('/studio/settings/holidays');
  await page.getByLabel('날짜').fill('2027-06-10');
  await page.getByLabel('이름').fill('합성 임시공휴일');
  await page.getByRole('button', { name: '공휴일 추가' }).click();
  await expect(page.getByRole('status').filter({ hasText: '공휴일을 추가했습니다' })).toBeVisible();
  const next = page.locator('[data-holiday-year="2028"]');
  await next.getByLabel(/확인한 자료/).fill('합성 2028년 월력요항');
  await next.getByRole('checkbox').check();
  await next.getByRole('button', { name: '2028년 확인 완료' }).click();
  await expect(next).toContainText('확인 완료');

  await page.goto('/studio/settings/readiness');
  await expect(page.locator('[data-readiness-row="고객 문의 전화"]')).toHaveAttribute('data-state', 'todo');
  await expect(page.locator('main')).toContainText('법적 요건을 충족했다는 보증은 아닙니다');
  const row = page.locator('[data-readiness-row="card_sandbox"]');
  await expect(row).toHaveAttribute('data-state', 'check');
  await row.locator('summary').click();
  await row.getByRole('combobox', { name: '상태' }).selectOption('preparing');
  await row.getByRole('textbox', { name: /메모/ }).fill('합성 메모');
  await row.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('[data-readiness-row="card_sandbox"]')).toHaveAttribute('data-state', 'preparing');
  await expect(page.locator('[data-readiness-row="card_sandbox"]')).toContainText('직접 기록');
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['holidays', 'privacy', 'readiness']) { await page.goto(`/studio/settings/${path}`); expect(await overflow(page), `${path} ${width}`).toBe(0); }
  }
  await context.close();
});

test('SETTINGS-WEB-02: the review copy shows every state of the new pages with its buttons disabled', async ({ page }) => {
  for (const scenario of ['populated', 'empty', 'error']) for (const path of ['settings/holidays', 'settings/privacy', 'settings/readiness', 'refunds']) {
    expect((await page.goto(`${demo}/demo/studio/${scenario}/${path}`))?.status(), `${scenario} ${path}`).toBe(200);
    if (scenario === 'error') await expect(page.locator('main [role=alert]').first()).toContainText('불러오지 못했습니다');
    for (const button of await page.locator('main form button[type=submit]').filter({ hasNotText: '적용' }).all()) await expect(button).toBeDisabled();
  }
});

test('ACCOUNT-WEB-01: account pages at every width, by keyboard, and the free-use note beside free downloads', async ({ browser, request }) => {
  await seeded();
  const { context, page } = await signIn(browser);
  await page.goto('/account/refunds');
  await expect(page.locator('[data-refund]')).toHaveCount(5);
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    for (const path of ['/account', '/account/refunds', '/account/close', '/account/closed?state=done&deposit=1&refund=1', '/library']) { await page.goto(path); expect(await overflow(page), `${path} ${width}`).toBe(0); }
  }
  await page.goto('/account');
  await page.getByRole('link', { name: '회원 탈퇴 안내 보기' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${app}/account/close`);
  await context.close();
  expect(await (await request.get(`${app}/free-workbook`)).text()).toContain('수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다');
  // Korean only, like My library: the English address says so and leads there.
  expect(await (await request.get(`${en}/en/account`)).text()).toContain('href="/account"');
});
