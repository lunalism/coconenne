// Selling on outside platforms: switches, environment, addresses, prices and the Studio form (no database, no network).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { minorAmount, offerGroups, offerStatus, parseOffer, probeOffer, type OfferProduct, type OfferRow } from '../lib/admin/offers.ts';
import { inspectListing, parseListing, priceField } from '../lib/admin/listings.ts';
import { isShopStudioPath, settingsNavFor, studioNavFor, safeStudioPath } from '../lib/admin/paths.ts';
import { justCreated, signInOpen } from '../lib/auth/admission.ts';
import { cardOffer, checkOfferUrl, offerPrice, offersFor, offerView, publicOffers, withVariant, type Offer } from '../lib/commerce/offers.ts';
import { staticCatalogue } from '../lib/commerce/static-catalogue.ts';
import { databaseRefusal, isRealDatabase } from '../lib/site/database-guard.ts';
import { allBuiltIn, builtInListing, diaryLanguages, diaryOptionKey, freeOffer, isListingId, listedOffers, listingIds, publicListings, sampleOffers, setOffers, storedShape } from '../lib/commerce/listings.ts';
import { findIssue } from '../lib/catalog.ts';
import { findKoreanIssue } from '../lib/i18n/catalog/korean-series.ts';
import { buildMarks, draftsShown, isLocal, isService, isTestDeployment, ownQuery, redirectSettles, siteEnvironment } from '../lib/site/environment.ts';
import { closedSections, switchedOn, switchesFrom } from '../lib/site/switches.ts';

const page = 'https://example-shop.gumroad.com/l/sample';

test('EXT-01: outside sales are the default; own orders, every way to pay and everything for members are off; only the operator signs in', () => {
  const on = switchesFrom({});
  for (const name of ['new_members', 'visitor_login', 'own_orders', 'bank_transfer', 'card_checkout', 'file_checks', 'member_login', 'library', 'refunds', 'closure', 'shop_studio'] as const) assert.equal(on[name], false, name);
  for (const name of ['admin_login', 'external_links', 'free_downloads'] as const) assert.equal(on[name], true, name);
  const own = switchesFrom({ COCONENNE_SALES_MODE: 'commerce' });
  assert.ok(own.own_orders && own.bank_transfer && own.new_members && own.library && own.shop_studio && !own.external_links);
  // The screens for earlier members are switched off, not gone.
  const back = switchesFrom({ COCONENNE_SWITCHES: 'member_login=on,library=on,refunds=on,closure=on,shop_studio=on' });
  assert.ok(back.library && back.refunds && back.closure && back.shop_studio && !back.own_orders && !back.new_members);
  assert.ok(!switchedOn('library', { COCONENNE_SWITCHES: 'library=on' }), 'no library without a member login');
});

test('EXT-02: single switches change alone; a payment way cannot be on without orders, nor new members without the member login', () => {
  assert.equal(switchedOn('free_downloads', { COCONENNE_SWITCHES: ' free_downloads = off , nonsense=on, external_links=maybe' }), false);
  assert.equal(switchedOn('external_links', { COCONENNE_SWITCHES: 'external_links=maybe' }), true);
  const on = switchesFrom({ COCONENNE_SWITCHES: 'card_checkout=on,bank_transfer=on,new_members=on,member_login=off' });
  assert.ok(!on.card_checkout && !on.bank_transfer && !on.new_members);
});

