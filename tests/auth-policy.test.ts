import assert from 'node:assert/strict';
import { test } from 'node:test';
import { googleAvatar, isGoogleOAuthSession, safeNextPath, siteOriginFrom, supabaseConfigFrom } from '../lib/auth/policy.ts';
import { errorCode, errorMessage, errorStatus } from '../lib/commerce/errors.ts';

test('T18: post-login redirect accepts only allowlisted same-origin paths', () => {
  assert.equal(safeNextPath('/library'), '/library');
  assert.equal(safeNextPath('/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c'), '/orders/5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c');
  assert.equal(safeNextPath('/admin/orders'), '/admin/orders');
  assert.equal(safeNextPath('/books/spring?x=1'), '/books/spring?x=1');
  for (const hostile of ['https://evil.example/library', '//evil.example/library', '/\\evil.example', '/library\n',
    'javascript:alert(1)', '/administrator', '/libraryx', '/', '', null, undefined, 42, `/library/${'a'.repeat(300)}`]) {
    assert.equal(safeNextPath(hostile), '/library', String(hostile));
  }
  // Dot segments are normalized before the allowlist check.
  assert.equal(safeNextPath('/orders/../admin'), '/admin');
  assert.equal(safeNextPath('/somewhere', '/admin'), '/admin');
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

test('AUTH-03: only https Google profile photos are used as header avatars', () => {
  assert.equal(googleAvatar('https://lh3.googleusercontent.com/a/abc=s96-c'), 'https://lh3.googleusercontent.com/a/abc=s96-c');
  for (const value of ['http://lh3.googleusercontent.com/a/abc', 'https://evil.example/a.png', 'https://lh3.googleusercontent.com.evil.example/a', 'javascript:alert(1)', 'not a url', 42, null, undefined]) {
    assert.equal(googleAvatar(value), null, String(value));
  }
});
