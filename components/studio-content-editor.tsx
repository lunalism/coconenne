'use client';

import { Button, Checkbox, NativeSelect, NumberInput, TextInput, Textarea } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hideProduct, moveContent, publishContent, refreshAll, restoreContent, saveContent, showContent, startPreview } from '@/app/[locale]/studio/content-actions';
import { ContentCheck } from '@/components/content-check';
import { CoverFromPdf, PagesField } from '@/components/studio-pages';
import { MediaPicker } from '@/components/studio-media';
import { PictureShare } from '@/components/studio-share';
import { exactKst } from '@/lib/admin/list';
import { checkPath, filled, itemStatus, restText, type Moved, type StudioItem, type StudioMedia, type VersionRow } from '@/lib/admin/content';
import { koreaInstant } from '@/lib/admin/policies';
import { compare, isGoodsKind, list, needsReview, pair, problems, reviewed, sparse, str, type Content, type ContentKind, type Field, type Part, type Value } from '@/lib/content/content';
import { fieldsOf } from '@/lib/content/fields';
import type { Shared } from '@/lib/goods/share-state';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

const languages = ['ko', 'en', 'ja'] as const;
const partName = { shared: '공통', checked: '내부 기록', ko: '한국어', en: '영어', ja: '일본어' } as const;
const canHide = (kind: ContentKind) => kind === 'project' || kind === 'product' || isGoodsKind(kind);
/** The number field gives back the text itself when it ends in a zero after the point (4.80, 10.00). */
const numberOf = (next: string | number) => { const text = String(next).trim(), number = Number(text); return text && Number.isFinite(number) ? number : null; };
export const shownValue = (field: Field, value: Value | undefined): string => {
  const name = (item: string) => field.options?.find((option) => option.value === item)?.label ?? item;
  if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return '(비어 있음)';
  if (typeof value === 'boolean') return value ? '켬' : '끔';
  if (field.kind === 'money') return `$${(Number(value) / 100).toFixed(2)}`;
  return Array.isArray(value) ? value.map((item) => (field.kind === 'pairs' ? pair(item).join(': ') : name(String(item)))).join(' / ') : name(String(value));
};

/**
 * One entry: its fields in Korean, English and Japanese, saved as a draft two seconds after the last change. Visitors see nothing of it
 * until “공개”, which shows every difference first.
 */