test('EXT-03: only the real site is the service; other hosts must be told, and a Netlify test never is', () => {
  assert.ok(isService({ VERCEL: '1', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }));
  // Vercel too since P4.13: a production deployment nobody declared (an old project, a merge) is a public test; a preview never is the service.
  assert.deepEqual(siteEnvironment({ VERCEL: '1', VERCEL_ENV: 'production' }), { host: 'vercel', stage: 'preview', service: false });
  for (const env of [{ VERCEL: '1', VERCEL_ENV: 'preview' }, { VERCEL: '1', VERCEL_ENV: 'development' }, { VERCEL: '1' }]) assert.ok(!isService({ ...env, COCONENNE_SERVICE: 'production' }));
  assert.ok(!draftsShown({ VERCEL: '1', VERCEL_ENV: 'production' }) && !draftsShown({ VERCEL: '1', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }));
  // A Netlify function is told almost nothing; the build's own context decides, and even a production deploy has to say it is the real site.
  const netlify = (context: string) => ({ host: 'netlify', context });
  assert.deepEqual(siteEnvironment({}, netlify('production')), { host: 'netlify', stage: 'preview', service: false });
  assert.deepEqual(siteEnvironment({ COCONENNE_SERVICE: 'production' }, netlify('deploy-preview')), { host: 'netlify', stage: 'preview', service: false });
  assert.deepEqual(siteEnvironment({ COCONENNE_SERVICE: 'production' }, netlify('production')), { host: 'netlify', stage: 'production', service: true });
  const site = { SITE_ID: 'x' };
  assert.ok(isTestDeployment(site) && !isLocal(site) && !draftsShown(site));
  assert.ok(draftsShown({ VERCEL: '1', VERCEL_ENV: 'preview' }));
  // An unknown host is a public preview, never somebody's computer.
  for (const env of [{ KUBERNETES_SERVICE_HOST: '10.0.0.1' }, { COCONENNE_SITE_URL: 'https://coconenne.net' }]) assert.ok(isTestDeployment(env) && !isLocal(env));
  assert.ok(isLocal({}) && !isTestDeployment({}));
  assert.deepEqual(buildMarks({ NETLIFY: 'true', CONTEXT: 'deploy-preview' }), { COCONENNE_BUILD_HOST: 'netlify', COCONENNE_BUILD_CONTEXT: 'deploy-preview' });
});

test('EXT-04: only an https product page of the platform is accepted, and comes back in one form', () => {
  assert.deepEqual(checkOfferUrl('gumroad', ` ${page}/ `), { ok: true, url: page });
  assert.deepEqual(checkOfferUrl('gumroad', `${page}?variant=Dusty%20Blue`), { ok: true, url: `${page}?variant=Dusty%20Blue` });
  const refused: [string, string][] = [['', 'empty'], ['http://example-shop.gumroad.com/l/sample', 'not_https'], ['javascript:alert(1)', 'not_https'], ['https://gumroad.com.example.test/l/sample', 'wrong_host'], ['https://evilgumroad.com/l/sample', 'wrong_host'],
    ['https://user:pw@gumroad.com/l/sample', 'wrong_host'], ['https://gumroad.com:8443/l/sample', 'wrong_host'], ['https://example-shop.gumroad.com/', 'not_product'], [`${page}?email=a@example.test`, 'parameters'], [`${page}?variant=a&wanted=true`, 'parameters'], [`${page}#x`, 'parameters'], ['https://example-shop.gumroad.com/l/a"b', 'invalid']];
  for (const [url, problem] of refused) assert.deepEqual(checkOfferUrl('gumroad', url), { ok: false, problem }, url);
  assert.equal(checkOfferUrl('booth', 'https://booth.pm/ja/items/1').ok, false);
  assert.equal(withVariant(`${page}?variant=old`, '더스티 블루'), `${page}?variant=${encodeURIComponent('더스티 블루')}`);
});

test('EXT-05: the public answer is checked again; a language uses its own offers, else those for all; no address, no button', () => {
  const offers = publicOffers([{ slug: 'a', platform: 'gumroad', locale: 'all', state: 'on_sale', url: page, price_mode: 'exact', price_minor: 990, currency: 'USD' }, { slug: 'a', platform: 'gumroad', locale: 'en', state: 'stopped', price_mode: 'hidden' },
    { slug: 'b', platform: 'gumroad', locale: 'all', state: 'on_sale', url: 'https://example.test/l/x' }, { slug: 'c', platform: 'unknown', locale: 'all', state: 'on_sale', url: page }, null]);
  assert.deepEqual([...offers.keys()], ['a']);
  assert.equal(offerView(offersFor(offers.get('a'), 'ko')).state, 'on_sale');
  assert.equal(offerView(offersFor(offers.get('a'), 'en')).state, 'stopped');
  assert.equal(offerView(offersFor(offers.get('b'), 'ko')).state, 'preparing');
  assert.equal(publicOffers('nonsense').size, 0);
});

test('EXT-06: price display modes', () => {
  const offer = (priceMode: Offer['priceMode']): Offer => ({ platform: 'gumroad', locale: 'all', state: 'on_sale', url: page, priceMode, priceMinor: ['exact', 'from', 'about'].includes(priceMode) ? 990 : null, currency: ['exact', 'from', 'about'].includes(priceMode) ? 'USD' : null, buttonLabel: null });
  assert.equal(offerPrice(offer('exact'), 'en'), '$9.90');
  assert.equal(offerPrice(offer('from'), 'ko'), '$9.90부터');
  assert.equal(offerPrice(offer('about'), 'en'), 'About $9.90');
  assert.equal(offerPrice(offer('at_seller'), 'ko'), '가격은 Gumroad에서 확인');
  assert.equal(offerPrice(offer('hidden'), 'ko'), null);
  assert.equal(cardOffer([{ state: 'preparing' }], 'ko'), '판매 준비 중');
  assert.equal(cardOffer([{ state: 'on_sale', offers: [offer('hidden')] }], 'en'), 'On sale on Gumroad');
});

