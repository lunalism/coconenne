// Pictures as search engines are told them, the reading of finished pages, and why a product is a candidate (DEC-186).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { product, workbook } from '../lib/seo/jsonld.ts';
import { publicImage } from '../lib/seo/image.ts';
import { checkPages, imageProblem, readPage } from '../lib/seo/page-check.ts';
import { searchReasons } from '../lib/admin/search-reasons.ts';
import type { CatalogRow } from '../lib/admin/catalog.ts';

const origin = 'https://coconenne.net', base = 'https://example.supabase.co', env = { SUPABASE_URL: base }, id = '11111111-2222-4333-8444-555555555555';

test('IMAGE-01 our own pictures get one whole address; anything else gets none', () => {
  assert.equal(publicImage('/covers/a.jpg', env), `${origin}/covers/a.jpg`);
  assert.equal(publicImage(`/api/media/${id}/original`, env), `${origin}/api/media/${id}/original`);
  assert.equal(publicImage(`${origin}/covers/a.jpg`, env), `${origin}/covers/a.jpg`);
  assert.equal(publicImage(`${base}/storage/v1/object/public/shop-pictures/media/${id}/original.webp`, env), `${origin}/api/media/${id}/original`);
  assert.equal(publicImage(`${base}/storage/v1/object/public/product-covers/a.jpg`, env), `${base}/storage/v1/object/public/product-covers/a.jpg`);
  for (const bad of [null, '', '//evil.example/a.jpg', 'https://evil.example/a.jpg', `https://example.supabase.co.evil.example/storage/v1/object/public/shop-pictures/a.jpg`, `${base}/storage/v1/object/public/content-media/a.jpg`, `${base}/storage/v1/object/sign/shop-pictures/a.jpg?token=x`,
    `${base}/storage/v1/object/public/shop-pictures/../content-media/a.jpg`, 'http://coconenne.net/a.jpg', 'https://user:pw@coconenne.net/a.jpg', 'javascript:alert(1)', 'data:image/png;base64,AA', '/\\evil.example/a.jpg', 'covers/a.jpg']) assert.equal(publicImage(bad, env), null, String(bad));
});

test('IMAGE-02 structured data never joins two addresses and leaves a foreign picture out', () => {
  const facts = { path: '/products/x', name: 'n', description: 'd', url: `${origin}/products/x`, sku: 'x', category: 'c' };
  assert.equal(product({ ...facts, image: '/covers/x.jpg' }).image, `${origin}/covers/x.jpg`);
  assert.equal(JSON.parse(JSON.stringify(product({ ...facts, image: 'https://evil.example/x.jpg' }))).image, undefined);
  assert.equal(typeof workbook, 'function');
});

test('IMAGE-03 what a search engine could not fetch is named', () => {
  assert.equal(imageProblem(`${origin}/api/media/${id}/original`, origin), null); assert.equal(imageProblem(`${origin}/covers/a.jpg`, origin), null);
  for (const bad of [`${origin}https://example.supabase.co/a.jpg`, '/covers/a.jpg', 'http://coconenne.net/a.jpg', 'https://evil.example/a.jpg', `${origin}/api/shop-picture/a.jpg`, `${origin}/api/studio/a`]) assert.ok(imageProblem(bad, origin), bad);
});

const html = (over: Partial<Record<'canonical' | 'robots' | 'image' | 'data' | 'alternate' | 'more', string>> = {}) => `<html lang="ko"><head><title>T</title><meta name="description" content="D"/><meta name="robots" content="${over.robots ?? 'index, follow'}"/><link rel="canonical" href="${over.canonical ?? `${origin}/a`}"/>${over.alternate ?? ''}
<meta property="og:title" content="T"/><meta property="og:description" content="D"/><meta property="og:url" content="${origin}/a"/><meta property="og:image" content="${over.image ?? `${origin}/c.jpg`}"/><meta name="twitter:card" content="summary"/><meta name="twitter:title" content="T"/>${over.more ?? ''}
<script type="application/ld+json">${over.data ?? JSON.stringify({ '@graph': [{ '@type': 'WebPage', url: `${origin}/a` }] })}</script></head></html>`;
const kinds = (text: string, open = true) => checkPages([readPage('/a', 200, text)], { origin, open }).map((one) => one.kind);

test('CHECK-01 a good page has no problem, and each fault is found', () => {
  assert.deepEqual(kinds(html()), []); assert.deepEqual(kinds(html({ robots: 'noindex, nofollow' }), false), []);
  assert.deepEqual(kinds(html({ robots: 'noindex' })), ['page']); assert.deepEqual(kinds(html(), false), ['page']);
  assert.deepEqual(kinds(html({ canonical: `${origin}/b` })), ['canonical']); assert.deepEqual(kinds(html({ more: `<link rel="canonical" href="${origin}/a"/>` })), ['canonical']);
  assert.deepEqual(kinds(html({ image: `${origin}https://x.example/a.jpg` })), ['image']); assert.deepEqual(kinds(html({ data: '{' })), ['data']);
  assert.deepEqual(kinds(html({ data: JSON.stringify({ '@graph': [{ '@type': 'WebPage', url: `${origin}/a` }, { '@type': 'Product', name: 'n', url: 'u', image: 'i' }] }) })).sort(), ['data', 'image']);
  assert.deepEqual(kinds(html({ alternate: `<link rel="alternate" hrefLang="ko" href="${origin}/a"/><link rel="alternate" hrefLang="en" href="${origin}/en/a"/><link rel="alternate" hrefLang="x-default" href="${origin}/a"/>` })), ['languages']);
  assert.deepEqual(kinds(html({ more: '<a href="/site-cache/ko/books">x</a>' })), ['page']);
  assert.deepEqual(checkPages([readPage('/a', 404, '')], { origin, open: true }).map((one) => one.kind), ['page']);
});

test('REASON-01 every product is either a candidate or says why not', () => {
  const row = (over: Partial<CatalogRow>): CatalogRow => ({ id: `book/${over.key}`, key: 'k', name: 'n', also: '', series: '', type: 'book', language: 'ko', state: 'live', status: '공개', draft: false, sale: 'on_sale', link: true, store: '', price: '', cover: null, updated: '', edit: '/studio', missing: '', ...over } as CatalogRow);
  const out = searchReasons([row({ key: 'in' }), row({ key: 'hid', state: 'hidden' }), row({ key: 'end', sale: 'ended' }), row({ key: 'aqua', type: 'diary' }), row({ key: 'soon', sale: 'none' }), row({ id: 'goods/talk--en', key: 'talk--en' })], new Set(['/books/in', '/en/products/talk']), new Map([['aqua', 'sage']]));
  assert.deepEqual(out.map((one) => one.why), ['포함 · 한국어', '제외 · 비공개', '제외 · 판매 종료', '제외 · 대표 색상 sage 페이지가 대신합니다', '제외 · 판매 준비 중', '포함 · 영어']);
});
