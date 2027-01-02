'use client';

import { Button, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { changeMedia, measureStorage, type Measured } from '@/app/[locale]/studio/media-actions';
import { SendError, sendMade, sized, type Made } from '@/components/studio-picture';
import { useListState } from '@/components/studio-return';
import { kindNames, type StudioMedia } from '@/lib/admin/content';
import { exactKst, shortKst } from '@/lib/admin/list';
import { alike, mediaQuery, noMediaFilter, pickMedia, readMediaFilter, sizesGuess, sorts, stateNames, stateOfFile, sumOf, useNames, type FileState, type MediaFilter, type Sum } from '@/lib/admin/media';
import { studioGoodsPath, studioPath } from '@/lib/admin/paths';
import type { ContentKind } from '@/lib/content/content';
import { maxVideoBytes, mediaPath } from '@/lib/content/media-path';
import { sizeText } from '@/lib/admin/size';
import e from '@/app/content-editor.module.css';
import r from '@/app/studio-register.module.css';
import s from '@/app/site.module.css';

export { sizeText };
const ratio = (w: number, h: number) => { const r = w / h; const near = ([[1, '1:1'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [1200 / 630, '1.91:1'], [3 / 4, '3:4'], [9 / 16, '9:16'], [9 / 19.5, '9:19.5']] as const).find(([x]) => Math.abs(x - r) / x < 0.02); return near ? near[1] : `${r.toFixed(2)}:1`; };
const small = (file: StudioMedia) => mediaPath(file.id, Object.hasOwn(file.paths, '480') ? 480 : 'original');

/** Drawn again in the browser: smaller, and without the place and camera data a photograph carries. */
async function drawn(file: File): Promise<Made> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }), scale = Math.min(1, 2400 / Math.max(picture.width, picture.height));
  try { return await sized(picture, Math.round(picture.width * scale), Math.round(picture.height * scale)); } finally { picture.close(); }
}
type Film = Made & { seconds: number };
const film = (file: File) => new Promise<Film>((done, stop) => {
  const video = document.createElement('video'), url = URL.createObjectURL(file);
  video.preload = 'metadata';
  video.onloadedmetadata = () => { URL.revokeObjectURL(url); done({ mime: 'video/mp4', width: video.videoWidth, height: video.videoHeight, seconds: video.duration, parts: [{ size: 'original', blob: file }] }); };
  video.onerror = () => { URL.revokeObjectURL(url); stop(new SendError('이 브라우저가 열지 못하는 영상입니다. H.264 형식의 MP4로 저장한 뒤 다시 골라 주세요.')); };
  video.src = url;
});
const heavyVideo = 5 * 1024 * 1024;
const lasting = (seconds: number) => (Number.isFinite(seconds) ? seconds < 60 ? `${Math.max(1, Math.round(seconds))}초` : `${Math.floor(Math.round(seconds) / 60)}분 ${Math.round(seconds) % 60}초` : '길이 확인 안 됨');
/** The mark of a whole file: two files with the same one are the same. Names do not count. */
const printOf = async (data: ArrayBuffer) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', data))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
/** The same file, if it is there already. Only files of the same length and measure are read, and that is hardly ever one that differs. */
async function sameOf(files: readonly StudioMedia[], made: Made): Promise<{ file: StudioMedia; sure: boolean } | null> {
  const blob = made.parts.find((part) => part.size === 'original')!.blob, near = alike(files, { kind: made.mime === 'video/mp4' ? 'video' : 'image', bytes: blob.size, width: made.width, height: made.height });
  if (!near.length) return null;
  const mine = await printOf(await blob.arrayBuffer()); let unread: StudioMedia | null = null;
  for (const file of near) { try { const answer = await fetch(mediaPath(file.id), { cache: 'no-store' }); if (!answer.ok) throw new Error('read'); if (await printOf(await answer.arrayBuffer()) === mine) return { file, sure: true }; } catch { unread ??= file; } }
  return unread && { file: unread, sure: false };
}

