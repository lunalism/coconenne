// Bulk registration batches (DEC-070): server-state resolution, counts, review rules, filters, pricing plan, report encoding.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  approvedPricePlan, counts, csvCell, csvText, failureKind, filterRows, importSentence, importTally, itemDone, PRICE_WARNING, rangeText, remaining,
  rowLabel, runOutcome, runStateLabel, sameFile, statusLabel, uploadFailure,
} from '../lib/admin/batch.ts';

const base = { slug: null as string | null, cover_name: 'c.jpg' as string | null, cover_set: false, pdf_name: 'p.pdf' as string | null, asset_matches: false, asset_verified: false };

test('BATCH-UNIT-01: what is left comes from the server state only; a registered matching file is verified, never uploaded again', () => {
  assert.deepEqual(remaining(base), ['create', 'cover', 'pdf', 'verify']);
  assert.deepEqual(remaining({ ...base, slug: 'diary-000001' }), ['cover', 'pdf', 'verify']);
  assert.deepEqual(remaining({ ...base, slug: 'diary-000001', cover_set: true }), ['pdf', 'verify']);
  // The upload and registration happened but the answer was lost: verification only.
  assert.deepEqual(remaining({ ...base, slug: 'diary-000001', cover_set: true, asset_matches: true }), ['verify']);
  assert.equal(itemDone({ ...base, slug: 'diary-000001', cover_set: true, asset_matches: true, asset_verified: true }), true);
  // A verified file that is not the recorded one does not count.
  assert.equal(itemDone({ ...base, slug: 'diary-000001', cover_set: true, asset_matches: false, asset_verified: true }), false);
  // No files planned: creation is the whole job.
  assert.deepEqual(remaining({ ...base, slug: 'x-000001', cover_name: null, pdf_name: null }), []);
});

test('BATCH-UNIT-02: counts always add up to the total; the percentage counts only completed products', () => {
  const c = counts(['done', 'done', 'active', 'failed', 'waiting', 'waiting', 'waiting']);
  assert.deepEqual(c, { total: 7, done: 2, active: 1, failed: 1, unresolved: 0, waiting: 3, percent: 28 });
  assert.equal(c.done + c.active + c.failed + c.unresolved + c.waiting, c.total);
  // An unresolved outcome (lost answer, state unreadable) is never counted as complete.
  const u = counts(['done', 'unresolved', 'failed', 'done']);
  assert.deepEqual(u, { total: 4, done: 2, active: 0, failed: 1, unresolved: 1, waiting: 0, percent: 50 });
  assert.equal(runStateLabel.unresolved, '결과 확인 필요');
  assert.equal(counts([]).percent, 0);
  assert.equal(counts(['done', 'done']).percent, 100);
});

test('BATCH-UNIT-03: failures are told apart: session, network, uncertain outcome, another tab, refusal', () => {
  assert.deepEqual(['CN_SESSION_EXPIRED', 'CN_MFA_REQUIRED', 'CN_NETWORK', 'CN_UNCERTAIN', 'CN_BATCH_BUSY', 'CN_ASSET_UNVERIFIED'].map(failureKind),
    ['session', 'session', 'network', 'uncertain', 'busy', 'refused']);
});

test('BATCH-UNIT-04: a file chosen again is used only if its name, size and SHA-256 all match the record', () => {
  const recorded = { name: 'a.pdf', bytes: 10, sha256: 'a'.repeat(64) };
  assert.equal(sameFile(recorded, { name: 'a.pdf', size: 10, sha256: 'a'.repeat(64) }), true);
  assert.equal(sameFile(recorded, { name: 'a.pdf', size: 10, sha256: 'b'.repeat(64) }), false);
  assert.equal(sameFile(recorded, { name: 'a.pdf', size: 11, sha256: 'a'.repeat(64) }), false);
  assert.equal(sameFile(recorded, { name: 'A.pdf', size: 10, sha256: 'a'.repeat(64) }), false);
  assert.equal(sameFile(recorded, { name: 'a.pdf', size: 10, sha256: null }), false);
});

