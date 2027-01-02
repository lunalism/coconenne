'use client';

import { Button, Checkbox, Select, TextInput, Textarea } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { addDays, earliestEffective, koreaInstant, noticeDays, noticeLabel, seoulToday, type MoveResult, type PolicyDocument, type PolicyMeta, type PolicyNotice, type SaveResult } from '@/lib/admin/policies';
import { exactKst } from '@/lib/admin/list';
import type { SellerValues } from '@/lib/commerce/seller';
import { appProblems, appTokens } from '@/lib/apps/content';
import { blockKind, blockKinds, contentChanges, contentProblems, freeClauseId, policyTexts, policyTokens, unsettled, type BlockKind, type PolicyToken } from '@/lib/policies/content';
import { policyLanguage, type Block, type Clause, type PolicyText, type SellerPart } from '@/lib/policies/types';
import { noteWords, textWords } from '@/lib/admin/policy-words';
import s from '@/app/site.module.css';
import e from '@/app/policy-editor.module.css';

export type PolicyActions = {
  save: (id: string, revision: number, content: unknown, meta: PolicyMeta) => Promise<SaveResult>;
  move: (id: string, revision: number, to: 'review' | 'draft' | 'archived') => Promise<MoveResult>;
  publish: (id: string, revision: number, at: string | null, confirmed: boolean) => Promise<MoveResult>;
};
type Props = { doc: Pick<PolicyDocument, 'id' | 'locale' | 'content' | 'change_note' | 'notice' | 'effective_on' | 'source_id' | 'revision' | 'updated_at' | 'state'>;
  /** A document of an app: its own inserts, and no seller details. */ app?: boolean; listHref: string; previewHref: string; /** Null: there is no Korean text to compare with. */ compareHref: string | null;
  /** What applies now, for the list of changes; null for the first version. */
  before: PolicyText | null; seller: SellerValues | null;
  /** Published Korean versions a translation can be checked against, newest first. */
  sources: { id: string; label: string; /** A Korean draft: when it was saved, as this window read it. */ seen?: string }[]; /** It was compared with a Korean draft that changed afterwards. */ compareAgain?: boolean; actions?: PolicyActions };
type Draft = { content: PolicyText; meta: PolicyMeta };

const blank: Record<BlockKind, () => Block> = { paragraph: () => '', heading: () => ({ heading: '' }), list: () => ({ list: [''] }), steps: () => ({ steps: [''] }), note: () => ({ note: '' }),
  seller: () => ({ seller: 'contact' }), table: () => ({ label: '표 이름', head: ['항목', '내용'], rows: [['', '']] }) };
const sellerParts: Record<SellerPart, string> = { identity: '사업자 정보 (상호, 대표자, 번호, 주소)', contact: '고객 문의처', privacy: '개인정보 보호책임자와 문의처' };
const move = <T,>(list: readonly T[], from: number, to: number) => { const next = [...list]; next.splice(to, 0, ...next.splice(from, 1)); return next; };
const swap = <T,>(list: readonly T[], at: number, value: T) => list.map((item, n) => (n === at ? value : item));
const without = <T,>(list: readonly T[], at: number) => list.filter((_, n) => n !== at);

