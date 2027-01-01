'use client';

import { Button, Textarea, TextInput } from '@mantine/core';
import { unstable_rethrow } from 'next/navigation';
import { useActionState, useRef, useState } from 'react';
import { keepTyping } from '@/components/keep-typing';
import { DownloadNotice, PurchaseNotice } from '@/components/notice-text';
import { PendingButton } from '@/components/pending-button';
import { exactKst } from '@/lib/admin/list';
import { errorMessage } from '@/lib/commerce/errors';
import { NOTICE_TEMPLATE_REVISION, noticeTemplates, suggestNoticeId } from '@/lib/commerce/notice-templates';
import {
  cleanNoticeBody, cleanNoticeTitle, noticeDraftErrors, noticeKindInfo, noticeKinds, NOTICE_BODY_MAX, NOTICE_NOTE_MAX,
  type NoticeActivateState, type NoticeDoc, type NoticeDraftState, type NoticeKind,
} from '@/lib/commerce/notices';
import s from '@/app/site.module.css';

export type NoticesResult = { ok: true; docs: NoticeDoc[]; published: number | null; paid: number | null } | { ok: false; code: string };
type DraftAction = (state: NoticeDraftState, form: FormData) => Promise<NoticeDraftState>;
type ActivateAction = (state: NoticeActivateState, form: FormData) => Promise<NoticeActivateState>;
export type NoticeActions = { save: DraftAction; remove: DraftAction; activate: ActivateAction };
// seed: starting text of a new draft — a stored version's text, or the ready-made template (with a suggested id).
type Seed = { id?: string; title: string; body: string; template?: boolean };
// editor: which opening of the editor this is. It stays when a new draft gets saved, so the same fields go on and nothing typed meanwhile is lost.
// sent: the id of a new draft whose saving got no answer; if it turns up as a draft, it is this one.
type Selection = { kind: NoticeKind; id: string | null; seed?: Seed; editor?: number; sent?: string };

const statusPill = { active: ['ok', '활성'], draft: ['info', '초안'], retired: ['muted', '보관'] } as const;
// CN_CONSENT_* messages already say nothing changed; any other failure (network, server) says so explicitly.
const failure = (code: string) => code.startsWith('CN_CONSENT_') && errorMessage(code)
  ? errorMessage(code)! : `처리하지 못했습니다. ${errorMessage(code) ?? ''} 아무것도 바뀌지 않았습니다. (${code})`;
const short = (sha: string) => sha.slice(0, 12);

/** No answer came (connection cut, server gone): whether it was done is not known, and the editor and its text stay. */
async function answered<S>(ask: () => Promise<S>): Promise<S | { status: 'error'; code: string }> {
  try { return await ask(); } catch (error) { unstable_rethrow(error); return { status: 'error', code: 'CN_CONSENT_UNANSWERED' }; }
}

/**
 * Studio → 설정 → 구매·다운로드 안내 (migration 10). Versions of each notice: drafts (editable, never shown to
 * customers), the active version (what customers see and accept) and retired versions (kept with their records).
 * Saving a draft and activating it are separate actions; activation needs an approval note and a review check.
 */
export function NoticesView({ result, actions }: { result: NoticesResult; actions?: NoticeActions }) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const opened = useRef(0);
  if (!result.ok) {
    return <div className={s.studioBody}><p className={s.note} role="alert">
      안내 버전을 불러오지 못했습니다 ({result.code}). 마이그레이션 10이 적용되었는지 확인해 주세요. 이미 활성화된 안내와 주문은 그대로 동작합니다.
    </p></div>;
  }
  const select = (next: Selection | null) => { setFlash(null); setSelected(next && { ...next, editor: next.editor ?? (opened.current += 1) }); };
  return <div className={s.studioBody}>
    {flash && <p className={s.note} role="status">{flash}</p>}
    <p className={s.meta}>
      고객은 각 안내의 <strong>활성 버전</strong>만 봅니다. 초안은 고객에게 보이지 않고 동의 대상이 되지 않습니다. 초안 저장과 활성화는 별개이며,
      활성화한 버전과 보관된 버전의 문구는 고칠 수 없습니다. 주문과 다운로드마다 동의한 버전이 기록되고, 새 버전을 활성화해도 이전 기록은 바뀌지 않습니다.
      판매자 정보와 문의 창구는 안내 문구와 별도로 <em>판매자·고객지원</em>에 저장한 값이 화면에 표시됩니다.
    </p>
    {noticeKinds.map((kind) => <KindSection key={kind} kind={kind} docs={result.docs.filter((doc) => doc.kind === kind)} taken={result.docs.map((doc) => doc.id)}
      impact={kind === 'purchase' ? result.published : result.paid} selected={selected?.kind === kind ? selected : null}
      onSelect={select} onFlash={setFlash} actions={actions} />)}
  </div>;
}

