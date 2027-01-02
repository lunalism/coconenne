// What Studio says about the twelve policies: how far a translation was compared, what stops publication, what is only told (DEC-190). TEST ONLY values.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { comparePairs, comparePresets, compareSides } from '../lib/admin/policy-compare.ts';
import { policySlots, translationReview, type PolicyRow } from '../lib/admin/policies.ts';
import { releaseChecks, releaseReady, type Candidate } from '../lib/admin/policy-release.ts';
import { madeDetails, noteWords, restoreNote, textWords } from '../lib/admin/policy-words.ts';
import { privacyPart } from '../lib/admin/seller-notices.ts';
import { emptySeller } from '../lib/commerce/seller.ts';
import { appTokens } from '../lib/apps/content.ts';
import { appKinds, builtInApps } from '../lib/apps/index.ts';
import { withAiCalls } from '../lib/policies/ai-calls.ts';
import { policyTokens, versionPairs } from '../lib/policies/content.ts';
import { builtInPolicy, policyLocales, policySlugs } from '../lib/policies/index.ts';
import type { PolicyText } from '../lib/policies/types.ts';

const now = new Date('2027-01-10T03:00:00Z');
let n = 0;
const row = (over: Partial<PolicyRow>): PolicyRow => ({ id: `r${n++}`, slug: 'terms', locale: 'ko', version: 1, state: 'published', title: '', clauses: 1, change_note: 'n', notice: 'none', effective_on: '2027-01-01', publish_at: '2027-01-01T00:00:00Z',
  published_at: '2027-01-01T00:00:00Z', based_on: null, source_id: null, revision: 1, identity: null, created_at: `2027-01-01T00:00:${String(n).padStart(2, '0')}Z`, updated_at: '2027-01-01T00:00:00+00:00', created_name: null, updated_name: null, in_force: true, ...over });
const draft = (over: Partial<PolicyRow>) => row({ version: null, state: 'draft', in_force: false, effective_on: null, publish_at: null, published_at: null, updated_at: '2027-01-05T00:00:00+00:00', ...over });
const twelve = (): Candidate[] => policySlugs.flatMap((slug) => policyLocales.map((locale) => ({ slug, locale, document: `${slug}-${locale}`, state: 'draft', revision: 2, first: false, change_note: 'First', sha256: 'x', content: structuredClone(builtInPolicy(slug, 'external').text[locale]) })));
const say = (line: string): PolicyText => ({ title: 'T', description: 'D', summary: [line], clauses: [{ id: 'a', title: 'A', body: ['b'] }] });

test('POLICY-DESK-01: a translation is compared only when the operator said so, and with the words that count now', () => {
  const ko = row({ id: 'k2' }), old = row({ id: 'k1', in_force: false }), en = (source_id: string | null) => row({ id: 'e', locale: 'en', source_id }), rows = [ko, old];
  const state = (source: string | null, same?: (a: string, b: string) => boolean) => translationReview(en(source), ko, rows, same).state;
  assert.deepEqual([state(null), state('k1'), state('k2'), state('gone')], ['never', 'behind', 'ok', 'never']);
  assert.equal(state('k1', (a, b) => a === 'k1' && b === 'k2'), 'ok', 'a version brought back has the same words');
  assert.equal(translationReview(ko, ko, rows).state, 'korean');
  // Published together: one instant. Saved again after the comparison: nobody has read it.
  const open = draft({ id: 'kd' }), against = (at: string) => translationReview(draft({ locale: 'en', source_id: 'kd', updated_at: at }), open, [open]).state;
  assert.deepEqual([against('2027-01-05T00:00:00+00:00'), against('2027-01-06T00:00:00+00:00'), against('2027-01-04T23:59:59+00:00')], ['ok', 'ok', 'changed']);
  // What applies and what is being written are judged apart.
  const slot = policySlots([ko, open, row({ id: 'el', locale: 'en', source_id: 'k2' }), draft({ id: 'ed', locale: 'en', source_id: 'k2' })], now).find((item) => item.slug === 'terms' && item.locale === 'en')!;
  assert.deepEqual([slot.reviews.live!.state, slot.reviews.open!.state, slot.reviews.waiting, slot.outdated], ['ok', 'behind', null, true]);
});

