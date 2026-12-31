// Storefront language publication (DEC-086, migration 17): parsing the database answer, the proxy → render handoff,
// the four public configurations end to end through the routing table, and Studio → 설정 → 언어 관리 helpers.
// Pure modules only (node --test). Database behaviour: tests/database.test.ts LOCALES-01..03 and
// tests/postgres/studio-throttle.mjs step M. Browser: tests/i18n.spec.ts I18–I22.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  changedAtKst, changedByLabel, languageChangeRequest, languageErrorCode, languageErrorText, languageRows,
} from '../lib/admin/languages.ts';
import {
  encodeForwardedPublication, forwardedPublicationHeader, forwardedPublicationSource, loadLocaleAvailability, parsePublication,
  resolveAvailability, switcherLocales, type LocalePublication,
} from '../lib/i18n/availability.ts';
import type { Locale } from '../lib/i18n/config.ts';
import { routeRequest } from '../lib/i18n/routing.ts';

const root = join(import.meta.dirname, '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

test('publication: the database answer is parsed strictly; unknown languages are ignored, malformed answers fail', () => {
  assert.deepEqual(parsePublication([{ locale: 'ko', published: true }, { locale: 'en', published: true }, { locale: 'ja', published: false }]),
    [{ locale: 'ko', published: true }, { locale: 'en', published: true }, { locale: 'ja', published: false }]);
  // A language the database knows but this deployment does not (added by a later release) is left out.
  assert.deepEqual(parsePublication([{ locale: 'zh-Hant', published: true }, { locale: 'en', published: false }]), [{ locale: 'en', published: false }]);
  for (const bad of [null, {}, 'en', [{ locale: 'en' }], [{ locale: 'en', published: 'true' }], [{ locale: 1, published: true }], [null]]) {
    assert.throws(() => parsePublication(bad), JSON.stringify(bad));
  }
});

const configurations: [string, Partial<Record<Locale, boolean>>, Locale[]][] = [
  ['A Korean only', {}, ['ko']],
  ['B Korean + English', { en: true }, ['ko', 'en']],
  ['C Korean + Japanese', { ja: true }, ['ko', 'ja']],
  ['D Korean + English + Japanese', { en: true, ja: true }, ['ko', 'en', 'ja']],
];
const rows = (settings: Partial<Record<Locale, boolean>>): LocalePublication[] =>
  [{ locale: 'ko', published: true }, { locale: 'en', published: !!settings.en }, { locale: 'ja', published: !!settings.ja }];

test('publication: configurations A–D from a database source: header, public URLs, nested routes, saved choices', async () => {
  for (const [name, settings, expected] of configurations) {
    const availability = await loadLocaleAvailability({ name: 'database', load: async () => parsePublication(rows(settings)) }, { env: {} });
    assert.deepEqual(availability.public, expected, name);
    assert.deepEqual(availability.preview, [], name);
    assert.equal(availability.source, 'database', name);
    // The selector lists the public languages; with Korean alone it is not shown at all.
    assert.deepEqual(switcherLocales(availability), expected.length > 1 ? expected : [], name);
    for (const locale of ['en', 'ja'] as const) {
      for (const path of [`/${locale}`, `/${locale}/books`, `/${locale}/books/korean-handwriting-03`, `/${locale}/diaries`, `/${locale}/products/diary-000123`,
        `/${locale}/free-workbook/korean-handwriting`, `/${locale}/fonts/fumiune`, `/${locale}/library`, `/${locale}/checkout/x`]) {
        const decision = routeRequest(path, { enabled: availability.served });
        if (expected.includes(locale)) assert.notEqual(decision.kind === 'rewrite' && decision.route, 'ko-unavailable', `${name} ${path}`);
        else assert.equal(decision.kind === 'rewrite' && decision.route, 'ko-unavailable', `${name} ${path}`);
      }
      // A saved choice opens the home page in that language only while it is public; otherwise Korean, no redirect.
      const home = routeRequest('/', { enabled: availability.served, preferred: locale });
      assert.equal(home.kind === 'redirect', expected.includes(locale), `${name} saved ${locale}`);
    }
    // Korean pages are always served.
    assert.equal(routeRequest('/books', { enabled: availability.served }).kind, 'rewrite', name);
  }
});

test('publication: an operator preview never adds languages to public pages; inside a preview it adds only that language', () => {
  const operatorA = resolveAvailability(rows({}), { env: {}, operator: true });
  assert.deepEqual(operatorA.served, ['ko', 'en', 'ja']);
  assert.deepEqual(switcherLocales(operatorA, 'ko', {}), []); // the Korean storefront looks as it does to everyone
  assert.deepEqual(switcherLocales(operatorA, 'en', {}), ['ko', 'en']);
  const operatorB = resolveAvailability(rows({ en: true }), { env: {}, operator: true });
  assert.deepEqual(switcherLocales(operatorB, 'ko', {}), ['ko', 'en']);
  assert.deepEqual(switcherLocales(operatorB, 'ja', {}), ['ko', 'en', 'ja']);
  // Local review deployments (COCONENNE_PREVIEW_LOCALES) keep offering every previewed language everywhere.
  const review = { COCONENNE_PREVIEW_LOCALES: 'en,ja' };
  assert.deepEqual(switcherLocales(resolveAvailability(rows({}), { env: review }), 'ko', review), ['ko', 'en', 'ja']);
});

test('publication: the target first production configuration is B (Korean ON, English ON, Japanese OFF)', () => {
  const b = resolveAvailability(rows({ en: true }), { env: { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production', COCONENNE_PREVIEW_LOCALES: 'en,ja' } });
  assert.deepEqual(b.public, ['ko', 'en']);
  assert.deepEqual(b.served, ['ko', 'en']); // previews are refused on production; Japanese stays a 404
  const ja = routeRequest('/ja/books', { enabled: b.served });
  assert.equal(ja.kind === 'rewrite' && ja.route, 'ko-unavailable');
});

test('publication: the proxy hands its fresh answer to the render; a client copy is never trusted', async () => {
  assert.equal(forwardedPublicationHeader, 'x-coconenne-locale-publication');
  for (const [, settings, expected] of configurations) {
    const value = encodeForwardedPublication(resolveAvailability(rows(settings), { env: {} }, 'database'));
    assert.equal(value, expected.filter((code) => code !== 'ko').join(','));
    assert.deepEqual((await loadLocaleAvailability(forwardedPublicationSource(value), { env: {} })).public, expected);
  }
  // A failed read is forwarded as `fallback` and stays Korean only; malformed values also mean Korean only.
  assert.equal(encodeForwardedPublication(resolveAvailability(null, { env: {} })), 'fallback');
  for (const bad of ['fallback', 'en;ja', 'EN', ' en', 'en,,ja', '<script>']) {
    const availability = await loadLocaleAvailability(forwardedPublicationSource(bad), { env: {} });
    assert.deepEqual(availability.public, ['ko'], bad);
    assert.equal(availability.source, 'fallback', bad);
  }
  // Unknown codes in a well-formed value are ignored, never served.
  assert.deepEqual((await loadLocaleAvailability(forwardedPublicationSource('fr'), { env: {} })).public, ['ko']);
  // The proxy deletes any incoming copy before setting its own, on every request it handles.
  const proxy = read('proxy.ts');
  const deleteAt = proxy.indexOf('forwarded.delete(forwardedPublicationHeader)');
  const setAt = proxy.indexOf('forwarded.set(forwardedPublicationHeader');
  assert.ok(deleteAt > 0 && setAt > deleteAt);
  assert.match(proxy, /if \(fresh\) forwarded\.set/);
  // The proxy's matcher covers every page: only static files (the icon, robots.txt and sitemap.xml by exact name; the
  // /sitemap/, /og/, /covers and /previews folders), the image optimizer and the demo API are excluded (DEC-087).
  const source = /matcher: \['(.*)'\]/.exec(proxy)?.[1] ?? '';
  const matcher = source.replaceAll('\\\\', '\\'); // the TypeScript string literal's value
  assert.equal(matcher, String.raw`/((?!_next/static|_next/image|(?:favicon\.ico|favicon-(?:16|32|48)\.png|icon\.svg|icon-(?:96|192|512)\.png|apple-touch-icon\.png|robots\.txt|sitemap\.xml|d102bebfa777d46adbc715fa5a55cefe\.txt)$|sitemap/|og/|covers|shop-pictures/|previews|portfolio/|webfonts/|vendor/|api/demo).*)`);
  const proxied = new RegExp(`^${matcher}$`);
  for (const path of ['/', '/en', '/books', '/login', '/icon-x', '/iconography', '/favicon.ico.html', '/robots.txt/x', '/sitemap.xml2', '/og', '/ogre']) {
    assert.ok(proxied.test(path), `${path} goes through the proxy`);
  }
  for (const path of ['/favicon.ico', '/icon.svg', '/icon-192.png', '/apple-touch-icon.png', '/robots.txt', '/sitemap.xml', '/sitemap/en.xml', '/og/home-en.jpg']) {
    assert.ok(!proxied.test(path), `${path} is served as a file`);
  }
});

test('publication: reads are cached for pages (tag invalidated by Studio) and fresh in the proxy; never with a user session', () => {
  const source = read('lib/i18n/publication.ts');
  assert.match(source, /publicationTag = tags\.languages/);
  assert.match(read('lib/cache/tags.ts'), /languages: 'storefront-locales'/);
  assert.match(source, /mode === 'fresh' \? \{ cache: 'no-store' as const \} : \{ next: \{ revalidate: pageCacheOn\(\) \? ages\.site : 300, tags: \[publicationTag, tags\.all\] \} \}/);
  assert.match(source, /method: 'GET'/);
  assert.doesNotMatch(source, /Authorization|cookies\(/);
  assert.match(read('proxy.ts'), /publicationSource\('fresh'\)/);
  const actions = read('app/[locale]/studio/actions.ts');
  assert.match(actions, /refreshPublic\('languages'\)/);
  assert.match(actions, /export async function setLanguagePublication[\s\S]*?await requireAdmin\(/);
});

test('언어 관리 rows: application order, Korean always published, unknown rows ignored, malformed answers refused', () => {
  const result = languageRows([
    { locale: 'ja', published: false, revision: 0, updated_at: '2026-12-01T00:00:00Z', updated_by: null },
    { locale: 'en', published: true, revision: 3, updated_at: '2026-12-16T06:05:00Z', updated_by: { id: 'x', name: 'Synthetic Operator', email: 'operator@example.test' } },
    { locale: 'ko', published: true, revision: 0, updated_at: '2026-12-01T00:00:00Z', updated_by: null },
    { locale: 'fr', published: true, revision: 1, updated_at: '2026-12-01T00:00:00Z', updated_by: null },
  ]);
  assert.deepEqual(result.map((row) => [row.locale, row.nativeName, row.isDefault, row.published, row.revision]), [
    ['ko', '한국어', true, true, 0], ['en', 'English', false, true, 3], ['ja', '日本語', false, false, 0],
  ]);
  // The migration's own seed is not a change: no time or operator until someone changes it.
  assert.equal(result[2].updatedAt, null);
  assert.equal(result[2].updatedBy, null);
  assert.equal(changedAtKst(result[1].updatedAt!), '2026. 12. 16. 오후 3:05 KST');
  assert.equal(changedByLabel(result[1].updatedBy), 'Synthetic Operator (operator@example.test)');
  assert.equal(changedByLabel({ name: null, email: 'a@example.test' }), 'a@example.test');
  assert.equal(changedByLabel(null), '—');
  // A language without a row yet (a future addition) is listed as unpublished, revision 0.
  assert.deepEqual(languageRows([]).map((row) => [row.locale, row.published, row.revision]), [['ko', true, 0], ['en', false, 0], ['ja', false, 0]]);
  for (const bad of [null, {}, [{ locale: 'en', published: 'yes', revision: 1 }], [{ locale: 'en', published: true, revision: 1.5 }], [7]]) {
    assert.throws(() => languageRows(bad), JSON.stringify(bad));
  }
});

test('언어 관리 change: explicit confirmation required; Korean cannot be changed; malformed requests refused', () => {
  const form = (values: Record<string, string>) => ({ get: (name: string) => values[name] ?? null });
  assert.deepEqual(languageChangeRequest(form({ locale: 'en', published: 'true', revision: '2', confirm: 'en' })), { ok: true, locale: 'en', published: true, revision: 2 });
  assert.deepEqual(languageChangeRequest(form({ locale: 'ja', published: 'false', revision: '0', confirm: 'ja' })), { ok: true, locale: 'ja', published: false, revision: 0 });
  assert.deepEqual(languageChangeRequest(form({ locale: 'en', published: 'true', revision: '2' })), { ok: false, code: 'CN_LOCALE_UNCONFIRMED' });
  assert.deepEqual(languageChangeRequest(form({ locale: 'en', published: 'true', revision: '2', confirm: 'ja' })), { ok: false, code: 'CN_LOCALE_UNCONFIRMED' });
  assert.deepEqual(languageChangeRequest(form({ locale: 'ko', published: 'false', revision: '0', confirm: 'ko' })), { ok: false, code: 'CN_LOCALE_DEFAULT' });
  for (const values of [{ locale: 'fr', published: 'true', revision: '0', confirm: 'fr' }, { locale: 'en', published: 'on', revision: '0', confirm: 'en' },
    { locale: 'en', published: 'true', revision: '-1', confirm: 'en' }, { locale: 'en', published: 'true', revision: 'x', confirm: 'en' }]) {
    assert.deepEqual(languageChangeRequest(form(values)), { ok: false, code: 'CN_LOCALE_INVALID' }, JSON.stringify(values));
  }
  assert.equal(languageErrorCode({ message: 'CN_LOCALE_STALE: revision 3 expected 2', code: 'P0001' }), 'CN_LOCALE_STALE');
  assert.equal(languageErrorCode({ message: 'Could not find the function', code: 'PGRST202' }), 'PGRST202');
  assert.equal(languageErrorCode(null), 'unknown');
  for (const code of ['CN_LOCALE_STALE', 'CN_LOCALE_DEFAULT', 'CN_LOCALE_UNCONFIRMED', 'CN_LOCALE_INVALID', 'CN_ADMIN_REQUIRED', 'PGRST202', 'XX000']) {
    assert.match(languageErrorText(code), /[가-힣]/, code);
  }
  assert.match(languageErrorText('PGRST202'), /마이그레이션 17/);
});

test('언어 관리 page: Studio-only, MFA operators only, Korean UI, every change audited', () => {
  const page = read('app/[locale]/studio/settings/languages/page.tsx');
  assert.match(page, /requireAdmin\(/);
  assert.match(page, /rpc\('studio_storefront_locales'\)/);
  const migration = read('supabase/migrations/20261227000000_storefront_locales.sql');
  assert.match(migration, /'locale_published'/);
  assert.match(migration, /'locale_unpublished'/);
  assert.match(migration, /perform private\.require_admin\(\);/);
  assert.match(migration, /uid uuid := private\.require_admin\(\);/);
  const audit = read('lib/admin/audit.ts');
  assert.match(audit, /locale_published: '언어 공개'/);
  assert.match(audit, /locale_unpublished: '언어 비공개 전환'/);
});
