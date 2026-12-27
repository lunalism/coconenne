// TEST ONLY. Stands in for the hosted API gateway: /auth/v1 -> Auth server, /rest/v1 -> PostgREST, with the API key check.
// Storage has no server here: only "create signed URL" is answered, with a URL that serves nothing (a labelled stub).
import { createServer, request as httpRequest } from 'node:http';

// Endpoints a browser or another server opens without an API key.
const open = ['/auth/v1/authorize', '/auth/v1/callback', '/auth/v1/verify', '/auth/v1/.well-known/jwks.json'];

export async function startGateway({ port, authPort, restPort, keys }) {
  const hooks = { before: null, after: null }; // test-only failure injection
  const log = [];
  const server = createServer((request, response) => handle(request, response).catch(() => response.destroy()));
  async function handle(request, response) {
    const url = new URL(request.url, `http://127.0.0.1:${port}`);
    const send = (status, body) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(body)); };
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    log.push(`${request.method} ${url.pathname}`);
    const key = request.headers.apikey ?? url.searchParams.get('apikey');
    if (!open.includes(url.pathname) && !Object.values(keys).includes(key)) return send(401, { message: key ? 'Invalid API key' : 'No API key found in request' });
    if (request.method === 'POST' && url.pathname.startsWith('/storage/v1/object/sign/')) {
      return key === keys.service ? send(200, { signedURL: `/object/sign/stub?token=stub` }) : send(403, { message: 'stub: secret key only' });
    }
    const target = url.pathname.startsWith('/auth/v1') ? [authPort, '/auth/v1'] : url.pathname.startsWith('/rest/v1') ? [restPort, '/rest/v1'] : null;
    if (!target) return send(404, { message: 'no route' });
    if (await hooks.before?.(request.method, url.pathname) === 'drop') return response.destroy();
    const headers = { ...request.headers, host: `127.0.0.1:${target[0]}` };
    if (key && !headers.authorization) headers.authorization = `Bearer ${key}`;
    if (target[0] === authPort) Object.assign(headers, { 'x-forwarded-host': `127.0.0.1:${port}`, 'x-forwarded-proto': 'http' });
    const upstream = httpRequest({ host: '127.0.0.1', port: target[0], method: request.method, headers, path: (url.pathname.slice(target[1].length) || '/') + url.search }, async (answer) => {
      const parts = []; for await (const part of answer) parts.push(part);
      if (await hooks.after?.(request.method, url.pathname, answer.statusCode) === 'drop') return response.destroy();
      const out = { ...answer.headers }; delete out['transfer-encoding']; delete out.connection;
      const data = Buffer.concat(parts); if (request.method !== 'HEAD') out['content-length'] = data.length;
      response.writeHead(answer.statusCode, out); response.end(data);
    });
    upstream.on('error', () => { if (!response.headersSent) send(503, { message: 'name resolution failed' }); });
    upstream.end(body);
  }
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return { hooks, log, stop: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }) };
}
