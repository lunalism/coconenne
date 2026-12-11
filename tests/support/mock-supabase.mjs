// TEST ONLY. A tiny stand-in for the Supabase Auth + PostgREST HTTP API so the
// Google OAuth wiring (PKCE redirect, code exchange, cookies, server-side
// session validation, logout revocation) can be exercised in a browser without
// credentials. It does not talk to Google or Supabase. Tokens are ES256 JWTs
// signed with a throwaway key served from a JWKS endpoint, so the app's real
// signature verification path (getClaims) runs.
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';

const port = Number(process.env.MOCK_SUPABASE_PORT ?? 54329);
const base = `http://127.0.0.1:${port}`;
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const kid = 'mock-key';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };

const state = {
  provider: 'google', admin: false, withOrder: false, consent: false, products: [],
  authorize: [], exchanges: [], logouts: [], rpc: [], storage: [], challenges: new Map(), sessions: new Map(), signed: new Map(),
};
// Synthetic paid file (6 MiB of deterministic bytes) — larger than the 4.5 MB
// Vercel Function response limit, so it must not pass through the app.
const pdf = Buffer.alloc(6 * 1024 * 1024);
for (let i = 0; i < pdf.length; i += 1) pdf[i] = (i * 31 + 7) % 251;
const pdfSha = createHash('sha256').update(pdf).digest('hex');
const orderId = '5d6c9a43-8c7b-4a7f-9d3c-0d1e2f3a4b5c';
const order = () => ({
  id: orderId, order_number: 'CN-261211-TEST0001', user_id: '00000000-0000-4000-8000-000000000001', title_snapshot: 'Synthetic mock workbook',
  price_krw: 1, status: 'paid', refund_reason: null, created_at: new Date().toISOString(), paid_at: new Date().toISOString(),
  first_receipt_at: null, download_attempts: [], consent_records: [],
});
const consentDoc = { id: 'mock-download-v1', kind: 'download', title: 'TEST ONLY download notice', body: 'Synthetic notice for tests; not legal text.', body_sha256: 'x' };
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

