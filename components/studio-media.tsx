'use client';

import { Button, Checkbox, TextInput } from '@mantine/core';
import { useRef, useState } from 'react';
import { changeMedia } from '@/app/[locale]/studio/media-actions';
import { SendError, sendMade, sized, type Made } from '@/components/studio-picture';
import { kindNames, type StudioMedia } from '@/lib/admin/content';
import { maxVideoBytes, mediaPath } from '@/lib/content/media-path';
import { sizeText } from '@/lib/admin/size';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

export { sizeText };
const ratio = (w: number, h: number) => { const r = w / h; const near = ([[1, '1:1'], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [1200 / 630, '1.91:1'], [3 / 4, '3:4'], [9 / 16, '9:16'], [9 / 19.5, '9:19.5']] as const).find(([x]) => Math.abs(x - r) / x < 0.02); return near ? near[1] : `${r.toFixed(2)}:1`; };
const small = (file: StudioMedia) => mediaPath(file.id, Object.hasOwn(file.paths, '480') ? 480 : 'original');

/** Drawn again in the browser: smaller, and without the place and camera data a photograph carries. */
async function drawn(file: File): Promise<Made> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }), scale = Math.min(1, 2400 / Math.max(picture.width, picture.height));
  try { return await sized(picture, Math.round(picture.width * scale), Math.round(picture.height * scale)); } finally { picture.close(); }
}
const film = (file: File) => new Promise<Made>((done, stop) => {
  const video = document.createElement('video'), url = URL.createObjectURL(file);
  video.preload = 'metadata';
  video.onloadedmetadata = () => { URL.revokeObjectURL(url); done({ mime: 'video/mp4', width: video.videoWidth, height: video.videoHeight, parts: [{ size: 'original', blob: file }] }); };
  video.onerror = () => { URL.revokeObjectURL(url); stop(new Error('film')); };
  video.src = url;
});

export function MediaUpload({ kind, onDone }: { kind?: 'image' | 'video'; onDone: (media: StudioMedia) => void }) {
  const input = useRef<HTMLInputElement>(null), [file, setFile] = useState<File | null>(null), [alt, setAlt] = useState({ ko: '', en: '' }), [busy, setBusy] = useState(''), [wrong, setWrong] = useState('');
  const choose = (next: File | null) => {
    setWrong('');
    if (!next) return setFile(null);
    const video = next.type === 'video/mp4', image = ['image/jpeg', 'image/png', 'image/webp'].includes(next.type);
    if ((!video && !image) || (kind === 'video' && !video) || (kind === 'image' && !image)) { setFile(null); return setWrong(kind === 'video' ? 'MP4 영상만 올릴 수 있습니다.' : 'JPG, PNG, WebP 그림이나 MP4 영상만 올릴 수 있습니다.'); }
    if (video && next.size > maxVideoBytes) { setFile(null); return setWrong(`영상은 20MB까지입니다. 이 파일은 ${sizeText(next.size)}입니다. 큰 영상은 YouTube나 Vimeo에 올리고 주소를 넣어 주세요.`); }
    setFile(next);
  };
  const send = async () => {
    if (!file) return;
    setWrong('');
    try {
      setBusy('파일을 준비하고 있습니다…');
      const made = await (file.type === 'video/mp4' ? film(file) : drawn(file));
      const media = await sendMade(made, file.name, alt, setBusy);
      setFile(null); setAlt({ ko: '', en: '' });
      if (input.current) input.current.value = '';
      onDone(media);
    } catch (error) {
      setWrong(error instanceof SendError ? error.message : '올리지 못했습니다. 인터넷 연결을 확인한 뒤 ‘올리기’를 다시 눌러 주세요. 저장된 것은 없습니다.');
    } finally { setBusy(''); }
  };
  return <div className={e.upload} data-media-upload>
    <label className={e.file}>파일 선택<input ref={input} type="file" accept={kind === 'video' ? 'video/mp4' : kind === 'image' ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,video/mp4'} disabled={!!busy} onChange={(event) => choose(event.currentTarget.files?.[0] ?? null)} /></label>
    {file && <><p className={s.meta}>{file.name} · {sizeText(file.size)}</p>
      <TextInput label="한국어 대체 텍스트" description="그림을 볼 수 없는 분께 읽어 주는 설명입니다." value={alt.ko} maxLength={200} onChange={(event) => { const ko = event.currentTarget.value; setAlt((now) => ({ ...now, ko })); }} />
      <TextInput label="영어 대체 텍스트" value={alt.en} maxLength={200} onChange={(event) => { const en = event.currentTarget.value; setAlt((now) => ({ ...now, en })); }} />
      <Button onClick={() => void send()} loading={!!busy}>올리기</Button></>}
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
    <Button size="xs" variant="default" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? '닫기' : value.length && !many ? '다른 파일로 바꾸기' : '파일 고르기'}</Button>
    {open && <div className={e.library}>
      <MediaUpload kind={kind} onDone={(file) => { onFiles(file); add(file.id); }} />
      <ul className={e.grid}>{files.filter((file) => file.kind === kind && !file.archived && !value.includes(file.id)).map((file) => <li key={file.id}><button type="button" onClick={() => add(file.id)}><Thumb file={file} /><span>{file.name}</span></button></li>)}</ul>
    </div>}
  </div>;
}
export const Thumb = ({ file }: { file: StudioMedia }) => (file.kind === 'video' ? <span className={e.thumb}>▶ 영상</span>
  : <img className={e.thumb} src={small(file)} alt={file.alt.ko || file.name} width={file.width} height={file.height} loading="lazy" decoding="async" />);

