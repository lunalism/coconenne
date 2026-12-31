// Reads the sitemaps of a site running on this computer and checks every page in them. node audit.mjs http://127.0.0.1:3377
import { readFileSync } from 'node:fs';
const site = JSON.parse(readFileSync(new URL('../project.json', import.meta.url), 'utf8')), base = process.argv[2] ?? '';
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(base)) { console.error('Only a site on this computer.'); process.exit(2); }
const un = (text = '') => text.replaceAll('&amp;', '&').replaceAll('&quot;', '"').replaceAll('&#x27;', "'"), wrong = [], say = (path, what) => wrong.push(`${path}: ${what}`);
const get = async (path) => { const answer = await fetch(base + path, { redirect: 'manual' }); return { status: answer.status, body: await answer.text() }; };
const local = (url) => new URL(url).pathname, same = (url) => new URL(url).href;
const index = await get('/sitemap.xml'); if (index.status !== 200) { console.error(`sitemap.xml answers ${index.status}: is search simulated?`); process.exit(2); }
const listed = []; for (const [, map] of index.body.matchAll(/<loc>([^<]*)<\/loc>/g)) for (const [, url] of (await get(local(map))).body.matchAll(/<loc>([^<]*)<\/loc>/g)) listed.push(same(url));
const pages = new Map();
const read = async (url) => { const { status, body } = await get(local(url)), one = (pattern) => un(pattern.exec(body)?.[1]);
  let data = []; try { data = [...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((match) => { const node = JSON.parse(match[1]); return node['@graph'] ?? [node]; }); } catch { say(url, 'structured data cannot be read'); }
  pages.set(url, { status, title: one(/<title>([^<]*)/), description: one(/<meta name="description" content="([^"]*)/), robots: one(/<meta name="robots" content="([^"]*)/), canonical: one(/<link rel="canonical" href="([^"]*)/),
    languages: Object.fromEntries([...body.matchAll(/hrefLang="([^"]+)" href="([^"]+)"/gi)].map((match) => [match[1], same(un(match[2]))])), h1: (body.match(/<h1[\s>]/g) ?? []).length, unnamed: (body.match(/<img (?![^>]*\balt=)[^>]*>/g) ?? []).length, data, body: un(body) }); };
const queue = [...listed]; await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await read(queue.shift()); }));
const languageOf = (url) => Object.entries(site.languages).filter(([, prefix]) => prefix && (local(url) === prefix || local(url).startsWith(`${prefix}/`)))[0]?.[0] ?? site.xDefault, seen = { title: new Map(), description: new Map() };
for (const [url, page] of pages) {
  if (page.status !== 200) say(url, `answers ${page.status}`); if (!/^index/.test(page.robots)) say(url, `robots “${page.robots}”`);
  if (!page.canonical || same(page.canonical) !== url) say(url, `canonical ${page.canonical}`); if (page.h1 !== 1) say(url, `${page.h1} main headings`); if (page.unnamed) say(url, `${page.unnamed} images without a text`);
  if (site.neverIndexed.some((path) => local(url).includes(path))) say(url, 'must never be in a sitemap');
  const language = languageOf(url); if (page.title.length > site.titleMax[language]) say(url, `title of ${page.title.length} characters`);
  for (const key of ['title', 'description']) { if (!page[key]) say(url, `no ${key}`); const mark = `${language} ${page[key]}`; if (seen[key].has(mark)) say(url, `same ${key} as ${seen[key].get(mark)}`); seen[key].set(mark, url); }
  for (const [code, other] of Object.entries(page.languages)) if (JSON.stringify(pages.get(other)?.languages) !== JSON.stringify(page.languages)) say(url, `${code} page ${other} does not answer back`);
  const text = JSON.stringify(page.data); for (const fact of site.forbiddenFacts) if (text.includes(`"${fact}"`)) say(url, `structured data states ${fact}`);
  for (const offer of page.data.flatMap((node) => [node.offers ?? []].flat())) if (offer.price > 0 && (offer.seller?.name !== site.seller || !page.body.includes(`href="${offer.url}"`) || !page.body.includes(String(offer.price)))) say(url, 'an offer that is not a button of the page');
}
console.log(`${pages.size} pages, ${wrong.length} problems`); for (const line of wrong) console.log(` ${line}`); process.exit(wrong.length ? 1 : 0);
