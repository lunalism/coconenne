// Unit tests for lib/commerce/notices.ts (Studio → 설정 → 구매·다운로드 안내). SQL parity is checked in
// tests/database.test.ts (NOTICE-01); here: cleaning, validation, parsing, and that the review drafts in
// docs/PURCHASE_NOTICE_DRAFT.md would be accepted as written.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  cleanNoticeBody, cleanNoticeTitle, noticeDraftErrors, noticeKindInfo, noticeNoteError, parseNoticeDocs,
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
  assert.equal(noticeKindInfo.purchase.agree('v1'), '위 안내(버전 v1)를 확인하고 주문합니다.');
  assert.equal(noticeKindInfo.download.agree('v1'), '위 안내(버전 v1)를 확인했습니다.');
  assert.equal(studioNoticesPath, '/studio/settings/notices');
  assert.equal(safeStudioPath(studioNoticesPath), studioNoticesPath);
  assert.ok(settingsNavFor('/studio').some((item) => item.href === studioNoticesPath && item.name === '구매·다운로드 안내'));
});

test('NOTICE-UNIT-05: the review drafts in docs/PURCHASE_NOTICE_DRAFT.md paste as valid drafts unchanged', () => {
  const doc = readFileSync(join(import.meta.dirname, '..', 'docs', 'PURCHASE_NOTICE_DRAFT.md'), 'utf8');
  const bodies = [...doc.matchAll(/```text\n([\s\S]*?)\n```/g)].map((match) => match[1]);
  const ids = [...doc.matchAll(/\*\*제안 버전 ID:\*\* `([^`]+)` · \*\*제목:\*\* (.+)/g)].map((match) => [match[1], match[2].trim()]);
  assert.equal(bodies.length, 2);
  assert.deepEqual(ids.map(([id]) => id), ['purchase-2027-01', 'download-2027-01']);
  for (const [index, body] of bodies.entries()) {
    const [id, title] = ids[index];
    assert.equal(cleanNoticeBody(body), body, 'already clean: saved exactly as written');
    assert.deepEqual(noticeDraftErrors({ id, kind: index === 0 ? 'purchase' : 'download', title, body }), {});
    // Customer text carries no review markers, no article numbers and no personal contact details.
    assert.doesNotMatch(body, /소유자 승인|입력 필요|제\d+조|@|\d{2,3}-\d{3,4}-\d{4}/);
  }
});