test('BATCH-UNIT-05: review — a missing price never blocks a draft; filters show exactly the rows they name', () => {
  const rows = [
    { key: 1, blocking: [], warnings: [PRICE_WARNING], price: '', selected: true },
    { key: 2, blocking: ['제목 없음'], warnings: [], price: '5000', selected: false },
    { key: 3, blocking: [], warnings: [], price: '10000', selected: true },
  ];
  assert.deepEqual(rows.map(statusLabel), ['초안 저장 가능', '저장 불가', '초안 저장 가능']);
  const keys = (filter: Parameters<typeof filterRows>[1]) => filterRows(rows, filter).map((row) => row.key);
  assert.deepEqual([keys('all'), keys('blocked'), keys('ready'), keys('warnings'), keys('noPrice'), keys('selected')],
    [[1, 2, 3], [2], [1, 3], [1], [1], [1, 3]]);
});

test('BATCH-UNIT-06: approved duration prices — exact table, typed prices replaced only with confirmation, unknown durations listed', () => {
  const plan = approvedPricePlan([
    { key: 1, duration: '6', price: '', priceEdited: false, isDiary: true },
    { key: 2, duration: '12', price: '9000', priceEdited: true, isDiary: true },
    { key: 3, duration: '24', price: '15000', priceEdited: true, isDiary: true },
    { key: 4, duration: '', price: '', priceEdited: false, isDiary: true },
    { key: 5, duration: '18', price: '', priceEdited: false, isDiary: true },
    { key: 6, duration: '', price: '', priceEdited: false, isDiary: false },
    { key: 7, duration: '60', price: '1000', priceEdited: false, isDiary: true },
  ]);
  // Only blank prices are filled; any other existing price (typed or from the CSV) waits for a separate choice.
  assert.deepEqual(plan.set, [{ key: 1, to: 5000 }]);
  assert.deepEqual(plan.replace, [{ key: 2, from: '9000', to: 10000, source: 'typed' }, { key: 7, from: '1000', to: 30000, source: 'csv' }]);
  assert.equal(plan.same, 1);
  assert.deepEqual(plan.skipped.map((item) => [item.key, item.reason]), [[4, '기간 없음'], [5, '18개월은 승인된 가격표에 없음'], [6, '다이어리가 아님']]);
});

test('BATCH-UNIT-07: full established date ranges; aqua_2027 never becomes a year', () => {
  assert.equal(rangeText({ dated: 'dated', yearFrom: '2027', monthFrom: '1', yearTo: '2028', monthTo: '12' }), '2027.01–2028.12');
  assert.equal(rangeText({ dated: 'dated', yearFrom: '2027', monthFrom: '', yearTo: '', monthTo: '' }), '2027년');
  assert.equal(rangeText({ dated: 'dated', yearFrom: '2027', monthFrom: '', yearTo: '2029', monthTo: '' }), '2027–2029년');
  assert.equal(rangeText({ dated: 'undated', yearFrom: '', monthFrom: '', yearTo: '', monthTo: '' }), '날짜 없음');
  assert.equal(rangeText({ dated: '', yearFrom: '', monthFrom: '', yearTo: '', monthTo: '' }), '날짜 형식 없음');
});

