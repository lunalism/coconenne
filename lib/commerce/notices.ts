// Purchase and download notices (consent_documents) as edited in Studio → 설정 → 구매·다운로드 안내 (migration 10).
// Pure module: used by the server actions, the Studio editor, the demo fixtures and the test mock.
// The rules mirror private.consent_text_valid and the id check in SQL; SQL decides.

export const noticeKinds = ['purchase', 'download'] as const;
export type NoticeKind = (typeof noticeKinds)[number];
export const isNoticeKind = (value: unknown): value is NoticeKind => value === 'purchase' || value === 'download';

// Customer wording names the notice by kind and by the date it took effect; the stored version id (e.g.
// “purchase-2026-12-12”) is recorded with the order and shown in Studio, never in customer text.
export const noticeKindInfo: Record<NoticeKind, { name: string; where: string; agree: string; idHint: string }> = {
  purchase: {
    name: '구매 안내', where: '상품 페이지의 주문 양식 안, 주문 버튼 바로 위', idHint: 'purchase-2027-01',
    agree: '위 구매 안내를 확인하고 주문합니다.',
  },
  download: {
    name: '다운로드 안내', where: '결제 확인된 주문의 ‘교재 받기’, 파일 받기 버튼 위 (받을 때마다 확인)', idHint: 'download-2027-01',
    agree: '위 다운로드 안내를 확인했습니다.',
  },
};

const effectiveDate = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' });

/**
 * Customer-facing name of a notice version: the Asia/Seoul date it was activated (“2026년 12월 12일부터 적용”).
 * Null when there is no valid activation time (a draft in the Studio preview); callers then say so in words.
 */
export function noticeEffectiveLabel(activatedAt: string | null | undefined): string | null {
  const at = activatedAt ? new Date(activatedAt) : null;
  return at && !Number.isNaN(at.getTime()) ? `${effectiveDate.format(at)}부터 적용` : null;
}

export type NoticeStatus = 'draft' | 'active' | 'retired';
export type NoticeDoc = {
  id: string; kind: NoticeKind; title: string; body: string; body_sha256: string; status: NoticeStatus;
  approval_note: string | null; created_at: string; activated_at: string | null; retired_at: string | null; accepted: number;
};

export const NOTICE_ID = /^[a-z0-9][a-z0-9._-]{2,63}$/;
export const NOTICE_TITLE_MAX = 200;
export const NOTICE_BODY_MAX = 20000;
export const NOTICE_NOTE_MAX = 500;
const CONTROL_TITLE = /[\u0001-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/;
const CONTROL_BODY = /[\u0001-\u0009\u000b-\u001f\u007f-\u009f​-‏‪-‮⁠-⁤⁦-⁩﻿]/;

/** Title: one line, whitespace collapsed. Body: CRLF/CR → LF, trailing spaces on each line removed, outer blank lines trimmed. */
export const cleanNoticeTitle = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
export const cleanNoticeBody = (value: unknown) => typeof value === 'string'
  ? value.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/[ \t]+$/, '')).join('\n').replace(/^[\s]+|[\s]+$/g, '')
  : '';
export const cleanNoticeNote = cleanNoticeTitle;

export type NoticeField = 'id' | 'title' | 'body';
export type NoticeDraftInput = { id: string; kind: NoticeKind; title: string; body: string };