type EditorProps = { kind: ContentKind; itemKey: string; item: StudioItem | null; base: Content; history: VersionRow[]; media: StudioMedia[]; previewPath: string; publicPath: string; choices?: Choices; unseen?: string; /** Public editions of a product. */ linked?: Linked[] };
export type Linked = { key: string; name: string; revision: number };
export type Choices = Readonly<Record<string, readonly { value: string; label: string }[]>>;
export function ContentEditor(props: EditorProps) {
  const { item, kind, publicPath } = props, [mark, setMark] = useState<string | null>(null), [pictures, setPictures] = useState<{ first: Shared; at: number } | null>(null), [left, setLeft] = useState('');
  // Publishing draws this page again from the database, so the editor starts anew; the check of the visitors' page stays.
  return <>{mark && <ContentCheck mark={mark} path={publicPath || checkPath[kind]} refresh={() => refreshAll(kind)} />}
    {pictures && <PictureShare key={pictures.at} first={pictures.first} />}
    {left && <p className={s.note} role="alert" data-left>{left}</p>}
    <Editor key={[item?.revision, item?.current?.id, item?.open?.id, item?.open?.state, item?.open?.revision].join('.')} {...props} onLeft={setLeft} onMark={setMark} onPictures={(first) => setPictures({ first, at: Date.now() })} /></>;
}
function Editor({ kind, itemKey, item, base, history, media, previewPath, onMark, onPictures, onLeft, choices, unseen, linked = [] }: EditorProps & { onLeft: (text: string) => void; onMark: (mark: string | null) => void; onPictures: (first: Shared) => void }) {
  const router = useRouter(), fields = fieldsOf(kind);
  const [full, setFull] = useState(() => filled(fields, base, item?.open_content ?? item?.content)), [past, setPast] = useState<Content[]>([]);
  const [draft, setDraft] = useState(item?.open ? { id: item.open.id, revision: item.open.revision } : null), [note, setNote] = useState(item?.open?.note ?? '');
  const [state, setState] = useState<'saved' | 'waiting' | 'saving' | 'failed' | 'stale'>('saved'), [said, setSaid] = useState(''), [language, setLanguage] = useState<(typeof languages)[number]>('ko');
  const [panel, setPanel] = useState<'' | 'publish' | 'discard' | 'history' | 'hide'>(''), [when, setWhen] = useState(''), [files, setFiles] = useState(media), [busy, setBusy] = useState(false);
  // Until the page has started, typing would show in the field without being noticed, and never be stored.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const latest = useRef({ full, note, draft }), queue = useRef<Promise<boolean>>(Promise.resolve(true)), dirty = useRef(false);
  latest.current.full = full; latest.current.note = note;
  const planned = item?.open?.state === 'scheduled', locked = planned || state === 'stale';
  const wrong = useMemo(() => problems(fields, full), [fields, full]), current = useMemo(() => filled(fields, base, item?.content), [fields, base, item]);
  const changes = useMemo(() => compare(fields, current, full), [fields, current, full]), own = sparse(fields, base, full), unread = (['en', 'ja'] as const).filter((name) => needsReview(fields, base, own, name));

  const save = useCallback((): Promise<boolean> => (queue.current = queue.current.then(async () => {
    if (!dirty.current) return true;
    if (problems(fields, latest.current.full).length) { setState('failed'); setSaid('표시된 항목을 고치면 저장됩니다.'); return false; }
    dirty.current = false;
    setState('saving');
    const done = await saveContent(kind, itemKey, latest.current.draft, latest.current.full, latest.current.note).catch(() => null);
    if (done?.ok) { latest.current.draft = { id: done.id, revision: done.revision }; setDraft(latest.current.draft); setSaid(`초안 저장 ${exactKst(done.updated_at)}`); setState(dirty.current ? 'waiting' : 'saved'); return true; }
    dirty.current = true;
    setState(done && ['CN_CONTENT_STALE', 'CN_CONTENT_OPEN', 'CN_CONTENT_STATE'].includes(done.code) ? 'stale' : 'failed');
    setSaid(done?.message ?? '저장하지 못했습니다. 인터넷 연결을 확인해 주세요. 쓴 내용은 이 화면에 남아 있습니다.');
    return false;
  })), [fields, kind, itemKey]);
  useEffect(() => { if (state !== 'waiting') return; const timer = setTimeout(() => void save(), 2000); return () => clearTimeout(timer); }, [state, full, note, save]);
  useEffect(() => { const ask = (event: BeforeUnloadEvent) => { if (dirty.current) event.preventDefault(); }; addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask); }, []);

  const change = (next: Content, remember = true) => { if (remember) setPast((all) => [...all.slice(-49), full]); setFull(next); dirty.current = true; setState('waiting'); onMark(null); };
  const set = (part: Part, key: string, value: Value) => change({ ...full, [part]: { ...full[part], [key]: value } });
  const undo = () => { const before = past.at(-1); if (before) { setPast(past.slice(0, -1)); change(before, false); } };
  /** After the database moved: the page is read again and this editor starts from it (its key holds the revision). */
  const settled = (done: Moved) => { setBusy(false); if (!done.ok) { setSaid(done.message); setState('failed'); return; } setPanel(''); onLeft(done.left ?? ''); if (done.mark) onMark(done.mark); if (done.pictures) onPictures(done.pictures); router.refresh(); };
  /** No answer: it may have happened all the same, so the page is read again instead of calling it a failure. */
  const lost = (): Moved => { router.refresh(); return { ok: false, code: 'CN_UNCERTAIN', message: '서버의 답을 받지 못했습니다. 이미 처리되었을 수 있어 현재 상태를 다시 읽습니다. 위의 공개 상태를 확인해 주세요.' }; };
  const publish = async (at: string | null) => {
    setBusy(true);
    if (!(await save()) || !latest.current.draft) { setBusy(false); return; }
    settled(await publishContent(kind, latest.current.draft.id, latest.current.draft.revision, at).catch(lost));
  };
  const move = async (to: 'draft' | 'discarded') => { if (!draft) return; setBusy(true); dirty.current = false; await queue.current; settled(await moveContent(kind, latest.current.draft!.id, latest.current.draft!.revision, to).catch(lost)); };
  const show = async (shown: 'shown' | 'hidden' | 'archived') => { setBusy(true); settled(await showContent(kind, itemKey, item?.revision ?? 0, shown).catch(lost)); };
  const hideAll = async () => { setBusy(true); settled(await hideProduct(itemKey, item?.revision ?? 0, linked.map(({ key, revision }) => ({ key, revision }))).catch(lost)); };
  const status = itemStatus(item), groups = [...new Set(fields.map((field) => field.group))], at = when ? koreaInstant(when) : null;

  return <div className={e.editor} data-content-editor={kind}>
    <div className={e.bar}><p role="status" data-save-state={state}><b>{status.label}</b> · {state === 'saving' ? '저장하고 있습니다…' : state === 'waiting' ? '저장 전 (곧 자동으로 저장됩니다)' : said || (draft ? '초안이 저장되어 있습니다.' : restText(item, unseen))}</p>
      <div className={e.buttons}>
        <Button size="xs" variant="default" disabled={!past.length || locked} onClick={undo}>되돌리기</Button>
        <Button size="xs" variant="default" disabled={locked || state === 'saved'} onClick={() => void save()}>초안 저장</Button>
        <Button size="xs" variant="default" onClick={async () => { if (locked || await save()) await startPreview(previewPath); }}>미리보기</Button>
        {planned ? <Button size="xs" loading={busy} onClick={() => void move('draft')}>예약 취소</Button> : <Button size="xs" disabled={locked || !changes.length} onClick={() => setPanel(panel === 'publish' ? '' : 'publish')}>공개하기…</Button>}
      </div></div>
    {planned && <p className={s.note}>{exactKst(item!.open!.publish_at!)}(한국 시각)에 공개됩니다. 고치려면 먼저 예약을 취소하세요.</p>}
    {state === 'stale' && <p className={s.note} role="alert">{said} <button type="button" onClick={() => router.refresh()}>새로 고치기</button></p>}
    {panel === 'publish' && <section className={s.card} aria-label="공개 확인" data-publish-panel><h2>방문자에게 공개합니다</h2><p>아래 {changes.length}가지가 바뀝니다. 저장만 한 초안은 방문자에게 보이지 않으며, 이 버튼을 눌러야 공개됩니다.</p>
      <Changes changes={changes} />
      {unread.map((name) => <p key={name} className={s.note}>한국어가 바뀌었지만 {partName[name]}는 아직 확인하지 않았습니다. {partName[name]} 화면에는 지금 {partName[name]} 문구가 그대로 나갑니다.</p>)}
      <TextInput label="바꾼 까닭 (기록용)" value={note} maxLength={300} onChange={(event) => { setNote(event.currentTarget.value); dirty.current = true; setState('waiting'); }} />
      <div className={e.buttons}><Button loading={busy} disabled={wrong.length > 0} onClick={() => void publish(null)}>지금 공개</Button><Button variant="default" onClick={() => setPanel('')}>취소</Button></div>
      <div className={e.when}><TextInput type="datetime-local" label="공개 예약 (한국 시각)" value={when} onChange={(event) => setWhen(event.currentTarget.value)} /><Button variant="default" loading={busy} disabled={!at || wrong.length > 0} onClick={() => void publish(at)}>예약하기</Button></div></section>}
    {wrong.length > 0 && <ul className={e.wrong} role="alert">{wrong.map((item) => <li key={item.part + item.key}>{partName[item.part]} · {item.label}: {item.text}</li>)}</ul>}
    <div className={e.tabs} role="group" aria-label="고칠 언어">{languages.map((name) => <button type="button" key={name} aria-pressed={language === name} onClick={() => setLanguage(name)}>{partName[name]}{name !== 'ko' && unread.includes(name) ? ' · 번역 검토 필요' : ''}</button>)}</div>
    {language !== 'ko' && unread.includes(language) && <p className={s.note}>한국어 문구가 바뀐 뒤 {partName[language]}를 확인하지 않았습니다. {partName[language]}를 고치거나 그대로 두어도 되는지 본 뒤 눌러 주세요. <Button size="xs" variant="default" disabled={locked} onClick={() => change(reviewed(fields, base, full, language))}>{partName[language]} 확인 마침</Button></p>}
    <fieldset disabled={locked || !ready} className={e.fields}>{groups.map((group) => { const inside = fields.filter((field) => field.group === group && field.kind !== 'aside'); if (!inside.length) return null; return <section key={group} className={s.card}><h2>{group}</h2>{inside.map((field) => { const part: Part = field.inner ? 'checked' : field.shared ? 'shared' : language;
      if (field.kind === 'pages') return <PagesField key={field.key} name={itemKey} full={full} language={language} files={files} onFiles={(file) => setFiles((all) => [file, ...all])} onChange={(next) => change(next)} />;
      return <FieldInput key={part + field.key} field={field} choices={choices?.[field.key]} part={part} value={full[part]?.[field.key]} built={base[part]?.[field.key]} korean={part === 'en' || part === 'ja' ? full.ko[field.key] : undefined} files={files} onFiles={(file) => setFiles((all) => [file, ...all])} onChange={(value) => set(part, field.key, value)} />; })}{kind === 'item' && group === '그림' && <CoverFromPdf name={itemKey} onDone={(file) => { setFiles((all) => [file, ...all]); set('shared', 'cover_media', file.id); }} />}</section>; })}</fieldset>
    <section className={s.card}><h2>관리</h2><div className={e.buttons}>
      {canHide(kind) && (item?.shown ?? 'shown') === 'shown' && <Button variant="default" loading={busy} aria-expanded={linked.length ? panel === 'hide' : undefined} onClick={() => (linked.length ? setPanel(panel === 'hide' ? '' : 'hide') : void show('hidden'))}>비공개로 바꾸기{linked.length ? '…' : ''}</Button>}
      {canHide(kind) && item && item.shown !== 'shown' && <Button loading={busy} onClick={() => void show('shown')}>다시 보이기</Button>}
      {kind === 'project' && item?.shown !== 'archived' && <Button variant="default" loading={busy} onClick={() => void show('archived')}>보관</Button>}
      {draft && !planned && <Button variant="default" onClick={() => setPanel(panel === 'discard' ? '' : 'discard')}>초안 버리기…</Button>}
      <Button variant="default" aria-expanded={panel === 'history'} onClick={() => setPanel(panel === 'history' ? '' : 'history')}>이전 버전 ({history.length})</Button></div>
      {panel === 'hide' && <div className={s.note} data-hide-panel><p><b>이 상품에는 공개된 PDF 판본 {linked.length}개가 있습니다:</b> {linked.map((one) => one.name).join(', ')}</p><p>어느 쪽을 골라도 상품 화면, 목록, 검색에서 상품과 PDF 정보가 함께 사라집니다. ‘상품만’ 바꾸면 PDF 판본은 공개 상태로 남아, 상품을 다시 보일 때 함께 나타납니다. 모두 바꾸면 상품과 판본을 각각 다시 보여야 합니다.</p><p className={s.meta}>다른 상품이 함께 쓰는 그림, 지난 공개 기록, 판매처의 상품과 구매자의 파일은 그대로입니다.</p>
        <div className={e.buttons}><Button size="xs" loading={busy} onClick={() => void hideAll()}>상품과 PDF 판본 {linked.length}개 모두 비공개</Button><Button size="xs" variant="default" loading={busy} onClick={() => void show('hidden')}>상품만 비공개</Button><Button size="xs" variant="default" disabled={busy} onClick={() => setPanel('')}>취소</Button></div></div>}
      {kind === 'product' && <p className={s.meta}>비공개로 바꾸면 상품 화면과 목록에서 바로 사라집니다. 이 상품의 표지와 내지 그림은 홈페이지에 함께 들어 있는 파일이라, 정확한 그림 주소를 아는 사람은 계속 열 수 있습니다.</p>}
      {panel === 'discard' && <div className={s.note}><p>이 초안을 버리고 공개된 내용으로 돌아갑니다. 버린 초안은 이전 버전 목록에 남습니다.</p><Button size="xs" loading={busy} onClick={() => void move('discarded')}>초안 버리기</Button></div>}
      {panel === 'history' && <History rows={history} kind={kind} itemKey={itemKey} base={base} full={full} open={!!draft} say={setSaid} files={files} />}</section>
  </div>;
}
function Changes({ changes }: { changes: ReturnType<typeof compare> }) {
  return <ul className={e.changes}>{changes.map(({ part, field, before, after }) => <li key={part + field.key}><b>{partName[part]} · {field.label}</b><del>{shownValue(field, before)}</del><ins>{shownValue(field, after)}</ins></li>)}</ul>;
}
function History({ rows, kind, itemKey, base, full, open, say, files }: { files: readonly StudioMedia[]; rows: VersionRow[]; kind: ContentKind; itemKey: string; base: Content; full: Content; open: boolean; say: (text: string) => void }) {
  const router = useRouter(), fields = fieldsOf(kind), name = { draft: '초안', scheduled: '예약', published: '공개', discarded: '버림' };
  const away = (row: VersionRow) => { const text = JSON.stringify(row.content ?? {}); return files.filter((file) => file.archived && text.includes(file.id)); };
  if (!rows.length) return <p>아직 고친 기록이 없습니다. 처음 만든 문구가 그대로 보이고 있습니다.</p>;
  return <>{open && <p className={s.meta}>이전 버전을 되살리려면 지금 초안을 먼저 공개하거나 버려 주세요.</p>}<ol className={e.history}>{rows.map((row) => <li key={row.id}><details><summary>{row.version ? `버전 ${row.version}` : name[row.state]} · {name[row.state]} · {exactKst(row.publish_at ?? row.updated_at)}{row.note ? ` · ${row.note}` : ''}</summary>
    <p className={s.meta}>이 버전 → 지금 화면의 내용</p><Changes changes={compare(fields, filled(fields, base, row.content), full)} />
    {row.state !== 'draft' && away(row).length > 0 && <p className={e.wrong} data-away>보관한 파일을 쓰는 버전입니다: {away(row).map((file) => file.name).join(', ')}. 미디어에서 ‘다시 쓰기’를 누르면 되살릴 수 있습니다.</p>}
    {row.state !== 'draft' && <Button size="xs" variant="default" disabled={open || away(row).length > 0} onClick={async () => { const done = await restoreContent(kind, itemKey, row.id); if (done.ok) router.refresh(); else say(done.message); }}>이 버전을 새 초안으로</Button>}</details></li>)}</ol></>;
}

