// The Mellow documents and the rules of app documents (lib/apps). Pure modules only.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { appSlots, infoChanges, infoFrom, storeDifferences, textProblems, type AppRow } from '../lib/admin/apps.ts';
import { safeStudioPath, studioNavFor } from '../lib/admin/paths.ts';
import { storedPage } from '../lib/cache/routes.ts';
import { appKinds, appPath, builtInApps, isAppSlug } from '../lib/apps/index.ts';
import { appProblems, filled, plain, questions } from '../lib/apps/content.ts';
import { builtInView, storedApp } from '../lib/apps/view.ts';
import { isTranslatedPath, localePath } from '../lib/i18n/config.ts';
import { routeRequest } from '../lib/i18n/routing.ts';
import { compareClauses, policyTexts } from '../lib/policies/content.ts';
import { privacy } from '../lib/policies/privacy.ts';
import { policyLocales, type PolicyText } from '../lib/policies/types.ts';
import { decide } from '../lib/seo/policy.ts';
import { mellow as product } from '../lib/portfolio/mellow-copy.ts';
import { builtInListing } from '../lib/commerce/listings.ts';
import { catalogMessages } from '../lib/i18n/messages/catalog.ts';

const mellow = builtInApps.mellow;
const words = (text: PolicyText) => policyTexts(text).map(plain).join('').replace(/\s+/g, '');
const digest = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

test('APP-01: the support page and the first privacy policy are word for word the pages published on 2026-12-24', () => {
  // Digests of the text of lunalism.github.io/Mellow (gh-pages 58af007) without tags and spaces, taken on 2026-12-30.
  const published = { support: { ko: '91d93d42e220ee25', en: '254df6e5ee5cd961', ja: 'c309b78c96577962' }, privacy: { ko: 'a1865b478e04a85c', en: 'fb4f613ab1027bf6', ja: 'd838c8b71c42c2cb' } };
  for (const locale of policyLocales) {
    assert.equal(digest(words(filled(mellow.documents.support[locale], mellow.info))), published.support[locale], `support ${locale}`);
    assert.equal(digest(words(mellow.origins.privacy!.text[locale])), published.privacy[locale], `privacy ${locale}`);
  }
});

test('APP-02: the new privacy text differs from the first one only where the address of the page matters', () => {
  for (const locale of policyLocales) {
    const before = filled(mellow.origins.privacy!.text[locale], mellow.info), after = filled(mellow.documents.privacy[locale], mellow.info);
    assert.deepEqual([after.title, after.description, after.summary], [before.title, before.description, before.summary]);
    assert.deepEqual(after.clauses.filter((clause, n) => JSON.stringify(clause) !== JSON.stringify(before.clauses[n])).map(({ id }) => id), ['sent', 'website'], locale);
    assert.match(words(after), /Netlify.*cn_locale.*GitHub/);
  }
  assert.equal(mellow.origins.privacy!.effective, '2026-12-24');
});

