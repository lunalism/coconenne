// The policy text rules shared by the visitor pages and the Studio editor, and what a visitor is shown.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, earliestEffective, koreaInstant, policySlots, policyStatus, type PolicyRow } from '../lib/admin/policies.ts';
import { emptySeller, pendingSeller, type SellerValues } from '../lib/commerce/seller.ts';
import { compareClauses, contentChanges, contentProblems, identityChanges, inline, parseContent, policySeller, safeLink, tokenValue } from '../lib/policies/content.ts';
import { policies, policySlugs } from '../lib/policies/index.ts';
import type { PolicyText } from '../lib/policies/types.ts';
import { builtInView, storedView, type StoredPage } from '../lib/policies/view.ts';

const text = (over: Partial<PolicyText> = {}): PolicyText => ({ title: 'T', description: 'D', summary: ['S'], clauses: [{ id: 'a', title: 'A', body: ['One'] }, { id: 'b', title: 'B', body: [{ list: ['x', 'y'] }] }], ...over });
const seller: SellerValues = { ...emptySeller(), representative: '홍길동', representative_en: 'Synthetic Person', support_phone: '02-1234-5678' };

test('policy text: links are limited to safe addresses and everything else stays plain text', () => {
  for (const good of ['/refund', '/refund#remedy', '#remedy', 'https://example.test/a?b=1', 'mailto:a@example.test', 'tel:02-1234']) assert.ok(safeLink(good), good);
  for (const bad of ['javascript:alert(1)', '//evil.test', 'http://plain.test', 'data:text/html,x', '/\\evil.test', 'https://', ' /refund', 'JAVASCRIPT:x']) assert.ok(!safeLink(bad), bad);
  assert.deepEqual(inline('See [here](/refund), **now** {{support.phone}} [x](javascript:a) {{nope}} <b>'), [{ type: 'text', text: 'See ' }, { type: 'link', text: 'here', href: '/refund' }, { type: 'text', text: ', ' },
    { type: 'bold', text: 'now' }, { type: 'text', text: ' ' }, { type: 'token', token: 'support.phone' }, { type: 'text', text: ' [x](javascript:a) {{nope}} <b>' }]);
});

test('policy text: a saved detail, an empty one and an unreadable one are told apart', () => {
  const at = (locale: 'ko' | 'en', values: SellerValues | null) => ({ locale, seller: values, effective: null, version: '3' });
  assert.deepEqual(tokenValue('support.phone', at('ko', seller)), { state: 'set', text: '02-1234-5678', href: 'tel:0212345678' });
  assert.deepEqual(tokenValue('support.phone', at('en', seller)), { state: 'set', text: '+82 2-1234-5678', href: 'tel:0212345678' });
  assert.deepEqual(tokenValue('support.email', at('ko', seller)), { state: 'pending' });
  assert.deepEqual(tokenValue('support.email', at('ko', null)), { state: 'unavailable' });
  assert.deepEqual(tokenValue('business.representative', at('en', seller)), { state: 'set', text: 'Synthetic Person', href: null });
  // The person named in a published version stays; contact details follow Studio.
  const shown = policySeller(seller, { representative: '이전 대표' });
  assert.deepEqual([shown?.representative, shown?.support_phone], ['이전 대표', '02-1234-5678']);
  assert.deepEqual(identityChanges(seller, { representative: '이전 대표', representative_en: 'Synthetic Person' }), ['representative']);
  assert.deepEqual(pendingSeller(['support_phone', 'representative', 7]), ['support_phone']);
});

test('policy text: problems are found before saving; the built-in texts have none', () => {
  assert.deepEqual(contentProblems(text()), []);
  for (const slug of policySlugs) for (const entry of policies[slug]) for (const locale of ['ko', 'en'] as const) assert.deepEqual(contentProblems(entry.text[locale]), [], `${entry.version} ${locale}`);
  const bad = contentProblems(text({ title: ' ', clauses: [{ id: 'A b', title: 'A', body: ['[x](javascript:1) {{nope}}'] }, { id: 'b', title: 'B', body: [{ list: [''] }] }, { id: 'b', title: 'C', body: ['ok'] }] }));
  assert.equal(bad.length, 6);
  assert.equal(parseContent({ ...text(), clauses: [{ id: 'a', title: 'A', body: [{ html: '<b>' }] }] }), null);
  assert.deepEqual(parseContent({ ...text(), extra: 1 }), text());
});

test('policy text: Korean and English comparison, and what changed between versions', () => {
  const [a, b] = text().clauses;
  assert.deepEqual(compareClauses(text(), text()).map(({ issue }) => issue), [null, null]);
  assert.deepEqual(compareClauses(text(), text({ clauses: [a] })).map(({ issue }) => issue), [null, 'missing_other']);
  assert.deepEqual(compareClauses(text({ clauses: [a] }), text()).map(({ issue }) => issue), [null, 'missing_ko']);
  assert.deepEqual(compareClauses(text(), text({ clauses: [a, { ...b, body: ['text'] }] })).map(({ issue }) => issue), [null, 'shape']);
  assert.deepEqual(compareClauses(text(), text({ clauses: [b, a] })).map(({ issue }) => issue), ['order', 'order']);
  const changes = contentChanges(text(), text({ title: 'T2', clauses: [{ ...a, title: 'A2' }, { id: 'c', title: 'C', body: ['new'] }] }));
  assert.deepEqual([changes.heading, changes.added.map(({ id }) => id), changes.changed.map(({ id }) => id), changes.removed.map(({ id }) => id)], [true, ['c'], ['a'], ['b']]);
});