test('EXT-07: the Studio form: amounts per currency, label and address errors, nothing half accepted', () => {
  assert.equal(minorAmount('9.90', 'USD'), 990); assert.equal(minorAmount('10,000', 'KRW'), 10000);
  for (const [value, currency] of [['9.999', 'USD'], ['1.5', 'KRW'], ['0', 'USD'], ['-1', 'USD'], ['1e3', 'KRW']] as const) assert.equal(minorAmount(value, currency), null, value);
  const form = (values: Record<string, string>) => new Map(Object.entries({ platform: 'gumroad', locale: 'all', url: page, price_mode: 'at_seller', state: 'on_sale', visible: 'on', ...values }));
  const ok = parseOffer(form({}));
  assert.ok(ok.ok && ok.values.visible && ok.values.price_minor === null && ok.values.sort_order === 100);
  const bad = parseOffer(form({ url: 'https://example.test/', price_mode: 'exact', price: 'x', currency: 'USD', button_label: '<b>' }));
  assert.ok(!bad.ok && bad.errors.url && bad.errors.price && bad.errors.label);
  assert.ok(!parseOffer(form({ state: 'free' })).ok);
});

test('EXT-08: what the operator reads about a link matches what visitors get', () => {
  const row = { state: 'on_sale', visible: true, link_state: 'ok' } as OfferRow;
  assert.deepEqual([offerStatus(row).live, offerStatus({ ...row, link_state: 'unchecked' }).label, offerStatus({ ...row, link_state: 'problem' }).label, offerStatus({ ...row, visible: false }).live, offerStatus(row, false).live], [true, '링크 확인 전', '링크 확인 필요', false, false]);
});

test('EXT-09: looking at an address: only the platform is contacted, also after a redirect; silence decides nothing', async () => {
  const seen: string[] = [];
  const answer = (map: Record<string, [number, string?]>) => (async (input: string | URL | Request) => { const url = String(input); seen.push(url); const hit = map[url]; if (!hit) throw new Error('offline'); return new Response(null, { status: hit[0], headers: hit[1] ? { location: hit[1] } : {} }); }) as typeof fetch;
  assert.deepEqual(await probeOffer('gumroad', page, answer({ [page]: [200] })), { result: 'ok', note: 'http_200' });
  assert.deepEqual(await probeOffer('gumroad', page, answer({ [page]: [404] })), { result: 'problem', note: 'not_found' });
  assert.deepEqual(await probeOffer('gumroad', page, answer({ [page]: [302, 'http://127.0.0.1/admin'] })), { result: 'problem', note: 'moved' });
  assert.deepEqual(await probeOffer('gumroad', page, answer({ [page]: [403] })), { result: 'unknown' });
  assert.deepEqual(await probeOffer('gumroad', page, answer({})), { result: 'unknown' });
  assert.ok(seen.every((url) => url === page));
});

test('EXT-10: 55 diaries form 11 editions of 5 colours', () => {
  const products = staticCatalogue.map((item) => ({ slug: item.slug, title: item.title, status: 'published', category: 'diary', series: item.series, colour: item.colour, duration_months: item.duration_months, dated: item.dated, year_from: item.year_from, year_to: item.year_to, price_krw: null }) as OfferProduct);
  const groups = offerGroups(products);
  assert.equal(groups.length, 11); assert.ok(groups.every((group) => group.edition && group.products.length === 5));
  assert.ok(staticCatalogue.every((item) => item.price_krw === null && item.orderable === false));
});

test('EXT-11: signing in: operators and earlier customers by separate switches; a first sign-in is recognised', () => {
  const on = { admin_login: true, member_login: false };
  assert.ok(signInOpen('/studio', on) && signInOpen('/studio/links?x=1', on) && !signInOpen('/library', on) && !signInOpen('/studios', on));
  const now = Date.parse('2026-12-27T00:10:00Z');
  assert.ok(justCreated('2026-12-27T00:09:00Z', now) && justCreated(undefined, now) && !justCreated('2026-12-01T00:00:00Z', now));
});

