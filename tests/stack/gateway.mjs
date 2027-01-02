// TEST ONLY. Stands in for the hosted API gateway: /auth/v1 -> Auth server, /rest/v1 -> PostgREST, with the API key check.
// Storage has no server here. The bucket content-media is kept in memory behind signed addresses, as the hosted service does it (one-use
// upload address, no reading without a signature); for every other bucket "create signed URL" answers with a URL that serves nothing.
import { createHash, randomUUID } from 'node:crypto';
import { createServer, request as httpRequest } from 'node:http';

// Endpoints a browser or another server opens without an API key.
const open = ['/auth/v1/authorize', '/auth/v1/callback', '/auth/v1/verify', '/auth/v1/.well-known/jwks.json'];

/** More than two pages of a list, to see that it is read to its end. */
const sheets = new Map(Array.from({ length: 2300 }, (_, n) => [`v1/p${n}.jpg`, { body: Buffer.alloc(1000), type: 'image/jpeg' }]));

export async function startGateway({ port, authPort, restPort, keys }) {
  const hooks = { before: null, after: null }; // test-only failure injection
  const log = [], files = new Map(), tickets = new Map(), shared = new Map(), edge = new Map(); // shared: the public bucket shop-pictures; edge: copies the network in front of it still gives out
  const open_ = '/storage/v1/object/public/shop-pictures/';
  const media = '/content-media/';
  const server = createServer((request, response) => handle(request, response).catch(() => response.destroy()));
  async function handle(request, response) {
    const url = new URL(request.url, `http://127.0.0.1:${port}`);
    const send = (status, body) => { response.writeHead(status, { 'content-type': 'application/json' }); response.end(JSON.stringify(body)); };
    const chunks = []; for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    log.push(`${request.method} ${url.pathname}`);
    if (url.pathname.startsWith(open_) && ['GET', 'HEAD'].includes(request.method)) {
      if (await hooks.before?.(request.method, url.pathname) === 'drop') return response.destroy();
      const wanted = decodeURIComponent(url.pathname.slice(open_.length)), file = shared.get(wanted) ?? edge.get(wanted);
      if (!file) return send(400, { statusCode: '404', error: 'not_found', message: 'Object not found' });
      response.writeHead(200, { 'content-type': file.type, 'content-length': file.body.length, 'cache-control': file.cache ?? 'no-cache', 'access-control-allow-origin': '*' }); return response.end(request.method === 'HEAD' ? undefined : file.body);
    }
    // Lists as the hosted service gives them: names, sizes and marks, a page at a time, for the secret key.
    if (url.pathname === '/storage/v1/bucket' || url.pathname.startsWith('/storage/v1/object/list-v2/')) {
      if (request.headers.apikey !== keys.service) return send(403, { message: 'secret key only' });
      if (await hooks.before?.(request.method, url.pathname) === 'drop') return response.destroy();
      if (url.pathname === '/storage/v1/bucket') return send(200, ['content-media', 'shop-pictures', 'paid-workbooks', 'free-workbook-pages', 'from-elsewhere'].map((name) => ({ id: name, name, public: name === 'shop-pictures' })));
      const bucket = url.pathname.split('/').at(-1), { cursor = '0', limit } = JSON.parse(body), at = Number(cursor), all = [...({ 'content-media': files, 'shop-pictures': shared, 'free-workbook-pages': sheets }[bucket] ?? new Map([['test/42.pdf', { body: Buffer.alloc(1000) }]]))];
      return send(200, { hasNext: at + limit < all.length, ...(at + limit < all.length ? { nextCursor: String(at + limit) } : {}), folders: [], objects: all.slice(at, at + limit).map(([name, file]) => ({ id: name, name, key: name, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), metadata: { size: file.body.length, mimetype: file.type, eTag: `"${createHash('md5').update(file.body).digest('hex')}"` } })) });
    }
    if (url.pathname === '/storage/v1/object/list/shop-pictures') {
      if (request.headers.apikey !== keys.service) return send(403, { message: 'secret key only' });
      if (await hooks.before?.(request.method, url.pathname) === 'drop') return response.destroy();
      const { prefix } = JSON.parse(body); return send(200, [...shared.keys()].filter((name) => name.startsWith(`${prefix.replace(/\/$/, '')}/`)).map((name) => ({ name: name.split('/').at(-1), id: name })));
    }
    if (url.pathname === '/storage/v1/object/copy' || url.pathname === '/storage/v1/object/shop-pictures' || url.pathname.startsWith('/storage/v1/object/shop-pictures/')) {
      if (request.headers.apikey !== keys.service) return send(403, { message: 'secret key only' });
      const wish = await hooks.before?.(request.method, url.pathname, body);
      if (wish === 'drop') return response.destroy();
      if (request.method === 'DELETE') { if (wish !== 'keep') for (const name of JSON.parse(body).prefixes) { if (wish === 'edge') edge.set(name, shared.get(name)); shared.delete(name); } return send(200, []); } // keep: says yes and deletes nothing
      if (url.pathname.endsWith('/copy')) {
        const { bucketId, sourceKey, destinationBucket, destinationKey } = JSON.parse(body), file = files.get(sourceKey);
        if (bucketId !== 'content-media' || destinationBucket !== 'shop-pictures' || !file) return send(404, { message: 'Object not found' });
        if (shared.has(destinationKey)) return send(409, { message: 'The resource already exists' });
        shared.set(destinationKey, file); return send(200, { Key: `shop-pictures/${destinationKey}` });
      }
      const name = decodeURIComponent(url.pathname.slice('/storage/v1/object/shop-pictures/'.length));
      if (shared.has(name)) return send(400, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
      shared.set(name, { body, type: request.headers['content-type'], cache: request.headers['cache-control'] }); return send(200, { Key: name });
    }
    if (url.pathname.startsWith('/storage/v1/object/') && url.pathname.includes(media)) {
      const path = decodeURIComponent(url.pathname.slice(url.pathname.indexOf(media) + media.length)), origin = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'PUT, GET' }, token = url.searchParams.get('token');
      if (request.method === 'OPTIONS') { response.writeHead(204, origin); return response.end(); }
      if (request.method === 'POST') {
        if (request.headers.apikey !== keys.service) return send(403, { message: 'secret key only' });
        const kind = url.pathname.includes('/upload/sign/') ? 'put' : 'get', ticket = randomUUID();
        if (kind === 'get' && !files.has(path)) return send(404, { message: 'Object not found' });
        tickets.set(ticket, `${kind} ${path}`);
        return send(200, kind === 'put' ? { url: `/object/upload/sign${media}${path}?token=${ticket}` } : { signedURL: `/object/sign${media}${path}?token=${ticket}` });
      }
      if (await hooks.before?.(request.method, url.pathname) === 'drop') return response.destroy();
      if (tickets.get(token) !== `${request.method === 'PUT' ? 'put' : 'get'} ${path}`) return send(400, { message: 'bad signature' });
      if (request.method === 'PUT') { tickets.delete(token); files.set(path, { body, type: request.headers['content-type'], cache: request.headers['cache-control'] }); response.writeHead(200, { ...origin, 'content-type': 'application/json' }); return response.end('{}'); }
      const file = files.get(path), range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? ''), piece = range ? file.body.subarray(Number(range[1]), range[2] ? Number(range[2]) + 1 : undefined) : file.body;
      response.writeHead(range ? 206 : 200, { ...origin, 'content-type': file.type, 'content-length': piece.length, ...(range ? { 'content-range': `bytes ${range[1]}-${Number(range[1]) + piece.length - 1}/${file.body.length}` } : {}) });
      return response.end(piece);
    }
    const key = request.headers.apikey ?? url.searchParams.get('apikey');
    if (!open.includes(url.pathname) && !Object.values(keys).includes(key)) return send(401, { message: key ? 'Invalid API key' : 'No API key found in request' });
    if (request.method === 'POST' && url.pathname.startsWith('/storage/v1/object/sign/')) {
      return key === keys.service ? send(200, { signedURL: `/object/sign/stub?token=stub` }) : send(403, { message: 'stub: secret key only' });
    }
    const target = url.pathname.startsWith('/auth/v1') ? [authPort, '/auth/v1'] : url.pathname.startsWith('/rest/v1') ? [restPort, '/rest/v1'] : null;
    if (!target) return send(404, { message: 'no route' });
    const wish = await hooks.before?.(request.method, url.pathname);
    if (wish === 'drop') return response.destroy();
    if (wish?.status) { response.writeHead(wish.status, { 'content-type': wish.type ?? 'application/json' }); return response.end(wish.body); } // an answer of its own, in place of PostgREST's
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
  return { hooks, log, files, shared, edge, stop: () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }) };
}
