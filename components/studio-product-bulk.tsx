'use client';

// Studio → 상품 list: selection and bulk changes (DEC-072).
// - A selection belongs to one filter scope. It is kept in this tab (sessionStorage) while the operator pages through
//   that scope or opens a product's drawer, and is discarded when the filters change: a selection made under one set
//   of filters is never applied under another.
// - "이 페이지" and "조건에 맞는 전체" are separate, explicit actions; the count of selected products outside the
//   current page is always shown.
// - Before anything changes, the exact products, their current and proposed values and the known blockers are shown.
//   The preview reflects the list as it was loaded; the database re-checks every product when the change is applied
//   and the result reports each product's real outcome. A lost answer is shown as "결과 확인 필요" and can be resent
//   safely (products already changed report "이미 그 상태").
// - Status and workbook languages are separate actions; prices and series are not changed here.
import { Button, NativeSelect } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { setProductsLanguage, setProductsStatus, type LanguageOutcome, type StatusOutcome } from '@/app/[locale]/studio/products/status-actions';
import { rememberDrawerOrigin } from '@/components/studio-drawer';
import { errorMessage } from '@/lib/commerce/errors';
import { ro } from '@/lib/korean';
import s from '@/app/site.module.css';

export type BulkItem = { slug: string; title: string; status: 'draft' | 'published' | 'archived'; ready: boolean; missing: string[];
  workbook: boolean; target: string | null; explain: string | null };
type Language = { code: string; name: string };

const statusName = { draft: '준비 중', published: '공개', archived: '보관' } as const;
type Target = keyof typeof statusName;
const STORE = 'cn:studio-product-selection';

type Selection = { selected: ReadonlySet<string>; toggle: (slug: string) => void; setMany: (slugs: readonly string[], on: boolean) => void; disabled: boolean };
const SelectionContext = createContext<Selection | null>(null);

/** Checkbox for one row of the product table. */
export function SelectCell({ slug, title }: { slug: string; title: string }) {
  const selection = useContext(SelectionContext);
  if (!selection) return null;
  return <input type="checkbox" className={s.rowCheck} aria-label={`${title} 선택`} checked={selection.selected.has(slug)} disabled={selection.disabled}
    onChange={() => selection.toggle(slug)} />;
}

/** Header checkbox: every product on this page (never other pages). */
export function SelectPageHeader({ slugs }: { slugs: readonly string[] }) {
  const selection = useContext(SelectionContext);
  const ref = useRef<HTMLInputElement>(null);
  const on = slugs.filter((slug) => selection?.selected.has(slug)).length;
  useEffect(() => { if (ref.current) ref.current.indeterminate = on > 0 && on < slugs.length; }, [on, slugs.length]);
  if (!selection) return null;
  return <input ref={ref} type="checkbox" className={s.rowCheck} aria-label={`이 페이지의 ${slugs.length}개 모두 선택`} checked={slugs.length > 0 && on === slugs.length}
    disabled={selection.disabled || !slugs.length} onChange={() => selection.setMany(slugs, on < slugs.length)} />;
}

type Pending =
  | { kind: 'status'; target: Target }
  | { kind: 'language'; field: 'target' | 'explanation'; code: string | null };
type Result =
  | { kind: 'status'; target: Target; rows: StatusOutcome[] }
  | { kind: 'language'; field: 'target' | 'explanation'; code: string | null; rows: LanguageOutcome[] }
  | { kind: 'refused'; message: string }
  | { kind: 'unknown'; request: Pending; slugs: string[]; message: string };