/** Writing one version. Saves by itself; customers see nothing of it until 공개. */
export function PolicyEditor({ doc, listHref, previewHref, compareHref, before, seller, sources, compareAgain = false, actions, app = false }: Props) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ content: doc.content, meta: { change_note: doc.change_note ?? '', notice: doc.notice, effective_on: doc.effective_on ?? '', source_id: doc.source_id } });
  const [revision, setRevision] = useState(doc.revision);
  const [saved, setSaved] = useState(() => JSON.stringify(draft));
  const [savedAt, setSavedAt] = useState(doc.updated_at);
  const [state, setState] = useState(doc.state);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);
  const [past, setPast] = useState<Draft[]>([]);
  const [future, setFuture] = useState<Draft[]>([]);
  const [chosen, setChosen] = useState(0);
  const [pane, setPane] = useState<'outline' | 'edit' | 'preview'>('edit');
  const [device, setDevice] = useState<'pc' | 'mobile'>('pc');
  const [publishing, setPublishing] = useState(false);
  const last = useRef({ key: '', at: 0 });
  const field = useRef<{ element: HTMLTextAreaElement | HTMLInputElement; set: (value: string) => void } | null>(null);
  const running = useRef(false);
  const fitPreview = useCallback((frame: HTMLDivElement | null) => {
    if (!frame) return;
    const fit = () => frame.style.setProperty('--fit', String(Math.min(1, (frame.clientWidth || 760) / 760)));
    fit(); // before the page inside scrolls to its clause
    const watch = new ResizeObserver(fit);
    watch.observe(frame);
    return () => watch.disconnect();
  }, []);

  const key = JSON.stringify(draft);
  const dirty = key !== saved;
  const problems = useMemo(() => (app ? appProblems : contentProblems)(draft.content), [app, draft.content]);
  const { content, meta } = draft;
  const index = Math.min(chosen, content.clauses.length - 1);
  const clause = content.clauses[index];
  const locked = !actions || error?.code === 'CN_POLICY_STALE' || error?.code === 'CN_POLICY_STATE';

  /** One step of undo per field and pause, not per letter. */
  const change = useCallback((next: Draft, group: string) => {
    const now = Date.now();
    if (group !== last.current.key || now - last.current.at > 900) setPast((list) => [...list.slice(-99), draft]);
    last.current = { key: group, at: now };
    setFuture([]); setDraft(next);
  }, [draft]);
  const edit = (next: Partial<PolicyText>, group: string) => change({ ...draft, content: { ...content, ...next } }, group);
  const editClause = (next: Partial<Clause>, group: string) => edit({ clauses: swap(content.clauses, index, { ...clause, ...next }) }, `${index}:${group}`);
  const editBlock = (at: number, block: Block, group = '') => editClause({ body: swap(clause.body, at, block) }, `b${at}:${group}`);
  const setMeta = (next: Partial<PolicyMeta>) => change({ ...draft, meta: { ...meta, ...next } }, `meta:${Object.keys(next).join()}`);
  const undo = () => { const back = past.at(-1); if (!back) return; setPast(past.slice(0, -1)); setFuture([draft, ...future]); setDraft(back); last.current.key = ''; };
  const redo = () => { const [next, ...rest] = future; if (!next) return; setFuture(rest); setPast([...past, draft]); setDraft(next); last.current.key = ''; };

  const save = useCallback(async () => {
    if (!actions || running.current) return false;
    running.current = true; setBusy(true);
    try {
      const seen = sources.find(({ id }) => id === draft.meta.source_id)?.seen, result = await actions.save(doc.id, revision, draft.content, seen ? { ...draft.meta, source_seen: seen } : draft.meta);
      // The Korean draft changed while this text was being written: only the mark is taken back; the text stays and is saved.
      if (!result.ok && result.code === 'CN_POLICY_SOURCE_CHANGED') { setError(result); setDraft({ ...draft, meta: { ...draft.meta, source_id: null } }); return false; }
      if (!result.ok) { setError(result); return false; }
      setError(null); setRevision(result.revision); setSavedAt(result.updated_at); setSaved(JSON.stringify(draft));
      return true;
    } catch {
      setError({ code: 'CN_NETWORK', message: '연결이 끊겨 저장하지 못했습니다. 작성한 내용은 이 화면에 그대로 있습니다. 연결되면 ‘지금 저장’을 눌러 주세요.' });
      return false;
    } finally { running.current = false; setBusy(false); }
  }, [actions, doc.id, revision, draft, sources]);

  // Saves two seconds after the last change. After a failure it waits for the operator (or the next change).
  useEffect(() => {
    if (!dirty || locked || busy || problems.length) return;
    const timer = setTimeout(() => { void save(); }, 2000);
    return () => clearTimeout(timer);
  }, [dirty, locked, busy, problems.length, save]);

  // Leaving with unsaved text asks first: closing the tab, and links inside the site.
  useEffect(() => {
    if (!dirty || !actions) return;
    const leave = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    const click = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!link || link.getAttribute('target') === '_blank' || link.getAttribute('href')!.startsWith('#')) return;
      if (!window.confirm('저장하지 않은 내용이 있습니다. 이 화면을 떠날까요?')) { event.preventDefault(); event.stopPropagation(); }
    };
    window.addEventListener('beforeunload', leave); document.addEventListener('click', click, true);
    return () => { window.removeEventListener('beforeunload', leave); document.removeEventListener('click', click, true); };
  }, [dirty, actions]);

  const keys = (event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey)) return;
    const name = event.key.toLowerCase();
    if (name === 'z') { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
    if (name === 'y') { event.preventDefault(); redo(); }
    if (name === 's') { event.preventDefault(); if (dirty && !locked && !problems.length) void save(); }
  };
  /** The field the toolbar works on: the last one that had the cursor. */
  const track = (set: (value: string) => void) => ({ onFocus: (event: { currentTarget: HTMLTextAreaElement | HTMLInputElement }) => { field.current = { element: event.currentTarget, set }; } });
  const insert = (open: string, close = '', filler = '') => {
    const target = field.current;
    if (!target || !target.element.isConnected) return;
    const { element } = target, from = element.selectionStart ?? element.value.length, to = element.selectionEnd ?? from;
    const inside = element.value.slice(from, to) || filler;
    target.set(element.value.slice(0, from) + open + inside + close + element.value.slice(to));
    const cursor = from + open.length;
    requestAnimationFrame(() => { element.focus(); element.setSelectionRange(cursor, cursor + inside.length); });
  };
  const addBlock = (kind: BlockKind) => { editClause({ body: [...clause.body, blank[kind]()] }, `add${clause.body.length}`); setPane('edit'); };
  const addClause = () => { const id = freeClauseId(content.clauses); edit({ clauses: [...content.clauses, { id, title: '새 조항', body: ['내용을 적어 주세요.'] }] }, `clause${id}`); setChosen(content.clauses.length); setPane('edit'); };

  const go = async (to: 'review' | 'draft' | 'archived') => {
    if (!actions || (dirty && !await save())) return;
    if (to === 'archived' && !window.confirm('작성 중인 이 버전을 보관할까요? 지워지지는 않지만 더 고칠 수 없습니다.')) return;
    setBusy(true);
    const result = await actions.move(doc.id, revision + (dirty ? 1 : 0), to).catch(() => null);
    setBusy(false);
    if (!result) return setError({ code: 'CN_NETWORK', message: '연결이 끊겨 처리하지 못했습니다.' });
    if (!result.ok) return setError(result);
    if (to === 'archived') return router.push(listHref);
    setRevision((value) => value + 1); setState(to); router.refresh();
  };

  const mine = problems.filter((item) => item.clause === clause?.id), general = problems.filter((item) => item.clause === null);
  const status = !actions ? '검토용 화면에서는 저장되지 않습니다' : busy ? '저장 중…' : problems.length ? `고칠 항목 ${problems.length}개 · 고칠 때까지 저장하지 않습니다` : dirty ? '저장하지 않은 변경 있음' : `저장됨 · ${exactKst(savedAt)}`;
  return <div className={e.editor} data-policy-editor data-dirty={dirty || undefined} onKeyDown={keys}>
    {error && <div className={s.note} role="alert" data-editor-error={error.code}><p>{error.message}</p>
      {error.code === 'CN_NETWORK' && <Button size="xs" variant="default" onClick={() => void save()}>지금 저장</Button>}</div>}
    <div className={e.bar}>
      <span role="status" aria-live="polite" className={s.meta} data-save-state={problems.length ? 'blocked' : dirty ? 'dirty' : 'saved'}>{status}</span>
      <div className={e.buttons}>
        <Button size="xs" variant="default" disabled={!past.length || locked} onClick={undo}>실행 취소</Button>
        <Button size="xs" variant="default" disabled={!future.length || locked} onClick={redo}>다시 실행</Button>
        <Button size="xs" variant="default" disabled={!dirty || busy || locked || !!problems.length} onClick={() => void save()}>지금 저장</Button>
        {compareHref && <Button size="xs" component="a" variant="default" href={compareHref}>한국어와 비교</Button>}
        <Button size="xs" disabled={locked || busy || !!problems.length} onClick={() => setPublishing(true)}>공개하기…</Button>
      </div>
    </div>
    <div className={e.panes} role="group" aria-label="편집 화면 고르기">{([['outline', '목차'], ['edit', '편집'], ['preview', '미리보기']] as const).map(([name, label]) =>
      <Button key={name} size="xs" variant={pane === name ? 'light' : 'default'} aria-pressed={pane === name} onClick={() => setPane(name)}>{label}</Button>)}</div>
    <div className={e.layout} data-pane={pane}>
      <nav className={e.outline} aria-label="조항 목차">
        <ol>{content.clauses.map((item, n) => <li key={n}><button type="button" aria-current={n === index ? 'true' : undefined} onClick={() => { setChosen(n); setPane('edit'); }}>
          <span className={s.num}>{n + 1}</span> {item.title || '(제목 없음)'}{problems.some((problem) => problem.clause === item.id) && <span className={e.flag}> 확인</span>}</button></li>)}</ol>
        <Button size="xs" variant="default" disabled={locked} onClick={addClause}>조항 추가</Button>
      </nav>
      <div className={e.main}>
        <details className={s.card} open={!before || general.length > 0}><summary>제목 · 소개 · 핵심 요약</summary>
          <TextInput label="제목" value={content.title} disabled={locked} maxLength={140} onChange={(event) => edit({ title: event.currentTarget.value }, 'title')} />
          <Textarea label="소개" autosize minRows={2} value={content.description} disabled={locked} {...track((value) => edit({ description: value }, 'description'))} onChange={(event) => edit({ description: event.currentTarget.value.replace(/\n/g, ' ') }, 'description')} />
          <Textarea label="핵심 요약" description="한 줄에 하나씩, 12줄까지" autosize minRows={3} value={content.summary.join('\n')} disabled={locked} {...track((value) => edit({ summary: value.split('\n') }, 'summary'))}
            onChange={(event) => edit({ summary: event.currentTarget.value.split('\n') }, 'summary')} />
          <Problems list={general} />
        </details>
        {clause && <section className={s.card} aria-label={`${index + 1}번째 조항`} data-clause={clause.id}>
          <div className={e.row}>
            <strong>{index + 1}번째 조항</strong>
            <div className={e.buttons}>
              <Button size="compact-xs" variant="default" disabled={locked || index === 0} onClick={() => { edit({ clauses: move(content.clauses, index, index - 1) }, 'order'); setChosen(index - 1); }}>조항 위로</Button>
              <Button size="compact-xs" variant="default" disabled={locked || index === content.clauses.length - 1} onClick={() => { edit({ clauses: move(content.clauses, index, index + 1) }, 'order'); setChosen(index + 1); }}>조항 아래로</Button>
              <Button size="compact-xs" variant="default" disabled={locked || content.clauses.length === 1} onClick={() => { edit({ clauses: without(content.clauses, index) }, `delete${index}`); setChosen(Math.max(0, index - 1)); }}>조항 삭제</Button>
            </div>
          </div>
          <TextInput label="조항 제목" value={clause.title} disabled={locked} maxLength={180} onChange={(event) => editClause({ title: event.currentTarget.value }, 'title')} />
          <TextInput label="주소 이름" description={`이 조항으로 바로 가는 주소: #${clause.id} · 모든 언어에서 같아야 비교할 수 있습니다`} value={clause.id} disabled={locked} maxLength={40}
            onChange={(event) => editClause({ id: event.currentTarget.value }, 'id')} />
          <div className={e.toolbar} role="toolbar" aria-label="글 꾸미기">
            <Button size="compact-sm" variant="default" disabled={locked} onMouseDown={(event) => event.preventDefault()} onClick={() => insert('**', '**', '굵은 글씨')}>굵게</Button>
            <Button size="compact-sm" variant="default" disabled={locked} onMouseDown={(event) => event.preventDefault()} onClick={() => insert('[', app ? '](/apps)' : '](/refund)', '링크 이름')}>링크</Button>
            <label className={e.insert}><span>정보 삽입</span><select disabled={locked} value="" onChange={(event) => insert(`{{${event.currentTarget.value}}}`)}>
              <option value="">고르기</option>{Object.entries(app ? appTokens : policyTokens).map(([token, { label }]) => <option key={token} value={token}>{label}</option>)}</select></label>
          </div>
          {clause.body.map((block, at) => <div key={at} className={e.block} data-block={blockKind(block)}>
            <div className={e.row}><span className={s.meta}>{blockKinds[blockKind(block)]}</span><div className={e.buttons}>
              <Button size="compact-xs" variant="subtle" aria-label={`${at + 1}번째 내용 위로`} disabled={locked || at === 0} onClick={() => editClause({ body: move(clause.body, at, at - 1) }, 'order')}>위로</Button>
              <Button size="compact-xs" variant="subtle" aria-label={`${at + 1}번째 내용 아래로`} disabled={locked || at === clause.body.length - 1} onClick={() => editClause({ body: move(clause.body, at, at + 1) }, 'order')}>아래로</Button>
              <Button size="compact-xs" variant="subtle" aria-label={`${at + 1}번째 내용 삭제`} disabled={locked || clause.body.length === 1} onClick={() => editClause({ body: without(clause.body, at) }, `remove${at}`)}>삭제</Button></div></div>
            <BlockFields block={block} name={`${at + 1}번째 ${blockKinds[blockKind(block)]}`} disabled={locked} track={track} set={(next, group) => editBlock(at, next, group)}
              split={(lines) => editClause({ body: [...clause.body.slice(0, at), ...lines, ...clause.body.slice(at + 1)] }, `split${at}`)} />
          </div>)}
          <Problems list={mine} />
          <div className={e.buttons} role="group" aria-label="내용 추가">{(Object.keys(blockKinds) as BlockKind[]).filter((kind) => !app || kind !== 'seller').map((kind) =>
            <Button key={kind} size="compact-sm" variant="default" disabled={locked} onClick={() => addBlock(kind)}>+ {blockKinds[kind]}</Button>)}</div>
        </section>}
      </div>
      <section className={e.preview} aria-label="미리보기">
        <div className={e.row}><span className={s.meta}>{dirty ? '마지막으로 저장한 내용' : '저장된 내용'} · 방문자에게는 아직 보이지 않음</span>
          <div className={e.buttons} role="group" aria-label="미리보기 너비">{([['pc', 'PC'], ['mobile', '모바일']] as const).map(([name, label]) =>
            <Button key={name} size="compact-xs" variant={device === name ? 'light' : 'default'} aria-pressed={device === name} onClick={() => setDevice(name)}>{label}</Button>)}
            <Button size="compact-xs" component="a" variant="default" href={previewHref} target="_blank" rel="noopener">새 창</Button></div></div>
        <div className={e.frame} data-device={device} ref={fitPreview}><iframe key={`${revision}:${clause?.id}`} title="정책 미리보기" src={`${previewHref}?r=${revision}#${clause?.id ?? ''}`} /></div>
      </section>
    </div>
    <section className={s.card} aria-labelledby="policy-meta">
      <h2 id="policy-meta" className={s.sectionTitle}>이 버전의 정보</h2>
      <Textarea label="바뀐 내용" description={`방문자가 변경 이력에서 읽습니다. 내부 메모는 적지 마세요. ${doc.locale === 'ko' ? '' : `${policyLanguage[doc.locale]}로 적어 주세요. `}300자까지`} autosize minRows={2} maxLength={300} value={meta.change_note} disabled={locked} onChange={(event) => setMeta({ change_note: event.currentTarget.value.replace(/\n/g, ' ') })} />
      <Select label="개정 종류" data={Object.entries(noticeLabel).map(([value, label]) => ({ value, label }))} value={meta.notice} disabled={locked} allowDeselect={false} onChange={(value) => value && setMeta({ notice: value as PolicyNotice })} />
      <TextInput type="date" label="시행일" description={`지금 공개하면 ${earliestEffective(meta.notice, !before)}부터 고를 수 있습니다`} value={meta.effective_on} disabled={locked} onChange={(event) => setMeta({ effective_on: event.currentTarget.value })} />
      {compareAgain && !meta.source_id && <p className={s.note} data-compare-again>대조한 뒤 한국어 초안이 다시 저장되었습니다. 바뀐 내용을 읽고 아래에서 다시 골라 주세요.</p>}
      {doc.locale !== 'ko' && compareHref && <Select label="대조한 한국어 버전" description={`번역이 이 한국어 글과 같은 뜻인지 직접 확인한 뒤 고르세요.${app ? '' : ' 따로 공개할 때는 한국어를 먼저 공개하고 그 버전을 고르세요.'}`} placeholder="아직 대조하지 않음" clearable data={sources.map(({ id, label }) => ({ value: id, label }))}
        value={meta.source_id} disabled={locked || !sources.length} onChange={(value) => setMeta({ source_id: value })} />}
      <div className={e.buttons}>
        {state === 'draft' ? <Button size="xs" variant="default" disabled={locked || busy || !!problems.length} onClick={() => void go('review')}>검토 중으로 바꾸기</Button>
          : <Button size="xs" variant="default" disabled={locked || busy} onClick={() => void go('draft')}>초안으로 되돌리기</Button>}
        <Button size="xs" variant="default" disabled={locked || busy} onClick={() => void go('archived')}>이 버전 보관</Button>
      </div>
    </section>
    {publishing && <Publish draft={draft} before={before} seller={seller} locale={doc.locale} app={app} busy={busy} close={() => setPublishing(false)} submit={async (at) => {
      if (!actions || (dirty && !await save())) return;
      setBusy(true);
      const result = await actions.publish(doc.id, revision + (dirty ? 1 : 0), at, true).catch(() => null);
      setBusy(false);
      if (!result) return setError({ code: 'CN_NETWORK', message: '연결이 끊겨 결과를 확인하지 못했습니다. 정책 목록에서 상태를 먼저 확인해 주세요.' });
      if (!result.ok) { setPublishing(false); return setError(result); }
      router.push(`${listHref}?saved=${result.state}`);
    }} />}
  </div>;
}

