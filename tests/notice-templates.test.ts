// Unit tests for the ready-made notices (lib/commerce/notice-templates.ts) and the customer layout of notice text
// (noticeBlocks in lib/commerce/notices.ts). Browser NOTICE-02 covers the Studio editor and customer pages.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { NOTICE_TEMPLATE_REVISION, noticeTemplates, suggestNoticeId } from '../lib/commerce/notice-templates.ts';
import { cleanNoticeBody, cleanNoticeTitle, noticeBlocks, noticeDraftErrors, noticeKinds } from '../lib/commerce/notices.ts';

const root = join(import.meta.dirname, '..');

test('TEMPLATE-01: both templates are complete drafts SQL would accept as written (no cleaning changes), with sections', () => {
  assert.match(NOTICE_TEMPLATE_REVISION, /^\d{4}-\d{2}-\d{2}(-\d+)?$/);
  for (const kind of noticeKinds) {
    const template = noticeTemplates[kind];
    assert.equal(cleanNoticeTitle(template.title), template.title, kind);
    assert.equal(cleanNoticeBody(template.body), template.body, kind);
    assert.deepEqual(noticeDraftErrors({ id: suggestNoticeId(kind, []), kind, ...template }), {}, kind);
    const headings = noticeBlocks(template.body).filter((block) => block.type === 'heading').map((block) => block.type === 'heading' && block.text);
    assert.ok(headings.length >= 3, `${kind}: sectioned`);
    assert.ok(template.body.length < 2000, `${kind}: concise (${template.body.length} chars)`);
  }
  assert.deepEqual(noticeBlocks(noticeTemplates.purchase.body).filter((b) => b.type === 'heading').map((b) => b.type === 'heading' && b.text),
    ['상품', '이용 범위', '결제와 입금 기한', '취소와 환불', '문의']);
  assert.deepEqual(noticeBlocks(noticeTemplates.download.body).filter((b) => b.type === 'heading').map((b) => b.type === 'heading' && b.text),
    ['받는 방법', '환불', '다시 받기', '받기가 안 될 때']);
});