export function FieldInput({ field, choices, part, value, built, korean, files, onFiles, onChange }: { field: Field; choices?: Choices[string]; part: Part; value: Value | undefined; built?: Value; korean?: Value; files: readonly StudioMedia[]; onFiles: (file: StudioMedia) => void; onChange: (value: Value) => void }) {
  const label = part === 'en' || part === 'ja' ? `${field.label} (${partName[part]})` : field.label, max = field.max;
  const counted = typeof value === 'string' && max ? `${value.length}/${max}자` : '', korea = korean ? `한국어: ${shownValue(field, korean)}` : '';
  const more = [field.hint, korea, counted].filter(Boolean).join(' · ') || undefined, items = list(value);
  const back = built !== undefined && built !== null && JSON.stringify(built) !== JSON.stringify(value ?? null) && <button type="button" className={e.back} onClick={() => onChange(built)}>처음 문구로</button>;
  const lines = (change: (n: number, text: string) => string[], input: (item: string, n: number) => React.ReactNode, blank: string) => <div role="group" aria-label={label} className={e.lines}><p className={e.label}>{label}</p>{more && <p className={s.meta}>{more}</p>}
    {items.map((item, n) => <div key={n} className={e.line}>{input(item, n)}<span className={e.buttons}><button type="button" disabled={n === 0} aria-label={`${n + 1}번째를 위로`} onClick={() => { const next = [...items]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; onChange(next); }}>↑</button><button type="button" disabled={n === items.length - 1} aria-label={`${n + 1}번째를 아래로`} onClick={() => { const next = [...items]; [next[n + 1], next[n]] = [next[n], next[n + 1]]; onChange(next); }}>↓</button><button type="button" aria-label={`${n + 1}번째 지우기`} onClick={() => onChange(items.filter((_, at) => at !== n))}>지우기</button></span></div>)}
    <Button size="xs" variant="default" onClick={() => onChange([...items, blank])}>한 칸 더하기</Button></div>;
  const put = (n: number, text: string) => items.map((item, at) => (at === n ? text : item));
  const body = (() => { switch (field.kind) {
    case 'text': case 'url': return <TextInput label={label} description={more} required={field.required} inputMode={field.kind === 'url' ? 'url' : undefined} value={str(value)} onChange={(event) => onChange(event.currentTarget.value)} />;
    case 'date': return <TextInput type="date" label={label} description={more} value={str(value)} onChange={(event) => onChange(event.currentTarget.value)} />;
    case 'long': return <Textarea label={label} description={more} required={field.required} autosize minRows={3} value={str(value)} onChange={(event) => onChange(event.currentTarget.value)} />;
    case 'money': return <NumberInput label={label} description={more} min={0} max={1000} decimalScale={2} fixedDecimalScale prefix="$" value={typeof value === 'number' ? value / 100 : ''} onChange={(next) => onChange(numberOf(next) === null ? null : Math.round(numberOf(next)! * 100))} />;
    case 'choice': return <NativeSelect label={label} description={more} value={str(value)} data={[{ value: '', label: '고르지 않음' }, ...(choices ?? []), ...(str(value) && !choices?.some((option) => option.value === value) ? [{ value: str(value), label: `${str(value)} (목록에 없음)` }] : [])]} onChange={(event) => onChange(event.currentTarget.value || null)} />;
    case 'number': return <NumberInput label={label} description={more} min={0} max={100000} allowDecimal={false} value={typeof value === 'number' ? value : ''} onChange={(next) => onChange(numberOf(next))} />;
    case 'select': return <NativeSelect label={label} description={more} value={str(value)} data={[{ value: '', label: '고르지 않음' }, ...(field.options ?? [])]} onChange={(event) => onChange(event.currentTarget.value || null)} />;
    case 'switch': return <Checkbox label={label} description={more} checked={value === true} onChange={(event) => onChange(event.currentTarget.checked)} />;
    case 'lines': case 'urls': return lines(put, (item, n) => <Textarea aria-label={`${label} ${n + 1}`} autosize minRows={1} value={item} onChange={(event) => onChange(put(n, event.currentTarget.value))} />, '');
    case 'pairs': return lines(put, (item, n) => { const at = item.indexOf('|'), title = at < 0 ? item : item.slice(0, at), text = at < 0 ? '' : item.slice(at + 1); return <div className={e.pair}><TextInput aria-label={`${label} ${n + 1} 제목`} placeholder="제목" value={title} onChange={(event) => onChange(put(n, `${event.currentTarget.value}|${text}`))} /><Textarea aria-label={`${label} ${n + 1} 설명`} placeholder="설명" autosize value={text} onChange={(event) => onChange(put(n, `${title}|${event.currentTarget.value}`))} /></div>; }, '|');
    case 'order': { const rest = (field.options ?? []).filter((option) => !items.includes(option.value)); return <div role="group" aria-label={label} className={e.lines}><p className={e.label}>{label}</p>{more && <p className={s.meta}>{more}</p>}<ol className={e.order}>{items.map((item, n) => <li key={item}><span>{field.options?.find((option) => option.value === item)?.label ?? item}</span><span className={e.buttons}>
      <button type="button" disabled={n === 0} aria-label={`${item} 위로`} onClick={() => { const next = [...items]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; onChange(next); }}>↑</button><button type="button" disabled={n === items.length - 1} aria-label={`${item} 아래로`} onClick={() => { const next = [...items]; [next[n + 1], next[n]] = [next[n], next[n + 1]]; onChange(next); }}>↓</button><button type="button" onClick={() => onChange(items.filter((other) => other !== item))}>숨기기</button></span></li>)}</ol>
      {rest.map((option) => <Button key={option.value} size="xs" variant="default" onClick={() => onChange([...items, option.value])}>{option.label} 보이기</Button>)}</div>; }
    case 'image': case 'images': case 'video': return <div className={e.lines}><p className={e.label}>{label}</p>{more && <p className={s.meta}>{more}</p>}<MediaPicker label={label} kind={field.kind === 'video' ? 'video' : 'image'} many={field.kind === 'images'} files={files} onFiles={onFiles} value={field.kind === 'images' ? items : str(value) ? [str(value)] : []} onChange={(ids) => onChange(field.kind === 'images' ? ids : ids[0] ?? '')} /></div>;
  } })();
  return <div className={e.field} data-field={`${part}.${field.key}`}>{body}{back}</div>;
}
