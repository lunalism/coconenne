'use client';

import { goodsWidths } from '@/lib/content/media-path';
import { Button, TextInput, Textarea } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
import { DrawError, openPdf, pageWidth, pdfProblem, smallPicture, type OpenPdf } from '@/components/studio-pdf';
import { SendError, sendMade, sized } from '@/components/studio-picture';
import { Thumb } from '@/components/studio-media';
import type { StudioMedia } from '@/lib/admin/content';
import { list, pair, str, type Content } from '@/lib/content/content';
import { answerNames, kindNames, seenPage, type Seen } from '@/lib/goods/book';
import g from '@/app/studio-goods.module.css';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

/** A place for files: dropped on it, or chosen. */
export function DropZone({ label, hint, accept, many, disabled, onFiles }: { label: string; hint?: string; accept: string; many?: boolean; disabled?: boolean; onFiles: (files: File[]) => void }) {
  const [over, setOver] = useState(false);
  return <label className={g.drop} data-over={over || undefined} data-drop onDragOver={(event) => { event.preventDefault(); if (!disabled) setOver(true); }} onDragLeave={() => setOver(false)}
    onDrop={(event) => { event.preventDefault(); setOver(false); if (!disabled) onFiles([...event.dataTransfer.files].slice(0, many ? 200 : 1)); }}>
    <b>{label}</b>{hint && <span>{hint}</span>}<em className={g.pickFile} aria-hidden>{many ? '파일 고르기 (여러 개 가능)' : '파일 고르기'}</em><input type="file" accept={accept} multiple={many} disabled={disabled} onChange={(event) => { const files = [...event.currentTarget.files ?? []]; event.currentTarget.value = ''; if (files.length) onFiles(files); }} /></label>;
}

/** Small pictures of an open PDF, twelve at a time and one after another, so that a long book does not fill the memory. */
export function PagePicker({ pdf, chosen, onToggle, step = 12 }: { pdf: OpenPdf; chosen: readonly number[]; onToggle: (page: number) => void; step?: number }) {
  const [upTo, setUpTo] = useState(Math.min(step, pdf.pages)), [shown, setShown] = useState<ReadonlyMap<number, { src: string | null; seen: Seen }>>(new Map()), made = useRef(new Map<number, string>()), alive = useRef(true);
  useEffect(() => { alive.current = true; const kept = made.current; return () => { alive.current = false; for (const src of kept.values()) URL.revokeObjectURL(src); kept.clear(); }; }, []);
  useEffect(() => { let stop = false; void (async () => {
    for (let page = 1; page <= upTo && !stop && alive.current; page += 1) {
      if (made.current.has(page)) continue;
      try {
        const seen = seenPage(await pdf.rows(page), page), src = await smallPicture(pdf, page).catch((error) => { if (error instanceof DrawError) return null; throw error; });
        if (!alive.current) { if (src) URL.revokeObjectURL(src); return; }
        if (src) made.current.set(page, src);
        setShown((now) => new Map(now).set(page, { src, seen }));
      } catch { return; } // the file was closed
    }
  })(); return () => { stop = true; }; }, [pdf, upTo]);
  return <div className={g.picker}><ol>{Array.from({ length: upTo }, (_, at) => at + 1).map((page) => { const found = shown.get(page), order = chosen.indexOf(page); return <li key={page}><button type="button" aria-pressed={order >= 0} data-page={page} onClick={() => onToggle(page)}>
    {found?.src ? <img src={found.src} alt="" /> : <span className={g.blank} />}<span>{page}쪽{order >= 0 ? ` · ${order + 1}번째` : ''}</span>{found && found.seen.answers !== 'none' ? <em>{answerNames[found.seen.answers]}</em> : found && found.seen.kind !== 'other' && found.seen.kind !== 'blank' ? <small>{kindNames[found.seen.kind]}</small> : null}{found && !found.src && <em>그림을 만들지 못함</em>}</button></li>; })}</ol>
    {upTo < pdf.pages && <Button size="xs" variant="default" onClick={() => setUpTo(Math.min(upTo + step, pdf.pages))}>다음 {Math.min(step, pdf.pages - upTo)}쪽 더 보기</Button>}<p className={s.meta}>전체 {pdf.pages}쪽 가운데 {chosen.length}쪽을 골랐습니다.</p></div>;
}
/** One page as a public picture in three sizes. */
export async function pagePicture(pdf: OpenPdf, page: number, name: string, say?: (text: string) => void): Promise<StudioMedia> {
  const canvas = await pdf.draw(page, pageWidth);
  try { return await sendMade(await sized(canvas, canvas.width, canvas.height, 0.84, goodsWidths).catch(() => { throw new DrawError(`${page}쪽 그림을 만들지 못했습니다.`); }), `${name} ${page}쪽`, { ko: '', en: '' }, say); } finally { canvas.width = 0; }
}
const failed = (error: unknown) => (error instanceof SendError || error instanceof DrawError ? error.message : '그림을 올리지 못했습니다. 인터넷 연결을 확인한 뒤 다시 눌러 주세요.');