const Problems = ({ list }: { list: { text: string }[] }) => (list.length ? <ul className={e.problems} role="alert">{list.map((item, n) => <li key={n}>{item.text}</li>)}</ul> : null);

function BlockFields({ block, name, disabled, set, split, track }: { block: Block; name: string; disabled: boolean; set: (block: Block, group: string) => void; split: (lines: string[]) => void;
  track: (set: (value: string) => void) => { onFocus: (event: { currentTarget: HTMLTextAreaElement | HTMLInputElement }) => void } }) {
  const area = (value: string, change: (value: string) => void, hint?: string) => <Textarea aria-label={name} description={hint} autosize minRows={2} value={value} disabled={disabled} {...track(change)} onChange={(event) => change(event.currentTarget.value)} />;
  if (typeof block === 'string') return area(block, (value) => (value.includes('\n') ? split(value.split(/\n+/)) : set(value, 'text')), undefined);
  if ('list' in block) return area(block.list.join('\n'), (value) => set({ list: value.split('\n') }, 'text'), '한 줄에 하나씩');
  if ('steps' in block) return area(block.steps.join('\n'), (value) => set({ steps: value.split('\n') }, 'text'), '한 줄에 하나씩 (번호는 자동으로 붙습니다)');
  if ('note' in block) return area(block.note, (value) => set({ note: value.replace(/\n/g, ' ') }, 'text'));
  if ('heading' in block) return <TextInput aria-label={name} value={block.heading} disabled={disabled} onChange={(event) => set({ heading: event.currentTarget.value }, 'text')} />;
  if ('seller' in block) return <Select aria-label={name} description="Studio → 판매자·고객지원에 저장된 내용이 나옵니다" data={Object.entries(sellerParts).map(([value, label]) => ({ value, label }))} value={block.seller} disabled={disabled} allowDeselect={false}
    onChange={(value) => value && set({ seller: value as SellerPart }, 'part')} />;
  const { head, rows, label } = block;
  return <div className={e.tableEdit}>
    <TextInput label="표 이름" value={label} disabled={disabled} onChange={(event) => set({ ...block, label: event.currentTarget.value }, 'label')} />
    <div className={s.scroll}><table><thead><tr>{head.map((cell, c) => <th key={c}><input aria-label={`${c + 1}번째 칸 제목`} value={cell} disabled={disabled} onChange={(event) => set({ ...block, head: swap(head, c, event.currentTarget.value) }, `h${c}`)} /></th>)}</tr></thead>
      <tbody>{rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><textarea aria-label={`${r + 1}번째 줄 ${head[c]}`} rows={2} value={cell} disabled={disabled}
        {...track((value) => set({ ...block, rows: swap(rows, r, swap(row, c, value.replace(/\n/g, ' '))) }, `${r}:${c}`))}
        onChange={(event) => set({ ...block, rows: swap(rows, r, swap(row, c, event.currentTarget.value.replace(/\n/g, ' '))) }, `${r}:${c}`)} /></td>)}
        <td><Button size="compact-xs" variant="subtle" disabled={disabled || rows.length === 1} aria-label={`${r + 1}번째 줄 삭제`} onClick={() => set({ ...block, rows: without(rows, r) }, `dr${r}`)}>삭제</Button></td></tr>)}</tbody></table></div>
    <div className={e.buttons}>
      <Button size="compact-xs" variant="default" disabled={disabled} onClick={() => set({ ...block, rows: [...rows, head.map(() => '')] }, `row${rows.length}`)}>줄 추가</Button>
      <Button size="compact-xs" variant="default" disabled={disabled || head.length >= 8} onClick={() => set({ ...block, head: [...head, '새 칸'], rows: rows.map((row) => [...row, '']) }, `col${head.length}`)}>칸 추가</Button>
      <Button size="compact-xs" variant="default" disabled={disabled || head.length <= 1} onClick={() => set({ ...block, head: head.slice(0, -1), rows: rows.map((row) => row.slice(0, -1)) }, `dc${head.length}`)}>마지막 칸 삭제</Button></div>
  </div>;
}