test('TEMPLATE-02: the copy states the confirmed policy and invents nothing', () => {
  const purchase = noticeTemplates.purchase.body;
  const download = noticeTemplates.download.body;
  const all = `${purchase}\n${download}`;
  // Purchase stage: product, manual transfer, deadline rules, refund eligibility, remedies, late deposits, contact.
  for (const phrase of ['PDF 파일로 받는 디지털 상품', '인쇄물은 배송되지 않습니다', '자신의 기기에서 사용', '개인적인 용도로 인쇄',
    '공유하거나 재판매·재배포할 수 없습니다', '계좌이체로만', '실제 입금 내역을 확인하면 결제가 완료',
    '24시간 안에 입금', '정확한 입금 기한은 주문 상세에 표시', '알림도 없으면 주문은 자동으로 취소', '자동 취소가 멈춥니다',
    '이 알림만으로 결제가 확인되거나 파일이 열리지는 않습니다', '기한이 지난 뒤에는 ‘입금했습니다’를 누를 수 없습니다',
    '취소된 뒤에 입금하셨다면 주문번호와 함께 문의', '파일 전체를 받은 것이 확인되기 전에는', '단순 변심에 따른 환불을 받을 수 없습니다',
    '받기에 실패했거나 중단되었거나 완료가 확인되지 않은 시도는 받은 것으로 보지 않습니다', '열리지 않거나 손상되었거나 상품 설명과 다르면',
    '‘판매자 정보 · 문의’']) assert.ok(purchase.includes(phrase), `purchase: ${phrase}`);
  // Download stage: how, what “received” means, refund effect, re-download as implemented, troubleshooting.
  for (const phrase of ['‘교재 파일 받기’', '‘PDF 저장’', '기기에 저장되었다는 뜻은 아닙니다', '단순 변심에 따른 환불을 받을 수 없습니다',
    '받은 것으로 보지 않습니다', '받은 뒤에도 주문 상세의 ‘환불 및 구제 요청’', '내 서재에서 다시 받을 수 있고', '한 번에 하나씩',
    '환불을 요청한 주문은 새로 받을 수 없습니다', '주문번호와 사용한 기기·브라우저', '이용 범위 안에서']) assert.ok(download.includes(phrase), `download: ${phrase}`);
  // Workbooks and diaries alike. Customers get the registered file itself (DEC-066): no identification code, per-order
  // copy or extra preparation time is claimed, and nothing about monitoring or copy protection.
  assert.doesNotMatch(all, /디지털 교재|인쇄된 책/);
  assert.doesNotMatch(all, /감시|모니터링|추적합니다|추적할 수|복제를? (막|방지)|복사 방지|DRM|워터마크|반드시 (찾|확인)|확인할 수 있습니다|CNID|CoconenneID/i);
  assert.doesNotMatch(all, /식별 코드|식별자|사본|문서 속성|준비하느라|조금 더 걸릴/);
  // Nothing it must not say: technical terms, prices, bank or contact details, promised times, unlimited/permanent access,
  // automatic restoration of cancelled orders, or claims of legal review.
  for (const forbidden of [/SHA|해시|지문|hash/i, /₩|\d[\d,]*\s*원/, /@|https?:|www\./, /\d{2,4}-\d{3,4}-\d{4}/, /계좌번호[는은:]/, /영업일|\d+\s*(시간|일) 이내|즉시|바로 확인/,
    /무제한|영구|평생|언제든지|기간 제한 없이/, /자동으로 (복구|다시 열|재개)/, /법률 검토|변호사|검토를 마친/, /\[소유자|승인 필요/])
    assert.doesNotMatch(all, forbidden);
  // The only time limits are the confirmed 24 hours and the statutory remedy periods.
  assert.deepEqual([...all.matchAll(/\d+\s*(시간|개월|일)/g)].map((m) => m[0]), ['24시간', '3개월', '30일']);
});

test('TEMPLATE-03: suggested version ids are dated in Seoul and never collide with any stored id', () => {
  const at = new Date('2026-12-31T15:30:00Z'); // 2027-01-01 00:30 in Seoul
  assert.equal(suggestNoticeId('purchase', [], at), 'purchase-2027-01-01');
  assert.equal(suggestNoticeId('download', [], at), 'download-2027-01-01');
  assert.equal(suggestNoticeId('purchase', ['purchase-2027-01-01'], at), 'purchase-2027-01-01-2');
  assert.equal(suggestNoticeId('purchase', ['purchase-2027-01-01', 'purchase-2027-01-01-2', 'download-2027-01-01'], at), 'purchase-2027-01-01-3');
  const taken = new Set<string>();
  for (let i = 0; i < 25; i += 1) {
    const id = suggestNoticeId('download', taken, at);
    assert.ok(!taken.has(id));
    assert.deepEqual(noticeDraftErrors({ id, kind: 'download', ...noticeTemplates.download }), {});
    taken.add(id);
  }
});

test('TEMPLATE-04: noticeBlocks lays out headings, lists and paragraphs without dropping text; HTML stays text', () => {
  const body = '첫 문단 첫 줄\n둘째 줄\n\n[제목 하나]\n- 항목 <b>하나</b>\n• 항목 둘\n문단 [괄호] 안\n\n  [ 공백 제목 ]  \n-붙은 하이픈은 문단';
  assert.deepEqual(noticeBlocks(body), [
    { type: 'paragraph', text: '첫 문단 첫 줄\n둘째 줄' },
    { type: 'heading', text: '제목 하나' },
    { type: 'list', items: ['항목 <b>하나</b>', '항목 둘'] },
    { type: 'paragraph', text: '문단 [괄호] 안' },
    { type: 'heading', text: '공백 제목' },
    { type: 'paragraph', text: '-붙은 하이픈은 문단' },
  ]);
  assert.deepEqual(noticeBlocks('plain text only'), [{ type: 'paragraph', text: 'plain text only' }]);
  assert.deepEqual(noticeBlocks(''), []);
  // Every non-marker character of both templates appears in the layout, in order.
  for (const kind of noticeKinds) {
    const shown = noticeBlocks(noticeTemplates[kind].body).flatMap((b) => (b.type === 'list' ? b.items : [b.text])).join('');
    const expected = noticeTemplates[kind].body.split('\n').map((line) => line.replace(/^\[(.+)\]$/, '$1').replace(/^- /, '')).join('');
    assert.equal(shown, expected, kind);
  }
});

test('TEMPLATE-05: templates are editor-only — no customer page, checkout, download or server code imports them', () => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (/\.(ts|tsx|mjs)$/.test(name)) files.push(path);
    }
  };
  for (const dir of ['app', 'components', 'lib', 'tests/support']) walk(join(root, dir));
  const importers = files.filter((file) => /notice-templates/.test(readFileSync(file, 'utf8')))
    .map((file) => relative(root, file)).filter((file) => file !== 'lib/commerce/notice-templates.ts');
  assert.deepEqual(importers, ['components/studio-notices.tsx']);
  assert.match(readFileSync(join(root, 'components/studio-notices.tsx'), 'utf8'), /^'use client';/);
});
