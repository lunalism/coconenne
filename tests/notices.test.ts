// Unit tests for lib/commerce/notices.ts (Studio → 설정 → 구매·다운로드 안내). SQL parity is checked in
// tests/database.test.ts (NOTICE-01); here: cleaning, validation, parsing, and that docs/PURCHASE_NOTICE_DRAFT.md
// points to the single copy of the default text (tests/notice-templates.test.ts checks that text).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  cleanNoticeBody, cleanNoticeTitle, noticeDraftErrors, noticeEffectiveLabel, noticeKindInfo, noticeNoteError, parseNoticeDocs,
} from '../lib/commerce/notices.ts';
import { safeStudioPath, settingsNavFor, studioNoticesPath } from '../lib/admin/paths.ts';

test('NOTICE-UNIT-01: cleaning keeps line breaks, normalizes CRLF and trailing spaces, collapses the title', () => {
  assert.equal(cleanNoticeTitle('  주문 전에\n  확인해 주세요 '), '주문 전에 확인해 주세요');
  assert.equal(cleanNoticeBody('\r\n첫 줄  \r\n\r\n- 둘째 줄\t\n\n'), '첫 줄\n\n- 둘째 줄');
  assert.equal(cleanNoticeBody(42), '');
});

test('NOTICE-UNIT-02: validation mirrors SQL (id, lengths, control and invisible characters)', () => {
  const ok = { id: 'purchase-2027-01', kind: 'purchase' as const, title: '제목', body: '본문\n둘째 줄' };
  assert.deepEqual(noticeDraftErrors(ok), {});
  for (const id of ['Purchase-1', 'ab', '-abc', 'a'.repeat(65), 'with space', '한글-id']) assert.ok(noticeDraftErrors({ ...ok, id }).id, id);
  assert.ok(noticeDraftErrors({ ...ok, title: '' }).title);
  assert.ok(noticeDraftErrors({ ...ok, title: 'x'.repeat(201) }).title);
  assert.ok(noticeDraftErrors({ ...ok, body: '' }).body);
  assert.ok(noticeDraftErrors({ ...ok, body: 'x'.repeat(20001) }).body);
  for (const bad of ['‮', '​', '\u0007', '\t', '﻿']) assert.ok(noticeDraftErrors({ ...ok, body: `a${bad}b` }).body, JSON.stringify(bad));
  assert.equal(noticeNoteError(''), '승인 기록을 적어 주세요 (누가, 언제, 어떤 검토를 근거로 승인했는지).');
  assert.ok(noticeNoteError('x'.repeat(501)));
  assert.equal(noticeNoteError('소유자 승인, 2027-01-05, 법률 검토 메모 기준'), null);
});

test('NOTICE-UNIT-03: the Studio list parser keeps known shapes only', () => {
  const row = { id: 'a-1', kind: 'purchase', title: 'T', body: 'B', body_sha256: 'f'.repeat(64), status: 'draft', approval_note: null,
    created_at: '2026-12-12T00:00:00Z', activated_at: null, retired_at: null, accepted: '3' };
  assert.deepEqual(parseNoticeDocs([row, { ...row, kind: 'refund' }, { ...row, status: 'deleted' }, null, 'x']).map((d) => [d.id, d.accepted]), [['a-1', 3]]);
  assert.deepEqual(parseNoticeDocs({}), []);
});

test('NOTICE-UNIT-04: the customer agreement lines and the settings path', () => {
  // Customer wording names the notice, never the stored version id (that is submitted and recorded separately).
  assert.equal(noticeKindInfo.purchase.agree, '위 구매 안내를 확인하고 주문합니다.');
  assert.equal(noticeKindInfo.download.agree, '위 다운로드 안내를 확인했습니다.');
  assert.equal(noticeEffectiveLabel('2026-12-11T15:00:00.000Z'), '2026년 12월 12일부터 적용'); // 00:00 KST
  assert.equal(noticeEffectiveLabel('2026-12-12T14:59:59.000Z'), '2026년 12월 12일부터 적용'); // 23:59 KST
  assert.equal(noticeEffectiveLabel(null), null);
  assert.equal(noticeEffectiveLabel('not a date'), null);
  assert.equal(studioNoticesPath, '/studio/settings/notices');
  assert.equal(safeStudioPath(studioNoticesPath), studioNoticesPath);
  assert.ok(settingsNavFor('/studio').some((item) => item.href === studioNoticesPath && item.name === '구매·다운로드 안내'));
});

test('NOTICE-UNIT-05: docs/PURCHASE_NOTICE_DRAFT.md keeps no second copy of the notice text; it points to the templates', () => {
  const doc = readFileSync(join(import.meta.dirname, '..', 'docs', 'PURCHASE_NOTICE_DRAFT.md'), 'utf8');
  assert.equal([...doc.matchAll(/```text\n/g)].length, 0, 'no pasted notice bodies (the single source is lib/commerce/notice-templates.ts)');
  assert.match(doc, /lib\/commerce\/notice-templates\.ts/);
  assert.match(doc, /기본 안내문 불러오기/);
});