function KindSection({ kind, docs, taken, impact, selected, onSelect, onFlash, actions }: {
  kind: NoticeKind; docs: NoticeDoc[]; taken: string[]; impact: number | null; selected: Selection | null;
  onSelect: (next: Selection | null) => void; onFlash: (message: string) => void; actions?: NoticeActions;
}) {
  const info = noticeKindInfo[kind];
  const active = docs.find((doc) => doc.status === 'active') ?? null;
  const open = selected ? docs.find((doc) => doc.id === selected.id || (selected.id === null && doc.id === selected.sent && doc.status === 'draft')) ?? null : null;
  const editing = selected && (!open || open.status === 'draft');
  const headingId = `notice-${kind}`;
  return <section className={s.noticeKind} aria-labelledby={headingId} data-notice-kind={kind}>
    <div className={s.noticeHead}>
      <h2 id={headingId} className={s.sectionTitle}>{info.name}</h2>
      <span className={s.scope}>표시 위치: {info.where}</span>
    </div>
    <p data-active-summary>{active
      ? <>활성 버전 <code>{active.id}</code> · {active.activated_at ? exactKst(active.activated_at) : ''} 활성화 · 동의 기록 {active.accepted}건</>
      : <strong>{kind === 'purchase' ? '활성 버전 없음 · 주문 양식이 열리지 않습니다.' : '활성 버전 없음 · 결제 확인된 주문도 파일을 받을 수 없습니다.'}</strong>}</p>
    {docs.length > 0 ? <ul className={s.noticeList}>
      {docs.map((doc) => <li key={doc.id} data-notice-row={doc.id} aria-current={open?.id === doc.id ? 'true' : undefined}>
        <span className={s.pill} data-tone={statusPill[doc.status][0]}>{statusPill[doc.status][1]}</span>
        <span className={s.noticeRowText}><code>{doc.id}</code> {doc.title}
          <span className={s.cellNote}>
            {doc.status === 'draft' ? `초안 ${exactKst(doc.created_at)}` : doc.status === 'active' ? `활성화 ${exactKst(doc.activated_at ?? doc.created_at)}` : `보관 ${exactKst(doc.retired_at ?? doc.created_at)}`}
            {' · '}동의 {doc.accepted}건 · 지문 {short(doc.body_sha256)}…
          </span>
        </span>
        <Button size="compact-sm" variant="default" onClick={() => onSelect(open?.id === doc.id ? null : { kind, id: doc.id })}>
          {open?.id === doc.id ? '닫기' : doc.status === 'draft' ? '편집·활성화' : '보기'}
        </Button>
      </li>)}
    </ul> : <p className={s.meta}>아직 만든 버전이 없습니다. 기본 안내문을 불러와 검토하고 고친 뒤 초안으로 저장할 수 있습니다.</p>}
    {/* Hidden while a draft editor is open, so starting another draft never discards its unsaved text. */}
    {!editing && <div className={s.noticeStart} data-notice-start>
      {docs.length === 0
        ? <><Button size="sm" disabled={!actions} onClick={() => onSelect({ kind, id: null, seed: templateSeed(kind, taken) })}>기본 안내문 불러오기</Button>
          <Button size="sm" variant="default" disabled={!actions} onClick={() => onSelect({ kind, id: null })}>직접 작성</Button></>
        : <><Button size="compact-sm" variant="light" disabled={!actions} onClick={() => onSelect({ kind, id: null })}>새 초안</Button>
          <Button size="compact-sm" variant="default" disabled={!actions} onClick={() => onSelect({ kind, id: null, seed: templateSeed(kind, taken) })}>기본 안내문으로 새 초안</Button></>}
    </div>}
    {editing && <DraftEditor key={selected.editor} kind={kind} doc={open} seed={selected.seed} taken={taken} active={active}
      impact={impact} actions={actions} onClose={() => onSelect(null)} onUnanswered={(id) => { if (!taken.includes(id)) onSelect({ ...selected, sent: id }); }}
      onSaved={(id, message) => { onSelect(id ? { kind, id, editor: selected.editor } : null); onFlash(message); }} />}
    {open && open.status !== 'draft' && <VersionView doc={open} canCopy={!!actions}
      onCopy={() => onSelect({ kind, id: null, seed: { title: open.title, body: open.body } })} />}
  </section>;
}

