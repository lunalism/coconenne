import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isGoogleOAuthSession, safeNextPath, siteOriginFrom, supabaseConfigFrom, viewerFromUser } from '../lib/auth/policy.ts';
import { errorCode, errorMessage, errorStatus } from '../lib/commerce/errors.ts';
import { safeStudioPath, studioMfaPath, studioNav, studioPath, studioSecurityPath } from '../lib/admin/paths.ts';

test('T18: post-login redirect accepts only allowlisted same-origin paths', () => {
  assert.equal(safeNextPath('/library'), '/library');
  assert.equal(safeNextPath('/checkout/diary-000012'), '/checkout/diary-000012'); // diary checkout returns to the exact SKU (DEC-075)
  assert.equal(safeNextPath('/checkout'), '/library');
  assert.equal(safeNextPath('//checkout/diary-000012'), '/library');
  assert.equal(safeNextPath('/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c'), '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c');
  assert.equal(safeNextPath('/studio/orders'), '/studio/orders');
  assert.equal(safeNextPath('/studio/mfa'), '/studio/mfa');
  assert.equal(safeNextPath('/books/spring?x=1'), '/books/spring?x=1');
  for (const hostile of ['https://evil.example/library', '//evil.example/library', '/\\evil.example', '/library\n',
    'javascript:alert(1)', '/administrator', '/admin', '/admin/orders', '/studios', '/libraryx', '/', '', null, undefined, 42, `/library/${'a'.repeat(300)}`]) {
    assert.equal(safeNextPath(hostile), '/library', String(hostile));
  }
  // Dot segments are normalized before the allowlist check.
  assert.equal(safeNextPath('/orders/../studio'), '/studio');
  assert.equal(safeNextPath('/somewhere', '/studio'), '/studio');
});

test('STUDIO paths: one base, and the second-factor step returns only to studio pages (DEC-043)', () => {
  assert.equal(studioPath(), '/studio');
  assert.equal(studioPath('audit'), '/studio/audit');
  assert.equal(studioMfaPath, '/studio/mfa');
  for (const ok of ['/studio', '/studio/orders', '/studio/products', '/studio/downloads', '/studio/audit', '/studio/settings/security']) assert.equal(safeStudioPath(ok), ok);
  assert.equal(studioSecurityPath, '/studio/settings/security');
  // Navigation: operations sections, then 설정, which is current on any settings page and only there.
  assert.deepEqual(studioNav.map((item) => item.name), ['요약', '홈페이지', '프로젝트', '앱', '주문·입금', '결제', '환불', '매출', '상품', '상품 문구', '미디어', '다운로드', '방문 분석', '감사 기록', '설정']);
  const current = (path: string) => studioNav.filter((item) => item.current(path)).map((item) => item.name);
  assert.deepEqual(current('/studio'), ['요약']);
  assert.deepEqual(current('/studio/settings/security'), ['설정']);
  assert.deepEqual(current('/studio/settings'), ['설정']);
  assert.deepEqual(current('/studio/settingsx'), []);
  assert.deepEqual(current('/studio/texts/colour/sage'), ['상품 문구']);
  for (const ok of ['/studio/home', '/studio/projects/on-the-frame', '/studio/texts/colour/dusty_blue', '/studio/media', '/studio/preview']) assert.equal(safeStudioPath(ok), ok);
  for (const no of ['/studio/projects/../x', '/studio/texts/other/sage', '/studio/projects/A', '/studio/texts/colour/a/b']) assert.equal(safeStudioPath(no), '/studio');
  for (const other of ['/studio/mfa', '/studio/unknown', '/admin', '/admin/orders', '/library', 'https://evil.example/studio',
    '//evil.example/studio', '/studio/orders?x=1', '/studio/../library', '/studio/settings', '/studio/settings/security/x', '', null, 42]) {
    assert.equal(safeStudioPath(other), '/studio', String(other));
  }
});

