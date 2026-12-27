// TEST ONLY. A local OpenID Connect issuer that stands in for accounts.google.com: discovery, a page to choose one of
// the synthetic accounts, a one-time code, an RS256 id_token and userinfo. Loopback only.
import { createServer } from 'node:http';
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';

const b64 = (value) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url');

/** issuer: http://127.0.0.1:<port>/<path>. accounts: Map of sub -> { sub, email, name }. */
export async function startFakeGoogle({ issuer, clientId, clientSecret, accounts }) {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'fake-google', alg: 'RS256', use: 'sig' };
  const codes = new Map(), tokens = new Map(), seen = [];
  const base = new URL(issuer);
  const claims = (account) => ({ iss: issuer, sub: account.sub, email: account.email, email_verified: true, name: account.name,
    picture: `https://pictures.example.test/${account.sub}`, given_name: account.name });
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, base.origin);
    const send = (status, body, type = 'application/json') => { response.writeHead(status, { 'content-type': type }); response.end(typeof body === 'string' ? body : JSON.stringify(body)); };
    const path = url.pathname.startsWith(base.pathname) ? url.pathname.slice(base.pathname.length) : null;
    if (path === '/.well-known/openid-configuration') return send(200, { issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`,
      jwks_uri: `${issuer}/certs`, userinfo_endpoint: `${issuer}/userinfo`, id_token_signing_alg_values_supported: ['RS256'], response_types_supported: ['code'], subject_types_supported: ['public'] });
    if (path === '/certs') return send(200, { keys: [jwk] });
    if (path === '/authorize') {
      seen.push(Object.fromEntries(url.searchParams));
      const choose = url.searchParams.get('choose');
      if (choose === null) {
        const links = [...accounts.values()].map((account) => { const next = new URL(url); next.searchParams.set('choose', account.sub); return `<li><a data-sub="${account.sub}" href="${next.toString().replaceAll('&', '&amp;')}">${account.email}</a></li>`; });
        return send(200, `<!doctype html><title>Fake Google (TEST ONLY)</title><ul>${links.join('')}</ul>`, 'text/html');
      }
      const account = accounts.get(choose);
      if (!account || url.searchParams.get('client_id') !== clientId) return send(400, { error: 'invalid_request' });
      const code = randomBytes(16).toString('hex');
      codes.set(code, { account, redirect: url.searchParams.get('redirect_uri') });
      const back = new URL(url.searchParams.get('redirect_uri'));
      back.searchParams.set('code', code); back.searchParams.set('state', url.searchParams.get('state') ?? '');
      response.writeHead(302, { location: back.toString() }); return response.end();
    }
    if (path === '/token') {
      let raw = ''; for await (const chunk of request) raw += chunk;
      const form = new URLSearchParams(raw);
      const basic = Buffer.from((request.headers.authorization ?? '').replace(/^Basic /, ''), 'base64').toString().split(':').map(decodeURIComponent);
      const id = form.get('client_id') ?? basic[0], secret = form.get('client_secret') ?? basic[1];
      const grant = codes.get(form.get('code')); codes.delete(form.get('code'));
      if (id !== clientId || secret !== clientSecret || !grant || grant.redirect !== form.get('redirect_uri')) return send(400, { error: 'invalid_grant' });
      const now = Math.floor(Date.now() / 1000);
      const body = `${b64({ alg: 'RS256', kid: jwk.kid, typ: 'JWT' })}.${b64({ ...claims(grant.account), aud: clientId, azp: clientId, iat: now, exp: now + 3600 })}`;
      const access = `fake-google-access-${randomBytes(16).toString('hex')}`;
      tokens.set(access, grant.account);
      return send(200, { access_token: access, token_type: 'Bearer', expires_in: 3600, scope: 'openid email profile', id_token: `${body}.${sign('sha256', Buffer.from(body), privateKey).toString('base64url')}` });
    }
    if (path === '/userinfo') {
      const account = tokens.get((request.headers.authorization ?? '').replace(/^Bearer /, ''));
      return account ? send(200, claims(account)) : send(401, { error: 'invalid_token' });
    }
    return send(404, { error: 'not_found' });
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(Number(base.port), '127.0.0.1', resolve); });
  return { seen, stop: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }) };
}