const templateSeed = (kind: NoticeKind, taken: string[]): Seed => ({ ...noticeTemplates[kind], id: suggestNoticeId(kind, taken), template: true });
const loadedMessage = `기본 안내문(${NOTICE_TEMPLATE_REVISION} 판)을 불러왔습니다. 아직 저장되지 않았고 고객에게 보이지 않습니다. 검토하고 필요하면 고친 뒤 초안으로 저장해 주세요.`;

function Preview({ kind, id, title, body, scope, activatedAt = null }: { kind: NoticeKind; id: string; title: string; body: string; scope: string; activatedAt?: string | null }) {
  const notice = { id: id || '미정', title: title || '(제목 없음)', body: body || '(본문 없음)', activatedAt };
  return <section className={s.sellerPreview} aria-label={`${noticeKindInfo[kind].name} 고객 화면 미리보기`}>
    <h3 className={s.drawerSub}>고객 화면 미리보기 <span className={s.scope} data-notice-scope>{scope}</span></h3>
    <div className={s.previewFrame} data-notice-preview>
      {kind === 'purchase' ? <PurchaseNotice notice={notice} /> : <DownloadNotice notice={notice} />}
      <label className={s.agree}><input type="checkbox" disabled /> {noticeKindInfo[kind].agree}</label>
    </div>
  </section>;
}

function VersionView({ doc, canCopy, onCopy }: { doc: NoticeDoc; canCopy: boolean; onCopy: () => void }) {
  return <div className={s.noticeLayout} data-notice-view={doc.id}>
    <div className={s.stack}>
      <dl className={s.noticeFacts}>
        <dt>상태</dt><dd>{doc.status === 'active' ? '활성 (고객에게 표시 중)' : '보관 (더 이상 표시·동의되지 않음)'}</dd>
        <dt>활성화</dt><dd>{doc.activated_at ? exactKst(doc.activated_at) : '—'}</dd>
        {doc.retired_at && <><dt>보관</dt><dd>{exactKst(doc.retired_at)}</dd></>}
        <dt>승인 기록</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{doc.approval_note ?? '—'}</dd>
        <dt>동의 기록</dt><dd>{doc.accepted}건</dd>
        <dt>문구 지문</dt><dd><code className={s.noticeSha}>{doc.body_sha256}</code></dd>
      </dl>
      <p className={s.meta}>이 버전의 문구는 고칠 수 없습니다. 바꾸려면 이 문구로 새 초안을 만들어 고친 뒤 새 버전으로 활성화해 주세요.</p>
      <div><Button size="compact-sm" variant="default" disabled={!canCopy} onClick={onCopy}>이 문구로 새 초안 만들기</Button></div>
    </div>
    <Preview kind={doc.kind} id={doc.id} title={doc.title} body={doc.body} activatedAt={doc.activated_at}
      scope={doc.status === 'active' ? '현재 고객에게 표시 중' : '보관됨 · 더 이상 표시되지 않음'} />
  </div>;
}