/** Studio → 미디어. */
export function MediaLibrary({ start }: { start: StudioMedia[] }) {
  const [files, setFiles] = useState(start), [archived, setArchived] = useState(false), [visits, setVisits] = useState('1000');
  const shown = files.filter((file) => file.archived === archived);
  return <div className={s.stack}>
    <section className={s.card}><h2>새 파일 올리기</h2><p className={s.meta}>올린 파일은 어디에도 보이지 않습니다. 프로젝트나 상품에 넣고 공개하면 그때부터 방문자에게 보입니다. 그림은 올리기 전에 자동으로 줄이고 촬영 위치 정보를 지웁니다.</p>
      <MediaUpload onDone={(file) => setFiles((all) => [file, ...all])} /></section>
    <div className={e.toolbar}><Checkbox label="보관한 파일 보기" checked={archived} onChange={(event) => setArchived(event.currentTarget.checked)} />
      <TextInput label="한 달 방문 수(전송량 계산용)" inputMode="numeric" value={visits} onChange={(event) => setVisits(event.currentTarget.value.replace(/\D/g, '').slice(0, 7))} /></div>
    {shown.length === 0 ? <p>{archived ? '보관한 파일이 없습니다.' : '올린 파일이 없습니다.'}</p> : <ul className={e.list}>{shown.map((file) => <MediaRow key={file.id} file={file} visits={Number(visits)} onChange={(next) => setFiles((all) => all.map((item) => (item.id === file.id ? next : item)))} />)}</ul>}
  </div>;
}
function MediaRow({ file, visits, onChange }: { file: StudioMedia; visits: number; onChange: (file: StudioMedia) => void }) {
  const [name, setName] = useState(file.name), [alt, setAlt] = useState({ ko: file.alt.ko ?? '', en: file.alt.en ?? '' }), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const save = async (archived: boolean) => {
    setBusy(true);
    const done = await changeMedia(file.id, name, alt, archived);
    setBusy(false); setSaid(done.ok ? '저장했습니다.' : done.message);
    if (done.ok) onChange({ ...file, name, alt, archived });
  };
  const state = { draft: '초안', scheduled: '예약', public: '공개 중' };
  return <li data-media={file.id}><a href={mediaPath(file.id)} target="_blank" rel="noopener"><Thumb file={file} /></a><div className={s.stack}>
    <p className={s.meta}>{file.width} × {file.height}픽셀 · {ratio(file.width, file.height)} · {sizeText(file.bytes)} · 모두가 원래 크기로 보면 한 달 약 {sizeText(file.bytes * visits)}</p>
    <p className={s.meta}>{file.used.length ? `쓰는 곳: ${file.used.map((use) => `${kindNames[use.kind]} ${use.key} (${state[use.state]})`).join(', ')}` : '아직 쓰는 곳이 없습니다.'}</p>
    <TextInput label="파일 이름" value={name} maxLength={120} onChange={(event) => setName(event.currentTarget.value)} />
    <TextInput label="한국어 대체 텍스트" value={alt.ko} maxLength={200} onChange={(event) => { const ko = event.currentTarget.value; setAlt((now) => ({ ...now, ko })); }} />
    <TextInput label="영어 대체 텍스트" value={alt.en} maxLength={200} onChange={(event) => { const en = event.currentTarget.value; setAlt((now) => ({ ...now, en })); }} />
    <div className={e.buttons}><Button size="xs" loading={busy} onClick={() => void save(file.archived)}>저장</Button>
      <Button size="xs" variant="default" disabled={busy || (!file.archived && file.used.length > 0)} onClick={() => void save(!file.archived)}>{file.archived ? '다시 쓰기' : '보관'}</Button></div>
    {said && <p role="status" className={s.meta}>{said}</p>}</div></li>;
}