test('Google OAuth is the only accepted customer session', () => {
  const google = { app_metadata: { provider: 'google', providers: ['google'] }, amr: [{ method: 'oauth', timestamp: 1 }] };
  assert.equal(isGoogleOAuthSession(google), true);
  assert.equal(isGoogleOAuthSession({ ...google, amr: ['oauth'] }), true);
  assert.equal(isGoogleOAuthSession({ ...google, amr: [{ method: 'otp' }] }), false);
  assert.equal(isGoogleOAuthSession({ app_metadata: { providers: ['email'] }, amr: [{ method: 'oauth' }] }), false);
  assert.equal(isGoogleOAuthSession({ app_metadata: { providers: ['github'] }, amr: [{ method: 'oauth' }] }), false);
  assert.equal(isGoogleOAuthSession(null), false);
});

test('Configuration fails closed and rejects unsafe values', () => {
  assert.equal(supabaseConfigFrom({}), null);
  assert.throws(() => supabaseConfigFrom({ SUPABASE_URL: 'https://x.supabase.co' }));
  assert.throws(() => supabaseConfigFrom({ SUPABASE_URL: 'http://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' }));
  assert.throws(() => supabaseConfigFrom({ SUPABASE_URL: 'https://x.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'sb_secret_x' }));
  assert.deepEqual(supabaseConfigFrom({ SUPABASE_URL: 'https://x.supabase.co/', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' }),
    { url: 'https://x.supabase.co', publishableKey: 'sb_publishable_x' });
  assert.equal(supabaseConfigFrom({ SUPABASE_URL: 'http://127.0.0.1:54321', SUPABASE_PUBLISHABLE_KEY: 'k' })?.url, 'http://127.0.0.1:54321');
  assert.equal(siteOriginFrom({}), null);
  assert.equal(siteOriginFrom({ VERCEL_ENV: 'production', VERCEL_URL: 'x.vercel.app' }), null);
  assert.equal(siteOriginFrom({ VERCEL_ENV: 'preview', VERCEL_URL: 'x.vercel.app' }), null);
  assert.equal(siteOriginFrom({ COCONENNE_SITE_URL: 'https://shop.example/path' }), 'https://shop.example');
  assert.throws(() => siteOriginFrom({ COCONENNE_SITE_URL: 'http://shop.example' }));
});

test('Database error codes map to fixed messages; unknown text is not reflected', () => {
  assert.equal(errorCode({ message: 'CN_NOT_PAID' }), 'CN_NOT_PAID');
  assert.equal(errorCode({ message: '<script>' }), 'CN_UNKNOWN');
  assert.equal(errorCode({ message: 'CN_MADE_UP' }), 'CN_UNKNOWN');
  assert.equal(errorMessage('<b>phish</b>'), undefined);
  assert.equal(errorStatus('CN_ATTEMPT_OTHER_SESSION'), 403);
  assert.equal(errorStatus('CN_AUTH_REQUIRED'), 401);
});

test('AUTH-03/PRIV-01: the app profile is id, name and email only; Google photo fields are dropped', () => {
  const user = {
    id: '00000000-0000-4000-8000-000000000001', email: 'reader@example.test',
    user_metadata: {
      full_name: ' Synthetic Reader ', name: 'Other', email: 'reader@example.test', email_verified: true, sub: '1234567890',
      picture: 'https://lh3.googleusercontent.com/a/synthetic-photo', avatar_url: 'https://lh3.googleusercontent.com/a/synthetic-photo', provider_id: '1234567890',
    },
  };
  const viewer = viewerFromUser(user);
  assert.deepEqual(viewer, { id: user.id, email: 'reader@example.test', name: 'Synthetic Reader' });
  assert.deepEqual(Object.keys(viewer).sort(), ['email', 'id', 'name']);
  assert.doesNotMatch(JSON.stringify(viewer), /googleusercontent|picture|avatar|1234567890/);
  // Name falls back to metadata.name, then to null; blank values are not names.
  assert.equal(viewerFromUser({ id: 'x', user_metadata: { name: 'Fallback' } }).name, 'Fallback');
  assert.deepEqual(viewerFromUser({ id: 'x', email: ' ', user_metadata: { full_name: '  ', picture: 'https://lh3.googleusercontent.com/a/p' } }), { id: 'x', email: null, name: null });
  assert.deepEqual(viewerFromUser({ id: 'x' }), { id: 'x', email: null, name: null });
});