export function CoverFromPdf({ name, onDone }: { name: string; onDone: (file: StudioMedia) => void }) {
  const [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const take = async ([file]: File[]) => {
    setBusy(true); setSaid('PDF를 여는 중입니다…');
    let pdf: OpenPdf | null = null;
    try { pdf = await openPdf(file); } catch (error) { setSaid(pdfProblem(error)); setBusy(false); return; }
    try { onDone(await pagePicture(pdf, 1, `${name} 표지`, setSaid)); setSaid('첫 쪽을 표지로 넣었습니다.'); } catch (error) { setSaid(failed(error)); } finally { await pdf.close(); setBusy(false); }
  };
  return <div className={e.field} data-cover-from-pdf><DropZone label="PDF에서 표지 뽑기" hint="첫 쪽만 그림으로 올립니다. PDF 파일은 올리지 않습니다." accept="application/pdf,.pdf" disabled={busy} onFiles={(files) => void take(files)} />{said && <p role="status" className={s.meta}>{said}</p>}</div>;
}

type Row = { media: string; page: string; text: Record<'ko' | 'en' | 'ja', string> };
const codes = ['ko', 'en', 'ja'] as const;
/** The public pages of an edition: picture, page number and words are kept as three lists of one length. */
export function PagesField({ name, full, language, files, onFiles, onChange }: { name: string; full: Content; language: 'ko' | 'en' | 'ja'; files: readonly StudioMedia[]; onFiles: (file: StudioMedia) => void; onChange: (next: Content) => void }) {
  const media = list(full.shared.page_media), numbers = list(full.shared.page_numbers), rows: Row[] = media.map((id, at) => ({ media: id, page: numbers[at] ?? '', text: Object.fromEntries(codes.map((code) => [code, list(full[code]?.page_text)[at] ?? '|'])) as Row['text'] }));
  const [pdf, setPdf] = useState<{ open: OpenPdf; file: string } | null>(null), [chosen, setChosen] = useState<number[]>([]), [said, setSaid] = useState(''), [busy, setBusy] = useState(false), held = useRef<OpenPdf | null>(null), now = useRef(full);
  now.current = full;
  useEffect(() => () => { void held.current?.close(); }, []);
  const put = (next: Row[], shared: Content['shared'] = {}) => { const base = now.current, words = (code: 'ko' | 'en' | 'ja') => ({ ...base[code], page_text: next.some((row) => row.text[code].replace('|', '').trim()) ? next.map((row) => row.text[code] || '|') : [] });
    const made = { ...base, shared: { ...base.shared, ...shared, page_media: next.map((row) => row.media), page_numbers: next.map((row) => row.page) }, ko: words('ko'), en: words('en'), ja: words('ja') }; now.current = made; onChange(made); };
  const move = (at: number, by: number) => { const next = [...rows], [row] = next.splice(at, 1); next.splice(at + by, 0, row); put(next); };
  const write = (at: number, part: 0 | 1, value: string) => put(rows.map((row, n) => { if (n !== at) return row; const line = row.text[language], cut = line.indexOf('|'), both = [cut < 0 ? line : line.slice(0, cut), cut < 0 ? '' : line.slice(cut + 1)]; both[part] = value.replaceAll('|', '').replaceAll('\n', ' '); return { ...row, text: { ...row.text, [language]: both.join('|') } }; }));
  const open = async ([file]: File[]) => {
    setBusy(true); setSaid('PDF를 여는 중입니다…');
    try {
      const next = await openPdf(file); await held.current?.close(); held.current = next;
      const before = str(full.shared.source_sha256);
      setPdf({ open: next, file: file.name }); setChosen([]);
      setSaid(before && before !== next.sha256 ? '전에 등록한 PDF와 다른 파일입니다. 새 판본이면 내지를 모두 다시 골라 주세요.' : before ? '전에 등록한 PDF와 같은 파일입니다.' : '');
    } catch (error) { setSaid(pdfProblem(error)); } finally { setBusy(false); }
  };
  const add = async () => {
    if (!pdf) return;
    setBusy(true);
    const fresh = str(full.shared.source_sha256) !== pdf.open.sha256, next = fresh ? [] : [...rows];
    try {
      for (const [at, page] of chosen.entries()) { const file = await pagePicture(pdf.open, page, name, (text) => setSaid(`${at + 1}/${chosen.length} · ${text}`)); onFiles(file); next.push({ media: file.id, page: String(page), text: { ko: '|', en: '|', ja: '|' } }); }
      put(next, { pages: pdf.open.pages, paper: pdf.open.paper, source_name: pdf.file.normalize('NFC').slice(0, 200), source_sha256: pdf.open.sha256, ...(fresh ? { original_ok: false } : {}) });
      setChosen([]); setSaid(fresh ? '새 파일의 내지로 바꿨습니다. 아래 ‘최종 PDF’ 확인을 다시 해 주세요.' : '고른 내지를 넣었습니다.');
    } catch (error) { setSaid(failed(error)); } finally { setBusy(false); }
  };
  return <div className={e.field} data-field="shared.page_media"><p className={e.label}>공개할 내지</p><p className={s.meta}>여기에 있는 쪽만 방문자에게 보입니다. 정답이나 구매자 전용 내용이 있는 쪽은 넣지 마세요. 첫 내지를 1쪽(표지)으로 두면 표지가 맨 앞에 나옵니다.</p>
    {rows.length > 0 && <ol className={g.shown}>{rows.map((row, at) => { const file = files.find((entry) => entry.id === row.media), [title, caption] = pair(row.text[language]); return <li key={row.media}>{file ? <Thumb file={file} /> : <span>없는 그림</span>}<div>
      <p><b>PDF {row.page}쪽</b></p><TextInput aria-label={`${at + 1}번째 내지 제목`} placeholder="제목" value={title} maxLength={80} onChange={(event) => write(at, 0, event.currentTarget.value)} /><Textarea aria-label={`${at + 1}번째 내지 설명`} placeholder="이 쪽에서 무엇을 하는지" autosize value={caption} maxLength={400} onChange={(event) => write(at, 1, event.currentTarget.value)} />
      <span className={e.buttons}><button type="button" disabled={at === 0} aria-label={`${at + 1}번째 내지를 앞으로`} onClick={() => move(at, -1)}>↑</button><button type="button" disabled={at === rows.length - 1} aria-label={`${at + 1}번째 내지를 뒤로`} onClick={() => move(at, 1)}>↓</button><button type="button" aria-label={`${at + 1}번째 내지 빼기`} onClick={() => put(rows.filter((_, n) => n !== at))}>빼기</button></span></div></li>; })}</ol>}
    <DropZone label={pdf ? '다른 PDF 열기' : 'PDF에서 내지 고르기'} hint="이 컴퓨터에서만 엽니다. PDF 파일은 서버에 올리지 않습니다." accept="application/pdf,.pdf" disabled={busy} onFiles={(all) => void open(all)} />
    {pdf && <><p className={s.meta}>{pdf.file} · {pdf.open.pages}쪽 · {pdf.open.paper}</p><PagePicker key={pdf.open.sha256} pdf={pdf.open} chosen={chosen} onToggle={(page) => setChosen((all) => (all.includes(page) ? all.filter((one) => one !== page) : [...all, page]))} />
      <Button loading={busy} disabled={!chosen.length} onClick={() => void add()}>고른 {chosen.length}쪽을 내지로 넣기</Button></>}
    {said && <p role="status" className={s.meta}>{said}</p>}</div>;
}