test('POLICY-DESK-02: having no new draft is told apart from a mistake, and still keeps the twelve from going public', () => {
  const rows = twelve(), at = (slug: string, locale: string) => rows.find((item) => item.slug === slug && item.locale === locale)!;
  const none = rows.map((item) => ({ ...item, document: null, content: null }));
  assert.ok(releaseChecks(none).every(({ state, problems }) => state === 'live' && !problems.length)); assert.equal(releaseReady(releaseChecks(none)), false);
  Object.assign(at('terms', 'ja'), { document: null, content: null });
  const one = releaseChecks(rows); assert.equal(releaseReady(one), false); assert.equal(one.filter(({ state }) => state === 'ready').length, 11); assert.deepEqual(one.flatMap(({ problems }) => problems), []);
  Object.assign(at('refund', 'ko'), { change_note: null }); Object.assign(at('refund', 'en'), { state: 'scheduled' });
  (at('privacy', 'ko').content as { summary: string[] }).summary[0] = '[주문](/orders)';
  const states = Object.fromEntries(releaseChecks(rows).map(({ slug, locale, state }) => [`${slug}:${locale}`, state]));
  assert.deepEqual([states['refund:ko'], states['refund:en'], states['privacy:ko'], states['terms:ja']], ['writing', 'scheduled', 'blocked', 'live']);
  Object.assign(at('license', 'ko'), { document: null, content: null, first: true });
  const gone = releaseChecks(rows), of = (slug: string) => gone.find((item) => item.slug === slug && item.locale === 'ko')!;
  assert.equal(of('license').state, 'missing'); assert.match(of('refund').problems.join(), /연결한 정책이 없습니다: \/license/);
  const fresh = policySlots([draft({ id: 'terms-ko' }), draft({ id: 'terms-en', locale: 'en' })], now), check = releaseChecks(twelve(), { slots: fresh }).find(({ slug, locale }) => slug === 'terms' && locale === 'en')!;
  assert.deepEqual([check.state, check.problems], ['review', []]);
  const same = releaseChecks(twelve(), { slots: policySlots([row({ id: 'L' })], now), history: [{ id: 'r', stage: 'published', documents: [{ slug: 'terms', locale: 'ko', document: 'L', sha256: 'x', title: '', state: '', version: 1, changed: false }], restored_from: null, effective_on: null, accepted_missing: [], approved_at: '', approved_name: null, closed_at: null }] });
  assert.deepEqual(same.filter((item) => item.same).map(({ slug, locale }) => `${slug}:${locale}`), ['terms:ko']);
});

test('POLICY-DESK-03: leftovers of a test are found; ordinary sentences with the same words are not', () => {
  const stops = (line: string) => textWords(say(line)).problems.length > 0, tells = (line: string) => textWords(say(line)).warnings.length > 0;
  for (const line of ['TBD', '기간은 확인 중', '상호: {{business.nam}}', '이름 {{business.name', '값 ${price}', '[보기](https://demo-abc.vercel.app/refund)', '[보기](https://x.netlify.app/)']) assert.ok(stops(line), line);
  for (const line of ['시험 공개 문장', '주소는 demo-abc.vercel.app', '운영자 메모: 나중에', 'help@example.com']) { assert.ok(tells(line), line); assert.ok(!stops(line), line); }
  for (const line of ['시험 기간에는 답이 늦을 수 있습니다.', 'We test every file before it is sold.', '메모장에 적어 두세요.', '공개 시험 문제집', '{{business.name}}에 문의', '확인한 중요 내용', 'Vercel Inc.', '試験的に公開']) assert.ok(!stops(line) && !tells(line), line);
  for (const slug of policySlugs) for (const locale of policyLocales) assert.deepEqual(textWords(builtInPolicy(slug, 'external').text[locale]!), { problems: [], warnings: [] }, `${slug} ${locale}`);
  // The editor is shared with the documents of an app, which have inserts of their own.
  const inApp = (token: string) => Object.hasOwn(appTokens, token);
  for (const kind of appKinds) for (const locale of policyLocales) assert.deepEqual(textWords(builtInApps.mellow.documents[kind][locale], inApp).problems, [], `mellow ${kind} ${locale}`);
  assert.equal(textWords(say('{{app.version}}')).problems.length, 1); assert.equal(textWords(say('{{business.name}}'), inApp).problems.length, 1);
  for (const note of ['되돌리기 연습', 'Rehearsal', '시험 공개']) { assert.equal(noteWords(note, 'ko', true).problems.length, 1); assert.deepEqual([noteWords(note, 'ko', false).problems.length, noteWords(note, 'ko', false).warnings.length], [0, 1]); }
  assert.equal(noteWords('호스팅 회사 이름을 고침', 'en', true).warnings.length, 1); assert.deepEqual(noteWords('호스팅 회사 이름을 고침', 'ko', true), { problems: [], warnings: [] });
  assert.deepEqual(madeDetails({ ...emptySeller(), business_name: '합성상점', address: '가나시 1' }), ['상호']);
  assert.equal(restoreNote(['가', 'b', 'c']), '가 / b / c'); assert.equal(restoreNote(['가', '', 'c']), null); assert.equal(restoreNote(['가'.repeat(96), 'b', 'c']), null);
});

