// TEST ONLY. A host that makes stored pages under their inner address, as Vercel does (`next start` and Netlify pass the visitor's):
// the server part of Next.js alone, without its routing. Everything that is not a stored page is asked from a plain server.
// node tests/support/inner-host.mjs <port> <port of the plain server>, in the folder of the build.
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { storedMissing, storedPage } from '../../lib/cache/routes.ts';

const [port, plain] = process.argv.slice(2).map(Number);
const Server = createRequire(import.meta.url)('next/dist/server/next-server').default;
const conf = JSON.parse(readFileSync('.next/required-server-files.json', 'utf8')).config;
const handle = new Server({ dir: process.cwd(), conf, dev: false, minimalMode: true, hostname: '127.0.0.1', port }).getRequestHandler();

http.createServer((request, response) => {
  const url = new URL(request.url, 'http://host');
  if (/^\/(_next|api|studio|login|auth)(\/|$)|\.[a-z0-9]+$/.test(url.pathname)) {
    const asked = http.request({ host: '127.0.0.1', port: plain, path: request.url, method: request.method, headers: request.headers }, (answer) => { response.writeHead(answer.statusCode, answer.headers); answer.pipe(response); });
    asked.on('error', () => { response.writeHead(502); response.end(); });
    request.pipe(asked);
    return;
  }
  const prefix = /^\/(en|ja)(?=\/|$)/.exec(url.pathname)?.[1], locale = prefix ?? 'ko', path = prefix ? url.pathname.slice(3) || '/' : url.pathname;
  const inner = storedPage(locale, path, url.searchParams) ?? storedMissing(locale), marker = url.searchParams.get('_rsc');
  request.url = inner + (marker === null ? '' : `?_rsc=${encodeURIComponent(marker)}`);
  request.headers['x-matched-path'] = inner;
  handle(request, response);
}).listen(port, '127.0.0.1');
