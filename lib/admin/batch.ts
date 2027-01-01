// Studio bulk registration: batch progress, recovery and review rules (DEC-070). Pure; relative imports so
// node --test can load it. The server re-checks everything; nothing here creates, uploads, prices or publishes.
import { colourLabel, durationLabel } from '../commerce/diary.ts';
import { approvedDiaryPrices } from './series.ts';

/** The steps of one product, in order. */
export type BatchStep = 'create' | 'cover' | 'pdf' | 'verify' | 'done';
export const stepLabel: Record<BatchStep, string> = {
  create: '상품 만들기', cover: '표지 올리기', pdf: 'PDF 올리기', verify: '서버 검증', done: '마무리',
};

/** One item as public.studio_import_state reports it (read from products, covers, file versions and verifications). */
export type ItemState = {
  item_no: number; request_id: string; draft: Record<string, unknown>;
  pdf_name: string | null; pdf_bytes: number | null; pdf_sha256: string | null;
  cover_name: string | null; cover_bytes: number | null; cover_sha256: string | null;
  last_stage: string | null; last_error: string | null;
  slug: string | null; status: string | null; price_krw: number | null; series: string | null; has_description: boolean | null;
  cover_set: boolean; asset_id: string | null; asset_matches: boolean; asset_verified: boolean;
};

/**
 * What is left for an item, from the server's state only. A cover is done when a cover in the product's own folder
 * is set; a PDF is done only when the product's current file version has exactly the recorded size and SHA-256
 * and its latest server verification passed. A registered matching version that is not yet verified needs only
 * verification (never a second upload, so no second version).
 */
export function remaining(item: Pick<ItemState, 'slug' | 'cover_name' | 'cover_set' | 'pdf_name' | 'asset_matches' | 'asset_verified'>): BatchStep[] {
  const out: BatchStep[] = [];
  if (!item.slug) out.push('create');
  if (item.cover_name && !item.cover_set) out.push('cover');
  if (item.pdf_name) {
    if (!item.asset_matches) out.push('pdf', 'verify');
    else if (!item.asset_verified) out.push('verify');
  }
  return out;
}
export const itemDone = (item: Parameters<typeof remaining>[0]) => remaining(item).length === 0;

/** How a failed call failed, for the message and for what the operator should do. */
export type FailureKind = 'session' | 'network' | 'uncertain' | 'busy' | 'refused' | 'storage' | 'file';
export function failureKind(code: string): FailureKind {
  if (code === 'CN_SESSION_EXPIRED' || code === 'CN_MFA_REQUIRED' || code === 'CN_ADMIN_REQUIRED') return 'session';
  if (code === 'CN_NETWORK') return 'network';
  if (code === 'CN_UNCERTAIN') return 'uncertain';
  if (code === 'CN_BATCH_BUSY') return 'busy';
  if (code === 'CN_STORAGE_ERROR' || code === 'CN_UPLOAD_DENIED' || code === 'CN_UPLOAD_TOO_LARGE' || code === 'CN_UPLOAD_REFUSED') return 'storage';
  if (code === 'CN_FILE_MISSING' || code === 'CN_FILE_MISMATCH') return 'file';
  return 'refused';
}
export const failureAdvice: Record<FailureKind, string> = {
  session: '로그인이 끝났거나 2단계 인증이 다시 필요합니다. 새 탭에서 스튜디오에 다시 로그인한 뒤 이 화면에서 ‘끝나지 않은 단계 다시 시도’를 누르세요. 끝난 단계는 그대로입니다.',
  network: '연결이 끊겨 요청이 서버에 닿지 않았을 수 있습니다. 연결을 확인한 뒤 다시 시도하세요. 다시 시도하면 서버의 실제 상태를 먼저 확인합니다.',
  uncertain: '서버의 처리 결과를 받지 못했습니다. 실패로 단정하지 않습니다. ‘서버에서 결과 확인’으로 실제 상태를 읽거나, 다시 시도하면 먼저 서버 상태를 확인하고 이미 끝난 단계는 반복하지 않습니다.',
  busy: '다른 탭이나 창에서 이 묶음을 처리하고 있습니다. 그 창을 닫거나 2분 뒤 다시 시도하세요.',
  refused: '서버가 이 단계를 거부했습니다. 내용을 고친 뒤 다시 시도하세요.',
  storage: '파일 저장소가 업로드를 받지 않았습니다. 아래 원인과 진단 정보를 확인한 뒤 다시 시도하세요. 다시 시도하면 새 업로드 주소를 받아 끝나지 않은 단계만 실행합니다.',
  file: '이 창에 그 파일이 없거나 기록과 다른 파일입니다. 같은 파일(이름·크기·SHA-256)을 다시 고른 뒤 이어서 하세요.',
};

