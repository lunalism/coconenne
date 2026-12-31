import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isTranslatedPath, koreanSections } from '../lib/i18n/config.ts';
import { compareClauses, contentProblems } from '../lib/policies/content.ts';
import { currentPolicy, isPolicyLocale, policies, policyByVersion, policyLocales, policySlugs, unsettled, type PolicyMode, type PolicySlug, type PolicyVersion } from '../lib/policies/index.ts';
import { paymentChannels } from '../lib/policies/payment-channels.ts';
import type { Block, PolicyText } from '../lib/policies/types.ts';
import { decide } from '../lib/seo/policy.ts';

const strings = (block: Block): string[] => typeof block === 'string' ? [block] : 'list' in block ? [...block.list] : 'steps' in block ? [...block.steps]
  : 'rows' in block ? [block.label, ...block.head, ...block.rows.flat()] : [];
const all = (text: PolicyText) => [text.title, text.description, ...text.summary, ...text.clauses.flatMap((clause) => [clause.title, ...clause.body.flatMap(strings)])];
const shape = (block: Block) => typeof block === 'string' ? 'p' : 'list' in block ? `ul${block.list.length}` : 'steps' in block ? `ol${block.steps.length}`
  : 'rows' in block ? `table${block.head.length}x${block.rows.length}` : 'seller' in block ? `seller-${block.seller}` : 'heading' in block ? 'h3' : 'note';
const inMode = (slug: PolicySlug, mode: PolicyMode) => policies[slug].find((entry) => entry.mode === mode)!;
const versions = policySlugs.flatMap((slug) => policies[slug].map((entry) => [slug, entry] as const));

test('policies: Korean and English have the same clauses in the same order, with the same blocks', () => {
  for (const [slug, entry] of versions) {
    const { ko, en } = entry.text;
    assert.deepEqual(en.clauses.map(({ id }) => id), ko.clauses.map(({ id }) => id), slug);
    ko.clauses.forEach((clause, n) => assert.deepEqual(en.clauses[n].body.map(shape), clause.body.map(shape), `${slug}#${clause.id}`));
    assert.equal(new Set(ko.clauses.map(({ id }) => id)).size, ko.clauses.length);
    assert.equal(en.summary.length, ko.summary.length);
    for (const clause of ko.clauses) assert.match(clause.id, /^(?!history$|main$|seller$)[a-z]+(-[a-z]+)*$/);
  }
  assert.equal(inMode('terms', 'commerce').text.ko.clauses.length, 22);
});

test('policies: Japanese drafts exist for outside sales only and follow the Korean text clause by clause', () => {
  for (const [slug, entry] of versions) {
    const { ko, ja } = entry.text;
    assert.equal(!!ja, entry.mode === 'external', slug);
    if (!ja) continue;
    assert.equal(entry.status, 'draft');
    assert.ok(entry.change.ja);
    assert.deepEqual(compareClauses(ko, ja).filter(({ issue }) => issue), [], slug);
    assert.equal(ja.summary.length, ko.summary.length);
    assert.deepEqual(contentProblems(ja), [], slug);
    assert.doesNotMatch(all(ja).join(''), /[가-힣]/, slug);
  }
});

test('policies: every link leads to a page or clause that exists', () => {
  for (const [slug, entry] of versions) for (const locale of policyLocales) for (const text of entry.text[locale] ? all(entry.text[locale]) : [])
    for (const [, , target] of text.matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)) {
      if (target.startsWith('https://')) continue;
      const [path, hash] = target.split('#');
      const other = path ? policySlugs.find((candidate) => `/${candidate}` === path) : slug;
      if (path === '/account') continue; // Korean only, like My library
      if (!other) { assert.ok(isTranslatedPath(path), `${slug}: ${target}`); continue; }
      if (hash) assert.ok(inMode(other, entry.mode!).text[locale]!.clauses.some(({ id }) => id === hash), `${slug}: ${target}`);
    }
});