export function ProductBulk({ scope, items, pageSlugs, languages, enabled, children }: {
  /** Filter scope (lib/admin/product-filters selectionScope). */
  scope: string;
  /** Every product matching the filters (all pages), in list order. */
  items: readonly BulkItem[];
  pageSlugs: readonly string[];
  languages: readonly Language[];
  enabled: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const id = useId();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [restored, setRestored] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [field, setField] = useState<'target' | 'explanation'>('target');
  const [code, setCode] = useState('');
  const resultRef = useRef<HTMLDivElement>(null);
  const bySlug = useMemo(() => new Map(items.map((item) => [item.slug, item])), [items]);
  const languageName = (value: string | null) => (value ? languages.find((item) => item.code === value)?.name ?? value : '미설정');

  // Restore this scope's selection (a reload, the drawer route, another page of the same filters). Another scope's is dropped.
  // Only when the scope changes (not when the list refreshes after a change, which would bring back an old selection);
  // products that no longer match are never counted, because the selection is always read through `items`.
  const latest = useRef(bySlug);
  latest.current = bySlug;
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) ?? 'null') as { scope: string; slugs: string[] } | null;
      if (saved?.scope === scope) setSelected(new Set(saved.slugs.filter((slug) => latest.current.has(slug))));
      else { sessionStorage.removeItem(STORE); setSelected(new Set()); }
    } catch { /* storage unavailable: the selection lives in memory only */ }
    setRestored(true);
  }, [scope]);
  useEffect(() => {
    if (!restored) return;
    try { if (selected.size) sessionStorage.setItem(STORE, JSON.stringify({ scope, slugs: [...selected] })); else sessionStorage.removeItem(STORE); } catch { /* ignore */ }
  }, [selected, scope, restored]);
  useEffect(() => { if (result) resultRef.current?.focus(); }, [result]);
  // A 관리 link opens the drawer route; remember the list entry so closing can return to it (no extra history entry).
  useEffect(() => {
    const listen = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[data-drawer-trigger]');
      if (link && !event.metaKey && !event.ctrlKey && !event.shiftKey && event.button === 0) rememberDrawerOrigin();
    };
    document.addEventListener('click', listen, true);
    return () => document.removeEventListener('click', listen, true);
  }, []);

  const chosen = items.filter((item) => selected.has(item.slug));
  const onPage = chosen.filter((item) => pageSlugs.includes(item.slug)).length;
  const workbooks = chosen.filter((item) => item.workbook);
  const selection: Selection = {
    // Disabled until this tab's stored selection has been read (or dropped for another scope) after hydration.
    selected, disabled: !enabled || busy || !restored,
    toggle: (slug) => { setResult(null); setSelected((all) => { const next = new Set(all); if (next.has(slug)) next.delete(slug); else next.add(slug); return next; }); },
    setMany: (slugs, on) => { setResult(null); setSelected((all) => { const next = new Set(all); for (const slug of slugs) if (on) next.add(slug); else next.delete(slug); return next; }); },
  };

  const apply = async (request: Pending, slugs: string[]) => {
    setBusy(true);
    setResult(null);
    try {
      const answer = request.kind === 'status' ? await setProductsStatus(slugs, request.target) : await setProductsLanguage(slugs, request.field, request.code);
      if (!answer.ok) {
        // A known refusal (authorization, malformed list) changed nothing; an unexplained database failure may have.
        setResult(answer.uncertain ? { kind: 'unknown', request, slugs, message: answer.message } : { kind: 'refused', message: answer.message });
      } else if (request.kind === 'status') {
        const rows = answer.rows as StatusOutcome[];
        setResult({ kind: 'status', target: request.target, rows });
        // Products that changed (or already were so) leave the selection; blocked ones stay selected for a retry.
        setSelected(new Set(rows.filter((row) => row.outcome === 'blocked').map((row) => row.slug)));
        router.refresh();
      } else {
        const rows = answer.rows as LanguageOutcome[];
        setResult({ kind: 'language', field: request.field, code: request.code, rows });
        setSelected(new Set());
        router.refresh();
      }
      setPending(null);
    } catch {
      // No answer: the change may or may not have been made. Resending is safe; refreshing shows the server's state.
      setResult({ kind: 'unknown', request, slugs, message: '서버의 응답을 받지 못했습니다. 일부 또는 전부가 이미 바뀌었을 수 있습니다.' });
      setPending(null);
    } finally {
      setBusy(false);
    }
  };

  const preview = pending && (() => {
    if (pending.kind === 'status') {
      const lines = chosen.map((item) => {
        const effect = item.status === pending.target ? 'same' : pending.target === 'published' && !item.ready ? 'blocked' : 'change';
        return { item, effect, note: effect === 'blocked' ? item.missing.join(', ') || '공개 조건 미충족' : '' };
      });
      const changes = lines.filter((line) => line.effect === 'change').length;
      const blocked = lines.filter((line) => line.effect === 'blocked').length;
      const same = lines.length - changes - blocked;
      return { title: `선택한 ${chosen.length}개를 ${ro(statusName[pending.target])} 바꿉니다`, lines, changes,
        // Products expected to be blocked are still sent: the server re-checks each one and may find it ready now.
        sendable: changes + blocked,
        summary: `선택 ${lines.length}개를 모두 보냅니다 — ${[`바뀔 예정 ${changes}개`, `이미 그 상태 ${same}개`, pending.target === 'published' && `공개 불가 예상 ${blocked}개`].filter(Boolean).join(' · ')}. 서버가 상품마다 지금 상태를 다시 확인해 적용합니다.`,
        button: pending.target === 'published' ? `선택한 ${lines.length}개 검사·공개` : `선택한 ${lines.length}개 ${ro(statusName[pending.target])} 변경`,
        head: ['상품', '지금', '바뀔 상태'],
        row: (line: (typeof lines)[number]) => [statusName[line.item.status], line.effect === 'same' ? '그대로 (이미 해당 상태)' : line.effect === 'blocked' ? `공개 불가 예상 · ${line.note}` : statusName[pending.target]],
        notes: pending.target === 'published'
          ? ['공개는 적용하는 순간 서버가 상품마다 가격·소개·표지·검증된 파일·두 안내·입금 계좌를 다시 확인합니다. 위 표시는 목록을 불러온 시각 기준입니다.']
          : [`${ro(statusName[pending.target])} 바꾸면 상점 목록과 상품 페이지에서 내려가고 새 주문을 받지 않습니다.`,
            '이미 받은 주문, 입금 확인, 구매한 상품의 다운로드와 다운로드 기록은 그대로입니다. 상품 주소·파일·가격·시리즈도 바뀌지 않으며 아무것도 지우지 않습니다.'] };
    }
    const lines = chosen.map((item) => {
      const now = pending.field === 'target' ? item.target : item.explain;
      const effect = !item.workbook ? 'skip' : now === pending.code ? 'same' : 'change';
      return { item, effect, now };
    });
    const label = pending.field === 'target' ? '학습 언어' : '설명 언어';
    return { title: pending.code ? `선택한 ${chosen.length}개의 ${label}를 ${ro(languageName(pending.code))} 지정합니다` : `선택한 ${chosen.length}개의 ${label}를 지웁니다(미설정)`, lines,
      changes: lines.filter((line) => line.effect === 'change').length, head: ['상품', `지금 ${label}`, '바뀔 값'],
      sendable: lines.filter((line) => line.effect === 'change').length,
      summary: `선택 ${lines.length}개를 모두 보냅니다 — ${[`바뀔 예정 ${lines.filter((line) => line.effect === 'change').length}개`, `이미 그 값 ${lines.filter((line) => line.effect === 'same').length}개`,
        lines.some((line) => line.effect === 'skip') && `교재가 아니라 건너뜀 ${lines.filter((line) => line.effect === 'skip').length}개`].filter(Boolean).join(' · ')}.`,
      button: `선택한 ${lines.length}개 ${label} 적용`,
      row: (line: (typeof lines)[number]) => [languageName(line.now), line.effect === 'skip' ? '건너뜀 (교재가 아님)' : line.effect === 'same' ? '그대로' : languageName(pending.code)],
      notes: [`${label}만 바꿉니다. 상태·가격·시리즈·제목은 바뀌지 않습니다. 언어는 제목으로 추측하지 않으며, 여기서 고른 값만 저장합니다.`] };
  })();

  const statusSummary = (rows: StatusOutcome[]) => {
    const n = (outcome: StatusOutcome['outcome']) => rows.filter((row) => row.outcome === outcome).length;
    return { changed: n('changed'), already: n('already'), blocked: n('blocked'), missing: n('not_found') };
  };

  return <SelectionContext.Provider value={selection}>
    <section className={s.bulkPanel} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={s.srOnly}>선택한 상품 일괄 변경</h2>
      <div className={s.bulkTools} role="group" aria-label="상품 선택">
        <p className={s.selectionLine} role="status"><strong>선택 {chosen.length}개</strong>
          <span className={s.meta}> · 이 페이지 {onPage}개{chosen.length > onPage ? ` · 다른 페이지 ${chosen.length - onPage}개 포함` : ''} · 조건에 맞는 전체 {items.length}개</span></p>
        <div className={s.bulkRow}>
          <Button size="xs" variant="default" disabled={selection.disabled || !pageSlugs.length} onClick={() => selection.setMany(pageSlugs, true)}>이 페이지 {pageSlugs.length}개 선택</Button>
          <Button size="xs" variant="default" disabled={selection.disabled || !items.length} onClick={() => selection.setMany(items.map((item) => item.slug), true)}>조건에 맞는 전체 {items.length}개 선택</Button>
          <Button size="xs" variant="subtle" color="gray" disabled={selection.disabled || !chosen.length} onClick={() => { setSelected(new Set()); setPending(null); setResult(null); }}>선택 해제</Button>
        </div>
        <p className={s.meta}>선택은 지금 필터 안에서만 유지됩니다. 필터를 바꾸면 선택이 해제됩니다.</p>
      </div>
      {chosen.length > 0 && !pending && <div className={s.bulkActions}>
        <div role="group" aria-label="공개 상태 바꾸기" className={s.bulkRow}>
          <span className={s.bulkLabel}>상태</span>
          {(['published', 'draft', 'archived'] as const).map((target) => <Button key={target} size="xs" variant="default" disabled={selection.disabled}
            onClick={() => { setResult(null); setPending({ kind: 'status', target }); }}>{ro(statusName[target])} 변경…</Button>)}
        </div>
        {workbooks.length > 0 && <div role="group" aria-label="교재 언어 바꾸기" className={s.bulkRow}>
          <span className={s.bulkLabel}>교재 언어 <span className={s.meta}>({workbooks.length}개 교재)</span></span>
          <NativeSelect size="xs" aria-label="바꿀 언어 항목" value={field} onChange={(event) => setField(event.currentTarget.value as 'target' | 'explanation')}
            data={[{ value: 'target', label: '학습 언어' }, { value: 'explanation', label: '설명 언어' }]} />
          <NativeSelect size="xs" aria-label="새 언어 값" value={code} onChange={(event) => setCode(event.currentTarget.value)}
            data={[{ value: '', label: '언어 고르기' }, ...languages.map((item) => ({ value: item.code, label: item.name })), { value: '-', label: '미설정으로 지우기' }]} />
          <Button size="xs" variant="default" disabled={selection.disabled || !code} onClick={() => { setResult(null); setPending({ kind: 'language', field, code: code === '-' ? null : code }); }}>확인하기…</Button>
        </div>}
      </div>}
      {preview && <div className={s.callout} data-tone={pending?.kind === 'status' && pending.target !== 'published' ? 'warn' : 'info'} role="region" aria-label="적용 전 확인">
        <p><strong>{preview.title}</strong></p>
        <p className={s.meta}>{preview.summary}</p>
        <div className={s.previewBox}><table className={s.table}>
          <thead><tr>{preview.head.map((text) => <th key={text} scope="col">{text}</th>)}</tr></thead>
          <tbody>{preview.lines.map((line) => { const [now, next] = preview.row(line as never); return <tr key={line.item.slug} data-effect={line.effect}>
            <th scope="row"><span className={s.clamp2}>{line.item.title}</span><span className={s.cellNote}>{line.item.slug}</span></th><td>{now}</td><td>{next}</td></tr>; })}</tbody>
        </table></div>
        <ul className={s.checklist}>{preview.notes.map((note) => <li key={note}>{note}</li>)}</ul>
        <div className={s.bulkRow}>
          <Button size="xs" loading={busy} disabled={busy || preview.sendable === 0} onClick={() => pending && apply(pending, chosen.map((item) => item.slug))}>
            {preview.sendable === 0 ? '바뀌는 상품 없음' : preview.button}</Button>
          <Button size="xs" variant="subtle" color="gray" disabled={busy} onClick={() => setPending(null)}>취소</Button>
        </div>
      </div>}
      {result && <div ref={resultRef} tabIndex={-1} className={s.callout} role="status"
        data-tone={result.kind === 'refused' ? 'error' : result.kind === 'unknown' ? 'warn' : result.kind === 'status' && statusSummary(result.rows).blocked ? 'warn' : 'ok'}>
        {result.kind === 'refused' ? <p><strong>바꾸지 못했습니다</strong> — {result.message}</p> : result.kind === 'unknown' ? <>
          <p><strong>결과 확인 필요</strong> — {result.message}</p>
          <p className={s.meta}>같은 요청을 다시 보내도 안전합니다. 이미 바뀐 상품은 ‘이미 그 상태’로 표시되고 다시 바뀌지 않습니다.</p>
          <div className={s.runActions}>
            <Button size="xs" loading={busy} onClick={() => apply(result.request, result.slugs)}>같은 요청 다시 보내기</Button>
            <Button size="xs" variant="default" disabled={busy} onClick={() => router.refresh()}>목록 새로 고침</Button>
          </div>
        </> : result.kind === 'status' ? (() => {
          const sum = statusSummary(result.rows);
          const problems = result.rows.filter((row) => row.outcome === 'blocked' || row.outcome === 'not_found');
          return <>
            <p><strong>‘{statusName[result.target]}’ 적용 결과</strong> — 보낸 {result.rows.length}개: 바뀜 {sum.changed} · 이미 그 상태 {sum.already}{sum.blocked ? ` · 공개 불가 ${sum.blocked}` : ''}{sum.missing ? ` · 찾을 수 없음 ${sum.missing}` : ''}</p>
            {problems.length > 0 && <ul className={s.issueList} data-tone="warn" aria-label="바뀌지 않은 상품">{problems.map((row) => <li key={row.slug}>
              <span aria-hidden="true">! </span>{bySlug.get(row.slug)?.title ?? row.slug} — {row.outcome === 'not_found' ? '상품을 찾을 수 없음' : errorMessage(row.code) ?? row.code}</li>)}</ul>}
            {sum.blocked > 0 && <p className={s.meta}>공개되지 않은 상품은 선택에 남겨 두었습니다. 빠진 항목을 채운 뒤 다시 공개하세요.</p>}
          </>;
        })() : <p><strong>{result.field === 'target' ? '학습 언어' : '설명 언어'} 적용 결과</strong> — 보낸 {result.rows.length}개: 바뀜 {result.rows.filter((row) => row.outcome === 'changed').length} · 그대로 {result.rows.filter((row) => row.outcome === 'already').length}
          {result.rows.some((row) => row.outcome === 'not_workbook') ? ` · 교재가 아니라 건너뜀 ${result.rows.filter((row) => row.outcome === 'not_workbook').length}` : ''}</p>}
      </div>}
    </section>
    {children}
  </SelectionContext.Provider>;
}