const stored = (version: number, effective_on: string, title = `v${version}`) => ({ version, effective_on, published_at: '2027-01-01T00:00:00Z', identity: null, content: text({ title }) });
test('policy view: nothing published → the built-in draft, outside production only; then the stored version; future and earlier versions are marked', () => {
  const page = (over: Partial<StoredPage>): StoredPage => ({ current: null, upcoming: null, chosen: null, versions: [], ...over });
  assert.equal(storedView(page({}), undefined), null);
  assert.equal(builtInView('refund', 'ko', undefined, { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }), null);
  assert.equal(builtInView('refund', 'ko', undefined, { VERCEL_ENV: 'preview' })?.status, 'draft');
  const versions = [{ version: 2, effective_on: '2027-02-01', change_note: 'b' }, { version: 1, effective_on: '2027-01-01', change_note: 'a' }];
  const both = page({ current: stored(1, '2027-01-01'), upcoming: stored(2, '2027-02-01'), versions });
  const shown = storedView(both, undefined);
  assert.ok(shown && shown !== 'not-found');
  assert.deepEqual([shown.version, shown.status, shown.upcoming], ['1', 'published', { version: '2', effective: '2027-02-01' }]);
  const status = (view: ReturnType<typeof storedView>) => (view && view !== 'not-found' ? view.status : view);
  assert.equal(status(storedView({ ...both, chosen: stored(2, '2027-02-01') }, '2')), 'upcoming');
  assert.equal(status(storedView(page({ current: stored(2, '2027-02-01'), chosen: stored(1, '2027-01-01'), versions }), '1')), 'earlier');
  assert.equal(status(storedView(page({ upcoming: stored(1, '2027-02-01'), versions }), undefined)), 'upcoming');
  assert.equal(storedView(both, '9'), 'not-found');
});

test('Studio policies: statuses, dates in Seoul, and a translation behind its Korean text', () => {
  const now = new Date('2027-01-10T16:00:00Z'); // 11 January in Seoul
  const row = (over: Partial<PolicyRow>): PolicyRow => ({ id: 'k1', slug: 'terms', locale: 'ko', version: 1, state: 'published', title: '', clauses: 1, change_note: 'n', notice: 'none', effective_on: '2027-01-01', publish_at: '2027-01-01T00:00:00Z',
    published_at: '2027-01-01T00:00:00Z', based_on: null, source_id: null, revision: 1, identity: null, created_at: '2027-01-01T00:00:00Z', updated_at: '', created_name: null, updated_name: null, in_force: true, ...over });
  assert.equal(policyStatus(row({}), now), 'live');
  assert.equal(policyStatus(row({ in_force: false }), now), 'earlier');
  assert.equal(policyStatus(row({ in_force: false, effective_on: '2027-01-12' }), now), 'waiting');
  assert.equal(policyStatus(row({ state: 'scheduled', in_force: false, publish_at: '2027-01-11T00:00:00Z' }), now), 'scheduled');
  assert.equal(earliestEffective('advance', false, now), '2027-01-18');
  assert.equal(earliestEffective('reconsent', true, now), '2027-01-11');
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(koreaInstant('2027-01-11T09:00'), '2027-01-11T00:00:00.000Z');
  assert.equal(koreaInstant('2027-02-30T09:00'), null);
  const slots = (source_id: string | null) => policySlots([row({}), row({ id: 'e1', locale: 'en', source_id })], now);
  assert.equal(slots('k1').length, 12);
  assert.deepEqual([slots('k1')[1].outdated, slots(null)[1].outdated, slots('k1')[2].status, slots('k1')[2].locale], [false, true, 'missing', 'ja']);
});

test('a page nobody has written cannot count as written, in any language; every text of this site does', async () => {
  const { blankPolicy, unwritten } = await import('../lib/policies/content.ts'), { builtInPolicy } = await import('../lib/policies/index.ts'), { builtInApps } = await import('../lib/apps/index.ts'), { japanLegalText } = await import('../lib/policies/japan.ts');
  for (const locale of ['ko', 'en', 'ja'] as const) {
    const blank = blankPolicy(locale, 'x');
    assert.equal(unwritten(blank), true);
    assert.equal(unwritten({ ...blank, description: 'written', summary: ['written'] }), true, 'one leftover line is enough');
    assert.equal(unwritten({ ...blank, description: 'written', summary: ['written'], clauses: [{ id: 'purpose', title: 'x', body: ['written'] }] }), false);
    for (const slug of ['terms', 'privacy', 'refund', 'license'] as const) assert.equal(unwritten(builtInPolicy(slug, 'external').text[locale]!), false);
    for (const kind of ['support', 'privacy', 'terms'] as const) assert.equal(unwritten(builtInApps.mellow.documents[kind][locale]), false);
  }
  assert.equal(unwritten(japanLegalText), false);
});
