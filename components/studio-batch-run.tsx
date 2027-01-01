'use client';

import { Button } from '@mantine/core';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { batchState, closeBatch, noteBatch, openBatch, verifyRegisteredFile, type BatchItemInput } from '@/app/[locale]/studio/products/batch-actions';
import { createProductRow, finishUpload, prepareUpload } from '@/app/[locale]/studio/products/actions';
import {
  counts, csvText, failureAdvice, failureKind, itemDone, remaining, rowLabel, runOutcome, runStateLabel, stepLabel, uploadFailure,
  type BatchStep, type FailureKind, type ItemState, type RunState,
} from '@/lib/admin/batch';
import { errorMessage } from '@/lib/commerce/errors';
import s from '@/app/site.module.css';

/** SHA-256 of a local file, computed once per File object (in this tab only; nothing is stored). */
const hashes = new WeakMap<File, Promise<string>>();
export function fileSha256(file: File) {
  let value = hashes.get(file);
  if (!value) {
    value = file.arrayBuffer().then((bytes) => crypto.subtle.digest('SHA-256', bytes))
      .then((hash) => [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join(''));
    hashes.set(file, value);
  }
  return value;
}

/** Bytes the browser has sent; `sent` once the whole body is out but storage has not answered yet (not success). */
type Bytes = { loaded: number; total: number; sent?: true } | null;
type Fail = { ok: false; code: string; message: string; detail?: string };
type Outcome = { ok: true } | Fail;
const codeOf = (code: string, message?: string, detail?: string): Fail => ({ ok: false, code, message: message ?? errorMessage(code) ?? code, detail });
/** A server action that threw: the request may or may not have reached the server. */
const thrown = (error: unknown) => codeOf(error instanceof TypeError ? 'CN_NETWORK' : 'CN_UNCERTAIN', undefined,
  error instanceof Error ? `${error.name}: ${error.message}`.slice(0, 200) : undefined);

/**
 * Browser → Storage upload with measurable progress (XMLHttpRequest reports bytes sent), then registration on
 * the server (a PDF is verified there against the stored object). `phase` reports when the bytes are sent and the
 * server is registering/verifying. Never routes the file through the app. A refused upload is described from its
 * HTTP status and the storage's own error body only (lib/admin/batch.ts uploadFailure); a 5xx is never called a
 * size problem.
 */
export async function uploadWithProgress(slug: string, kind: 'cover' | 'pdf', file: File, sha256: string,
  onBytes: (bytes: Bytes) => void, phase: (step: BatchStep) => void): Promise<Outcome> {
  const type = kind === 'pdf' ? 'application/pdf' : file.type;
  const prepared = await prepareUpload(slug, kind, type, file.size).catch(thrown);
  if (!prepared.ok) return prepared;
  const sent = await new Promise<Outcome>((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', prepared.url);
    xhr.setRequestHeader('content-type', type);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (event) => onBytes(event.lengthComputable ? { loaded: event.loaded, total: event.total } : null);
    // Every byte has left the browser. Success is known only from storage's answer (xhr.onload), never assumed here.
    xhr.upload.onload = () => onBytes({ loaded: file.size, total: file.size, sent: true });
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) { resolve({ ok: true }); return; }
      const failure = uploadFailure(xhr.status, typeof xhr.responseText === 'string' ? xhr.responseText : '');
      resolve(codeOf(failure.code, undefined, `${kind === 'pdf' ? 'PDF' : '표지'} 업로드 · ${failure.detail}`));
    };
    xhr.onerror = () => resolve(codeOf('CN_NETWORK', undefined, `${kind === 'pdf' ? 'PDF' : '표지'} 업로드 · 저장소 응답 없음`));
    xhr.ontimeout = () => resolve(codeOf('CN_UNCERTAIN', undefined, `${kind === 'pdf' ? 'PDF' : '표지'} 업로드 · 시간 초과`));
    xhr.send(file);
  });
  onBytes(null);
  if (!sent.ok) return sent;
  phase(kind === 'pdf' ? 'verify' : 'cover');
  const finished = await finishUpload(slug, kind, prepared.path, file.size, kind === 'pdf' ? sha256 : '').catch(thrown);
  return finished.ok ? { ok: true } : finished;
}