test('POLICY-DESK-04: what the privacy policy says of the host and the assistant; the host is never filled in by itself', () => {
  const text = builtInPolicy('privacy', 'external').text.ko!, one = privacyPart(text)!, two = privacyPart(withAiCalls(text, 'ko'))!;
  assert.deepEqual([one.clause, one.unsettled, two.clause], ['none', 0, 'open']); assert.ok(two.unsettled >= 5);
  assert.deepEqual([privacyPart(null), privacyPart(undefined)], [null, undefined]);
  assert.ok(Object.keys(policyTokens).every((token) => !/host/.test(token)), 'a published version keeps the host it was published with');
});

test('POLICY-DESK-05: the two versions shown: what applies first, a draft beside the Korean draft, an old one beside what it was compared with', () => {
  const k1 = row({ id: 'k1', in_force: false }), k2 = row({ id: 'k2', version: 2 }), kd = draft({ id: 'kd' }), e1 = row({ id: 'e1', locale: 'en', in_force: false, source_id: 'k1' }), e2 = row({ id: 'e2', locale: 'en', version: 2 }), ed = draft({ id: 'ed', locale: 'en' }), gone = draft({ id: 'x', state: 'archived' });
  const rows = [k1, k2, kd, e1, e2, ed, gone], [en, , ko] = comparePairs, at = (pair: (typeof comparePairs)[number], list: PolicyRow[], asked = {}) => { const { left, right } = compareSides(list, policySlots(list, now), pair, asked); return [left?.id, right?.id]; };
  assert.deepEqual(at(en, rows), ['k2', 'e2']);
  assert.deepEqual([at(en, rows, { b: 'ed' }), at(en, rows, { b: 'e1' }), at(en, rows, { a: 'k1', b: 'ed' }), at(en, rows, { a: 'e1', b: 'nobody' })], [['kd', 'ed'], ['k1', 'e1'], ['k1', 'ed'], ['k2', 'e2']]);
  assert.deepEqual([at(ko, rows), at(ko, [k1, k2]), at(ko, [k2])], [['k2', 'kd'], ['k1', 'k2'], ['k2', 'k2']]);
  assert.deepEqual(at(en, [k2]), ['k2', undefined]);
  assert.equal(compareSides(rows, policySlots(rows, now), ko, {}).lefts.some(({ id }) => id === 'x'), false);
  const slots = policySlots(rows, now);
  assert.deepEqual(comparePresets(slots, en).map(({ key, ids }) => [key, ids]), [['live', { a: 'k2', b: 'e2' }], ['drafts', { a: 'kd', b: 'ed' }], ['mixed', { a: 'k2', b: 'ed' }]]);
  const a = { id: 'a', title: 'A', body: ['1'] }, b = { id: 'b', title: 'B', body: ['2'] };
  assert.deepEqual(versionPairs({ ...say(''), clauses: [a, b] }, { ...say(''), clauses: [{ ...a, body: ['x'] }, { ...b, id: 'c' }] }).map(({ id, issue }) => [id, issue]), [['a', 'changed'], ['c', 'added'], ['b', 'removed']]);
});

test('POLICY-DESK-06: no migration carries a policy text, a version or a release into another database', () => {
  for (const file of readdirSync(new URL('../supabase/migrations/', import.meta.url))) {
    const sql = readFileSync(new URL(`../supabase/migrations/${file}`, import.meta.url), 'utf8'), bare = sql.replace(/(\$\w*\$)[\s\S]*?\1/g, '');
    assert.doesNotMatch(bare, /insert\s+into\s+private\.policy_(documents|releases)/i, file);
    assert.doesNotMatch(sql, /되돌리기 연습|시험 공개|시험 되돌림|Rehearsal/, file);
  }
});