/** Korean messages per field, or {} when the draft would be accepted by SQL. */
export function noticeDraftErrors(draft: NoticeDraftInput): Partial<Record<NoticeField, string>> {
  const errors: Partial<Record<NoticeField, string>> = {};
  if (!NOTICE_ID.test(draft.id)) errors.id = '버전 ID는 영문 소문자·숫자로 시작하고 소문자, 숫자, 마침표, 하이픈, 밑줄만 3~64자로 적어 주세요.';
  if (!draft.title) errors.title = '제목을 입력해 주세요.';
  else if ([...draft.title].length > NOTICE_TITLE_MAX) errors.title = `제목은 ${NOTICE_TITLE_MAX}자 이하로 적어 주세요.`;
  else if (CONTROL_TITLE.test(draft.title)) errors.title = '제목에 보이지 않는 제어 문자가 있습니다. 직접 다시 입력해 주세요.';
  if (!draft.body) errors.body = '본문을 입력해 주세요.';
  else if (draft.body.length > NOTICE_BODY_MAX) errors.body = `본문은 ${NOTICE_BODY_MAX.toLocaleString('ko-KR')}자 이하로 적어 주세요.`;
  else if (CONTROL_BODY.test(draft.body)) errors.body = '본문에 보이지 않는 제어 문자(방향 제어, 폭 없는 공백 등)가 있습니다. 해당 부분을 직접 다시 입력해 주세요.';
  return errors;
}

export function noticeNoteError(note: string) {
  if (!note) return '승인 기록을 적어 주세요 (누가, 언제, 어떤 검토를 근거로 승인했는지).';
  if ([...note].length > NOTICE_NOTE_MAX) return `승인 기록은 ${NOTICE_NOTE_MAX}자 이하로 적어 주세요.`;
  if (CONTROL_TITLE.test(note)) return '승인 기록에 보이지 않는 제어 문자가 있습니다.';
  return null;
}

/** Studio list (public.studio_consent_documents) → typed rows; unknown shapes are dropped. */
export function parseNoticeDocs(value: unknown): NoticeDoc[] {
  if (!Array.isArray(value)) return [];
  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object') return [];
    const r = row as Record<string, unknown>;
    if (!isNoticeKind(r.kind) || !['draft', 'active', 'retired'].includes(String(r.status)) || typeof r.id !== 'string'
      || typeof r.title !== 'string' || typeof r.body !== 'string' || typeof r.body_sha256 !== 'string' || typeof r.created_at !== 'string') return [];
    return [{
      id: r.id, kind: r.kind, title: r.title, body: r.body, body_sha256: r.body_sha256, status: r.status as NoticeStatus,
      approval_note: text(r.approval_note), created_at: r.created_at, activated_at: text(r.activated_at), retired_at: text(r.retired_at),
      accepted: Number(r.accepted) || 0,
    }];
  });
}

/**
 * How a stored notice body is laid out for customers (components/notice-text.tsx), as plain data — never HTML.
 * A line “[…]” on its own is a section heading; consecutive lines starting “- ” (or “• ”) form a list; any other
 * run of non-blank lines is a paragraph (line breaks kept); blank lines separate blocks. Only those markers are
 * dropped; every other character is shown as written. The stored body (and its hash) is unchanged.
 */
export type NoticeBlock = { type: 'heading'; text: string } | { type: 'list'; items: string[] } | { type: 'paragraph'; text: string };
export function noticeBlocks(body: string): NoticeBlock[] {
  const blocks: NoticeBlock[] = [];
  let paragraph: string[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (paragraph.length) blocks.push({ type: 'paragraph', text: paragraph.join('\n') });
    if (list) blocks.push({ type: 'list', items: list });
    paragraph = []; list = null;
  };
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trimEnd();
    const heading = /^\[(.+)\]$/.exec(line.trim());
    const item = /^\s*[-•]\s+(.*)$/.exec(line);
    if (!line.trim()) flush();
    else if (heading) { flush(); blocks.push({ type: 'heading', text: heading[1].trim() }); }
    else if (item) { if (paragraph.length) flush(); (list ??= []).push(item[1]); }
    else { if (list) flush(); paragraph.push(line); }
  }
  flush();
  return blocks;
}

export type NoticeDraftState =
  | { status: 'idle' }
  | { status: 'saved'; id: string; sha: string; changed: boolean }
  | { status: 'invalid'; errors: Partial<Record<NoticeField, string>> }
  | { status: 'error'; code: string };
export type NoticeActivateState =
  | { status: 'idle' }
  | { status: 'activated'; id: string; retired: string | null }
  | { status: 'invalid'; error: string }
  | { status: 'error'; code: string };