test('APP-03: every text can be saved, says the same things in the same order in three languages, and is apart from the site policies', () => {
  for (const kind of appKinds) {
    for (const locale of policyLocales) {
      const text = mellow.documents[kind][locale];
      assert.deepEqual(textProblems(text, 'mellow', locale === 'ko' ? null : mellow.documents[kind].ko), [], `${kind} ${locale}`);
      assert.deepEqual(compareClauses(mellow.documents[kind].ko, text).filter(({ issue }) => issue), []);
      assert.doesNotMatch(words(filled(text, mellow.info)), /\{\{|0508|070-/);
      if (locale !== 'ko') assert.doesNotMatch(words(text), /[가-힣]/);
      assert.match(words(filled(text, mellow.info)), /chris@lunalism\.com/);
    }
  }
  const site = privacy.flatMap((version) => Object.values(version.text)).map((text) => words(text as PolicyText)).join('');
  assert.doesNotMatch(site, /Mellow/);
  // The warning about the single project is in every language, and the terms claim no separate agreement.
  for (const locale of policyLocales) assert.equal(mellow.documents.support[locale].clauses[0].id, 'notice-one-project');
  for (const locale of policyLocales) assert.match(JSON.stringify(mellow.documents.terms[locale]), /stdeula/);
});

test('APP-04: inserts come from the facts; seller details, unknown inserts and links to another app are refused', () => {
  const text = (line: string): PolicyText => ({ title: 'T', description: 'D', summary: ['S'], clauses: [{ id: 'a', title: 'A', body: [line] }] });
  assert.equal(filled(text('{{app.name}} {{app.version}} {{app.email}}'), { ...mellow.info, version: '2.0' }).clauses[0].body[0], 'Mellow 2.0 [chris@lunalism.com](mailto:chris@lunalism.com)');
  for (const line of ['{{business.name}}', '{{support.phone}}', '{{app.secret}}', '[x](javascript:alert(1))']) assert.notDeepEqual(appProblems(text(line)), [], line);
  assert.deepEqual(appProblems(text('{{app.version}} {{app.min_os}}')), []);
  assert.notDeepEqual(appProblems({ ...text('x'), clauses: [{ id: 'a', title: 'A', body: [{ seller: 'identity' }] }] }), []);
  assert.deepEqual(textProblems(text('[x](/apps/other/privacy)'), 'mellow', null).length, 1);
  assert.deepEqual(textProblems(text('[x](/apps/mellow/privacy#photos) [y](/privacy)'), 'mellow', null), []);
  const asked = questions(mellow.documents.support.en);
  assert.deepEqual([asked.length, asked[0].q], [6, 'Are my videos uploaded anywhere?']);
  assert.doesNotMatch(asked.map(({ a }) => a).join(), /\]\(|\*\*/);
});

test('APP-05: addresses: nine documents in three languages, a wrong name is the ordinary 404, a language cookie changes nothing', () => {
  for (const kind of appKinds) {
    assert.equal(appPath('mellow', kind), `/apps/mellow/${kind}`);
    assert.ok(isTranslatedPath(`/apps/mellow/${kind}`));
    for (const locale of policyLocales) assert.equal(storedPage(locale, `/apps/mellow/${kind}`, new URLSearchParams()), `/site-cache/${locale}/apps/mellow/${kind}`);
    assert.equal(storedPage('ko', `/apps/mellow/${kind}`, new URLSearchParams('version=1')), null);
    const route = routeRequest(`/apps/mellow/${kind}`, { enabled: ['ko', 'en', 'ja'], preferred: 'ja' });
    assert.deepEqual([route.kind, 'pathname' in route && route.pathname], ['rewrite', `/ko/apps/mellow/${kind}`]);
  }
  assert.equal(isTranslatedPath('/apps/mellow/other'), false);
  assert.equal(storedPage('ko', '/apps/mellow/other', new URLSearchParams()), null);
  assert.deepEqual([isAppSlug('on-the-frame'), isAppSlug('../x'), isAppSlug('A')], [true, false, false]);
  const seo = decide({ kind: 'app-document', app: 'mellow', document: 'privacy', locales: ['ko', 'en', 'ja'] }, 'ja', { mode: 'enabled', publicLocales: ['ko', 'en', 'ja'] });
  assert.equal(seo.canonical, 'https://coconenne.net/ja/apps/mellow/privacy');
  assert.deepEqual(Object.keys(seo.languages!), ['ko', 'en', 'ja', 'x-default']);
});

test('APP-06: what a visitor sees: the text in force, never one from another address; earlier and coming ones say so', () => {
  const content = mellow.documents.privacy.ko, row = (version: number, origin_url: string | null, effective_on: string) => ({ version, origin_url, effective_on, content });
  const page = { info: { ...mellow.info, version: '1.2' }, current: null, upcoming: null, chosen: null, versions: [{ version: 1, effective_on: '2026-12-24', change_note: 'a', origin_url: 'https://x.test/' }] };
  assert.equal(storedApp('mellow', 'privacy', null, undefined), null);
  assert.equal(storedApp('mellow', 'privacy', page, undefined), null);
  const now = { ...page, current: row(2, null, '2027-01-10'), versions: [{ version: 2, effective_on: '2027-01-10', change_note: 'b', origin_url: null }, ...page.versions] };
  const view = storedApp('mellow', 'privacy', now, undefined)!;
  assert.deepEqual([view.status, view.version, view.first, view.history.length, view.info.version], ['published', '2', '2026-12-24', 2, '1.2']);
  assert.equal(storedApp('mellow', 'privacy', { ...now, chosen: row(1, 'https://x.test/', '2026-12-24') }, '1')!.status, 'earlier');
  assert.equal(storedApp('mellow', 'privacy', { ...now, chosen: null }, '9'), null);
  assert.deepEqual([builtInView(mellow, 'privacy', 'ko', undefined)!.status, builtInView(mellow, 'privacy', 'ko', '1')!.effective, builtInView(mellow, 'support', 'ko', '1')], ['draft', '2026-12-24', null]);
});

test('APP-07: Studio: slots, facts from the form, differences to the App Store, and the way back after signing in', () => {
  const base = { app: 'mellow', kind: 'privacy', title: '', clauses: 1, change_note: null, notice: 'none', publish_at: null, published_at: null, based_on: null, revision: 1, updated_at: '', created_name: null, updated_name: null, sha256: '', in_force: false } as const;
  const rows = [{ ...base, id: 'o', locale: 'ko', version: 1, state: 'published', effective_on: '2026-12-24', origin_url: 'https://x.test/', source_id: null, created_at: '1' }, { ...base, id: 'k', locale: 'ko', version: null, state: 'draft', effective_on: null, origin_url: null, source_id: null, created_at: '2' },
    { ...base, id: 'e', locale: 'en', version: null, state: 'draft', effective_on: null, origin_url: null, source_id: 'k', created_at: '3' }, { ...base, id: 'j', locale: 'ja', version: null, state: 'draft', effective_on: null, origin_url: null, source_id: null, created_at: '4' }] as AppRow[];
  const slots = appSlots(rows);
  assert.equal(slots.length, 9);
  assert.deepEqual(slots.filter(({ kind }) => kind === 'privacy').map((slot) => [slot.status, slot.live, slot.origin?.id ?? null, slot.outdated]), [['draft', null, 'o', false], ['draft', null, null, false], ['draft', null, null, true]]);
  const form = (change: Partial<Record<string, string>> = {}) => infoFrom((key) => change[key] ?? String((mellow.info as unknown as Record<string, unknown>)[key]), ['ko', 'en', 'ja']);
  assert.deepEqual(form(), mellow.info);
  for (const bad of [{ version: 'x' }, { email: 'x' }, { store_url: 'https://evil.test' }, { icon: '//evil.test/a' }, { released_on: '2026-02-31' }, { name: '[a](b)' }]) assert.equal(form(bad), null, JSON.stringify(bad));
  assert.deepEqual(infoChanges(mellow.info, { ...mellow.info, version: '1.1' }).map(({ label, before, after }) => [label, before, after]), [['현재 버전', '1.0', '1.1']]);
  const record = { version: '1.0', minimumOsVersion: '18.0', bundleId: 'com.mellow.Mellow', trackId: 6851109478 };
  assert.deepEqual(storeDifferences(mellow.info, record), []);
  assert.equal(storeDifferences(mellow.info, { ...record, version: '1.1' }).length, 1);
  assert.equal(storeDifferences(mellow.info, null).length, 1);
  for (const path of ['/studio/apps', '/studio/apps/mellow', '/studio/apps/mellow/0a0a0a0a-0000-4000-8000-00000000a001']) assert.equal(safeStudioPath(path), path);
  assert.equal(safeStudioPath('/studio/apps/../x'), '/studio');
  assert.ok(studioNavFor('/studio', 'external', false).some(({ name }) => name === '앱'));
});

test('APP-08: the product page names the three documents and no longer links the Mellow repository', () => {
  assert.deepEqual(policyLocales.map((locale) => product[locale].info.links), [['지원 및 문의', '개인정보처리방침', '이용약관'], ['Support', 'Privacy Policy', 'Terms of Use'], ['サポート', 'プライバシーポリシー', '利用規約']]);
  const page = readFileSync(new URL('../app/[locale]/apps/mellow/page.tsx', import.meta.url), 'utf8') + readFileSync(new URL('../lib/portfolio/mellow-copy.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /github\.com\/lunalism\/Mellow/);
  assert.equal(localePath('ja', appPath('mellow', 'terms')), '/ja/apps/mellow/terms');
});

test('APP-09: the free conjugation table is a 40-page PDF: one cover and 39 pages', () => {
  assert.match(builtInListing('conjugation-ko').title, /\(40쪽 PDF\)/);
  const said = policyLocales.map((locale) => catalogMessages[locale].free.tableText);
  assert.match(said[0], /40쪽 PDF\(표지 1쪽 \+ 본문 39쪽\)/); assert.match(said[1], /40-page PDF \(1 cover page \+ 39 content pages\)/); assert.match(said[2], /全40ページのPDF（表紙1ページ＋本文39ページ）/);
});