/** `files`: what is there already, to find the same file again. `onSame`: what to do with one that is found; without it the file is only named. */
export function MediaUpload({ kind, files = [], plays, onDone, onSame }: { kind?: 'image' | 'video'; files?: readonly StudioMedia[]; /** Times a month, for the amount that is sent. */ plays?: number; onDone: (media: StudioMedia) => void; onSame?: (media: StudioMedia) => void }) {
  const input = useRef<HTMLInputElement>(null), [file, setFile] = useState<File | null>(null), [about, setAbout] = useState<Film | null | 'unread'>(null), [alt, setAlt] = useState({ ko: '', en: '' }), [busy, setBusy] = useState(''), [wrong, setWrong] = useState(''), [same, setSame] = useState<{ file: StudioMedia; sure: boolean; made: Made } | null>(null), latest = useRef<File | null>(null);
  const clear = () => { setFile(null); setAbout(null); setSame(null); latest.current = null; setAlt({ ko: '', en: '' }); if (input.current) input.current.value = ''; };
  const choose = (next: File | null) => {
    setWrong(''); setSame(null); setAbout(null); latest.current = next;
    if (!next) return setFile(null);
    const video = next.type === 'video/mp4', image = ['image/jpeg', 'image/png', 'image/webp'].includes(next.type);
    if ((!video && !image) || (kind === 'video' && !video) || (kind === 'image' && !image)) { setFile(null); return setWrong(kind === 'video' ? 'MP4 영상만 올릴 수 있습니다.' : 'JPG, PNG, WebP 그림이나 MP4 영상만 올릴 수 있습니다.'); }
    if (video && next.size > maxVideoBytes) { setFile(null); return setWrong(`영상은 20MB까지입니다. 이 파일은 ${sizeText(next.size)}입니다. 큰 영상은 YouTube나 Vimeo에 올리고 주소를 넣어 주세요.`); }
    setFile(next);
    if (video) film(next).then((found) => { if (latest.current === next) setAbout(found); }, () => { if (latest.current === next) setAbout('unread'); });
  };
  const send = async (ready?: Made) => {
    if (!file) return;
    setWrong('');
    try {
      setBusy('파일을 준비하고 있습니다…');
      const made = ready ?? await (file.type === 'video/mp4' ? film(file) : drawn(file));
      if (!ready) { setBusy('같은 파일이 있는지 확인하고 있습니다…'); const found = await sameOf(files, made); if (found) return setSame({ ...found, made }); }
      const media = await sendMade(made, file.name, alt, setBusy);
      clear(); onDone(media);
    } catch (error) {
      setWrong(error instanceof SendError ? error.message : '올리지 못했습니다. 인터넷 연결을 확인한 뒤 ‘올리기’를 다시 눌러 주세요. 미디어 목록에 더해진 것은 없습니다.');
    } finally { setBusy(''); }
  };
  const times = plays ?? 1000;
  return <div className={e.upload} data-media-upload>
    <label className={e.file}>파일 선택<input ref={input} type="file" accept={kind === 'video' ? 'video/mp4' : kind === 'image' ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,video/mp4'} disabled={!!busy} onChange={(event) => choose(event.currentTarget.files?.[0] ?? null)} /></label>
    {file && <><p className={s.meta} data-media-chosen>{file.name} · {sizeText(file.size)}{file.type === 'video/mp4' && (about === 'unread' ? ' · 재생 시간을 읽지 못했습니다' : about ? ` · ${lasting(about.seconds)} · ${about.width} × ${about.height}` : ' · 재생 시간을 읽고 있습니다…')}</p>
      {file.type === 'video/mp4' && <p className={file.size > heavyVideo ? e.wrong : s.meta} role={file.size > heavyVideo ? 'alert' : undefined} data-media-weight>{file.size > heavyVideo ? '권장 용량 5MB를 넘습니다. 올릴 수는 있지만 휴대전화에서 느릴 수 있습니다. ' : ''}한 달에 {times.toLocaleString('ko')}번 끝까지 재생하면 약 {sizeText(file.size * times)}를 보냅니다.</p>}
      {same ? <div className={e.library} role="group" aria-label="이미 있는 파일" data-media-same={same.file.id}><p role="status">{same.sure ? '내용이 똑같은 파일이 이미 있습니다.' : '크기가 똑같은 파일이 있지만, 내용까지 같은지는 확인하지 못했습니다.'} ({same.file.name}{same.file.archived ? ', 보관 중' : ''})</p><Thumb file={same.file} />
        <p className={s.meta}>기존 파일을 쓰면 저장 공간이 더 들지 않습니다. 이름과 대체 텍스트는 그 파일을 쓰는 모든 곳에 함께 적용됩니다. 다르게 적어야 하면 새로 올리세요. 기존 파일은 바뀌거나 지워지지 않습니다.</p>
        <div className={e.buttons}>{onSame && (!same.file.archived || !kind) && <Button size="xs" onClick={() => { const found = same.file; clear(); onSame(found); }}>{kind ? '기존 파일 쓰기' : '기존 파일 보기'}</Button>}{same.file.archived && !!kind && <span className={s.meta}>미디어의 보관 목록에서 ‘다시 쓰기’를 누르면 고를 수 있습니다.</span>}
          <Button size="xs" variant="default" loading={!!busy} onClick={() => void send(same.made)}>그래도 새로 올리기</Button><Button size="xs" variant="subtle" disabled={!!busy} onClick={clear}>취소</Button></div></div>
      : <><TextInput label="한국어 대체 텍스트" description="그림을 볼 수 없는 분께 읽어 주는 설명입니다." value={alt.ko} maxLength={200} onChange={(event) => { const ko = event.currentTarget.value; setAlt((now) => ({ ...now, ko })); }} />
        <TextInput label="영어 대체 텍스트" value={alt.en} maxLength={200} onChange={(event) => { const en = event.currentTarget.value; setAlt((now) => ({ ...now, en })); }} />
        <Button onClick={() => void send()} loading={!!busy}>올리기</Button></>}</>}
    {busy && <p role="status" className={s.meta}>{busy}</p>}{wrong && <p role="alert" className={e.wrong}>{wrong}</p>}
  </div>;
}

/** Chooses uploaded files for a field: one, or several in order. */
export function MediaPicker({ kind, many, value, files, onFiles, onChange, label }: { kind: 'image' | 'video'; many?: boolean; value: readonly string[]; files: readonly StudioMedia[]; onFiles: (file: StudioMedia) => void; onChange: (ids: string[]) => void; label: string }) {
  const [open, setOpen] = useState(false), of = (id: string) => files.find((file) => file.id === id);
  const add = (id: string) => { onChange(many ? [...value.filter((item) => item !== id), id] : [id]); if (!many) setOpen(false); };
  const move = (at: number, by: number) => { const next = [...value], [item] = next.splice(at, 1); next.splice(at + by, 0, item); onChange(next); };
  return <div className={e.picker} role="group" aria-label={label}>
    {value.length > 0 && <ul className={e.chosen}>{value.map((id, at) => { const file = of(id); return <li key={id}>
      {file ? <Thumb file={file} /> : <span>없는 파일</span>}<span className={s.meta}>{file ? `${file.width} × ${file.height} · ${ratio(file.width, file.height)} · ${sizeText(file.bytes)}` : ''}{file && !file.alt.ko ? ' · 대체 텍스트 없음' : ''}</span>
      <span className={e.buttons}>{many && <><button type="button" disabled={at === 0} onClick={() => move(at, -1)} aria-label={`${at + 1}번째 그림을 앞으로`}>↑</button><button type="button" disabled={at === value.length - 1} onClick={() => move(at, 1)} aria-label={`${at + 1}번째 그림을 뒤로`}>↓</button></>}
        <button type="button" onClick={() => onChange(value.filter((item) => item !== id))}>빼기</button></span></li>; })}</ul>}
    <Button size="xs" mih={{ base: 44, sm: 30 }} variant="default" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '닫기' : value.length && !many ? '다른 파일로 바꾸기' : '파일 고르기'}</Button>
    {open && <div className={e.library}>
      <MediaUpload kind={kind} files={files} onSame={(file) => add(file.id)} onDone={(file) => { onFiles(file); add(file.id); }} />
      <ul className={e.grid}>{files.filter((file) => file.kind === kind && !file.archived && !value.includes(file.id)).map((file) => <li key={file.id}><button type="button" onClick={() => add(file.id)}><Thumb file={file} /><span>{file.name}</span></button></li>)}</ul>
    </div>}
  </div>;
}
export const Thumb = ({ file }: { file: StudioMedia }) => (file.kind === 'video' ? <span className={e.thumb}>▶ 영상</span>
  : <img className={e.thumb} src={small(file)} alt={file.alt.ko || file.name} width={file.width} height={file.height} loading="lazy" decoding="async" />);

