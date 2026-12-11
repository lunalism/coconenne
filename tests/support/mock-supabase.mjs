// TEST ONLY. A tiny stand-in for the Supabase Auth + PostgREST HTTP API so the
// Google OAuth wiring (PKCE redirect, code exchange, cookies, server-side
// session validation, logout revocation) can be exercised in a browser without
// credentials. It does not talk to Google or Supabase. Tokens are ES256 JWTs
// signed with a throwaway key served from a JWKS endpoint, so the app's real
// signature verification path (getClaims) runs.
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { base32Secret, verifyTotp } from './totp.mjs';

const port = Number(process.env.MOCK_SUPABASE_PORT ?? 54329);
const base = `http://127.0.0.1:${port}`;
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const kid = 'mock-key';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'ES256', use: 'sig' };

const state = {
  provider: 'google', withOrder: false, consent: false, products: [],
  authorize: [], exchanges: [], logouts: [], rpc: [], storage: [], challenges: new Map(), sessions: new Map(), signed: new Map(),
};
// Studio MFA state. Mirrors the SQL contract of supabase/migrations/20261213000000_studio_mfa_audit.sql
// (the PGlite tests in tests/database.test.ts are the authority for the SQL itself) and the
// provider behaviour read in Supabase Auth's source (internal/api/mfa.go).
// grant: null or { enroll_until: ISO string | null, revoked: boolean }.
const freshMfa = () => ({
  grant: null, factors: new Map(), approved: new Set(), approvedAt: new Map(), labels: new Map(), registered: new Map(), mfaChallenges: new Map(),
  throttle: null, audit: [],
});
Object.assign(state, freshMfa());
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const audit = (actor, kind, detail = {}) => state.audit.push({
  id: state.audit.length + 1, occurred_at: new Date().toISOString(), kind, actor, order_id: null, detail,
});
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
// Same shape Supabase Auth stores for Google users (name, full_name, picture, avatar_url, email,
// email_verified, iss, sub, provider_id), with synthetic values. The photo URL lets browser tests prove
// the app never renders or fetches it (PRIV-01).
const googleMetadata = {
  iss: 'https://www.googleapis.com/userinfo/v2/me', sub: '100000000000000000001', provider_id: '100000000000000000001',
  name: 'Synthetic Google User', full_name: 'Synthetic Google User', email: 'reader@example.test', email_verified: true,
  picture: 'https://lh3.googleusercontent.com/a/synthetic-test-photo', avatar_url: 'https://lh3.googleusercontent.com/a/synthetic-test-photo',
};
const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