test('BATCH-UNIT-08: the error report is plain CSV text: quoted cells, formulas neutralised, BOM for spreadsheets', () => {
  assert.equal(csvCell('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvCell('+1'), `"'+1"`);
  assert.equal(csvCell('@SUM'), `"'@SUM"`);
  assert.equal(csvCell('-2'), `"'-2"`);
  assert.equal(csvCell('제목, 쉼표\n줄바꿈'), '"제목, 쉼표\n줄바꿈"');
  assert.equal(csvCell(null), '""');
  assert.equal(csvText([['a', 1], ['b', 2]]), '﻿"a","1"\r\n"b","2"\r\n');
});

test('BATCH-UNIT-S47-01: a refused upload is classified by status; HTTP 500 is never read as a file-size problem', () => {
  assert.deepEqual(uploadFailure(500, '{"message":"internal"}'), { code: 'CN_STORAGE_ERROR', detail: '저장소 응답 HTTP 500' });
  assert.equal(uploadFailure(502).code, 'CN_STORAGE_ERROR');
  assert.equal(uploadFailure(413).code, 'CN_UPLOAD_TOO_LARGE');
  assert.equal(uploadFailure(400, '{"statusCode":"413","error":"Payload too large"}').code, 'CN_UPLOAD_TOO_LARGE');
  assert.equal(uploadFailure(403).code, 'CN_UPLOAD_DENIED');
  assert.equal(uploadFailure(0).code, 'CN_NETWORK');
  assert.equal(uploadFailure(409).code, 'CN_UPLOAD_REFUSED');
  assert.deepEqual(['CN_STORAGE_ERROR', 'CN_UPLOAD_TOO_LARGE', 'CN_FILE_MISSING', 'CN_FILE_MISMATCH'].map(failureKind), ['storage', 'storage', 'file', 'file']);
});

test('BATCH-UNIT-S47-02: run outcomes: full success, partial, stopped, nothing registered', () => {
  assert.equal(runOutcome('running', counts(['done', 'active'])), 'running');
  assert.equal(runOutcome('done', counts(['done', 'done'])), 'success');
  assert.equal(runOutcome('done', counts(['done', 'failed'])), 'partial');
  assert.equal(runOutcome('done', counts(['done', 'unresolved'])), 'partial'); // unresolved is not success
  assert.equal(runOutcome('stopped', counts(['done', 'waiting'])), 'stopped');
  assert.equal(runOutcome('done', counts(['failed', 'failed'])), 'none');
});

test('BATCH-UNIT-P0-02: every file failed, but the drafts are there: never “nothing was registered”; unread is not “nothing” either', () => {
  const failed = counts(['failed', 'failed']);
  assert.equal(runOutcome('finished', failed, 2), 'drafts'); assert.equal(runOutcome('finished', failed, 1), 'drafts'); assert.equal(runOutcome('finished', failed, 0), 'none');
  assert.equal(runOutcome('finished', failed, 0, false), 'unread'); assert.equal(runOutcome('finished', counts(['unresolved', 'failed']), 0), 'unread'); assert.equal(runOutcome('finished', counts(['done', 'failed']), 2), 'partial');
  assert.equal(rowLabel({ state: 'failed', slug: 'diary-000001' }), '일부 저장 · 초안 있음'); assert.equal(rowLabel({ state: 'failed', slug: null }), '실패 · 초안 없음'); assert.equal(rowLabel({ state: 'done', slug: 'x' }), '완료');
});

test('BATCH-UNIT-S47-03: a partial CSV import accounts for every line: read = accepted + excluded', () => {
  const tally = importTally({ rows: 3, added: 2, updated: 0, unchanged: 0, skipped: [],
    errors: [{ line: 3, message: '기간: 기간은 1~60개월' }, { line: 3, message: '색상 40자 초과' }, { line: null, message: '참고용 열: note' }] });
  assert.equal(tally.read, 3);
  assert.equal(tally.accepted, 2);
  assert.deepEqual(tally.excluded, [{ line: 3, reasons: ['기간: 기간은 1~60개월', '색상 40자 초과'] }]);
  assert.deepEqual(tally.fileErrors, ['참고용 열: note']);
  assert.equal(importSentence(tally), '3행 가운데 2행을 가져왔고, 1행은 제외했습니다.');
  assert.equal(importSentence(importTally({ rows: 2, added: 2, updated: 0, unchanged: 0, skipped: [], errors: [] })), '2행을 모두 가져왔습니다.');
});