function token(user, sessionId, provider) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: `${base}/auth/v1`, aud: 'authenticated', role: 'authenticated', sub: user.id, email: user.email,
    exp: now + 3600, iat: now, session_id: sessionId, aal: 'aal1', is_anonymous: false,
    amr: [{ method: provider === 'google' ? 'oauth' : 'otp', timestamp: now }],
    app_metadata: { provider, providers: [provider] }, user_metadata: { full_name: 'Synthetic Google User' },
  };
  const head = b64({ alg: 'ES256', typ: 'JWT', kid });
  const body = b64(payload);
  const signature = sign('sha256', Buffer.from(`${head}.${body}`), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${signature}`;
}

function bearer(request) {
  const raw = (request.headers.authorization ?? '').replace(/^Bearer /, '');
  try {
    const payload = JSON.parse(Buffer.from(raw.split('.')[1], 'base64url').toString());
    return state.sessions.get(payload.session_id)?.token === raw ? state.sessions.get(payload.session_id) : undefined;
  } catch {
    return undefined;
  }
}

const send = (response, status, body, headers = {}) => {
  response.writeHead(status, { 'Content-Type': 'application/json', ...headers });
  response.end(body === undefined ? '' : JSON.stringify(body));
};

createServer(async (request, response) => {
  const url = new URL(request.url, base);
  let body = '';
  for await (const chunk of request) body += chunk;
  const path = url.pathname;

  if (path === '/health') return send(response, 200, { ok: true });
  if (path === '/__state') return send(response, 200, { ...state, challenges: undefined, sessions: [...state.sessions.values()].map(({ id, revoked }) => ({ id, revoked })) });
  if (path === '/__control' && request.method === 'POST') {
    Object.assign(state, JSON.parse(body));
    return send(response, 200, { ok: true });
  }
  if (path === '/auth/v1/.well-known/jwks.json') return send(response, 200, { keys: [jwk] });

  if (path === '/auth/v1/authorize') {
    const entry = Object.fromEntries(url.searchParams);
    state.authorize.push(entry);
    const code = randomUUID();
    state.challenges.set(code, { challenge: entry.code_challenge, provider: state.provider });
    const target = new URL(entry.redirect_to);
    target.searchParams.set('code', code);
    response.writeHead(302, { Location: target.toString() });
    return response.end();
  }

  if (path === '/auth/v1/token' && url.searchParams.get('grant_type') === 'pkce') {
    const { auth_code: code, code_verifier: verifier } = JSON.parse(body || '{}');
    const pending = state.challenges.get(code);
    state.challenges.delete(code); // one-time code
    const computed = verifier ? createHash('sha256').update(verifier).digest('base64url') : '';
    const pkce = !!pending && computed === pending.challenge;
    state.exchanges.push({ pkce });
    if (!pkce) return send(response, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed', code: 'bad_code_verifier' });
    const user = {
      id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'reader@example.test',
      app_metadata: { provider: pending.provider, providers: [pending.provider] }, user_metadata: { full_name: 'Synthetic Google User' },
      identities: [], created_at: new Date().toISOString(),
    };
    const id = randomUUID();
    const access = token(user, id, pending.provider);
    state.sessions.set(id, { id, token: access, user, revoked: false });
    return send(response, 200, {
      access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: randomUUID(), user,
    });
  }

  if (path === '/auth/v1/user') {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 403, { code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
    return send(response, 200, session.user);
  }

  if (path === '/auth/v1/logout') {
    const session = bearer(request);
    if (session) session.revoked = true;
    state.logouts.push({ scope: url.searchParams.get('scope'), revoked: !!session });
    return send(response, 204);
  }

  if (path === '/storage/v1/object/sign/paid-workbooks/test/synthetic.pdf' && request.method === 'POST') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 403, { message: 'secret key required' });
    const tokenValue = randomUUID();
    const { expiresIn } = JSON.parse(body || '{}');
    state.signed.set(tokenValue, Date.now() + expiresIn * 1000);
    state.storage.push({ signed: true, expiresIn });
    return send(response, 200, { signedURL: `/object/sign/paid-workbooks/test/synthetic.pdf?token=${tokenValue}` });
  }
  if (path === '/storage/v1/object/sign/paid-workbooks/test/synthetic.pdf' && request.method === 'GET') {
    const expires = state.signed.get(url.searchParams.get('token'));
    state.storage.push({ served: !!expires && expires > Date.now(), origin: request.headers.origin ?? null });
    if (!expires || expires <= Date.now()) return send(response, 400, { message: 'invalid signature' }, { 'Access-Control-Allow-Origin': '*' });
    response.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length, 'Access-Control-Allow-Origin': '*' });
    return response.end(pdf);
  }

  // Like RLS for anon: published products are readable without a session.
  // TEST ONLY rows (synthetic slugs/prices) are set through /__control.
  if (path === '/rest/v1/products' && request.method === 'GET') return send(response, 200, state.products);
  // Active consent texts are readable by anon and authenticated (grant + policy); filtered by kind.
  if (path === '/rest/v1/consent_documents' && request.method === 'GET') {
    const kind = url.searchParams.get('kind');
    return send(response, 200, state.consent && (!kind || kind === `eq.${consentDoc.kind}`) ? [consentDoc] : []);
  }

  if (path.startsWith('/rest/v1/')) {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 401, { message: 'JWT invalid' });
    if (path === '/rest/v1/rpc/is_admin') return send(response, 200, state.admin);
    if (path.startsWith('/rest/v1/rpc/')) {
      const args = JSON.parse(body || '{}');
      const name = path.slice('/rest/v1/rpc/'.length);
      state.rpc.push({ name, args });
      if (name === 'issue_download') {
        if (args.p_consent_document !== consentDoc.id) return send(response, 400, { message: 'CN_CONSENT_INVALID' });
        return send(response, 200, '7f1e2d3c-4b5a-4968-8776-655443322110');
      }
      if (name === 'begin_download') return send(response, 200, [{ object_path: 'test/synthetic.pdf', byte_length: pdf.length, sha256: pdfSha, expires_at: new Date(Date.now() + 300_000).toISOString() }]);
      if (name === 'finish_download') return send(response, 200, args.p_bytes === pdf.length && args.p_digest === pdfSha && !args.p_failed);
      return send(response, 404, { message: 'unknown rpc' });
    }
    if (path === '/rest/v1/orders' && state.withOrder) return send(response, 200, [order()]);
    return send(response, 200, []);
  }

  send(response, 404, { error: 'not found' });
}).listen(port, '127.0.0.1');