function token(user, sessionId, provider, aal = 'aal1') {
  const now = Math.floor(Date.now() / 1000);
  const first = { method: provider === 'google' ? 'oauth' : 'otp', timestamp: now };
  const payload = {
    iss: `${base}/auth/v1`, aud: 'authenticated', role: 'authenticated', sub: user.id, email: user.email,
    exp: now + 3600, iat: now, session_id: sessionId, aal, is_anonymous: false,
    amr: aal === 'aal2' ? [{ method: 'totp', timestamp: now }, first] : [first],
    app_metadata: { provider, providers: [provider] }, user_metadata: googleMetadata,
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
    // Like Supabase: any token issued for the session stays usable until it expires, while the session exists.
    const session = state.sessions.get(payload.session_id);
    if (!session?.tokens.has(raw)) return undefined;
    session.claims = payload; // claims of the token on this request (read synchronously by the caller)
    return session;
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
  if (path === '/__state') return send(response, 200, {
    ...state, challenges: undefined, mfaChallenges: undefined,
    sessions: [...state.sessions.values()].map(({ id, revoked, aal }) => ({ id, revoked, aal })),
    factors: [...state.factors.values()].map(({ id, status, friendly_name: name }) => ({ id, status, name, approved: state.approved.has(id), label: state.labels.get(id) ?? null })),
    labels: undefined, approvedAt: undefined,
    approved: [...state.approved], registered: [...state.registered].map(([session, entry]) => ({ session, factor: entry.factor })),
  });
  if (path === '/__control' && request.method === 'POST') {
    const { resetMfa, deleteFactors, ageThrottle, ...rest } = JSON.parse(body);
    if (resetMfa) Object.assign(state, freshMfa());
    if (deleteFactors) for (const id of [...state.factors.keys()]) { state.factors.delete(id); state.approved.delete(id); }
    if (ageThrottle && state.throttle) state.throttle.start -= WINDOW_MS + 1000;
    Object.assign(state, rest);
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
      app_metadata: { provider: pending.provider, providers: [pending.provider] }, user_metadata: googleMetadata,
      identities: [], created_at: new Date().toISOString(),
    };
    const id = randomUUID();
    const access = token(user, id, pending.provider);
    state.sessions.set(id, { id, tokens: new Set([access]), user, revoked: false, aal: 'aal1', factor_id: null, provider: pending.provider });
    return send(response, 200, {
      access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: randomUUID(), user,
    });
  }

  if (path === '/auth/v1/user') {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 403, { code: 'session_not_found', msg: 'Session from session_id claim in JWT does not exist' });
    return send(response, 200, userWithFactors(session.user));
  }

  // --- Supabase Auth MFA endpoints (TOTP), callable directly with any session's access token ---
  const factorPath = /^\/auth\/v1\/factors(?:\/([0-9a-f-]{36})(?:\/(challenge|verify))?)?$/.exec(path);
  if (factorPath) {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 401, { code: 'session_not_found', msg: 'invalid session' });
    const userId = session.user.id;
    const own = [...state.factors.values()].filter((factor) => factor.user_id === userId);
    const [, factorId, step] = factorPath;
    if (!factorId && request.method === 'POST') {
      const params = JSON.parse(body || '{}');
      if (params.factor_type !== 'totp') return send(response, 422, { code: 'validation_failed', msg: 'TEST ONLY: totp only' });
      // Supabase: once a factor is verified, enrolling another needs an aal2 session.
      if (own.some((factor) => factor.status === 'verified') && session.aal !== 'aal2') {
        return send(response, 403, { code: 'insufficient_aal', msg: 'AAL2 required to enroll a new factor' });
      }
      if (own.length >= 10) return send(response, 422, { code: 'too_many_enrolled_mfa_factors', msg: 'Maximum number of verified factors reached' });
      // Supabase: friendly_name is unique per user.
      if (params.friendly_name && own.some((factor) => factor.friendly_name === params.friendly_name)) {
        return send(response, 422, { code: 'mfa_factor_name_conflict', msg: 'A factor with this friendly name already exists' });
      }
      const factor = { id: randomUUID(), user_id: userId, friendly_name: params.friendly_name ?? '', factor_type: 'totp', status: 'unverified',
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(), secret: base32Secret() };
      state.factors.set(factor.id, factor);
      return send(response, 200, { id: factor.id, type: 'totp', friendly_name: factor.friendly_name, totp: {
        qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#fff"/><path d="M20 20h60v60H20zM120 20h60v60h-60zM20 120h60v60H20z" fill="#111"/><text x="100" y="140" font-size="12">TEST ONLY</text></svg>',
        secret: factor.secret, uri: `otpauth://totp/coconenne:test?secret=${factor.secret}&issuer=coconenne` } });
    }
    const factor = factorId ? state.factors.get(factorId) : undefined;
    if (!factor || factor.user_id !== userId) return send(response, 404, { code: 'mfa_factor_not_found', msg: 'Factor not found' });
    if (request.method === 'DELETE' && !step) {
      if (factor.status === 'verified' && session.aal !== 'aal2') return send(response, 403, { code: 'insufficient_aal', msg: 'AAL2 required' });
      state.factors.delete(factor.id);
      return send(response, 200, { id: factor.id });
    }
    if (step === 'challenge') {
      const challenge = randomUUID();
      state.mfaChallenges.set(challenge, { factor: factor.id, expires: Date.now() + 300_000 });
      return send(response, 200, { id: challenge, type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (step === 'verify') {
      const { challenge_id: challengeId, code } = JSON.parse(body || '{}');
      const challenge = state.mfaChallenges.get(challengeId);
      state.rpc.push({ name: 'auth:verify', args: { direct: request.headers['x-test-direct'] === '1' } });
      if (!challenge || challenge.factor !== factor.id || challenge.expires < Date.now()) return send(response, 422, { code: 'mfa_challenge_expired', msg: 'Challenge expired' });
      if (!verifyTotp(factor.secret, String(code))) return send(response, 422, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
      state.mfaChallenges.delete(challengeId);
      factor.status = 'verified';
      // Supabase: the session becomes aal2 with this factor; the user's aal1 sessions end; unverified TOTP factors are deleted.
      const live = state.sessions.get(session.id);
      live.aal = 'aal2';
      live.factor_id = factor.id;
      for (const other of state.sessions.values()) if (other.user.id === userId && other.id !== live.id && other.aal !== 'aal2') other.revoked = true;
      for (const other of [...state.factors.values()]) if (other.user_id === userId && other.status === 'unverified') state.factors.delete(other.id);
      const access = token(live.user, live.id, live.provider, 'aal2');
      live.tokens.add(access);
      return send(response, 200, { access_token: access, token_type: 'bearer', expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: randomUUID(), user: userWithFactors(live.user) });
    }
    return send(response, 405, { msg: 'method not allowed' });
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

  // Secret-key-only attempt counter (service_role in SQL), called with the verified user and session.
  if (path === '/rest/v1/rpc/studio_mfa_attempt') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 401, { code: '42501', message: 'permission denied for function studio_mfa_attempt' });
    const { p_user: user, p_session: sessionId } = JSON.parse(body || '{}');
    state.rpc.push({ name: 'studio_mfa_attempt', args: { user } });
    if (!state.grant || state.grant.revoked) return send(response, 400, { code: 'P0001', message: 'CN_ADMIN_REQUIRED' });
    const live = state.sessions.get(sessionId);
    if (!live || live.revoked || live.user.id !== user) return send(response, 400, { code: 'P0001', message: 'CN_MFA_SESSION_INVALID' });
    const now = Date.now();
    if (!state.throttle || state.throttle.start <= now - WINDOW_MS) state.throttle = { start: now, attempts: 0 };
    state.throttle.attempts += 1;
    const used = state.throttle.attempts;
    if (used > MAX_ATTEMPTS) {
      audit(user, 'studio_mfa_locked', { attempt: used });
      return send(response, 200, { allowed: false, retry_after: new Date(state.throttle.start + WINDOW_MS).toISOString() });
    }
    audit(user, 'studio_mfa_attempt', { attempt: used });
    return send(response, 200, { allowed: true, attempt: used, remaining: MAX_ATTEMPTS - used });
  }

  // Secret-key-only function (granted to service_role alone in SQL).
  if (path === '/rest/v1/rpc/studio_mfa_register') {
    if (request.headers.authorization !== 'Bearer sb_secret_mock') return send(response, 401, { code: '42501', message: 'permission denied for function studio_mfa_register' });
    const { p_user: user, p_session: sessionId, p_factor: factorId } = JSON.parse(body || '{}');
    state.rpc.push({ name: 'studio_mfa_register', args: { user, factor: factorId } });
    const fail = (code) => send(response, 400, { code: 'P0001', message: code });
    if (!state.grant || state.grant.revoked) return fail('CN_ADMIN_REQUIRED');
    const target = state.sessions.get(sessionId);
    if (!target || target.revoked || target.user.id !== user || target.aal !== 'aal2' || target.factor_id !== factorId) return fail('CN_MFA_SESSION_INVALID');
    const factor = state.factors.get(factorId);
    if (!factor || factor.user_id !== user || factor.status !== 'verified') return fail('CN_MFA_FACTOR_INVALID');
    let fresh = false;
    if (!state.approved.has(factorId)) {
      if (!state.grant.enroll_until || Date.parse(state.grant.enroll_until) <= Date.now()) return fail('CN_ENROLL_CLOSED');
      if (state.approved.size >= 2) return fail('CN_MFA_FACTOR_LIMIT');
      state.approved.add(factorId);
      state.approvedAt.set(factorId, new Date().toISOString());
      fresh = true;
      audit(user, 'studio_mfa_factor_approved', { factor: factorId });
    }
    state.registered.set(sessionId, { factor: factorId, at: Date.now() });
    if (state.throttle) state.throttle.attempts = 0;
    audit(user, 'studio_mfa_verified', { factor: factorId, new_factor: fresh });
    return send(response, 200, null);
  }

  if (path.startsWith('/rest/v1/')) {
    const session = bearer(request);
    if (!session || session.revoked) return send(response, 401, { message: 'JWT invalid' });
    const operator = isAdmin(session);
    if (path === '/rest/v1/rpc/is_admin') return send(response, 200, operator);
    if (path === '/rest/v1/rpc/studio_access') {
      state.rpc.push({ name: 'studio_access', args: {} });
      if (!state.grant || state.grant.revoked) return send(response, 200, { granted: false });
      const userId = session.user.id;
      const approved = [...state.approved].filter((id) => state.factors.get(id)?.status === 'verified');
      const unapproved = [...state.factors.values()].filter((factor) => factor.user_id === userId && factor.status === 'verified' && !state.approved.has(factor.id)).length;
      const t = state.throttle;
      const locked = t && t.attempts >= MAX_ATTEMPTS && t.start > Date.now() - WINDOW_MS ? new Date(t.start + WINDOW_MS).toISOString() : null;
      if (!operator && session.claims.aal === 'aal2' && !state.audit.some((row) => row.kind === 'studio_unregistered_aal2' && row.detail.session === session.id)) {
        audit(userId, 'studio_unregistered_aal2', { session: session.id });
      }
      const factors = approved.map((id) => ({ id, label: state.labels.get(id) ?? (state.factors.get(id).friendly_name || '인증 앱'),
        approved_at: state.approvedAt.get(id) }));
      return send(response, 200, { granted: true, admin: operator, factors,
        enroll_open: !!state.grant.enroll_until && Date.parse(state.grant.enroll_until) > Date.now(),
        enroll_until: state.grant.enroll_until, approved_factors: approved, unapproved_factors: unapproved, locked_until: locked });
    }

    if (path === '/rest/v1/rpc/studio_factor_rename') {
      const { p_factor: factorId, p_label: raw } = JSON.parse(body || '{}');
      state.rpc.push({ name: 'studio_factor_rename', args: { factor: factorId } });
      const fail = (code) => send(response, 400, { code: 'P0001', message: code });
      if (!operator) return fail('CN_ADMIN_REQUIRED');
      const label = String(raw ?? '').trim();
      if (!label || [...label].length > 40 || /\p{Cc}/u.test(label)) return fail('CN_LABEL_INVALID');
      const factor = state.factors.get(factorId);
      if (!factor || factor.user_id !== session.user.id || factor.status !== 'verified' || !state.approved.has(factorId)) return fail('CN_MFA_FACTOR_INVALID');
      const display = (id) => state.labels.get(id) ?? (state.factors.get(id)?.friendly_name || '인증 앱');
      if ([...state.approved].some((id) => id !== factorId && display(id).toLowerCase() === label.toLowerCase())) return fail('CN_LABEL_TAKEN');
      state.labels.set(factorId, label);
      audit(session.user.id, 'studio_mfa_factor_renamed', { factor: factorId });
      return send(response, 200, null);
    }
    if (path === '/rest/v1/audit_events' && request.method === 'GET') {
      const kind = url.searchParams.get('kind')?.replace(/^eq\./, '');
      return send(response, 200, operator ? [...state.audit].reverse().filter((row) => !kind || row.kind === kind).slice(0, 200) : []);
    }
    if (path.startsWith('/rest/v1/rpc/')) {
      const args = JSON.parse(body || '{}');
      const name = path.slice('/rest/v1/rpc/'.length);
      state.rpc.push({ name, args });
      // Operator functions re-check is_admin() in SQL (CN_ADMIN_REQUIRED); mirror that here.
      if (['confirm_payment', 'set_product_status', 'record_asset_verification'].includes(name)) {
        return operator ? send(response, 200, null) : send(response, 400, { code: 'P0001', message: 'CN_ADMIN_REQUIRED' });
      }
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

function userWithFactors(user) {
  const factors = [...state.factors.values()].filter((factor) => factor.user_id === user.id)
    .map(({ secret, ...factor }) => factor);
  return { ...user, factors };
}

// Same rule as public.is_admin(): grant, aal2 token and aal2 session upgraded with an approved
// verified factor, registered by the app within 12 hours.
function isAdmin(session) {
  if (!state.grant || state.grant.revoked || session.claims?.aal !== 'aal2' || session.aal !== 'aal2') return false;
  const registration = state.registered.get(session.id);
  return !!registration && registration.factor === session.factor_id && registration.at > Date.now() - 12 * 3600 * 1000
    && state.approved.has(session.factor_id) && state.factors.get(session.factor_id)?.status === 'verified';
}