const editorOf = (kind: ContentKind, key: string) => (kind === 'item' || kind === 'pdf' || kind === 'collection' || kind === 'category' ? studioGoodsPath(kind, key) : kind === 'project' ? `${studioPath('projects')}/${key}` : kind === 'home' ? studioPath('home') : kind === 'site' ? `${studioPath('home')}?tab=site` : `${studioPath('texts')}/${kind}/${key}`);
const tone: Record<FileState, string> = { public: 'live', hidden: 'hidden', scheduled: 'draft', draft: 'draft', unknown: 'check', unused: 'none', archived: 'archived' };
const step = 40, all = (names: Record<string, string>, first: string) => [{ value: '', label: first }, ...Object.entries(names).map(([value, label]) => ({ value, label }))];
/** What was typed here last, on this device only. */
function useKept(name: string, first: string) {
  const [value, setValue] = useState(first);
  useEffect(() => { try { setValue(localStorage.getItem(name) ?? first); } catch { /* the first one stays */ } }, [name, first]);
  return [value, (next: string) => { setValue(next); try { localStorage.setItem(name, next); } catch { /* not kept */ } }] as const;
}

/** Studio → 미디어. */
export function MediaLibrary({ start, first }: { start: StudioMedia[]; first: MediaFilter }) {
  const [files, setFiles] = useState(start), [visits, setVisits] = useKept('cn-media-visits', '1000'), { filter, most, box, apply, more, leave } = useListState({ list: 'media', first, read: readMediaFilter, query: mediaQuery, step });
  const shown = pickMedia(files, filter), sum = sumOf(shown), set = (next: Partial<MediaFilter>) => apply({ ...filter, open: '', ...next }), asked = mediaQuery({ ...filter, open: '', sort: 'new' }) !== '';
  const by = (label: string, list: readonly StudioMedia[], name: string) => { const { n, bytes } = sumOf(list); return <div key={name}><dt>{label}</dt><dd><b data-total={name}>{n}</b>개<small>{sizeText(bytes)}</small></dd></div>; };
  return <div className={r.flow}>
    <section className={r.card}><h2>새 파일 올리기</h2><p className={r.dim}>올린 파일은 어디에도 보이지 않습니다. 프로젝트나 상품에 넣고 공개하면 그때부터 방문자에게 보입니다. 그림은 올리기 전에 자동으로 줄이고 촬영 위치 정보를 지웁니다.</p>
      <MediaUpload files={files} plays={Number(visits)} onSame={(file) => apply({ ...noMediaFilter, q: file.name, state: file.archived ? 'archived' : '', open: file.id })} onDone={(file) => setFiles((before) => [file, ...before])} /></section>
    <section className={r.box} ref={box} data-media-list aria-labelledby="media-list"><div className={r.boxHead}><div><h2 id="media-list">파일</h2><p>‘공개 중’은 지금 방문자가 볼 수 있는 파일입니다. 상품이 비공개이면 그 그림도 ‘비공개’로 표시합니다.</p></div></div>
      <dl className={r.totals}>{[by('그림', files.filter((file) => file.kind === 'image'), 'image'), by('영상', files.filter((file) => file.kind === 'video'), 'video'), by('미사용', files.filter((file) => stateOfFile(file) === 'unused'), 'unused'), by('보관', files.filter((file) => file.archived), 'archived')]}</dl>
      <div className={r.filters}><TextInput label="찾기" type="search" placeholder="파일 이름, 대체 텍스트, 쓰는 곳" value={filter.q} onChange={(event) => set({ q: event.currentTarget.value })} />
        <NativeSelect label="종류" value={filter.kind} data={all({ image: '그림', video: '영상' }, '전체')} onChange={(event) => set({ kind: event.currentTarget.value })} /><NativeSelect label="사용 상태" value={filter.state} data={all(stateNames, '보관 빼고 전체')} onChange={(event) => set({ state: event.currentTarget.value })} />
        <NativeSelect label="정렬" value={filter.sort} data={Object.entries(sorts).map(([value, label]) => ({ value, label }))} onChange={(event) => set({ sort: event.currentTarget.value })} /><TextInput label="한 달 조회·재생 수" inputMode="numeric" value={visits} onChange={(event) => setVisits(event.currentTarget.value.replace(/\D/g, '').slice(0, 7))} /></div>
      <div className={r.edit}><span><b data-media-count>{sum.n}</b>개 · <span data-media-sum>{sizeText(sum.bytes)}</span> <small>원본 크기 합계</small></span>{asked && <Button size="xs" variant="subtle" onClick={() => apply({ ...noMediaFilter, sort: filter.sort })}>모두 지우기</Button>}</div>
      {shown.length ? <ul className={r.list}>{shown.slice(0, most).map((file) => <MediaRow key={file.id} file={file} visits={Number(visits)} open={filter.open === file.id} onOpen={() => apply({ ...filter, open: filter.open === file.id ? '' : file.id }, true)} go={(to) => leave(file.id, to)} onChange={(next) => setFiles((before) => before.map((item) => (item.id === file.id ? next : item)))} />)}</ul> : <p className={r.empty}>{files.length ? '조건에 맞는 파일이 없습니다.' : '올린 파일이 없습니다.'}</p>}
      {shown.length > most && <div className={r.edit}><Button variant="default" onClick={more}>{Math.min(step, shown.length - most)}개 더 보기</Button></div>}</section>
    <Room files={files} show={(file) => apply({ ...noMediaFilter, q: file.name, state: file.archived ? 'archived' : '', open: file.id })} />
  </div>;
}