function DraftEditor({ kind, doc, seed, taken, active, impact, actions, onClose, onSaved, onUnanswered }: {
  kind: NoticeKind; doc: NoticeDoc | null; seed?: Seed; taken: string[]; active: NoticeDoc | null; impact: number | null;
  actions?: NoticeActions; onClose: () => void; onSaved: (id: string | null, message: string) => void; onUnanswered: (id: string) => void;
}) {
  // Outcomes are reported from the action itself: a successful save or delete re-renders the page with new
  // versions, which can unmount this editor before an effect would run.
  const [saveState, saveAction] = useActionState<NoticeDraftState, FormData>(async (previous, form) => {
    const next = actions ? await answered(() => actions.save(previous, form)) : previous;
    if (next.status === 'error' && next.code === 'CN_CONSENT_UNANSWERED' && !doc) onUnanswered(String(form.get('id')).trim());
    // The saving before this one got no answer, and now the database has something else than expected: most likely that one.
    if (next.status === 'error' && (next.code === 'CN_CONSENT_ID_TAKEN' || next.code === 'CN_CONSENT_STALE') && previous.status === 'error' && previous.code === 'CN_CONSENT_UNANSWERED') return { status: 'error', code: 'CN_CONSENT_WAS_SAVED' };
    if (next.status === 'saved') { setLoaded(false); setTouched(false); }
    if (next.status === 'saved') onSaved(next.id, !doc ? `초안 ${next.id}을(를) 저장했습니다. 고객에게는 보이지 않습니다. 활성화는 아래에서 따로 합니다.`
      : next.changed ? `초안 ${next.id}을(를) 저장했습니다. 고객에게는 보이지 않습니다.` : '저장된 초안과 같아 바뀐 내용이 없습니다.');
    return next;
  }, { status: 'idle' });
  const [deleteState, deleteAction] = useActionState<NoticeDraftState, FormData>(async (previous, form) => {
    const next = actions ? await answered(() => actions.remove(previous, form)) : previous;
    if (next.status === 'saved') onSaved(null, `초안 ${next.id}을(를) 삭제했습니다.`);
    return next;
  }, { status: 'idle' });
  const [id, setId] = useState(doc?.id ?? seed?.id ?? '');
  const [title, setTitle] = useState(doc?.title ?? seed?.title ?? '');
  const [body, setBody] = useState(doc?.body ?? seed?.body ?? '');
  const [touched, setTouched] = useState(false);
  // Loading the template replaces only the editor's fields (nothing is saved or activated). Text typed since the
  // editor opened is never replaced without an explicit confirmation.
  const [loaded, setLoaded] = useState(!doc && !!seed?.template);
  const [confirmLoad, setConfirmLoad] = useState(false);
  const template = noticeTemplates[kind];
  const start = { title: doc?.title ?? seed?.title ?? '', body: doc?.body ?? seed?.body ?? '' };
  const edited = (title !== start.title || body !== start.body) && !(title === template.title && body === template.body);
  const applyTemplate = () => {
    setTitle(template.title);
    setBody(template.body);
    if (!doc && !id.trim()) setId(suggestNoticeId(kind, taken));
    setConfirmLoad(false);
    setLoaded(true);
  };


  const disabled = !actions;
  const draft = { id: doc?.id ?? id.trim(), kind, title: cleanNoticeTitle(title), body: cleanNoticeBody(body) };
  const local = noticeDraftErrors(draft);
  // The server applies the same rules (noticeDraftErrors), so after a submit the live local check is shown: an error
  // clears as soon as the field is corrected.
  const shown = (field: 'id' | 'title' | 'body') => (touched || saveState.status === 'invalid' ? local[field] : undefined);
  const invalidNow = Object.keys(local).length > 0;
  const dirty = !doc || draft.title !== doc.title || draft.body !== doc.body;
  const failed = saveState.status === 'error' ? saveState.code : deleteState.status === 'error' ? deleteState.code : null;

  return <div className={s.stack} data-notice-editor={doc?.id ?? 'new'}>
    {failed && <p className={s.note} role="alert">{failure(failed)}</p>}
    {saveState.status === 'invalid' && invalidNow && <p className={s.note} role="alert">형식을 확인할 항목이 있습니다. 아무것도 저장되지 않았습니다.</p>}
    {loaded && !confirmLoad && <p className={s.note} role="status" data-template-loaded>{loadedMessage}</p>}
    {confirmLoad && <div className={s.noticeConfirm} role="alertdialog" aria-labelledby={`replace-${kind}`} data-template-confirm>
      <p id={`replace-${kind}`}><strong>작성 중인 제목과 본문을 기본 안내문으로 바꿀까요?</strong> 저장하지 않은 변경은 사라집니다.{doc ? ' 저장된 초안은 ‘초안 저장’을 누르기 전까지 바뀌지 않습니다.' : ''}</p>
      <div className={s.noticeStart}>
        <Button size="compact-sm" color="red" onClick={applyTemplate}>기본 안내문으로 바꾸기</Button>
        <Button size="compact-sm" variant="default" onClick={() => setConfirmLoad(false)}>취소</Button>
      </div>
    </div>}
    <div className={s.noticeLayout}>
      <form action={saveAction} className={s.stack} noValidate onSubmit={(event) => { setTouched(true); keepTyping(saveAction)(event); }}>
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="expected" value={doc?.body_sha256 ?? ''} />
        <TextInput name="id" label="버전 ID" value={doc?.id ?? id} onChange={(event) => setId(event.currentTarget.value)} readOnly={!!doc} disabled={disabled}
          description={doc ? '저장된 초안의 ID는 바꿀 수 없습니다. 다른 ID가 필요하면 새 초안을 만들어 주세요.' : `영문 소문자·숫자·하이픈. 한 번 쓴 ID는 다시 쓸 수 없습니다. 예: ${noticeKindInfo[kind].idHint}`}
          error={shown('id')} className={s.noticeId} autoComplete="off" spellCheck={false} />
        <TextInput name="title" label="제목" value={title} onChange={(event) => setTitle(event.currentTarget.value)} disabled={disabled}
          error={shown('title')} maxLength={200} />
        <Textarea name="body" label="본문" value={body} onChange={(event) => setBody(event.currentTarget.value)} disabled={disabled}
          description={`줄바꿈은 그대로 표시됩니다. 링크나 서식은 쓰지 않습니다. ${body.length.toLocaleString('ko-KR')} / ${NOTICE_BODY_MAX.toLocaleString('ko-KR')}자`}
          error={shown('body')} autosize minRows={10} maxRows={28} />
        <div className={s.sellerActions}>
          <PendingButton pendingLabel="저장 중…" disabled={disabled}>초안 저장</PendingButton>
          <Button variant="default" disabled={disabled} onClick={() => (edited ? setConfirmLoad(true) : applyTemplate())}>기본 안내문 불러오기</Button>
          <Button variant="subtle" onClick={onClose}>닫기</Button>
          <span className={s.meta} role="status" aria-live="polite">
            {dirty ? '저장하지 않은 변경이 있습니다 · 초안은 고객에게 보이지 않습니다' : '저장된 초안과 같습니다 · 고객에게 보이지 않는 초안입니다'}
          </span>
        </div>
      </form>
      <Preview kind={kind} id={draft.id} title={draft.title} body={draft.body}
        scope={dirty ? '초안 미리보기 · 저장 전 · 고객에게 보이지 않음' : '저장된 초안 · 아직 활성화되지 않아 고객에게 보이지 않음'} />
    </div>
    {doc && <form action={deleteAction} className={s.sellerActions}>
      <input type="hidden" name="id" value={doc.id} /><input type="hidden" name="expected" value={doc.body_sha256} />
      <PendingButton variant="subtle" color="red" size="compact-sm" pendingLabel="삭제 중…" disabled={disabled}>초안 삭제</PendingButton>
      <span className={s.cellNote}>초안은 동의 기록이 없어 삭제할 수 있습니다. 같은 ID는 다시 쓸 수 있습니다.</span>
    </form>}
    {doc && <ActivatePanel doc={doc} active={active} impact={impact} dirty={dirty} action={actions?.activate}
      onDone={(message) => onSaved(doc.id, message)} />}
  </div>;
}

