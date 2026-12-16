'use client';

import { Button, Checkbox } from '@mantine/core';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { publishSelected, type PublishOutcome } from '@/app/[locale]/studio/products/batch-actions';
import { fileSha256, RunPanel, StateBadge, useBatchRunner, type RunItem } from '@/components/studio-batch-run';
import { StudioSeries } from '@/components/studio-series';
import { itemDone, remaining, sameFile, stepLabel, type ItemState } from '@/lib/admin/batch';
import { DIARY_SERIES } from '@/lib/commerce/diary-series';
import type { StudioDiary } from '@/lib/admin/series';
import s from '@/app/site.module.css';

type Readiness = { purchaseNotice: boolean; downloadNotice: boolean; account: boolean };
const won = (value: number) => `₩${value.toLocaleString('ko-KR')}`;
const statusText: Record<string, string> = { draft: '준비 중', published: '공개', archived: '보관' };

/** What still stops publishing a registered product (as private.product_blockers reports it). The server re-checks. */
export function publishBlockers(item: ItemState, readiness: Readiness) {
  const out: string[] = [];
  if (item.price_krw === null) out.push('가격 없음');
  if (!item.has_description) out.push('소개 없음');
  if (!item.cover_set) out.push('표지 없음');
  if (!item.asset_id) out.push('PDF 없음');
  else if (!item.asset_verified) out.push('PDF 서버 검증 전');
  if (!readiness.purchaseNotice) out.push('구매 안내 활성화 필요');
  if (!readiness.downloadNotice) out.push('다운로드 안내 활성화 필요');
  return out;
}

const fileText = (item: ItemState) => (!item.pdf_name ? 'PDF 없음' : !item.asset_id ? '올리기 전'
  : !item.asset_matches ? '기록과 다른 파일' : item.asset_verified ? '✓ 검증됨' : '검증 전');

/**
 * One batch after (or during) registration: a summary, resuming the unfinished products with files chosen again
 * (each must match the recorded name, size and SHA-256), the registered products with their current readiness,
 * series and prices (the shared series editor, scoped to this batch's products), and selective publication.
 */