test('EXT-12: the Studio menu per way of selling', () => {
  const names = (mode: 'external' | 'commerce') => studioNavFor('/studio', mode).map((item) => item.href.slice('/studio'.length));
  assert.ok(names('external').includes('/links') && !names('external').includes('/payments') && !names('external').includes('/sales'));
  assert.ok(!names('commerce').includes('/links') && names('commerce').includes('/payments'));
  assert.deepEqual(studioNavFor('/studio', 'external').filter((item) => item.earlier).map((item) => item.name), ['주문·입금', '환불', '다운로드']);
  assert.ok(!settingsNavFor('/studio', 'external').some((item) => /payment/.test(item.href)));
  assert.equal(safeStudioPath('/studio/settings/site'), '/studio/settings/site');
  assert.equal(studioNavFor('/studio', 'external', false).some((item) => item.earlier), false);
  assert.ok(!settingsNavFor('/studio', 'external', false).some((item) => /notices|holidays|privacy|payment/.test(item.href)));
  for (const path of ['/studio/orders', '/studio/orders/1', '/studio/refunds?state=overdue', '/studio/downloads', '/studio/payments', '/studio/sales', '/studio/settings/holidays', '/studio/settings/privacy']) assert.ok(isShopStudioPath(path), path);
  for (const path of ['/studio', '/studio/products', '/studio/links', '/studio/settings/policies', '/studio/settings/security', '/studio/audit']) assert.ok(!isShopStudioPath(path), path);
});

test('EXT-14: the owner’s 11 Gumroad pages: every option opens at its own version and none is used twice', () => {
  const all = listingIds.map(builtInListing);
  assert.deepEqual(all.map((item) => item.options.length).sort((a, b) => a - b), [0, 0, 0, 0, 0, 0, 11, 11, 14, 14, 14]);
  assert.equal(new Set(all.map((item) => item.url)).size, 11);
  const seen = new Set<string>();
  for (const listing of all) {
    assert.deepEqual(checkOfferUrl('gumroad', listing.url), { ok: true, url: listing.url }, listing.id);
    for (const option of listing.options) {
      const url = withVariant(listing.url, option.name), parts = new URL(url);
      assert.deepEqual(checkOfferUrl('gumroad', url), { ok: true, url }, url);
      assert.equal(parts.searchParams.get('variant'), option.name);
      assert.ok(option.priceMinor! > 0 && !seen.has(url), url);
      seen.add(url);
    }
  }
  assert.equal(seen.size, 64);
});

test('EXT-17: 36 monthly issues each open their own month, at 3.99 dollars, in the language they are explained in', () => {
  const months = Array.from({ length: 12 }, (_, i) => i + 1), two = (n: number) => String(n).padStart(2, '0');
  const english = (month: number) => new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' }).format(Date.UTC(2027, month - 1, 1));
  const series = [['bimoji-monthly-', 'ko', (m: number) => `${m}월호`], ['korean-handwriting-', 'en', english], ['korean-handwriting-ja-', 'ja', (m: number) => `${m}月号`]] as const;
  const urls = new Set<string>();
  for (const [prefix, language, name] of series) for (const month of months) {
    const slug = prefix + two(month), found = listedOffers(allBuiltIn(), slug, 'ko');
    assert.ok(findIssue(slug) || findKoreanIssue(slug), slug);
    assert.equal(found.length, 1, slug);
    assert.equal(new URL(found[0].url!).searchParams.get('variant'), name(month), slug);
    assert.deepEqual([found[0].language, offerPrice(found[0], 'ko')], [language, '$3.99'], slug);
    urls.add(found[0].url!);
  }
  assert.equal(urls.size, 36);
});

test('EXT-18: 55 colours reach 11 options per file language; colour never changes the link', () => {
  let mapped = 0;
  for (const locale of ['ko', 'en', 'ja'] as const) {
    const byEdition = new Map<string, Set<string>>();
    for (const item of staticCatalogue) {
      const diary = { durationMonths: item.duration_months, dated: item.dated, yearFrom: item.year_from, yearTo: item.year_to } as { durationMonths: number; dated: boolean; yearFrom: number | null; yearTo: number | null };
      const found = listedOffers(allBuiltIn(), item.slug, locale, { series: item.series ?? null, diary });
      assert.deepEqual(found.map((offer) => offer.language), diaryLanguages[locale], item.slug);
      assert.ok(found.every((offer) => offer.allColours && offer.direct && new URL(offer.url!).searchParams.get('variant')), item.slug);
      const edition = diaryOptionKey({ ...diary, months: diary.durationMonths }), urls = byEdition.get(edition) ?? new Set<string>();
      found.forEach((offer) => urls.add(offer.url!));
      byEdition.set(edition, urls);
      if (locale === 'ko') mapped += found.length;
    }
    assert.equal(byEdition.size, 11, locale);
    assert.ok([...byEdition.values()].every((urls) => urls.size === 2), locale);
  }
  assert.equal(mapped, 110);
});