function MediaRow({ file, visits, open, onOpen, go, onChange }: { file: StudioMedia; visits: number; open: boolean; onOpen: () => void; go: (to: string) => void; onChange: (file: StudioMedia) => void }) {
  const [name, setName] = useState(file.name), [alt, setAlt] = useState({ ko: file.alt.ko ?? '', en: file.alt.en ?? '' }), [said, setSaid] = useState(''), [busy, setBusy] = useState(false), state = stateOfFile(file);
  const save = async (archived: boolean) => {
    // Putting away or taking back changes nothing else: unsaved words are not sent along.
    const words = archived === file.archived ? { name, alt } : { name: file.name, alt: { ko: file.alt.ko ?? '', en: file.alt.en ?? '' } };
    setBusy(true);
    const done = await changeMedia(file.id, words.name, words.alt, archived).catch(() => ({ ok: false as const, message: '서버에 닿지 않아 저장했는지 알 수 없습니다. 새로 고쳐 확인해 주세요.' }));
    setBusy(false); setSaid(!done.ok ? done.message : archived === file.archived ? '저장했습니다.' : archived ? '보관했습니다. 파일을 지우지 않으므로 저장 공간은 줄지 않습니다.' : '다시 쓸 수 있습니다.');
    if (done.ok) onChange({ ...file, ...words, archived });
  };
  return <li data-media={file.id} data-media-state={state} className={r.mediaItem}><div className={r.mediaLine}>
      <button type="button" className={r.mediaOpen} data-media-row={file.id} aria-expanded={open} onClick={onOpen}><Thumb file={file} /><span><b>{file.name}</b><small>{file.kind === 'video' ? '영상' : '그림'} · {file.width} × {file.height} · {shortKst(file.created_at)}</small></span></button>
      <span className={r.mediaSize}>{sizeText(file.bytes)}</span><span className={r.tag} data-tone={tone[state]}>{stateNames[state]}</span>
      <Button size="xs" variant="default" loading={busy} disabled={!file.archived && file.used.length > 0} onClick={() => void save(!file.archived)}>{file.archived ? '다시 쓰기' : '보관'}</Button></div>
    {said && <p role="status" className={r.dim}>{said}</p>}
    {open && <div className={r.mediaPanel} data-media-panel>
      <div>{file.kind === 'video' ? <Film file={file} /> : <a href={mediaPath(file.id)} target="_blank" rel="noopener"><img src={mediaPath(file.id, Object.keys(file.paths).filter((size) => Number(size) <= 960).sort((a, b) => Number(b) - Number(a))[0] as unknown as number ?? 'original')} alt={file.alt.ko || file.name} width={file.width} height={file.height} loading="lazy" /></a>}</div>
      <div className={r.flow}><section><h3>쓰는 곳</h3>{file.used.length ? <ul data-media-uses>{file.used.map((use) => { const to = editorOf(use.kind, use.key); return <li key={`${use.kind}/${use.key}/${use.state}`}><Link href={to} prefetch={false} onClick={() => go(to)}>{kindNames[use.kind]} {use.key}</Link> <span className={r.tag} data-tone={tone[use.state]}>{useNames[use.state]}</span></li>; })}</ul> : <p className={r.dim}>지금 쓰는 곳이 없습니다. 공개했던 이전 버전이 이 파일을 쓰는지는 여기서 알 수 없습니다. 보관한 뒤 그 버전을 되살리려면 먼저 ‘다시 쓰기’를 누르세요.</p>}
          {file.used.length > 0 && <p className={r.dim}>쓰는 곳이 있으면 비공개나 초안이어도 보관할 수 없습니다.</p>}{state !== 'public' && !!file.shared_at && <p role="alert" className={e.wrong}>공개용 사본이 아직 남아 있습니다. ‘검수와 공개’에서 공개 그림 상태를 확인해 주세요.</p>}</section>
        <p className={r.dim}>{exactKst(file.created_at)}에 등록 · {ratio(file.width, file.height)} · {file.kind === 'video' ? '모두 끝까지 재생하면' : '모두가 원본 크기로 보면'} 한 달 약 <span data-media-traffic>{sizeText(file.bytes * visits)}</span></p>
        <div className={r.grid}><TextInput label="파일 이름" value={name} maxLength={120} onChange={(event) => setName(event.currentTarget.value)} /><TextInput label="한국어 대체 텍스트" value={alt.ko} maxLength={200} onChange={(event) => { const ko = event.currentTarget.value; setAlt((now) => ({ ...now, ko })); }} />
          <TextInput label="영어 대체 텍스트" value={alt.en} maxLength={200} onChange={(event) => { const en = event.currentTarget.value; setAlt((now) => ({ ...now, en })); }} /></div>
        {file.used.length > 1 && <p className={r.dim}>이름과 대체 텍스트는 위의 모든 곳에 함께 적용됩니다.</p>}
        <div className={r.row}><Button size="xs" loading={busy} onClick={() => void save(file.archived)}>저장</Button></div></div></div>}</li>;
}
/** Nothing of the video is loaded before the operator asks for it. */
function Film({ file }: { file: StudioMedia }) {
  const [on, setOn] = useState(false), [seconds, setSeconds] = useState<number | null>(null);
  return <div className={r.flow}>{on ? <video controls playsInline preload="metadata" src={mediaPath(file.id)} width={file.width} height={file.height} aria-label={file.alt.ko || file.name} onLoadedMetadata={(event) => setSeconds(event.currentTarget.duration)} /> : <div className={r.row}><Button size="xs" variant="default" onClick={() => setOn(true)}>영상 열기 ({sizeText(file.bytes)})</Button></div>}
    <p className={r.dim}>{seconds === null ? '재생 시간은 영상을 열면 보입니다.' : `재생 시간 ${lasting(seconds)}`} 자동으로 재생되지 않습니다. 프로젝트에 대표 그림이 있으면 재생 전에 그 그림이 보입니다.</p></div>;
}