/** One product of a run. Files are this tab's File objects with their SHA-256 (null when not chosen again). */
export type RunItem = {
  position: number; request: string; title: string; draft: Record<string, string>;
  pdf: { file: File; sha256: string } | null; cover: { file: File; sha256: string } | null;
  /** What the batch records for the item (its file names, sizes and hashes). */
  record: BatchItemInput;
};
export type Failure = { step: BatchStep; code: string; message: string; kind: FailureKind; detail?: string };
export type RunRow = { position: number; request: string; title: string; state: RunState; step: BatchStep | null; slug: string | null;
  failure: Failure | null; pdfName: string | null; coverName: string | null };
type Phase = 'idle' | 'opening' | 'running' | 'stopped' | 'finished' | 'paused';

/**
 * Runs a batch: records it (or reopens it) with a run lease for this tab, reads the server state, and for each
 * product performs only the steps the server says are left. A failed step is resolved against the server's state
 * before it is reported (a lost answer is often a success); if the server's state cannot be read afterwards, the
 * product is “결과 확인 필요” (unresolved), never failed and never complete. An ended session or another tab pauses
 * the run. Stopping finishes the current product and starts no other. Nothing is rolled back.
 */
export function useBatchRunner() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [rows, setRows] = useState<RunRow[]>([]);
  const [bytes, setBytes] = useState<Bytes>(null);
  const [stopping, setStopping] = useState(false);
  const [problem, setProblem] = useState<{ code: string; message: string; kind: FailureKind } | null>(null);
  const [announce, setAnnounce] = useState('');
  const [checking, setChecking] = useState<'idle' | 'busy' | 'failed'>('idle');
  const stop = useRef(false);
  const holder = useRef<string>('');
  const latest = useRef<RunRow[]>([]);
  const running = phase === 'opening' || phase === 'running';

  useEffect(() => {
    if (!running) return;
    // Uploads run in this tab only: closing or reloading it interrupts the current file.
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  /**
   * Reads the server's state and settles every unresolved (and failed) product from it: done if the server shows it
   * complete, otherwise failed with what is left. Nothing is retried here. If the state cannot be read, nothing
   * changes and the products stay “결과 확인 필요”.
   */
  const reconcile = useCallback(async (batch: string) => {
    setChecking('busy');
    const state = await batchState(batch).catch(thrown);
    if (!state.ok) { setChecking('failed'); return false; }
    const byNo = new Map(state.items.map((item) => [item.item_no, item]));
    const next = latest.current.map((row): RunRow => {
      const item = byNo.get(row.position);
      // What the server has is what is shown, whatever this tab believed: a product that exists, and one that is not finished.
      if (item && row.state === 'done' && !itemDone(item)) return { ...row, state: 'failed', slug: item.slug, failure: { step: remaining(item)[0] ?? 'done', code: 'CN_NOT_FINISHED', kind: 'refused', message: '서버에서 확인한 결과 끝나지 않았습니다.' } };
      if (item && row.state === 'waiting') return { ...row, slug: item.slug };
      if (!item || (row.state !== 'unresolved' && row.state !== 'failed')) return row;
      if (itemDone(item)) return { ...row, state: 'done', step: null, failure: null, slug: item.slug ?? row.slug };
      if (row.state === 'failed') return { ...row, slug: item.slug };
      const left = remaining(item);
      return { ...row, state: 'failed', slug: item.slug ?? row.slug,
        failure: { step: left[0] ?? 'done', code: 'CN_NOT_FINISHED', kind: 'refused', message: `서버에서 확인한 결과 끝나지 않음 · 남은 단계: ${left.map((step) => stepLabel[step]).join(', ')}`,
          detail: row.failure ? `처음 오류 ${row.failure.code}${row.failure.detail ? ` · ${row.failure.detail}` : ''}` : undefined } };
    });
    latest.current = next;
    setRows(next);
    setChecking('idle');
    return true;
  }, []);

  const run = useCallback(async (batch: string, label: string, items: RunItem[]): Promise<Phase> => {
    if (!holder.current) holder.current = crypto.randomUUID();
    const tab = holder.current;
    stop.current = false;
    setStopping(false);
    setProblem(null);
    setChecking('idle');
    setPhase('opening');
    let current: RunRow[] = items.map((item) => ({ position: item.position, request: item.request, title: item.title, state: 'waiting', step: null,
      slug: null, failure: null, pdfName: item.record.pdf_name, coverName: item.record.cover_name }));
    const publish = (next: RunRow[]) => { current = next; latest.current = next; setRows(next); };
    const set = (position: number, patch: Partial<RunRow>) => publish(current.map((row) => (row.position === position ? { ...row, ...patch } : row)));
    publish(current);
    const pause = (code: string, message: string) => { const kind = failureKind(code); setProblem({ code, message, kind }); };
    const opened = await openBatch(batch, label, items.map((item) => item.record), tab).catch(thrown);
    if (!opened.ok) { pause(opened.code, opened.message); setPhase('paused'); return 'paused'; }
    const readState = async () => { const state = await batchState(batch).catch(thrown); return state.ok ? state.items : null; };
    let server = await readState();
    if (!server) { pause('CN_UNCERTAIN', errorMessage('CN_UNCERTAIN') ?? ''); setPhase('paused'); return 'paused'; }
    for (const item of server) {
      if (item.slug) set(item.item_no, { slug: item.slug });
      if (itemDone(item)) set(item.item_no, { state: 'done' });
    }
    setPhase('running');
    const beat = window.setInterval(() => { void noteBatch(batch, tab, null, null, null).catch(() => undefined); }, 30_000);
    let halted = false;
    try {
      for (const item of items) {
        if (stop.current) break;
        const known = server.find((entry) => entry.item_no === item.position);
        if (!known || itemDone(known)) continue;
        set(item.position, { state: 'active', failure: null, step: null });
        let slug = known.slug;
        let failure: Failure | null = null;
        let entry: ItemState = known;
        let unknown = false;
        // After a lost or uncertain answer, the server's state decides what is left and the run continues from
        // there, never repeating a step the server shows as done. At most three passes per product.
        for (let pass = 0; pass < 3; pass += 1) {
          failure = null;
          for (const step of remaining(entry)) {
            set(item.position, { step });
            let outcome: Outcome;
            if (step === 'create') {
              const created = await createProductRow({ request: item.request, ...item.draft }).catch(thrown);
              outcome = created.ok ? { ok: true } : created;
              if (created.ok) { slug = created.slug; set(item.position, { slug }); }
            } else if (step === 'cover' || step === 'pdf') {
              const file = step === 'cover' ? item.cover : item.pdf;
              const reached: { step: BatchStep } = { step };
              outcome = !file ? codeOf('CN_FILE_MISSING', `${step === 'cover' ? '표지' : 'PDF'} 파일을 이 창에서 다시 골라야 이어서 올릴 수 있습니다.`)
                : await uploadWithProgress(slug!, step, file.file, file.sha256, setBytes, (next) => { reached.step = next; set(item.position, { step: next }); });
              // After the bytes are stored, a PDF's remaining work is registration and server verification.
              if (!outcome.ok && step === 'pdf' && reached.step === 'verify') { failure = { step: 'verify', code: outcome.code, message: outcome.message, kind: failureKind(outcome.code), detail: outcome.detail }; break; }
            } else if (step === 'verify') {
              // A fresh upload is verified within 'pdf'; this runs only for a registered matching file that was not verified.
              outcome = remaining(entry).includes('pdf') ? { ok: true } : await verifyRegisteredFile(entry.asset_id!).catch(thrown);
            } else outcome = { ok: true };
            if (!outcome.ok) { failure = { step, code: outcome.code, message: outcome.message, kind: failureKind(outcome.code), detail: outcome.detail }; break; }
          }
          const unsure = failure && (failure.kind === 'uncertain' || failure.kind === 'network' || failure.code === 'CN_UNKNOWN');
          if (!unsure) break;
          const fresh = await readState();
          const next = fresh?.find((value) => value.item_no === item.position);
          // The server's state could not be read: the outcome is unknown, not failed.
          if (!fresh || !next) { unknown = true; break; }
          server = fresh;
          entry = next;
          if (next.slug) { slug = next.slug; set(item.position, { slug }); }
          if (itemDone(next)) { failure = null; break; }
        }
        // Answers kept getting lost but the server's state was read: it shows the step unfinished, so this is a
        // known failure (a connection problem), no longer an unknown outcome.
        if (failure && !unknown && failure.kind === 'uncertain') failure = { ...failure, kind: 'network', message: `${failure.message} 서버 상태를 읽어 보니 이 단계는 끝나지 않았습니다.` };
        if (failure && unknown) {
          set(item.position, { state: 'unresolved', failure: { ...failure, kind: 'uncertain', message: '응답을 받지 못했고 서버 상태도 확인하지 못했습니다. 결과를 확인해야 합니다.',
            detail: `${failure.code}${failure.detail ? ` · ${failure.detail}` : ''} · 상태 조회 실패` } });
          void noteBatch(batch, tab, item.request, failure.step === 'done' ? 'done' : failure.step, 'CN_UNCERTAIN').catch(() => undefined);
        } else if (failure) {
          set(item.position, { state: 'failed', failure });
          void noteBatch(batch, tab, item.request, failure.step === 'done' ? 'done' : failure.step, failure.code).catch(() => undefined);
          if (failure.kind === 'session' || failure.kind === 'busy') { pause(failure.code, failure.message); halted = true; break; }
        } else {
          set(item.position, { state: 'done', step: null });
          setAnnounce(`${current.filter((row) => row.state === 'done').length}/${current.length} 완료: ${item.title}`);
          void noteBatch(batch, tab, item.request, 'done', null).catch(() => undefined);
        }
      }
    } finally {
      window.clearInterval(beat);
      setBytes(null);
    }
    const left = current.some((row) => row.state !== 'done');
    if (!halted) await closeBatch(batch, tab, left ? 'stopped' : 'finished').catch(() => undefined);
    const end: Phase = halted ? 'paused' : stop.current && left ? 'stopped' : 'finished';
    setPhase(end);
    setStopping(false);
    // One more look at the server, so that the result tells what is stored and not what this tab believes (never a retry).
    await reconcile(batch);
    return end;
  }, [reconcile]);

  const requestStop = () => { stop.current = true; setStopping(true); };
  return { phase, rows, bytes, stopping, problem, announce, running, run, requestStop, holder, reconcile, checking };
}

/** Downloads a CSV report of the failed and unfinished products (encoded so spreadsheets show text, not formulas). */
function downloadReport(rows: readonly RunRow[], label: string) {
  const lines: unknown[][] = [['순서', '제목', '상태', '단계', '오류 코드', '내용', '진단', 'PDF', '표지', '상품 주소']];
  for (const row of rows.filter((item) => item.state !== 'done')) {
    lines.push([row.position, row.title, row.state === 'waiting' ? '시작 안 함' : rowLabel(row), row.failure ? stepLabel[row.failure.step] : '',
      row.failure?.code ?? '', row.failure?.message ?? '', row.failure?.detail ?? '', row.pdfName ?? '', row.coverName ?? '', row.slug ? `/products/${row.slug}` : '']);
  }
  const url = URL.createObjectURL(new Blob([csvText(lines)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `coconenne-등록-오류-${label.replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 60)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const stateIcon: Record<RunState, string> = { waiting: '○', active: '●', done: '✓', failed: '✕', unresolved: '?' };
/** A state badge: icon + words (never colour alone). */
export function StateBadge({ state, label }: { state: RunState; label?: string }) {
  return <span className={s.stateBadge} data-state={state}><span aria-hidden="true">{stateIcon[state]} </span>{label ?? runStateLabel[state]}</span>;
}

/** The steps of the current product, with the active one marked (aria-current). */
function Stepper({ row, awaiting = false }: { row: RunRow; awaiting?: boolean }) {
  const steps: BatchStep[] = ['create', ...(row.coverName ? ['cover' as const] : []), ...(row.pdfName ? ['pdf' as const, 'verify' as const] : [])];
  const at = row.step ? steps.indexOf(row.step) : -1;
  return <ol className={s.stepper} aria-label="현재 상품의 단계">{steps.map((step, index) =>
    <li key={step} data-state={index < at ? 'done' : index === at ? 'active' : 'waiting'} aria-current={index === at ? 'step' : undefined}>
      <span aria-hidden="true">{index < at ? '✓' : index + 1}</span>{stepLabel[step]}{index < at ? <span className={s.srOnly}> 완료</span> : ''}
      {index === at && awaiting ? <span className={s.meta}> · 전송 완료 · 서버 응답 대기</span> : null}</li>)}</ol>;
}

/** Technical details of a failure, collapsed (codes are for diagnosis, not the headline). */
function Diagnostic({ failure }: { failure: Failure }) {
  return <details className={s.diagnostic}><summary>진단 정보</summary>
    <dl><dt>단계</dt><dd>{stepLabel[failure.step]}</dd><dt>코드</dt><dd><code>{failure.code}</code></dd>
      {failure.detail && <><dt>세부</dt><dd>{failure.detail}</dd></>}</dl></details>;
}

/**
 * Progress and results of a run. While running: completed products and the current product/step first, overall
 * product completion and measured file transfer as separate bars. After: a full-success, partial or stopped summary
 * with the action that fits, failures with their known cause and advice (codes collapsed), unresolved products with
 * a server check, and every product's state.
 */
export function RunPanel({ runner, batch, label, retry, canRetry, retryNote }: {
  runner: ReturnType<typeof useBatchRunner>; batch: string; label: string; retry: () => void; canRetry: boolean; retryNote?: string;
}) {
  const { phase, rows, bytes, stopping, problem, announce, running, checking } = runner;
  const total = counts(rows.map((row) => row.state));
  const created = rows.filter((row) => row.slug).length, read = checking !== 'failed';
  const outcome = runOutcome(phase, total, created, read);
  const active = rows.find((row) => row.state === 'active');
  const failed = rows.filter((row) => row.state === 'failed');
  const unresolved = rows.filter((row) => row.state === 'unresolved');
  const heading = running ? (stopping ? '중단 요청됨' : '등록 진행 중')
    : { paused: '일시 중지됨', stopped: '중단됨', success: '모두 등록됨', partial: '일부 등록됨', drafts: '초안만 만들어짐', none: '등록되지 않음', unread: '결과 확인 필요', running: '' }[outcome];
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (!running && phase !== 'idle') headingRef.current?.focus(); }, [running, phase]);
  const manage = <Link className={outcome === 'success' ? s.studioAction : s.studioActionQuiet} href={`/studio/products/bulk/${batch}`}>등록 묶음 관리 (가격·시리즈·공개)</Link>;
  const retryButton = canRetry && rows.some((row) => row.state !== 'done')
    ? <Button size="sm" onClick={retry} disabled={checking === 'busy'}>{outcome === 'stopped' ? '이어서 등록' : '끝나지 않은 단계 다시 시도'}</Button> : null;
  const checkButton = unresolved.length > 0 || (!running && !read) ? <Button size="sm" variant={retryButton ? 'default' : 'filled'} loading={checking === 'busy'} onClick={() => void runner.reconcile(batch)}>서버에서 결과 확인</Button> : null;
  // Partial success is a warning (amber); red is kept for a run where nothing was registered and something failed.
  const tone = outcome === 'success' ? 'ok' : outcome === 'none' && failed.length ? 'error' : outcome === 'running' ? 'info' : 'warn';
  const stoppedCount = rows.filter((row) => row.state === 'waiting').length;
  return <section aria-labelledby="run-heading" className={`${s.studioSection} ${s.runPanel}`}>
    <h2 id="run-heading" ref={headingRef} tabIndex={-1} className={s.sectionTitle}>C. 등록 진행·결과 <span className={s.runState} data-tone={tone}>{heading}</span></h2>
    <div className={s.runHero}>
      <p className={s.runBig} aria-label={`완료 ${total.done}개 / 모두 ${total.total}개`}><strong>{total.done}</strong><span> / {total.total} 완료</span></p>
      {running && active ? <div className={s.runNow}>
        <p className={s.runNowLabel}>지금 처리 중 · {active.position}번째</p>
        <p className={s.runNowTitle}>{active.title}</p>
        <Stepper row={active} awaiting={!!bytes?.sent} />
      </div> : running ? <div className={s.runNow}><p className={s.runNowLabel}>서버 상태 확인 중…</p></div> : null}
    </div>
    <div className={s.runCounts} role="group" aria-label="진행 상황">
      <StateBadge state="done" label={`완료 ${total.done}`} /><StateBadge state="active" label={`진행 중 ${total.active}`} />
      <StateBadge state="failed" label={`실패 ${total.failed}`} /><StateBadge state="unresolved" label={`결과 확인 필요 ${total.unresolved}`} />
      <StateBadge state="waiting" label={`대기 ${total.waiting}`} /><span className={s.meta}>모두 {total.total}개</span>
      <span className={s.meta} data-created={created}>{read ? `만들어진 초안 ${created}개` : `만들어진 초안 ${created}개 이상 (서버 확인 전)`}</span>
    </div>
    <label className={s.runBar}><span>상품 완료 <strong>{total.percent}%</strong> <span className={s.meta}>(서버 검증까지 끝난 상품만 셈)</span></span>
      <progress max={total.total || 1} value={total.done} aria-label={`완료된 상품 ${total.done}개 / ${total.total}개`} /></label>
    {running && active && (bytes?.sent ? <label className={s.runBar}><span>현재 파일 <strong>전송 완료 · 서버 응답 대기</strong> <span className={s.meta}>({(bytes.total / 1048576).toFixed(1)} MB 보냄 · 저장소가 받았다고 답하기 전에는 완료가 아닙니다)</span></span>
      <progress max={bytes.total} value={bytes.loaded} aria-label="파일 전송 완료, 서버 응답 대기" /></label>
      : bytes ? <label className={s.runBar}><span>현재 파일 전송 <strong>{Math.floor((bytes.loaded / bytes.total) * 100)}%</strong> <span className={s.meta}>({(bytes.loaded / 1048576).toFixed(1)} / {(bytes.total / 1048576).toFixed(1)} MB · 브라우저가 잰 전송량)</span></span>
      <progress max={bytes.total} value={bytes.loaded} aria-label="파일 전송" /></label>
      : <label className={s.runBar}><span>현재 단계 <span className={s.meta}>{active.step ? stepLabel[active.step] : '확인'} 중 · 진행률을 잴 수 없는 단계</span></span>
        <progress aria-label={`${active.step ? stepLabel[active.step] : '처리'} 중 (진행률을 잴 수 없는 단계)`} className={s.uploadProgress} /></label>)}
    <p className={s.visuallyHidden} role="status" aria-live="polite">{announce}</p>
    {running && <div className={s.runActions}>
      <Button size="sm" variant="default" disabled={stopping} onClick={runner.requestStop}>{stopping ? '중단 요청됨' : '현재 상품 처리 후 중단'}</Button>
      <span className={s.meta}>파일은 이 탭에서 저장소로 바로 올라갑니다. 탭을 닫거나 새로 고치면 올리기가 멈추며, 백그라운드에서 이어지지 않습니다.</span>
    </div>}
    {running && stopping && <p className={s.callout} data-tone="warn" role="status"><strong>중단 요청됨.</strong> {active ? `지금 상품(${active.position}번째)을 마친 뒤` : '지금 단계를 마친 뒤'} 멈추고, 다음 상품은 시작하지 않습니다. 이미 끝난 상품은 그대로 남습니다.</p>}
    {problem && <div className={s.callout} data-tone="error" role="alert"><p><strong>{problem.message}</strong></p><p>{failureAdvice[problem.kind]}</p>
      <details className={s.diagnostic}><summary>진단 정보</summary><code>{problem.code}</code></details></div>}
    {!running && phase !== 'idle' && <div className={s.callout} data-tone={tone} role="status" aria-label="등록 결과 요약">
      {outcome === 'success' && <p><strong>{total.total}개 상품을 모두 ‘준비 중’ 초안으로 등록했습니다.</strong> 공개되지 않았고 고객에게 보이지 않습니다. 가격·시리즈·공개는 묶음 관리에서 각각 확인한 뒤 합니다.</p>}
      {outcome === 'partial' && <p><strong>{total.total}개 중 {total.done}개를 등록했습니다.</strong>{total.failed > 0 && ` 실패 ${total.failed}개.`}{total.unresolved > 0 && ` 결과 확인 필요 ${total.unresolved}개(완료로 세지 않음).`}{stoppedCount > 0 && ` 시작하지 않음 ${stoppedCount}개.`} 끝난 상품은 그대로이며, 다시 시도하면 서버 상태를 먼저 확인하고 끝나지 않은 단계만 실행합니다.</p>}
      {outcome === 'drafts' && <p><strong>상품 초안 {created}개가 만들어졌지만, 끝까지 등록된 상품은 없습니다.</strong> 파일을 올리거나 확인하는 단계에서 멈췄습니다. 만들어진 초안은 그대로 있습니다. 다시 시도하면 같은 초안에 남은 단계만 이어서 하고, 상품을 새로 만들지 않습니다.</p>}
      {outcome === 'unread' && <p><strong>결과를 아직 확인하지 못했습니다.</strong> 상품이 만들어졌을 수도 있습니다. ‘서버에서 결과 확인’을 눌러 실제 상태를 읽어 주세요.</p>}
      {outcome === 'none' && <p><strong>등록된 상품이 없습니다.</strong> 서버에도 만들어진 초안이 없습니다. 아래 원인을 확인한 뒤 다시 시도하세요. 같은 요청 번호를 쓰므로 상품이 두 번 만들어지지 않습니다.</p>}
      {outcome === 'stopped' && <p><strong>요청대로 멈췄습니다.</strong> {total.done}개는 등록된 채로 남고, {stoppedCount}개는 시작하지 않았습니다{total.failed + total.unresolved > 0 ? `(실패·확인 필요 ${total.failed + total.unresolved}개 별도)` : ''}. 중단은 되돌리기가 아닙니다. 끝난 상품은 지우거나 되돌리지 않습니다.</p>}
      {outcome === 'paused' && <p><strong>일시 중지했습니다.</strong> 위 안내대로 해결한 뒤 다시 시도하세요. 끝난 단계는 반복하지 않습니다.</p>}
      <p className={s.meta}>{created > 0 ? '만들어진 상품은 모두 ‘준비 중’이며 공개되지 않았습니다.' : '공개된 상품은 없습니다.'}{checking === 'failed' ? ' 서버 상태를 아직 읽지 못했습니다. 잠시 뒤 다시 확인하세요.' : ''}</p>
      <div className={s.runActions}>
        {outcome === 'success' ? manage : <>{checkButton}{retryButton}{manage}</>}
        {rows.some((row) => row.state !== 'done') && <Button size="sm" variant="subtle" color="gray" onClick={() => downloadReport(rows, label)}>오류 보고서 내려받기 (CSV)</Button>}
      </div>
      {retryNote && outcome !== 'success' && <p className={s.meta}>{retryNote}</p>}
    </div>}
    {unresolved.length > 0 && <div className={s.stack}>
      <h3 className={s.subTitle}>결과 확인 필요 {unresolved.length}개</h3>
      <p className={s.meta}>응답을 받지 못했고 서버 상태도 아직 읽지 못한 상품입니다. 실패로 단정하지 않고 완료로도 세지 않습니다. ‘서버에서 결과 확인’을 누르면 실제 상태로 정리합니다.</p>
      <ul className={s.resultList} aria-label="결과 확인 필요한 상품">{unresolved.map((row) => <li key={row.position}>
        <StateBadge state="unresolved" /><span className={s.resultTitle}>{row.position}. {row.title}</span>
        <span className={s.meta}>{row.failure ? `${stepLabel[row.failure.step]} 단계에서 응답 없음` : ''}</span>
        {row.failure && <Diagnostic failure={row.failure} />}</li>)}</ul>
    </div>}
    {failed.length > 0 && <div className={s.stack}>
      <h3 className={s.subTitle}>실패한 상품 {failed.length}개</h3>
      <ul className={s.resultList} aria-label="실패한 상품">{failed.map((row) => <li key={row.position}>
        <StateBadge state="failed" label={rowLabel(row)} /><span className={s.resultTitle}>{row.position}. {row.title}</span>
        <span>{row.failure ? `${stepLabel[row.failure.step]} 단계: ` : ''}{row.failure?.message}</span>
        {row.failure && <span className={s.meta}>{failureAdvice[row.failure.kind]}</span>}
        {row.failure && <Diagnostic failure={row.failure} />}</li>)}</ul>
    </div>}
    {rows.length > 0 && <details className={s.fileDetails} open={!running && rows.length <= 12}>
      <summary>상품별 결과 {rows.length}개</summary>
      <ul className={s.runList}>{rows.map((row) => <li key={row.position} data-state={row.state}>
        <StateBadge state={row.state} label={rowLabel(row)} />
        <span className={s.resultTitle}>{row.position}. {row.title}</span>
        <span className={s.cellNote}>{row.state === 'active' && row.step ? stepLabel[row.step] : ''}
          {row.slug ? <Link href={`/studio/products?q=${row.slug}`}>{row.slug}</Link> : ''}</span>
      </li>)}</ul>
    </details>}
  </section>;
}

/** Item record the batch stores (names, sizes and hashes of the chosen files, and the draft values). */
export const recordOf = (position: number, request: string, draft: Record<string, string>, pdf: { file: File; sha256: string } | null,
  cover: { file: File; sha256: string } | null): BatchItemInput => ({
  position, request, draft,
  pdf_name: pdf?.file.name ?? null, pdf_bytes: pdf?.file.size ?? null, pdf_sha256: pdf?.sha256 ?? null,
  cover_name: cover?.file.name ?? null, cover_bytes: cover?.file.size ?? null, cover_sha256: cover?.sha256 ?? null,
});

export type { ItemState };
