// What Studio checks before the twelve policies are approved, the texts written for the move, and the notices beside the buy button.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { legalCandidate, releaseChecks, releaseReady, type Candidate } from '../lib/admin/policy-release.ts';
import { offerCopy } from '../lib/commerce/offers.ts';
import { businessCheckHref } from '../lib/commerce/seller.ts';
import { builtInPolicy, policyLocales, policySlugs } from '../lib/policies/index.ts';
import { policyTexts } from '../lib/policies/content.ts';
import { japanLegalText } from '../lib/policies/japan.ts';
import type { PolicyText } from '../lib/policies/types.ts';

const twelve = (): Candidate[] => policySlugs.flatMap((slug) => policyLocales.map((locale) => ({ slug, locale, document: `${slug}-${locale}`, state: 'draft', revision: 2, change_note: 'First', sha256: 'x', content: structuredClone(builtInPolicy(slug, 'external').text[locale]) })));
const all = (slug: 'refund' | 'privacy', locale: 'ko' | 'en' | 'ja') => policyTexts(builtInPolicy(slug, 'external').text[locale]!).join('\n');

test('RELEASE-01: the twelve texts written for the move pass every automatic check', () => {
  const checks = releaseChecks(twelve());
  assert.deepEqual(checks.filter(({ problems }) => problems.length).map(({ slug, locale, problems }) => [slug, locale, problems]), []);
  assert.equal(releaseReady(checks), true);
});

test('RELEASE-02: missing texts, unfinished words, dead links and unmatched clauses are named', () => {
  const problem = (change: (rows: Candidate[]) => void) => { const rows = twelve(); change(rows); const checks = releaseChecks(rows); assert.equal(releaseReady(checks), false); return checks.flatMap(({ problems }) => problems).join('\n'); };
  const at = (rows: Candidate[], slug: string, locale: string) => rows.find((row) => row.slug === slug && row.locale === locale)!;
  const say = (line: string) => problem((rows) => { (at(rows, 'terms', 'ko').content as { summary: string[] }).summary[0] = line; });
  assert.match(problem((rows) => { rows.splice(11, 1); }), /공개할 초안이 없습니다/);
  assert.match(problem((rows) => { at(rows, 'refund', 'ja').document = null; }), /공개할 초안이 없습니다/);
  assert.match(problem((rows) => { at(rows, 'refund', 'ja').change_note = null; }), /바뀐 내용/);
  assert.match(say('기간은 확인 중입니다.'), /확정하지 않은 내용/);
  assert.match(say('TODO: 문장'), /임시 문구/);
  assert.match(say('[주문](/orders)을 확인'), /사이트에 없는 주소: \/orders/);
  assert.match(say('[환불](/refund#nothing)'), /연결한 조항이 없습니다/);
  assert.match(problem((rows) => { const text = at(rows, 'refund', 'en').content as PolicyText; at(rows, 'refund', 'en').content = { ...text, clauses: text.clauses.filter(({ id }) => id !== 'digital') }; }), /구성이 다릅니다: digital/);
});

test('REFUND-TEXT: the limit, its exceptions and both periods say the same in three languages; nothing is called non-refundable', () => {
  // An amount chosen freely for a free product follows the terms of a paid one.
  for (const [locale, text] of [['ko', /무료 상품에 원해서 금액을 냈다면 유료 상품과 같은 기준/], ['en', /chose to pay for a free product on Gumroad, the same terms apply/], ['ja', /無料商品に任意で金額をお支払いいただいた場合は、有料の商品と同じ基準/]] as const) assert.match(all('refund', locale), text);
  assert.match(all('refund', 'ko'), /제공받은 날부터 3개월 이내, 그 사실을 안 날 또는 알 수 있었던 날부터 30일 이내/);
  assert.match(all('refund', 'en'), /within 3 months of the day it was supplied and within 30 days of the day you learned, or could have learned/);
  assert.match(all('refund', 'ja'), /提供を受けた日から3か月以内、かつその事実を知った日または知ることができた日から30日以内/);
  for (const [locale, limit, never] of [['ko', /법령이 허용하는 범위에서 단순 변심에 따른 환불이 제한됩니다/, /(절대|어떤 경우에도|일절)[^.]*환불/], ['en', /to the extent the law allows/, /no refunds|non-refundable under any/i], ['ja', /法令が認める範囲で/, /一切返金|いかなる場合も/]] as const) {
    assert.match(all('refund', locale), limit); assert.match(offerCopy(locale).refund, limit);
    // Gumroad's own label may be quoted, once, and only together with what it does not cover.
    const quoted = { ko: /‘No refunds allowed’\(환불 불가\)라고 표시됩니다\. 단순 변심에 따른 환불을 제한한다는 뜻이며, 파일이나 상품에 문제가 있을 때와 법이 정한 환불 권리에는 적용하지 않습니다/, en: /“No refunds allowed”\. This limits refunds for a change of mind\. It doesn’t apply when something is wrong with a file or product, or to refund rights set by law/, ja: /「No refunds allowed」（返金不可）と表示されます。お客様のご都合による返金を制限するという意味で、ファイルや商品に問題があるときと、法律で定められた返金の権利には適用しません/ }[locale];
    assert.match(all('refund', locale), quoted);
    assert.doesNotMatch(all('refund', locale).replace(quoted, ''), never); assert.doesNotMatch(offerCopy(locale).refund, never);
  }
  for (const locale of policyLocales) assert.ok(builtInPolicy('privacy', 'external').text[locale]!.clauses.some(({ id }) => id === 'apps'));
});

test('BUSINESS-CHECK: the commission’s page is linked only for a reported business with a complete number', () => {
  assert.equal(businessCheckHref({ business_number: '000-00-00000', mail_order_number: null }), null);
  assert.equal(businessCheckHref({ business_number: '000-00', mail_order_number: 'TEST-1' }), null);
  assert.equal(businessCheckHref({ business_number: '000-00-00000', mail_order_number: 'TEST-1' }), 'https://www.ftc.go.kr/bizCommPop.do?wrkr_no=0000000000');
});

test('JAPAN-LEGAL: every item the review asks for is there, and personal details come only from Studio', () => {
  assert.deepEqual(japanLegalText.clauses.map(({ title }) => title), ['商品の企画・制作、コンテンツ提供者', '販売・決済処理', '運営責任者', '所在地', '電話番号', 'お問い合わせ窓口', '販売価格', '商品代金以外の必要料金', 'お支払い方法', 'お支払い時期', '商品の引渡し時期', '商品の提供方法', '返品・キャンセル・返金について', '動作環境', 'デジタルコンテンツの利用条件']);
  assert.doesNotMatch(JSON.stringify(japanLegalText), /@|\d{2,4}-\d{3,4}-\d{4}/);
  assert.doesNotMatch(JSON.stringify(japanLegalText), /販売事業者|販売業者/); // who that is under the law is not settled
  const { sha256: _, ...open } = { document: 'd', state: 'draft', sha256: 'x', content: japanLegalText };
  assert.deepEqual(legalCandidate({ open: { ...open, sha256: 'x' } })!.problems, []);
  assert.equal(legalCandidate({ open: null }), null);
  assert.match(legalCandidate({ open: { ...open, sha256: 'x', content: { ...japanLegalText, summary: ['[注文](/orders)'] } } })!.problems.join(), /사이트에 없는 주소/);
});