test('EXT-19: sets, samples and free books; a stored record replaces the built-in one and is never guessed', () => {
  for (const [slug, half, full] of [['bimoji-monthly-01', '1~6월 묶음 (6권)', '전권 12개월 (12권 · 1,119쪽)'], ['korean-handwriting-03', 'January–June (6 volumes)', 'Full year, January–December (12 volumes)'], ['korean-handwriting-ja-12', '1〜6月号（6冊）', '全12冊（1〜12月号）']]) {
    const sets = setOffers(allBuiltIn(), slug);
    assert.deepEqual(sets.map(({ key, offer }) => [key, new URL(offer.url!).searchParams.get('variant'), offerPrice(offer, 'en')]), [['half', half, '$15.99'], ['full', full, '$25.99']], slug);
  }
  assert.deepEqual(setOffers(allBuiltIn(), 'diary-1year-sage'), []);
  assert.deepEqual(['ko', 'en', 'ja'].map((locale) => sampleOffers(allBuiltIn(), locale as 'ko').map((offer) => offer.language)), [['ko', 'en'], ['en', 'ko'], ['ko', 'en']]);
  assert.equal(freeOffer(allBuiltIn(), 'korean-free-ja')?.language, 'ja');
  assert.equal(offerPrice(freeOffer(allBuiltIn(), 'conjugation-ko')!, 'ja'), '無料');
  assert.ok(isListingId('diary-ko') && !isListingId('toString'));

  const data = storedShape(builtInListing('bimoji-ko')), row = (over: object, link_state = 'ok') => ({ listings: [{ id: 'bimoji-ko', data: { ...data, ...over }, link_state }], held: [] });
  const first = (answer: unknown) => listedOffers(publicListings(answer).listings, 'bimoji-monthly-01', 'ko')[0];
  assert.match(first(row({ url: page })).url!, /example-shop.*variant=/);
  assert.equal(first(row({ url: page, options: data.options.map((option) => ({ ...option, checked: false })) })).url, page, 'an unchecked version opens the page itself');
  assert.equal(first(row({ url: page }, 'unchecked')), undefined);
  assert.equal(first(row({ url: 'https://example.test/x' })), undefined, 'a record that cannot be read is not replaced by the built-in one');
  assert.equal(first(row({ state: 'stopped' })).url, null);
  assert.ok(first(null).url, 'before the migration the built-in record answers');
});

test('EXT-20: looking at a page: names and prices are compared, nothing is guessed', async () => {
  const values = builtInListing('korean-handwriting-ja');
  const html = (options: { name: string; price_difference_cents: number }[]) => `<div data-page="${JSON.stringify({ props: { product: { price_cents: 399, currency_code: 'usd', options } } }).replaceAll('"', '&quot;')}"></div>`;
  const on = (status: number, body = '') => (async () => new Response(body, { status })) as unknown as typeof fetch;
  const all = values.options.map((option) => ({ name: option.name, price_difference_cents: option.priceMinor! - 399 }));
  const good = await inspectListing(values, on(200, html(all)));
  assert.ok(good.result === 'ok' && good.keys.length === 14 && !good.differs.length);
  const changed = await inspectListing(values, on(200, html(all.slice(1).map((option, n) => (n ? option : { ...option, price_difference_cents: 100 })))));
  assert.ok(changed.result === 'ok' && changed.keys.length === 13 && changed.differs.length === 2);
  assert.deepEqual(await inspectListing(values, on(404)), { result: 'problem', note: 'not_found' });
  for (const answer of [on(429), on(200, '<html></html>')]) assert.deepEqual(await inspectListing(values, answer), { result: 'unknown' });
});