test('policies: drafts never reach production; a published version needs an effective date and settled facts', () => {
  const production = { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' };
  const draft = policies.refund[0];
  const make = (over: Partial<PolicyVersion>) => ({ ...draft, ...over });
  assert.equal(currentPolicy('refund', production, [make({ status: 'draft' })]), null);
  assert.equal(currentPolicy('refund', production, [make({ status: 'published', effective: null })]), null);
  const live = make({ version: 'a', status: 'published', effective: '2027-01-10' });
  assert.equal(currentPolicy('refund', production, [make({ status: 'draft' }), live])?.version, 'a');
  assert.equal(currentPolicy('refund', { VERCEL_ENV: 'preview' }, [make({ version: 'b', status: 'draft' }), live])?.version, 'b');
  assert.equal(policyByVersion('refund', 'a', [live])?.version, 'a');
  assert.equal(policyByVersion('refund', draft.version, [make({ status: 'draft' })]), null);
  for (const [slug, entry] of versions) {
    assert.match(entry.modified, /^\d{4}-\d{2}-\d{2}$/);
    if (entry.status === 'published') {
      assert.match(entry.effective ?? '', /^\d{4}-\d{2}-\d{2}$/, slug);
      for (const locale of policyLocales) assert.ok(!entry.text[locale] || !all(entry.text[locale]).some((text) => unsettled.test(text)), `${slug} ${locale}: unsettled fact`);
    }
  }
  assert.equal(new Set(versions.map(([, entry]) => entry.version)).size, versions.length);
});

test('policies: routes, languages and search', () => {
  for (const slug of policySlugs) {
    assert.ok(koreanSections.includes(slug) && isTranslatedPath(`/${slug}`));
    for (const locale of ['ko', 'en'] as const) {
      const decision = decide({ kind: 'policy', slug }, locale, { mode: 'enabled', publicLocales: ['ko', 'en'] });
      assert.deepEqual([decision.robots.index, decision.sitemap], [false, false]);
    }
  }
  assert.equal(isPolicyLocale('ja'), true);
});

test('policies: wording that must hold', () => {
  const ko = (slug: PolicySlug) => all(inMode(slug, 'commerce').text.ko).join('\n');
  // Bank transfer is the only way to pay today; the refund policy names no other method.
  assert.deepEqual(paymentChannels.map(({ id }) => id), ['bank-transfer']);
  assert.match(ko('refund'), /3영업일/);
  assert.match(ko('refund'), /받은 날부터 3개월 이내, 문제를 안 날 또는 알 수 있었던 날부터 30일 이내/);
  assert.match(ko('refund'), /이미 받은 기록이 있다는 이유만으로 거절하지 않습니다/);
  assert.match(ko('refund'), /토요일과 일요일, 공휴일은 빼고 셉니다/);
  assert.match(ko('refund'), /받은 것이 확인되기 전에 요청한 환불은 거절하지 않습니다/);
  assert.match(ko('privacy'), /정해진 시각에 자동으로 지우지 않습니다/);
  assert.match(ko('terms'), /\[계정 설정\]\(\/account\)에서 직접 탈퇴할 수 있습니다/);
  assert.match(ko('terms'), /이미 받은 파일은 .* 계속 쓸 수 있습니다/);
  assert.match(ko('license'), /개인 학습과 비영리 교육을 위해 자유롭게 인쇄하고 수업에 필요한 만큼 무료로 나누어 사용할 수 있습니다/);
  // Business details come from Studio, never from these files.
  for (const file of ['terms', 'privacy', 'refund', 'license']) assert.doesNotMatch(readFileSync(new URL(`../lib/policies/${file}.ts`, import.meta.url), 'utf8'), /\d{3}-\d{2}-\d{5}|@(?!supabase\.com|vercel\.com|netlify\.com|godaddy\.com)[a-z]+\.|01\d-\d{3,4}-\d{4}/);
});

test('policies: a review deployment shows the drafts written for the way products are sold', () => {
  const preview = { VERCEL_ENV: 'preview' };
  for (const slug of policySlugs) {
    assert.deepEqual(policies[slug].map(({ mode }) => mode), ['external', 'commerce']);
    assert.equal(currentPolicy(slug, preview)?.version, `${slug}-2026-12-${{ privacy: 30, refund: 28, terms: 27, license: 27 }[slug]}-external`);
    assert.equal(currentPolicy(slug, preview, policies[slug], 'commerce')?.version, `${slug}-2026-12-27`);
    for (const mode of ['external', 'commerce'] as const) assert.equal(currentPolicy(slug, { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }, policies[slug], mode), null);
    const live: PolicyVersion = { ...inMode(slug, 'commerce'), status: 'published', effective: '2027-01-10' };
    assert.equal(currentPolicy(slug, { VERCEL_ENV: 'production', COCONENNE_SERVICE: 'production' }, [inMode(slug, 'external'), live])?.version, live.version);
  }
});

test('policies of the creative studio: no members or orders, and nothing is claimed that is not so', () => {
  const words = (slug: PolicySlug, locale: 'ko' | 'en') => all(inMode(slug, 'external').text[locale]).join('\n');
  const everything = (['ko', 'en'] as const).flatMap((locale) => policySlugs.map((slug) => words(slug, locale))).join('\n');
  // Never: Gumroad carries all responsibility, coconenne carries none, or no personal data is handled at all.
  for (const claim of [/Gumroad(가|에서)? (모든|전적으로|전부) ?[^.]*책임/, /coconenne(은|에는|에게는)[^.]*(아무런|일절|어떠한) 책임/, /책임을 (일절|전혀) 지지 않/, /개인정보를 (일절|전혀|아예)/, /개인정보를 (처리|수집)하지 않/,
    /Gumroad (is|bears|takes|has) [^.]*(full|sole|all) [^.]*(responsib|liab)/i, /(we|coconenne) (have|has|accept|accepts|bear|bears|take|takes) no (responsib|liab)/i, /(don’t|do not|never) (collect|process|handle) (any )?personal data/i, /no personal data/i])
    assert.doesNotMatch(everything, claim);
  // No accounts, no orders and no earlier customers of this site: nothing may send a reader to a page that is closed.
  for (const word of [/내 서재|계정 설정|탈퇴|직접 구매|계좌이체|입금|Telegram/, /My library|Account settings|close your account|direct purchase|bank transfer|existing (member|customer)/i, /\]\(\/(account|library|orders|login)/]) assert.doesNotMatch(everything, word);
  for (const locale of ['ko', 'en'] as const) {
    const clause = (slug: PolicySlug, mode: PolicyMode, id: string) => inMode(slug, mode).text[locale].clauses.find((entry) => entry.id === id)?.body;
    assert.deepEqual(clause('refund', 'external', 'rights'), clause('refund', 'commerce', 'rights'));
    for (const id of ['compare', 'free', 'paid', 'sharing', 'not-allowed', 'in-file']) assert.deepEqual(clause('license', 'external', id), clause('license', 'commerce', id), id);
  }
  assert.match(words('terms', 'ko'), /법령이 정한 coconenne의 책임이 없어지지 않습니다/);
  assert.match(words('terms', 'ko'), /실제 결제 금액과 다를 수 있습니다/);
  assert.match(words('refund', 'ko'), /90일 안에 환불할 수 있습니다/);
  assert.match(words('privacy', 'ko'), /접속 기록은 생깁니다/);
  // The site moves to Netlify together with these texts, so the company it leaves is not named.
  assert.doesNotMatch(everything, /Vercel/);
  assert.match(words('privacy', 'ko'), /Netlify, Inc\./);
  assert.match(words('privacy', 'ko'), /Supabase Pte\. Ltd\./);
  assert.match(words('license', 'ko'), /비영리 교육을 위해 자유롭게 인쇄/);
});