/**
 * A storage upload that did not succeed, from what is actually known: the HTTP status and the storage's own error
 * body. Only an explicit 413 or a size error in the body means “too large”; a 5xx says nothing about the file and is
 * never reported as a size problem. Status 0 means the request did not complete (network).
 */
export function uploadFailure(status: number, body = ''): { code: string; detail: string } {
  const detail = status ? `저장소 응답 HTTP ${status}` : '저장소 응답 없음';
  const text = body.slice(0, 2000);
  const sizeInBody = /payload too large|maximum allowed size|entity too large|"statusCode"\s*:\s*"?413/i.test(text);
  if (status === 0) return { code: 'CN_NETWORK', detail };
  if (status === 413 || sizeInBody) return { code: 'CN_UPLOAD_TOO_LARGE', detail };
  if (status === 400 || status === 401 || status === 403) return { code: 'CN_UPLOAD_DENIED', detail };
  if (status >= 500) return { code: 'CN_STORAGE_ERROR', detail };
  return { code: 'CN_UPLOAD_REFUSED', detail };
}

/**
 * Live run state of one row in this tab (the server's state decides what is done). `unresolved` means the outcome is
 * not known: an answer was lost and the server's state could not be read afterwards. It is never counted as done
 * (nor as failed) until the server's state has been read.
 */
export type RunState = 'waiting' | 'active' | 'done' | 'failed' | 'unresolved';
export const runStateLabel: Record<RunState, string> = { waiting: '대기', active: '진행 중', done: '완료', failed: '실패', unresolved: '결과 확인 필요' };
export type Counts = { total: number; done: number; active: number; failed: number; unresolved: number; waiting: number; percent: number };
/** What a row is called: a failed one that exists as a draft is not “nothing”. */
export const rowLabel = (row: { state: RunState; slug: string | null }) => (row.state === 'failed' && row.slug ? '일부 저장 · 초안 있음' : row.state === 'failed' ? '실패 · 초안 없음' : runStateLabel[row.state]);
/** Counts that always add up to the total; the percentage counts only fully completed products. */
export function counts(states: readonly RunState[]): Counts {
  const total = states.length;
  const n = (state: RunState) => states.filter((value) => value === state).length;
  const done = n('done');
  return { total, done, active: n('active'), failed: n('failed'), unresolved: n('unresolved'), waiting: n('waiting'), percent: total ? Math.floor((done / total) * 100) : 0 };
}

/** Which result summary a finished, stopped or paused run gets. */
export type Outcome = 'running' | 'success' | 'partial' | 'drafts' | 'stopped' | 'paused' | 'none' | 'unread';
/**
 * `created`: products that exist as drafts, finished or not. A product is made before its files are sent, so a run in which every file failed
 * still leaves drafts, and must not say that nothing was registered. `read`: whether the server's state was read at the end; without it
 * nobody can say “nothing”.
 */
export function runOutcome(phase: string, c: Counts, created = c.done, read = true): Outcome {
  if (phase === 'opening' || phase === 'running') return 'running';
  if (phase === 'paused') return 'paused';
  if (phase === 'stopped') return 'stopped';
  if (c.total > 0 && c.done === c.total) return 'success';
  if (c.done > 0) return 'partial';
  if (created > 0) return 'drafts';
  return read && c.unresolved === 0 ? 'none' : 'unread';
}

/** A local file still matches what the batch recorded (name, size and SHA-256), e.g. after it was chosen again. */
export const sameFile = (recorded: { name: string | null; bytes: number | null; sha256: string | null }, file: { name: string; size: number; sha256: string | null }) =>
  recorded.name === file.name && recorded.bytes === file.size && file.sha256 !== null && recorded.sha256 === file.sha256;