/** The last look before customers see it: what changed, what is empty, when it applies. */
function Publish({ draft, before, seller, locale, app, busy, close, submit }: { draft: Draft; before: PolicyText | null; seller: SellerValues | null; locale: PolicyDocument['locale']; app: boolean; busy: boolean; close: () => void; submit: (at: string | null) => Promise<void> }) {
  const [when, setWhen] = useState<'now' | 'later'>('now');
  const [time, setTime] = useState('');
  const [agreed, setAgreed] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);
  const { content, meta } = draft;
  const at = when === 'later' ? koreaInstant(time) : null;
  const earliest = earliestEffective(meta.notice, !before, at ? new Date(at) : new Date());
  const open = policyTexts(content).filter((text) => unsettled.test(text)).length;
  const used = new Set(policyTexts(content).flatMap((text) => [...text.matchAll(/\{\{([a-z_.]+)\}\}/g)].map(([, token]) => token as PolicyToken).filter((token) => Object.hasOwn(policyTokens, token))));
  const empty = seller ? [...used].filter((token) => { const { key } = policyTokens[token]; return key && !seller[key]; }) : [];
  const changes = before && contentChanges(before, content);
  const words = textWords(content, app ? (token) => Object.hasOwn(appTokens, token) : undefined), note = noteWords(meta.change_note, locale, false), told = [...words.warnings, ...note.warnings], stopping = words.problems.filter((item) => !item.startsWith('확정하지'));
  const blockers = [meta.change_note.trim() ? null : '‘바뀐 내용’을 적어 주세요.', !meta.effective_on ? '시행일을 골라 주세요.' : meta.effective_on < earliest ? `시행일은 ${earliest} 이후여야 합니다${before && noticeDays[meta.notice] ? ` (${noticeDays[meta.notice]}일 전에 알려야 하는 개정)` : ''}.` : null,
    open ? `‘확인 중’으로 적은 내용이 ${open}곳 남아 있습니다.` : null, when === 'later' && !at ? '예약 시각을 골라 주세요.' : null, ...stopping].filter((item) => item !== null);
  return <section className={s.card} aria-labelledby="publish-title" data-publish>
    <h2 id="publish-title" tabIndex={-1} ref={title} className={s.sectionTitle}>공개하기 전에 확인해 주세요</h2>
    {changes ? <ul className={s.plainList} data-changes>
      {changes.heading && <li>제목·소개·요약이 바뀌었습니다.</li>}
      {changes.added.map((item) => <li key={item.id}>추가: {item.title}</li>)}{changes.changed.map((item) => <li key={item.id}>수정: {item.title}</li>)}{changes.removed.map((item) => <li key={item.id}>삭제: {item.title}</li>)}
      {!changes.heading && !changes.added.length && !changes.changed.length && !changes.removed.length && <li>지금 시행 중인 내용과 같습니다 (순서만 바뀌었을 수 있습니다).</li>}</ul>
      : <p>이 정책의 첫 버전입니다. 공개하면 사이트에서 바로 읽을 수 있습니다.</p>}
    {empty.length > 0 && <p className={s.note}>아직 입력하지 않아 “(준비중)”으로 나오는 정보: {empty.map((token) => policyTokens[token].label).join(', ')}</p>}
    {locale !== 'ko' && !meta.source_id && <p className={s.note}>한국어 버전과 대조했다는 표시가 없습니다. 뜻이 같은지 확인한 뒤 공개해 주세요.</p>}
    {told.length > 0 && <div className={s.note} data-publish-told><p>한 번 더 읽어 보세요.</p><ul className={s.plainList}>{told.map((item) => <li key={item}>{item}</li>)}</ul></div>}
    <fieldset className={e.when}><legend>공개 시점 (한국 시각)</legend>
      <label><input type="radio" name="when" checked={when === 'now'} onChange={() => setWhen('now')} /> 지금 공개</label>
      <label><input type="radio" name="when" checked={when === 'later'} onChange={() => setWhen('later')} /> 예약 공개</label>
      {when === 'later' && <TextInput type="datetime-local" label="예약 시각" value={time} min={`${addDays(seoulToday(), 0)}T00:00`} onChange={(event) => setTime(event.currentTarget.value)} />}</fieldset>
    {blockers.length > 0 && <ul className={e.problems} data-blockers>{blockers.map((item) => <li key={item}>{item}</li>)}</ul>}
    <Checkbox checked={agreed} onChange={(event) => setAgreed(event.currentTarget.checked)} label="내용과 시행일을 확인했습니다. 공개한 버전은 고칠 수 없고, 바꾸려면 새 버전을 만들어야 합니다." />
    <div className={e.buttons}><Button disabled={busy || !agreed || blockers.length > 0} onClick={() => void submit(at)}>{when === 'now' ? '지금 공개' : '공개 예약'}</Button>
      <Button variant="default" disabled={busy} onClick={close}>닫기</Button></div>
  </section>;
}
