// The lookup-only test host (services/coco-lookup): what it connects to, what it refuses, and what it never passes on.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { databaseFrom, lookup, type Env } from '../services/coco-lookup/lookup.ts';
import { details, testKey } from './support/mcp.ts';

const good: Record<string, string> = { SUPABASE_URL: 'https://test-project.example', SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', COCONENNE_ISOLATED_DATABASE: 'confirmed' }, env = (over: Record<string, string | undefined> = {}): Env => (name) => ({ ...good, ...over })[name];
const ask = (name = 'get_product_price', args: object = { siteLanguage: 'ja', query: '5年分のダイアリーはいくらですか？' }) => JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const post = (path = '/api/mcp/coco', headers: Record<string, string> = {}, body = ask()) => new Request(`https://host.example${path}`, { method: 'POST', headers: { Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json', Authorization: `Bearer ${testKey}`, ...headers }, body });

test('LOOKUP-01: only a database declared to be the test one, with a publishable key; anything else means no lookup', () => {
  assert.deepEqual(databaseFrom(env()), { url: 'https://test-project.example', key: 'sb_publishable_test' });
  for (const over of [{ SUPABASE_URL: undefined }, { SUPABASE_URL: 'http://test-project.example' }, { SUPABASE_URL: 'x' }, { COCONENNE_ISOLATED_DATABASE: undefined }, { COCONENNE_ISOLATED_DATABASE: 'yes' }, { SUPABASE_PUBLISHABLE_KEY: undefined }, { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_mock' }]) assert.equal(databaseFrom(env(over)), null, JSON.stringify(over));
  assert.match(readFileSync(new URL('../services/coco-lookup/lookup.ts', import.meta.url), 'utf8'), /isRealDatabase\(url\.href\)/);
});

test('LOOKUP-02: answers the same lookups; the caller’s number, the key and the question do not leave it', async () => {
  const sent: string[] = [], serve = lookup(env(), async (url, init) => { sent.push(JSON.stringify([String(url), init?.headers, init?.body])); return Response.json(details()); });
  const answer = await serve(post('/api/mcp/coco', { 'X-KAT-Customer-Number': '+820000000000', 'X-ClawOps-Customer-Number': '+820000000000', 'X-KAT-Call-Id': 'CAtest' })), text = await answer.text();
  assert.equal(answer.status, 200); const found = JSON.parse(text).result.structuredContent; assert.equal(found.displayPrice, '$20.99'); assert.equal(found.currency, 'USD'); assert.equal(answer.headers.get('cache-control'), 'no-store');
  assert.equal(sent.length, 1); assert.doesNotMatch(sent[0] + text, new RegExp(`820000000000|CAtest|ダイアリーは|${testKey}`));
});

test('LOOKUP-03: other addresses, no key, a refused key, an outage and a missing database: no price and no list of tools', async () => {
  let calls = 0; const state = (body: unknown, status = 200) => lookup(env(), async () => { calls += 1; return Response.json(body, { status }); });
  for (const path of ['/', '/studio', '/api/mcp', '/api/mcp/coco/x', '/login']) assert.equal((await state(details())(post(path))).status, 404, path);
  const list = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} });
  for (const authorization of ['', 'Bearer x', 'Basic abc']) { const refused = await state(details())(post('/api/mcp/coco', { Authorization: authorization }, list)); assert.equal(refused.status, 401); assert.doesNotMatch(await refused.text(), /get_product/); }
  assert.equal(calls, 0, 'none of these reaches the database');
  for (const body of [list, ask()]) { const refused = await state({ state: 'denied' })(post(undefined, {}, body)); assert.equal(refused.status, 401); assert.doesNotMatch(await refused.text(), /get_product|\$/); }
  for (const serve of [state({ message: 'x' }, 503), lookup(env({ COCONENNE_ISOLATED_DATABASE: undefined }), async () => assert.fail('must not connect'))]) { const text = await (await serve(post())).text(); assert.match(text, /temporarily_unavailable/); assert.match(text, /doNotGuess/); assert.doesNotMatch(text, /priceMinor|\$\d/); }
});

test('LOOKUP-04: the host has one function, and errors never let a request past it', () => {
  const folder = new URL('../services/coco-lookup/', import.meta.url); assert.deepEqual(readdirSync(new URL('netlify/', folder)), ['edge-functions']); assert.deepEqual(readdirSync(new URL('netlify/edge-functions/', folder)), ['coco.ts']);
  assert.match(readFileSync(new URL('netlify/edge-functions/coco.ts', folder), 'utf8'), /onError: 'fail'/); assert.deepEqual(readdirSync(new URL('public/', folder)).sort(), ['404.html', 'robots.txt']);
  assert.doesNotMatch(readFileSync(new URL('lookup.ts', folder), 'utf8'), /console\.|x-kat/i);
});