test('EXT-21: the Studio form of a page keeps the language of the files and refuses twins and addresses with a version in them', () => {
  const base = builtInListing('diary-en');
  const form = (over: Record<string, string> = {}) => new Map(Object.entries({ url: base.url, title: base.title, state: 'on_sale', currency: 'USD', all_colours: 'on',
    ...Object.fromEntries(base.options.flatMap((option) => [[`name:${option.key}`, option.name], [`price:${option.key}`, priceField(option.priceMinor, 'USD')], [`state:${option.key}`, 'on_sale']])), ...over }));
  const ok = parseListing('diary-en', form());
  assert.ok(ok.ok && ok.values.language === 'en' && ok.values.allColours && ok.values.options.every((option) => !option.checked) && ok.values.options[0].priceMinor === 299);
  const twin = parseListing('diary-en', form({ [`name:${base.options[1].key}`]: base.options[0].name, url: `${base.url}?variant=x` }));
  assert.ok(!twin.ok && twin.errors.url && twin.errors[`option:${base.options[1].key}`]);
});

test('EXT-15: a test deploy uses another database only once it is named as separate', () => {
  const other = 'https://other.example.test', netlify = { host: 'netlify', context: 'deploy-preview' }, live = { host: 'netlify', context: 'production' }, none = { host: '', context: '' };
  assert.equal(isRealDatabase(other), false);
  assert.equal(databaseRefusal(other, {}, netlify), 'not_confirmed');
  assert.equal(databaseRefusal(other, { COCONENNE_ISOLATED_DATABASE: 'confirmed' }, netlify), null);
  assert.equal(databaseRefusal(other, { KUBERNETES_SERVICE_HOST: '10.0.0.1' }, none), 'not_confirmed');
  assert.equal(databaseRefusal(other, {}, live), 'not_confirmed');
  assert.equal(databaseRefusal(other, {}, none), null);
  assert.equal(databaseRefusal(other, { VERCEL: '1', VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }), null);
  assert.equal(databaseRefusal(other, { VERCEL: '1', VERCEL_ENV: 'preview' }), 'not_confirmed');
  assert.equal(databaseRefusal(other, { VERCEL: '1', VERCEL_ENV: 'preview', COCONENNE_ISOLATED_DATABASE: 'confirmed' }), null);
  assert.equal(databaseRefusal(other, { COCONENNE_SERVICE: 'production' }, live), null);
});

test('EXT-16: the addresses of members, orders and checkout do not exist; the own shop has them all', () => {
  assert.deepEqual([...closedSections(switchesFrom({}))].sort(), ['account', 'checkout', 'library', 'orders']);
  assert.deepEqual([...closedSections(switchesFrom({ COCONENNE_SALES_MODE: 'commerce' }))], []);
});

test('EXT-HOST: netlify.toml repeats the cache rules of next.config.ts for the files of public/', () => {
  const config = readFileSync('next.config.ts', 'utf8');
  const rules = Object.fromEntries([...readFileSync('netlify.toml', 'utf8').matchAll(/for = "([^"]+)"\n\s+\[headers\.values\]\n\s+Cache-Control = "([^"]+)"/g)].map((match) => [match[1], match[2]]));
  const [day, year] = [...config.matchAll(/'Cache-Control', value: '([^']+)'/g)].map((match) => match[1]);
  const icons = /:icon\(([^)]+)\)/.exec(config)![1].replaceAll('\\\\', '').split('|');
  assert.ok(icons.length > 5);
  assert.deepEqual(rules, { '/portfolio/*': year, '/shop-pictures/*': year, '/webfonts/*': year, '/og/*': day, ...Object.fromEntries(icons.map((icon) => [`/${icon}`, day])) });
});

test('EXT-HOST-07 on Netlify, which copies the query to a redirect without one, no page redirects to itself and no sign-in code is copied', () => {
  const here = '/studio/products/bimoji-monthly-03', on = { host: 'netlify', context: 'branch-deploy' }, off = { host: 'vercel', context: '' };
  assert.equal(redirectSettles(here, here, {}, on), false);
  assert.equal(redirectSettles('/studio/products', here, {}, on), true);
  assert.equal(redirectSettles(here, `${here}?tab=pdf`, {}, on), true);
  assert.equal(redirectSettles(here, here, { VERCEL: '1' }, off), true);
  assert.equal(ownQuery('/studio', {}, on), '/studio?signed=in');
  assert.equal(ownQuery('/studio/products?q=a', {}, on), '/studio/products?q=a');
  assert.equal(ownQuery('/library', { VERCEL: '1' }, off), '/library');
});
