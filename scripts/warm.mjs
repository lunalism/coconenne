// Opens the public pages once after a deploy, so the first visitor does not wait for them (docs/NETLIFY.md).
//   node scripts/warm.mjs https://coconenne.net [--main]     --main: only the start pages of each section
// Reads only: it asks for the pages in the site's own sitemap, three at a time, and prints how long they took. While search
// indexing is off there is no sitemap; then it follows the links to the site's own pages instead.
const [site, only] = process.argv.slice(2);
if (!/^https?:\/\/[^/]+$/.test(site ?? '')) { console.error('warm: give the site address without a path'); process.exit(2); }
const main = ['', '/apps/mellow', '/projects', '/about', '/books', '/diaries', '/free-workbook'];
const listed = async () => {
  const answer = await fetch(`${site}/sitemap.xml`);
  return answer.ok ? [...(await answer.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname) : [];
};
const sitemap = only === '--main' ? [] : await listed();
const paths = [...new Set([...['', '/en', '/ja'].flatMap((language) => main.map((path) => (language + path) || '/')), ...(only === '--main' ? [] : sitemap)])];
const rows = [], known = new Set(paths);
const follow = only !== '--main' && sitemap.length === 0;
const found = (html) => { for (const [, path] of html.matchAll(/<a[^>]+href="(\/[a-z0-9/-]*)"/g)) if (!known.has(path) && !/^\/((en|ja)\/)?(studio|login|library|account|orders|checkout|api)(\/|$)/.test(path)) { known.add(path); paths.push(path); } };
const work = async () => { for (let path; (path = paths.shift());) {
  const started = performance.now();
  try { const answer = await fetch(site + path, { redirect: 'manual' }); const html = await answer.text(); if (follow && answer.ok) found(html); rows.push({ path, status: answer.status, ms: Math.round(performance.now() - started) }); }
  catch (error) { rows.push({ path, status: 0, ms: 0 }); console.error(`warm: ${path}: ${error.message}`); }
} };
await Promise.all([work(), work(), work()]);
if (paths.length) await Promise.all([work(), work(), work()]); // links found by the last page of all
const failed = rows.filter((row) => row.status === 0 || row.status >= 500);
console.log(`warm: ${rows.length} pages, slowest ${Math.max(...rows.map((row) => row.ms))} ms, not found ${rows.filter((row) => row.status === 404).length}, failed ${failed.length}`);
process.exit(failed.length ? 1 : 0);