/** CSV text that a spreadsheet shows as text: every cell quoted; text starting with = + - @ tab or CR is prefixed with '. */
export function csvCell(value: unknown) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export const csvText = (rows: readonly (readonly unknown[])[]) => `﻿${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;

// ---------------------------------------------------------------------------------------------
// Review: what blocks saving a draft, what is only needed before selling, filters and bulk edits.

/** A row's review result: blocking problems stop saving; sale warnings never do (a draft may lack a price). */
export type ReviewRow = { key: number; blocking: string[]; warnings: string[]; price: string; selected: boolean };
export const statusLabel = (row: Pick<ReviewRow, 'blocking'>) => (row.blocking.length ? '저장 불가' : '초안 저장 가능');
export const PRICE_WARNING = '판매 전 가격 입력';

export type ReviewFilter = 'all' | 'blocked' | 'ready' | 'warnings' | 'noPrice' | 'selected';
export const filterLabel: Record<ReviewFilter, string> = {
  all: '전체', blocked: '저장 불가', ready: '초안 저장 가능', warnings: '판매 전 확인', noPrice: '가격 없음', selected: '선택한 행',
};
/** Exactly the rows a filter names. */
export function filterRows<T extends ReviewRow>(rows: readonly T[], filter: ReviewFilter): T[] {
  switch (filter) {
    case 'blocked': return rows.filter((row) => row.blocking.length > 0);
    case 'ready': return rows.filter((row) => row.blocking.length === 0);
    case 'warnings': return rows.filter((row) => row.warnings.length > 0);
    case 'noPrice': return rows.filter((row) => !row.price.trim());
    case 'selected': return rows.filter((row) => row.selected);
    default: return [...rows];
  }
}

/**
 * The approved duration price for each selected row (shared table with the series pricing, lib/admin/series.ts).
 * Rows without a duration in the table are listed, never guessed. A row that already has a different price — typed by
 * the operator or read from the CSV — is never overwritten automatically: it is listed in `replace`, and the operator
 * chooses to fill only the blank prices or to replace those as well. Rows already at the price change nothing.
 */
export function approvedPricePlan(rows: readonly { key: number; duration: string; price: string; priceEdited: boolean; isDiary: boolean }[]) {
  const set: { key: number; to: number }[] = [];
  const replace: { key: number; from: string; to: number; source: 'typed' | 'csv' }[] = [];
  const skipped: { key: number; reason: string }[] = [];
  let same = 0;
  for (const row of rows) {
    const months = Number(row.duration);
    const to = row.isDiary && Number.isInteger(months) ? approvedDiaryPrices[months] : undefined;
    if (!row.isDiary) { skipped.push({ key: row.key, reason: '다이어리가 아님' }); continue; }
    if (!to) { skipped.push({ key: row.key, reason: row.duration ? `${row.duration}개월은 승인된 가격표에 없음` : '기간 없음' }); continue; }
    const current = row.price.replaceAll(',', '').trim();
    if (current === String(to)) { same += 1; continue; }
    if (current) replace.push({ key: row.key, from: row.price, to, source: row.priceEdited ? 'typed' : 'csv' });
    else set.push({ key: row.key, to });
  }
  return { set, replace, skipped, same };
}

/**
 * What a CSV import did with its lines: read = accepted + excluded, always. Excluded lines (a parse or value error,
 * or a line that could not be applied) are listed with their reasons and are never silently dropped.
 */
export function importTally(csv: { rows: number; added: number; updated: number; unchanged: number;
  skipped: readonly { line: number; reason: string }[]; errors: readonly { line: number | null; message: string }[] }) {
  const lines = new Map<number, string[]>();
  for (const item of csv.errors) if (item.line !== null && item.line > 1) lines.set(item.line, [...(lines.get(item.line) ?? []), item.message]);
  for (const item of csv.skipped) lines.set(item.line, [...(lines.get(item.line) ?? []), item.reason]);
  const excluded = [...lines.entries()].sort((a, b) => a[0] - b[0]).map(([line, reasons]) => ({ line, reasons }));
  const fileErrors = csv.errors.filter((item) => item.line === null || item.line <= 1).map((item) => item.message);
  return { read: csv.rows, accepted: csv.added + csv.updated + csv.unchanged, excluded, fileErrors };
}
/** One natural sentence for a (partial) import. */
export function importSentence(tally: ReturnType<typeof importTally>) {
  if (tally.read === 0) return tally.fileErrors.length ? 'CSV를 읽지 못했습니다.' : 'CSV에 상품 행이 없습니다.';
  if (!tally.excluded.length) return `${tally.read}행을 모두 가져왔습니다.`;
  return `${tally.read}행 가운데 ${tally.accepted}행을 가져왔고, ${tally.excluded.length}행은 제외했습니다.`;
}

/** The full established date range of a diary row, or a plain statement that it has none. Colour names are never years. */
export function rangeText(row: { dated: string; yearFrom: string; monthFrom: string; yearTo: string; monthTo: string }) {
  if (row.dated === 'undated') return '날짜 없음';
  if (row.dated !== 'dated') return '날짜 형식 없음';
  if (!row.yearFrom) return '날짜 있음 · 연도 없음';
  const to = row.yearTo || row.yearFrom;
  if (row.monthFrom && row.monthTo) return `${row.yearFrom}.${row.monthFrom.padStart(2, '0')}–${to}.${row.monthTo.padStart(2, '0')}`;
  return to === row.yearFrom ? `${row.yearFrom}년` : `${row.yearFrom}–${to}년`;
}
export const durationText = (duration: string) => (Number(duration) > 0 ? durationLabel(Number(duration)) : '기간 없음');
export const colourText = (colour: string) => (colour.trim() ? colourLabel(colour) : '색상 없음');
