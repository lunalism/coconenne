import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { maskSecrets } from '../scripts/mask-secrets.mjs';

// Made up here, in pieces, so that no scanner takes this file for a leak.
const jwt = ['eyJhbGciOiJub25l', 'eyJ0ZXN0Ijp0cnVl', 'c2lnbmF0dXJl'].join('.'), key = ['sb', 'secret', 'TESTONLYtestonly'].join('_'), pat = ['nfp', 'TESTONLYtestonly1234'].join('_');
test('MASK-01: a credential never comes through, in a header, an address, a cookie, a file or a plain line', () => {
  for (const line of [`Location: https://x.example/?token=${jwt}&next=/`, `Set-Cookie: nf_jwt=${jwt}; Path=/`, `< authorization: Bearer ${jwt}`, `SUPABASE_SECRET_KEY=${key}`, `token ${pat} saved`, `{"access_token":"abcdef123456","x":1}`, `https://a.example/cb?code=abcdef-123456&state=1`]) {
    const out = maskSecrets(line);
    for (const secret of [jwt, key, pat, 'abcdef123456', 'abcdef-123456']) assert.ok(!out.includes(secret), 'a credential came through');
    assert.match(out, /\[hidden: /);
  }
});
test('MASK-02: ordinary output stays readable, and the command line works on a stream', () => {
  for (const line of ['HTTP/2 200', 'cache-status: "Netlify Edge"; hit; ttl=297', '54 tables, 264 functions', 'https://example.test/books?colour=sage']) assert.equal(maskSecrets(line), line);
  const out = execFileSync(process.execPath, ['scripts/mask-secrets.mjs'], { input: `one\n-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----\n${jwt}\nlast\n`, encoding: 'utf8' });
  assert.equal(out, 'one\n[hidden: private key]\n[hidden: JWT]\nlast\n');
});
