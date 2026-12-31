// Tells IndexNow (Bing, Naver, Yandex and others; not Google) which pages changed. Shows what it would send and sends nothing
// unless --send is given, which needs the owner's approval each time. https://www.indexnow.org/documentation
//   node scripts/indexnow.mjs /books/bimoji-monthly-01 /en/books …            pages by hand
//   node scripts/indexnow.mjs --sitemap ko.xml                                pages of a saved sitemap file
// The key only proves that the sender controls the site; it is public by design (public/<key>.txt).
import { readdirSync, readFileSync } from 'node:fs';

const host = 'coconenne.net', origin = `https://${host}`, args = process.argv.slice(2), send = args.includes('--send');
const key = readdirSync(new URL('../public', import.meta.url)).find((name) => /^[0-9a-f]{32}\.txt$/.test(name))?.slice(0, 32);
const at = args.indexOf('--sitemap'), listed = at < 0 ? [] : [...readFileSync(args[at + 1], 'utf8').matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
const urls = [...new Set([...listed, ...args.filter((arg) => arg.startsWith('/')).filter((arg) => arg !== args[at + 1] || at < 0).map((path) => origin + path)])];
if (!key || !urls.length || urls.length > 10_000 || urls.some((url) => new URL(url).origin !== origin || /\/(studio|api|auth|login)\b/.test(url))) { console.error('No key, no page, too many pages, or a page that is not public.'); process.exit(1); }
const body = { host, key, keyLocation: `${origin}/${key}.txt`, urlList: urls };
console.log(`${urls.length} pages\n${urls.join('\n')}`);
if (!send) console.log('Nothing was sent.');
else {
  // A page that asks not to be indexed must not be announced: look at one before sending.
  const page = await (await fetch(urls[0])).text();
  if (/<meta name="robots" content="[^"]*noindex/.test(page)) { console.error('The site is closed to search. Nothing was sent.'); process.exit(1); }
  const answer = await fetch('https://api.indexnow.org/indexnow', { method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' }, body: JSON.stringify(body) });
  console.log(`IndexNow answered ${answer.status}`);
}