/** How much room is taken. Before the storage is asked, only the originals are known, and the rest says so. */
function Room({ files, show }: { files: readonly StudioMedia[]; show: (file: StudioMedia) => void }) {
  const [done, setDone] = useState<Measured | null>(null), [busy, setBusy] = useState(false), [limit, setLimit] = useKept('cn-media-limit', ''), room = done?.ok ? done.room : null;
  const images = files.filter((file) => file.kind === 'image'), guess = images.reduce((sum, file) => sum + sizesGuess(file), 0), copies = files.filter((file) => file.shared_at), of = (list: readonly StudioMedia[]) => sumOf(list);
  const ask = async () => { setBusy(true); setDone(await measureStorage().catch(() => ({ ok: false as const, code: '', message: '서버에 닿지 않아 확인하지 못했습니다. 다시 눌러 주세요.' }))); setBusy(false); };
  const line = (name: string, label: string, sum: Sum | null, before: string, note: string, last = '') => <div key={name} data-room={name}><dt>{label}</dt><dd><b>{sum ? sizeText(sum.bytes) : before}</b><small>{sum ? `파일 ${sum.n}개${last}` : note}</small></dd></div>;
  const studio = room && room.originals.bytes + room.sizes.bytes + room.videos.bytes + room.copies.bytes + room.strays.bytes, whole = done?.ok ? done.whole : null, most = Number(limit) * 1024 ** 3, used = whole !== null && most > 0 ? whole / most : null;
  const images0 = of(images), films = of(files.filter((file) => file.kind === 'video')), put = of(files.filter((file) => file.archived)), idle = of(files.filter((file) => stateOfFile(file) === 'unused'));
  return <section className={r.box} data-media-room aria-labelledby="media-room"><div className={r.boxHead}><div><h2 id="media-room">저장 공간</h2><p>파일을 내려받지 않고, 저장소의 파일 목록에 적힌 크기만 읽습니다.</p></div><div className={r.row}>{done?.ok && <small>{shortKst(done.at)}에 확인</small>}<Button size="xs" variant="default" loading={busy} onClick={() => void ask()}>실제 용량 확인</Button></div></div>
    {done && !done.ok && <p className={r.note} role="alert">{done.message}</p>}{done?.ok && (done.partly || !!done.room.unknown) && <p className={r.note} role="alert">일부 파일이나 저장소의 크기를 읽지 못했습니다. 읽지 못한 곳은 ‘미확인’으로 두며, 실제 사용량은 아래 숫자보다 클 수 있습니다.</p>}
    <dl className={r.totals}>{[line('originals', '그림 원본', room?.originals ?? null, sizeText(images0.bytes), `파일 ${images0.n}개`), line('sizes', '그림 변환본', room?.sizes ?? null, guess ? `약 ${sizeText(guess)}` : '0B', '면적으로 계산한 추정'), line('copies', '공개용 사본', room?.copies ?? null, '미확인', `사본이 있는 그림 ${copies.length}개`), line('videos', '영상', room?.videos ?? null, sizeText(films.bytes), `파일 ${films.n}개`),
      line('archived', '보관 파일 (위에 포함)', room?.archived ?? null, sizeText(put.bytes), '원본만 더한 값'), line('unused', '미사용 파일 (위에 포함)', room?.unused ?? null, sizeText(idle.bytes), '원본만 더한 값'), line('strays', '목록에 없는 파일', room?.strays ?? null, '미확인', '올리다 멈춘 파일', room?.strays.n ? ` · 마지막 ${shortKst(room.newest)}` : ''), line('shop', '기본 상품 그림', room?.shop ?? null, '미확인', '')]}</dl>
    <div className={r.edit}><span>미디어가 쓰는 공간 <b data-room-total>{studio === null ? '미확인' : sizeText(studio)}</b></span><span>이 사이트 저장소 전체 <b data-room-whole>{whole === null ? '미확인' : sizeText(whole)}</b></span></div>
    {done?.ok && <details className={r.parts} data-room-parts><summary>저장소 전체의 내역 보기</summary><dl>{done.groups.map((group) => <div key={group.key} data-room-group={group.key}><dt><b>{group.name}</b></dt><dd><b>{group.sum ? sizeText(group.sum.bytes) : '미확인'}</b> <small>{group.sum && `파일 ${group.sum.n.toLocaleString('ko-KR')}개`}</small></dd>
        {group.lines.some((one) => one.name !== group.name) && <dd><ul>{group.lines.map((one) => <li key={one.name}><span>{one.name}</span><span>{one.sum ? `${sizeText(one.sum.bytes)} · ${one.sum.n.toLocaleString('ko-KR')}개` : '미확인'}</span></li>)}</ul></dd>}</div>)}
        <div data-room-group="whole"><dt><b>합계</b></dt><dd><b>{whole === null ? '미확인' : sizeText(whole)}</b></dd></div></dl>
      <p className={r.dim}>보관 파일과 미사용 파일은 Studio 미디어에 이미 들어 있어 다시 더하지 않습니다. 프로젝트와 앱 소개의 그림과 영상도 Studio 미디어입니다. 1MB는 1,024KB로 계산하며, 반올림 때문에 항목의 합이 0.1MB쯤 다를 수 있습니다. 데이터베이스의 크기는 들어 있지 않습니다.</p></details>}
    <div className={r.edit}><TextInput label="저장 한도 (GB)" description="요금제의 한도를 적으면 사용률을 계산합니다. 이 기기에만 저장합니다." inputMode="decimal" value={limit} onChange={(event) => setLimit(event.currentTarget.value.replace(/[^\d.]/g, '').slice(0, 7))} /><span>사용률 <b data-room-rate>{used === null ? '미확인' : `${(used * 100).toFixed(1)}%`}</b></span></div>
    {room && <div className={r.empty}>{room.twins.length ? <><p><b>중복 후보 {room.twins.length}묶음</b> — 크기와 저장소의 내용 표시가 같은 파일입니다. 자동으로 지우지 않습니다.</p><ul className={r.twins} data-media-twins>{room.twins.map((ids) => <li key={ids[0]}>{ids.map((id) => files.find((file) => file.id === id)).filter((file): file is StudioMedia => !!file).map((file) => <Button key={file.id} size="xs" variant="default" onClick={() => show(file)}>{file.name}{file.archived ? ' (보관)' : ''}</Button>)}</li>)}</ul></> : <p>중복 후보가 없습니다.</p>}</div>}
    <p className={`${r.dim} ${r.empty}`}>같은 계정의 다른 프로젝트가 쓰는 공간은 여기서 읽을 수 없습니다. 한도가 여러 프로젝트의 합으로 정해져 있으면 실제 사용률은 더 높습니다. 보관해도 파일은 남으므로 공간이 줄지 않습니다.</p></section>;
}