export function BatchManager({ batch, items, diaries, readiness }: {
  batch: { id: string; label: string; state: string; leased: boolean; createdAt: string };
  items: ItemState[]; diaries: StudioDiary[]; readiness: Readiness;
}) {
  const router = useRouter();
  const runner = useBatchRunner();
  const done = items.filter(itemDone);
  const open = items.filter((item) => !itemDone(item));
  const registered = items.filter((item) => item.slug);
  const needs = open.flatMap((item) => {
    const left = remaining(item);
    return [...(left.includes('pdf') ? [{ item, kind: 'pdf' as const, name: item.pdf_name! }] : []),
      ...(left.includes('cover') ? [{ item, kind: 'cover' as const, name: item.cover_name! }] : [])];
  });
  const [files, setFiles] = useState<Map<string, { file: File; sha256: string }>>(new Map());
  const [mismatch, setMismatch] = useState<string[]>([]);
  const [checking, setChecking] = useState<{ done: number; total: number } | null>(null);

  /** Adds files chosen again; each is used only for a recorded name whose size and SHA-256 match exactly. */
  const chooseFiles = async (list: FileList | null) => {
    const picked = [...(list ?? [])];
    if (!picked.length) return;
    const wanted = picked.filter((file) => needs.some((need) => need.name === file.name));
    const next = new Map(files);
    const wrong: string[] = [];
    for (const [index, file] of wanted.entries()) {
      setChecking({ done: index, total: wanted.length });
      // eslint-disable-next-line no-await-in-loop -- one at a time keeps memory bounded
      const sha256 = await fileSha256(file);
      const need = needs.find((entry) => entry.name === file.name)!;
      const recorded = need.kind === 'pdf' ? { name: need.item.pdf_name, bytes: need.item.pdf_bytes, sha256: need.item.pdf_sha256 }
        : { name: need.item.cover_name, bytes: need.item.cover_bytes, sha256: need.item.cover_sha256 };
      if (sameFile(recorded, { name: file.name, size: file.size, sha256 })) next.set(`${need.kind}:${file.name}`, { file, sha256 });
      else wrong.push(file.name);
    }
    setChecking(null);
    setFiles(next);
    setMismatch(wrong);
  };
  const readyFiles = needs.filter((need) => files.has(`${need.kind}:${need.name}`)).length;

  const resume = () => {
    const runItems: RunItem[] = items.map((item) => ({
      position: item.item_no, request: item.request_id, title: String(item.draft.title ?? `상품 ${item.item_no}`),
      draft: Object.fromEntries(Object.entries(item.draft).map(([key, value]) => [key, String(value ?? '')])),
      pdf: item.pdf_name ? files.get(`pdf:${item.pdf_name}`) ?? null : null,
      cover: item.cover_name ? files.get(`cover:${item.cover_name}`) ?? null : null,
      record: { position: item.item_no, request: item.request_id, draft: Object.fromEntries(Object.entries(item.draft).map(([key, value]) => [key, String(value ?? '')])),
        pdf_name: item.pdf_name, pdf_bytes: item.pdf_bytes, pdf_sha256: item.pdf_sha256, cover_name: item.cover_name, cover_bytes: item.cover_bytes, cover_sha256: item.cover_sha256 },
    }));
    void runner.run(batch.id, batch.label, runItems).then((end) => { if (end !== 'paused') router.refresh(); });
  };

  // Publication: its own explicit selection (separate from series membership), a preview of exact targets and
  // blockers, a confirmation; each product is re-checked in SQL.
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<PublishOutcome[] | null>(null);
  const [error, setError] = useState('');
  const preview = useMemo(() => registered.filter((item) => picked.has(item.slug!)).map((item) => ({ item, blockers: publishBlockers(item, readiness) })), [registered, picked, readiness]);
  const publishable = preview.filter((entry) => !entry.blockers.length && entry.item.status !== 'published');
  const ready = registered.filter((item) => item.status !== 'published' && !publishBlockers(item, readiness).length);
  const publish = async () => {
    setBusy(true); setError('');
    const outcome = await publishSelected(publishable.map((entry) => entry.item.slug!)).catch(() => ({ ok: false as const, code: 'CN_UNCERTAIN', message: '결과를 받지 못했습니다. 다시 눌러도 안전합니다(이미 공개된 상품은 그대로 둡니다).' }));
    setBusy(false); setConfirm(false);
    if (outcome.ok) { setResults(outcome.results); setPicked(new Set()); router.refresh(); } else setError(outcome.message);
  };
  const scope = registered.map((item) => item.slug!);
  const batchDiaries = diaries.filter((diary) => scope.includes(diary.slug));
  const created = new Date(batch.createdAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' });

  type Tab = 'results' | 'series' | 'prices' | 'publish';
  const tabs: { key: Tab; label: string }[] = [
    { key: 'results', label: `등록 결과 ${done.length}/${items.length}` }, { key: 'series', label: '시리즈·옵션' },
    { key: 'prices', label: '가격' }, { key: 'publish', label: `공개 ${registered.filter((item) => item.status === 'published').length}/${registered.length}` },
  ];
  const [tab, setTab] = useState<Tab>('results');
  const tabRefs = useRef(new Map<Tab, HTMLButtonElement>());
  useEffect(() => {
    const wanted = new URL(window.location.href).searchParams.get('tab');
    if (wanted && tabs.some((item) => item.key === wanted)) setTab(wanted as Tab);
    // Only once: the URL is the starting point; later changes are written back below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const choose = (key: Tab) => {
    setTab(key);
    const url = new URL(window.location.href); url.searchParams.set('tab', key); window.history.replaceState(window.history.state, '', url);
  };
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    const target = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
    if (target < 0) return;
    event.preventDefault(); choose(tabs[target].key); tabRefs.current.get(tabs[target].key)?.focus();
  };
  const priced = registered.filter((item) => item.price_krw !== null).length;
  const members = registered.filter((item) => item.series).length;
  const panel = (key: Tab, body: ReactNode) => <div role="tabpanel" id={`batch-panel-${key}`} aria-labelledby={`batch-tab-${key}`} hidden={tab !== key} className={s.tabPanel}>{body}</div>;

  return <div className={s.studioBody}>
    <section aria-labelledby="batch-summary" className={s.batchSummary}>
      <h2 id="batch-summary" className={s.sectionTitle}>{batch.label} <span className={s.scope}>{created} (한국 시간) · {batch.state === 'finished' ? '끝남' : batch.state === 'stopped' ? '멈춤' : '진행 기록 있음'}{batch.leased ? ' · 다른 탭에서 처리 중일 수 있음' : ''}</span></h2>
      <ul className={s.tallies} role="group" aria-label="묶음 상태">
        <li className={s.tally} data-tone="neutral"><span className={s.tallyLabel}>상품</span><strong>{items.length}</strong></li>
        <li className={s.tally} data-tone={done.length === items.length ? 'ok' : 'neutral'}><span className={s.tallyLabel}><span aria-hidden="true">{done.length === items.length ? '✓ ' : ''}</span>등록 완료</span><strong>{done.length}</strong></li>
        <li className={s.tally} data-tone={open.length ? 'warn' : 'ok'}><span className={s.tallyLabel}><span aria-hidden="true">{open.length ? '! ' : ''}</span>끝나지 않음</span><strong>{open.length}</strong></li>
        <li className={s.tally} data-tone="neutral"><span className={s.tallyLabel}>시리즈 소속</span><strong>{members}</strong><span className={s.tallyDetail}>다이어리 {batchDiaries.length}개 중</span></li>
        <li className={s.tally} data-tone={priced === registered.length ? 'ok' : 'warn'}><span className={s.tallyLabel}>가격 있음</span><strong>{priced}</strong><span className={s.tallyDetail}>등록 {registered.length}개 중</span></li>
        <li className={s.tally} data-tone="neutral"><span className={s.tallyLabel}>공개</span><strong>{registered.filter((item) => item.status === 'published').length}</strong><span className={s.tallyDetail}>공개 가능 {ready.length}</span></li>
      </ul>
      <p className={s.meta}>상태는 서버의 상품·표지·파일·검증 기록에서 읽습니다. 등록·시리즈·가격·공개는 각각 따로 확인한 뒤에만 바뀌며, 멈추거나 실패해도 끝난 상품은 지우거나 되돌리지 않습니다.</p>
    </section>

    <div className={s.tabStrip} role="tablist" aria-label="묶음 관리">{tabs.map((item, index) => <button key={item.key} type="button" role="tab" id={`batch-tab-${item.key}`}
      ref={(node) => { if (node) tabRefs.current.set(item.key, node); else tabRefs.current.delete(item.key); }}
      aria-selected={tab === item.key} aria-controls={`batch-panel-${item.key}`} tabIndex={tab === item.key ? 0 : -1}
      onClick={() => choose(item.key)} onKeyDown={(event) => onTabKey(event, index)}>{item.label}</button>)}</div>

    {panel('results', <>
      {open.length > 0 && <section aria-labelledby="batch-resume" className={s.studioSection}>
        <h2 id="batch-resume" className={s.sectionTitle}>끝나지 않은 상품 이어서 하기 <span className={s.scope}>{open.length}개</span></h2>
        <p className={s.meta}>파일은 브라우저에 저장하지 않으므로 올려야 할 PDF·표지는 다시 골라야 합니다. 이름·크기·SHA-256이 이 묶음의 기록과 모두 같아야 쓰며, 다른 파일은 쓰지 않습니다. 상품 만들기나 서버 검증만 남은 상품은 파일 없이 이어집니다.</p>
        <ul className={s.resultList} aria-label="남은 단계">{open.map((item) => <li key={item.item_no}>
          <StateBadge state={item.last_error ? 'failed' : 'waiting'} label={item.last_error ? '실패 기록' : '끝나지 않음'} />
          <span className={s.resultTitle}>{item.item_no}. {String(item.draft.title ?? '')}</span>
          <span className={s.meta}>남은 단계: {remaining(item).filter((step, index, all) => !(step === 'verify' && all.includes('pdf'))).map((step) => stepLabel[step]).join(', ')}</span>
          {item.last_error && <details className={s.diagnostic}><summary>진단 정보</summary><code>{item.last_error}</code>{item.last_stage ? ` · ${item.last_stage}` : ''}</details>}</li>)}</ul>
        {needs.length > 0 && <>
          <label className={s.pickerCard}>
            <input type="file" className={s.pickerInput} multiple accept="application/pdf,.pdf,image/jpeg,image/png,image/webp" disabled={runner.running || !!checking}
              aria-label="파일 다시 고르기 (PDF·표지, 여러 번 가능)" onChange={(event) => { const input = event.currentTarget; void chooseFiles(input.files).finally(() => { input.value = ''; }); }} />
            <span className={s.pickerTitle}>파일 다시 고르기</span>
            <span className={s.pickerHint}>PDF·표지 · 여러 번 고를 수 있음 · 원본 파일은 바뀌지 않음</span>
            <span className={s.pickerButton} aria-hidden="true">파일 고르기</span>
          </label>
          <p className={s.meta} role="status">{checking ? `파일 확인 중 ${checking.done}/${checking.total}` : `필요한 파일 ${needs.length}개 중 ${readyFiles}개 확인됨`}</p>
          {mismatch.length > 0 && <p className={s.callout} data-tone="error" role="alert"><span aria-hidden="true">✕ </span>기록과 다른 파일이라 쓰지 않았습니다: {mismatch.join(', ')}</p>}
        </>}
        {!runner.running && <div className={s.runActions}>
          <Button size="sm" onClick={resume} disabled={!!checking}>끝나지 않은 단계 다시 시도</Button>
          {needs.length > readyFiles && <span className={s.meta}>파일을 고르지 않은 상품은 그 단계에서 멈추고 ‘파일 필요’로 남습니다.</span>}
        </div>}
      </section>}
      {runner.phase !== 'idle' && <RunPanel runner={runner} batch={batch.id} label={batch.label} canRetry={false} retry={resume} />}
      <section aria-labelledby="batch-products" className={s.studioSection}>
        <h2 id="batch-products" className={s.sectionTitle}>등록된 상품 {registered.length}개 <span className={s.scope}>현재 상태 · 이미 검증된 파일은 다시 검증하지 않습니다</span></h2>
        {registered.length === 0 ? <p className={s.meta}>아직 등록된 상품이 없습니다.</p>
          : <ul className={s.cardList} aria-label="등록된 상품">{registered.map((item) => <li key={item.item_no}>
            <span className={s.cellNote}>{item.item_no}</span>
            <span className={s.cardMain}><strong className={s.clamp2}>{String(item.draft.title ?? item.slug)}</strong>
              <span className={s.cellNote}><Link href={`/studio/products?edit=${item.slug}`}>{item.slug}</Link> · {statusText[item.status ?? ''] ?? item.status}{item.series ? ' · 시리즈 소속' : ''}</span></span>
            <span className={s.cardSide}>
              <span>{item.price_krw === null ? <span className={s.meta}>가격 없음</span> : won(item.price_krw)}</span>
              <span className={item.cover_set ? s.badgeOk : s.badgeWarn}><span aria-hidden="true">{item.cover_set ? '✓ ' : '! '}</span>표지{item.cover_set ? '' : ' 없음'}</span>
              <span className={item.asset_verified && item.asset_matches ? s.badgeOk : s.badgeWarn}><span aria-hidden="true">{item.asset_verified && item.asset_matches ? '✓ ' : '! '}</span>PDF {fileText(item)}</span>
            </span>
          </li>)}</ul>}
      </section>
    </>)}

    {panel('series', batchDiaries.length ? <StudioSeries series={DIARY_SERIES} products={diaries} scope={scope} part="members" />
      : <p className={s.meta}>이 묶음에는 시리즈에 넣을 다이어리가 없습니다.</p>)}
    {panel('prices', batchDiaries.length ? <StudioSeries series={DIARY_SERIES} products={diaries} scope={scope} part="prices" />
      : <p className={s.meta}>이 묶음에는 다이어리가 없어 기간별 가격을 쓰지 않습니다. 가격은 상품 관리에서 상품마다 정합니다.</p>)}

    {panel('publish', <section aria-labelledby="batch-publish" className={s.studioSection}>
      <h2 id="batch-publish" className={s.sectionTitle}>선택한 상품 공개 <span className={s.scope}>시리즈 선택과 따로 · 상품마다 서버에서 다시 확인</span></h2>
      <p className={s.meta}>공개할 상품을 여기서 따로 고릅니다(시리즈에 넣은 선택과 무관). 공개하면 고객에게 보이고, 활성 입금 계좌가 있으면 주문할 수 있습니다.{!readiness.account && ' 지금은 활성 입금 계좌가 없어 공개해도 주문은 받지 않습니다.'}</p>
      <div className={s.runActions}>
        <Button size="xs" variant="default" disabled={busy || !ready.length} onClick={() => { setPicked(new Set(ready.map((item) => item.slug!))); setConfirm(false); }}>공개 가능한 {ready.length}개 선택</Button>
        <Button size="xs" variant="subtle" color="gray" disabled={busy || !picked.size} onClick={() => { setPicked(new Set()); setConfirm(false); }}>선택 해제</Button>
        <span className={s.meta} role="status">공개 대상 {picked.size}개 선택</span>
      </div>
      {registered.length > 0 && <ul className={s.cardList} aria-label="공개할 상품 고르기">{registered.map((item) => {
        const blockers = publishBlockers(item, readiness);
        return <li key={item.item_no} data-muted={item.status === 'published' || undefined}>
          <Checkbox size="xs" aria-label={`${item.slug} 공개 대상으로 선택`} checked={picked.has(item.slug!)} disabled={item.status === 'published' || busy}
            onChange={() => { setPicked((all) => { const next = new Set(all); if (next.has(item.slug!)) next.delete(item.slug!); else next.add(item.slug!); return next; }); setConfirm(false); }} />
          <span className={s.cardMain}><strong className={s.clamp2}>{String(item.draft.title ?? item.slug)}</strong><span className={s.cellNote}>{item.slug} · {item.price_krw === null ? '가격 없음' : won(item.price_krw)}</span></span>
          <span className={s.cardSide}>{item.status === 'published' ? <span className={s.badgeOk}><span aria-hidden="true">✓ </span>공개됨</span>
            : blockers.length ? <span className={s.badgeWarn}><span aria-hidden="true">! </span>공개 전: {blockers.join(', ')}</span> : <span className={s.badgeOk}><span aria-hidden="true">✓ </span>공개 가능</span>}</span>
        </li>;
      })}</ul>}
      {preview.length > 0 && <div className={s.callout} data-tone="info" aria-label="공개 미리보기">
        <p><strong>적용 범위: 선택 {preview.length}개 가운데 {publishable.length}개를 공개합니다</strong> · 공개할 수 없는 상품 {preview.length - publishable.length}개는 그대로 둡니다.</p>
        <ul className={s.checklist}>{preview.map(({ item, blockers }) => <li key={item.slug}>{item.slug} {String(item.draft.title ?? '')}: {item.status === 'published' ? '이미 공개됨' : blockers.length ? `제외 (${blockers.join(', ')})` : '공개함'}</li>)}</ul>
        {publishable.length > 0 && <>
          <Checkbox label={`위 ${publishable.length}개 상품을 공개합니다`} checked={confirm} disabled={busy} onChange={(event) => setConfirm(event.currentTarget.checked)} />
          <div><Button size="xs" disabled={!confirm || busy} loading={busy} onClick={() => void publish()}>{publishable.length}개 공개</Button></div>
        </>}
      </div>}
      {error && <p className={s.callout} data-tone="error" role="alert">{error}</p>}
      {results && <div className={s.callout} data-tone={results.some((r) => r.outcome === 'blocked' || r.outcome === 'not_found') ? 'warn' : 'ok'} role="status" aria-label="공개 결과">
        <p><strong>공개 {results.filter((r) => r.outcome === 'published').length}개</strong> · 이미 공개 {results.filter((r) => r.outcome === 'already').length}개{' '}
          · 공개하지 못함 {results.filter((r) => r.outcome === 'blocked' || r.outcome === 'not_found').length}개</p>
        <ul className={s.checklist}>{results.filter((r) => r.outcome === 'blocked' || r.outcome === 'not_found').map((r) => <li key={r.slug}>{r.slug}: {r.message}</li>)}</ul>
      </div>}
    </section>)}
  </div>;
}