function ActivatePanel({ doc, active, impact, dirty, action, onDone }: {
  doc: NoticeDoc; active: NoticeDoc | null; impact: number | null; dirty: boolean; action?: ActivateAction; onDone: (message: string) => void;
}) {
  // Once active, the version is shown read-only (this panel unmounts), so the confirmation goes to the page.
  const [state, formAction] = useActionState<NoticeActivateState, FormData>(async (previous, form) => {
    const next = action ? await answered(() => action(previous, form)) : previous;
    if (next.status === 'activated') onDone(`버전 ${next.id}을(를) 활성화했습니다${next.retired ? ` (이전 버전 ${next.retired}은(는) 보관됨)` : ''}. 지금부터 고객에게 표시됩니다.`);
    return next;
  }, { status: 'idle' });
  const [note, setNote] = useState('');
  const kind = doc.kind;
  const effect = kind === 'purchase'
    ? impact === null ? '공개된 상품 수를 불러오지 못했습니다.'
      : impact === 0 ? '지금 공개된 상품이 없어 주문 양식은 열리지 않습니다 (상품 공개는 따로 해야 합니다).'
        : `공개된 상품 ${impact}개의 주문 양식이 이 안내로 열립니다 (활성 입금 계좌가 있을 때).`
    : impact === null ? '결제 확인된 주문 수를 불러오지 못했습니다.'
      : `결제 확인된 주문 ${impact}건에서 파일 받기가 이 안내로 열립니다.`;
  return <section className={s.noticeActivate} aria-labelledby={`activate-${doc.id}`} data-activate={doc.id}>
    <h3 id={`activate-${doc.id}`} className={s.drawerSub}>이 초안 활성화 <span className={s.scope}>초안 저장과 별개 · 되돌릴 수 없음</span></h3>
    {state.status === 'invalid' && <p className={s.note} role="alert">{state.error}</p>}
    {state.status === 'error' && <p className={s.note} role="alert">{failure(state.code)}</p>}
    <dl className={s.noticeFacts}>
      <dt>활성화할 버전</dt><dd><code>{doc.id}</code></dd>
      <dt>문구 지문</dt><dd><code className={s.noticeSha}>{doc.body_sha256}</code></dd>
      <dt>현재 활성 버전</dt><dd>{active ? <><code>{active.id}</code> → 보관됨 (동의 기록 {active.accepted}건은 그대로)</> : '없음'}</dd>
      <dt>적용 범위</dt><dd>{effect} 상품 공개, 가격, 입금 계좌, 판매자 정보는 바뀌지 않습니다.</dd>
    </dl>
    {dirty ? <p className={s.meta} data-activate-blocked>저장하지 않은 변경이 있어 활성화할 수 없습니다. 먼저 초안을 저장해 주세요. 활성화는 저장된 문구(위 지문)에만 적용됩니다.</p>
      : <form action={formAction} className={s.stack} onSubmit={keepTyping(formAction)}>
        <input type="hidden" name="id" value={doc.id} />
        <input type="hidden" name="sha" value={doc.body_sha256} />
        <input type="hidden" name="active" value={active?.id ?? ''} />
        <Textarea name="note" label="승인 기록 (필수 · 내부용, 고객에게 보이지 않음)" value={note} onChange={(event) => setNote(event.currentTarget.value)}
          description={`누가, 언제, 어떤 검토를 근거로 승인했는지 적어 주세요. 활성화 후에는 고칠 수 없습니다. ${note.length} / ${NOTICE_NOTE_MAX}자`}
          autosize minRows={2} maxLength={NOTICE_NOTE_MAX} disabled={!action} />
        <label className={s.agree}><input type="checkbox" name="reviewed" disabled={!action} /> 미리보기의 문구(지문 {short(doc.body_sha256)}…)를 검토하고 승인했으며, 지금 고객에게 적용합니다.</label>
        <div><PendingButton color="red" pendingLabel="활성화 중…" disabled={!action}>이 버전 활성화</PendingButton></div>
      </form>}
  </section>;
}
