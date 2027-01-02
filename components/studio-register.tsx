'use client';

import { Button, Checkbox, NativeSelect, TextInput, Textarea } from '@mantine/core';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type ReactNode } from 'react';
import { saveContent } from '@/app/[locale]/studio/content-actions';
import { addGoods, readGoods, type NewGoods } from '@/app/[locale]/studio/goods-actions';
import { CopyButton } from '@/components/copy-button';
import { DropZone, PagePicker, pagePicture } from '@/components/studio-pages';
import { DrawError, openPdf, pdfProblem, smallPicture, type OpenPdf } from '@/components/studio-pdf';
import { MediaPicker } from '@/components/studio-media';
import { SendError, sendMade, sized } from '@/components/studio-picture';
import { studioGoodsPath, studioRegisterPath } from '@/lib/admin/paths';
import type { StudioMedia } from '@/lib/admin/content';
import { seoulToday } from '@/lib/admin/range';
import { str, type Content } from '@/lib/content/content';
import { fieldsOf } from '@/lib/content/fields';
import { goodsWidths, mediaPath } from '@/lib/content/media-path';
import { justMade } from '@/lib/goods/board';
import { answerNames, languagesOf, lastOffered, readCover, readerLanguage, recommend, seenEnough, seenPage, type Offer, type Seen } from '@/lib/goods/book';
import { answer, clash, forget, fromBook, fromNames, type Ask, type Found } from '@/lib/goods/fill';
import { blankInfo, introduction, readInfo, seriesFor, sortFolder, type Info } from '@/lib/goods/folder';
import { cents, diaryOf, dollars, firstPages, goodsCsv, readGoodsCsv, scriptsIn } from '@/lib/goods/import';
import { pdfKey } from '@/lib/goods/keys';
import { addPage, chooseSeries, codeNames, contentsOf, copyOf, fieldDefs, fieldOf, gaps, heldEntry, isChanged, isDiary, joinSeries, movePage, newEntry, optionsOf, otherFile, paste, settle, shape, shownFields, spokenIn, steps, textOf, valueOf, verdictOf, wanted, write, wrongs, changed, type Code, type Entry, type FieldDef, type Held, type Options } from '@/lib/goods/register';
import { CatalogReturn } from '@/components/studio-return';
import r from '@/app/studio-register.module.css';
import g from '@/app/studio-goods.module.css';
import s from '@/app/site.module.css';

export type Series = { key: string; name: string; explanation: Code | null; titles: Partial<Record<Code, string>>; content: Content };
export type Waiting = { key: string; name: string; edition: string; status: string; draft: boolean; updated: string; copy: boolean };
type Choice = { value: string; label: string };
type Props = { /** Files of 미디어, or null when they could not be read. */ media: readonly StudioMedia[] | null; open: { copy: boolean; key: string; language: string; item: Held | null; pdf: Held | null } | null; missing: boolean; waiting: Waiting[]; series: Series[]; categories: Choice[]; diaries: { key: string; name: string }[]; files: Record<string, string>; items: string[]; pdfs: string[] };
/** `reading` holds the fields; `drawing` does not: the words are there, the pictures follow. `short`: a picture that belongs to it is missing. */
type State = 'ready' | 'reading' | 'drawing' | 'short' | 'saving' | 'saved' | 'failed' | 'unsure' | 'known' | 'broken';
/** An entry with what only this window knows: the file itself, its small pictures and how the last attempt ended. */
type Row = { entry: Entry; state: State; said: string; warn: string[]; pdf?: File; coverFile?: File; sha: string; /** Pictures stored already for pages of this very file. */ sent: Record<number, string>; /** Pages whose picture could not be made, 1 for the cover. */ lost?: number[]; asks?: Ask[]; /** Why a page was offered. */ why?: Record<number, string>; info?: Info | null };
type Mode = 'steps' | 'all' | 'table' | 'focus';
const modes: [Mode, string][] = [['steps', '단계별'], ['all', '전체 편집'], ['table', '표 형식'], ['focus', '집중 편집']];
const columns = ['item.title', 'row.language', 'pdf.price_minor', 'pdf.sale_url', 'pdf.booth_price'] as const;
const memory = 'cn-register', habits = 'cn-register-view', stateNames: Record<State, string> = { ready: '', reading: '읽는 중', drawing: '그림 만드는 중', short: '그림 빠짐', saving: '저장 중', saved: '저장됨', failed: '저장 실패', unsure: '확인 불가', known: '이미 등록된 파일', broken: '읽지 못함' };
const names = (entry: Entry) => [...(entry.item ? [`item/${entry.key}`] : []), `pdf/${pdfKey(entry.key, entry.language)}`];
const codes: Code[] = ['ko', 'en', 'ja'];
const keep = <T,>(name: string, read: (value: unknown) => T | null, store: () => Storage = () => localStorage): T | null => { try { return read(JSON.parse(store().getItem(name) ?? 'null')); } catch { return null; } };

export function GoodsRegister({ open, missing, waiting, series, categories, diaries, files, items, pdfs, media }: Props) {
  const [library, setLibrary] = useState<readonly StudioMedia[]>(media ?? []);
  const router = useRouter(), serial = useRef(0), nextId = () => `row-${serial.current += 1}`;
  const first = (): Row[] => { if (!open) return []; const held = heldEntry(nextId(), open.item, open.pdf, open.key, open.language), entry = open.copy ? copyOf(nextId(), held) : held; return [{ entry, state: 'ready', said: open.copy ? '문구와 분류만 가져왔습니다. 주소 이름, PDF와 구매 주소를 새로 넣어 주세요.' : entry.pdf.planned || entry.item?.planned ? '공개가 예약되어 있어 여기서는 저장할 수 없습니다. 상품의 세부 화면에서 예약을 먼저 취소해 주세요.' : '', warn: [], sha: str(entry.pdf.content.shared.source_sha256), sent: {} }]; };
  const [rows, setRowsNow] = useState<Row[]>(first), latest = useRef(rows), [at, setAt] = useState(0), [mode, setMode] = useState<Mode>('steps'), [step, setStep] = useState(0), [code, setCode] = useState<Code>('ko');
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [busy, setBusy] = useState(false), [notes, setNotes] = useState<string[]>([]), [skipped, setSkipped] = useState<{ path: string; why: string }[]>([]), [filter, setFilter] = useState('all'), [chosenSeries, setChosenSeries] = useState('auto');
  const [viewed, setViewed] = useState<{ id: string; pdf: OpenPdf } | null>(null), [thumbs, setThumbs] = useState<Record<string, string>>({}), made = useRef<Record<string, string>>({}), undo = useRef<Row[][]>([]), [undos, setUndos] = useState(0), [left, setLeft] = useState<{ at: string; rows: Row[] } | null>(null);
  const [bulk, setBulk] = useState(''), [zoom, setZoom] = useState<string | null>(null), zoomed = useRef<HTMLDialogElement>(null), previewed = useRef<HTMLDialogElement>(null), back = useRef<{ mode: Mode; step: number; y: number }>({ mode: 'steps', step: 0, y: 0 }), queue = useRef<Promise<void>>(Promise.resolve()), fresh = useRef(new Set<string>()), saving = useRef(false);
  // Words typed before the page listens would stand in the field and nowhere else: until then nothing can be typed.
  const [listening, setListening] = useState(false); useEffect(() => setListening(true), []);
  const known = useRef({ files: { ...files }, items: new Set(items), pdfs: new Set(pdfs) });
  const setRows = (next: Row[]) => { latest.current = next; setRowsNow(next); }, patch = (id: string, change: (row: Row) => Row) => setRows(latest.current.map((row) => (row.entry.id === id ? change(row) : row)));
  const find = (id: string) => latest.current.find((row) => row.entry.id === id);
  const now = rows[Math.min(at, rows.length - 1)], seriesOf = (key: string) => series.find((one) => one.key === key)?.content ?? null;
  const options: Options = useMemo(() => ({ series: series.map(({ key, name }) => ({ value: key, label: name })), categories }), [series, categories]);

  // ---- What this browser remembers: how it was last looked at, and words that were not stored yet.
  useEffect(() => {
    const habit = keep(habits, (value) => (value && typeof value === 'object' ? value as { mode?: Mode } : null));
    if (habit?.mode && habit.mode !== 'focus' && modes.some(([name]) => name === habit.mode)) setMode(habit.mode);
    if (!open) setLeft(keep(memory, (value) => { const kept = value as { at?: string; rows?: Row[] } | null; return kept?.rows?.length && typeof kept.at === 'string' && kept.rows.every((row) => row?.entry?.pdf?.content?.shared && Array.isArray(row.entry.pages)) ? { at: kept.at, rows: kept.rows } : null; }));
    return () => { for (const src of Object.values(made.current)) URL.revokeObjectURL(src); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the window opens
  useEffect(() => { try { localStorage.setItem(habits, JSON.stringify({ mode })); } catch { /* it starts step by step then */ } }, [mode]);
  const unsaved = rows.filter((row) => row.state !== 'known' && row.state !== 'broken' && isChanged(row.entry)), anything = unsaved.length > 0;
  useEffect(() => {
    if (!rows.length) return;
    const wait = setTimeout(() => { try { const kept = unsaved.filter((row) => row.state !== 'reading'); if (kept.length) localStorage.setItem(memory, JSON.stringify({ at: new Date().toISOString(), rows: kept.map(({ entry, sha, sent, asks, why }) => ({ entry, sha, sent, asks, why, warn: [], said: '', state: 'ready' })) })); else localStorage.removeItem(memory); } catch { /* a full store: the button still stores it on the server */ } }, 500);
    return () => clearTimeout(wait);
  }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps -- `unsaved` comes from rows
  useEffect(() => { const ask = (event: BeforeUnloadEvent) => { if (anything) event.preventDefault(); }; addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask); }, [anything]);
  useEffect(() => { const root = document.documentElement; if (mode === 'focus' && rows.length) root.dataset.studioFocus = '1'; else delete root.dataset.studioFocus; return () => { delete root.dataset.studioFocus; }; }, [mode, rows.length]);

  // ---- Files. They are opened in this browser alone.
  const gone = useRef(false), skip = useRef(new Set<string>()); useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);
  const here = (id: string) => !gone.current && !!find(id);
  /** Small pictures for this window, one after another. One that fails does not stop the others, and is not called ready. */
  const thumb = async (id: string, pdf: OpenPdf, pages: readonly number[], tell = false) => {
    const lost: number[] = [], all = pages.filter((page) => page >= 1 && page <= pdf.pages);
    for (const [n, page] of all.entries()) {
      const name = `${pdf.sha256}:${page}`; if (made.current[name]) continue;
      if (!here(id)) return lost;
      if (tell) patch(id, (row) => (row.state === 'drawing' ? { ...row, said: `${page === 1 ? '표지' : `내지 ${page}쪽`} 그림을 만드는 중입니다 (${n + 1}/${all.length})` } : row));
      try { const src = await smallPicture(pdf, page, 150); if (gone.current) { URL.revokeObjectURL(src); return lost; } made.current[name] = src; setThumbs({ ...made.current }); } catch { lost.push(page); }
    }
    return lost;
  };
  const shownPages = (entry: Entry) => [1, ...entry.pages.filter((row) => !row.media).map((row) => row.page)];
  /** Those a draft cannot do without: the first page only where it is the cover or a page of its own. */
  const needed = (entry: Entry) => [...new Set([...(entry.item && entry.cover === 'pdf' ? [1] : []), ...entry.pages.filter((row) => !row.media).map((row) => row.page)])];
  const spokenPages = (pages: readonly number[]) => pages.map((page) => (page === 1 ? '표지' : `${page}쪽`)).join(', ');
  /** How the pictures of a row ended. The words are kept either way. */
  const drawn = (id: string, lost: readonly number[], said: string) => patch(id, (row) => { const need = needed(row.entry), still = lost.filter((page) => need.includes(page)), all = still.length === need.length; return { ...row, lost: still, state: row.state === 'drawing' ? still.length ? 'short' : 'ready' : row.state, said: row.state !== 'drawing' ? row.said : still.length ? `${said ? `${said} ` : ''}${all ? '그림을 한 장도 만들지 못했습니다.' : `그림을 만들지 못한 쪽: ${spokenPages(still)}.`} 입력한 내용은 그대로입니다. ‘그림 다시 만들기’를 누르거나 다른 쪽을 골라 주세요.` : said }; });
  const redraw = (row: Row) => { const { id } = row.entry, { pdf: file, lost = [] } = row; if (!file || !lost.length) return; patch(id, (one) => ({ ...one, state: 'drawing', said: '빠진 그림을 다시 만드는 중입니다' })); queue.current = queue.current.then(async () => { let pdf: OpenPdf | null = null; try { pdf = await openPdf(file); if (pdf.sha256 !== find(id)?.sha) return drawn(id, lost, '파일이 그 사이 바뀌었습니다. 다시 골라 주세요.'); drawn(id, await thumb(id, pdf, lost, true), ''); } catch { drawn(id, lost, ''); } finally { await pdf?.close(); } }); };
  /** The headings of a book from its beginning, until every kind of page was met. No page is drawn for it, and its end is left alone. */
  const study = async (id: string, pdf: OpenPdf): Promise<{ seen: Seen[]; found: Found; text: string; stopped: boolean }> => {
    const seen: Seen[] = [], cover = readCover(await pdf.rows(1), await pdf.about()); let text = '', stopped = false;
    for (let page = 1; page <= lastOffered(pdf.pages); page += 1) {
      if (!here(id) || skip.current.has(id)) { stopped = true; break; }
      const rows = await pdf.rows(page); seen.push(seenPage(rows, page, seen.at(-1))); if (page <= 12) text += rows.map((row) => row.text).join(' ');
      if (page % 20 === 0) patch(id, (row) => (row.state === 'reading' ? { ...row, said: `상품 정보를 분석하는 중입니다 (${page}/${pdf.pages}쪽)` } : row));
      if (seenEnough(seen) || (page === 12 && seen.every((one) => one.answers === 'unread'))) break; // a book of pictures says nothing
    }
    return { seen, found: { cover, reader: readerLanguage(seen), pages: pdf.pages, paper: pdf.paper }, text, stopped };
  };
  const look = async (id: string, file: File, suggest: Info | null) => {
    let pdf: OpenPdf | null = null;
    try {
      if (!here(id)) return;
      patch(id, (row) => ({ ...row, state: 'reading', said: 'PDF를 여는 중입니다' }));
      pdf = await openPdf(file);
      const before = find(id), name = file.name.normalize('NFC');
      if (!before || gone.current) return;
      const taken = known.current.files[pdf.sha256], own = pdfKey(before.entry.key, before.entry.language), twin = latest.current.find((row) => row.entry.id !== id && row.sha === pdf!.sha256 && row.state !== 'known');
      if ((taken && taken !== own) || (taken && !before.entry.pdf.stored) || twin) { patch(id, (row) => ({ ...row, sha: pdf!.sha256, state: 'known', said: taken ? `이미 ${taken}(으)로 등록한 파일입니다. 다시 저장하지 않습니다.` : `${twin!.entry.file}과(와) 내용이 같은 파일입니다.` })); return; }
      const same = str(before.entry.pdf.content.shared.source_sha256) === pdf.sha256, diary = isDiary(before.entry), book = diary || same ? null : await study(id, pdf).catch(() => null);
      if (!here(id)) return;
      const asked = (suggest?.pages ?? []).filter((page) => page <= pdf!.pages), over = (suggest?.pages ?? []).filter((page) => page > pdf!.pages), offers: Offer[] = asked.length || !book ? [] : recommend(book.seen, pdf.pages), plain = firstPages(pdf.pages, diary ? 4 : 3);
      const pages = asked.length ? asked : diary ? [1, ...plain] : offers.length ? offers.map((one) => one.page) : plain;
      const warn: string[] = over.length ? [`등록 정보의 ${over.join(', ')}쪽은 이 파일에 없어 넣지 않았습니다`] : [], result = otherFile(before.entry, { name, sha: pdf.sha256, pages: pdf.pages, paper: pdf.paper }, pages);
      if (!asked.length && !offers.length && book && !same) warn.push(`${book.stopped ? '분석을 건너뛰어' : '쪽의 종류를 알 수 없어'} 앞쪽 ${result.entry.pages.length}쪽을 넣었습니다. 보여 줄 쪽인지 확인해 주세요`);
      let text = book?.text ?? ''; const unread: number[] = [];
      for (const page of new Set([1, ...result.entry.pages.map((row) => row.page)])) {
        if (page < 1 || page > pdf.pages) continue;
        const rows = await pdf.rows(page), { answers } = seenPage(rows, page); text += rows.map((row) => row.text).join(' ');
        if (!result.entry.pages.some((row) => row.page === page)) continue;
        if (answers === 'answers') warn.push(`${page}쪽이 정답 쪽으로 보입니다`); else if (answers === 'unsure') warn.push(`${page}쪽: ${answerNames.unsure}`); else if (answers === 'unread' && page > 1) unread.push(page);
      }
      if (!text.trim()) warn.push('글자를 읽을 수 없는 PDF입니다. 언어 미확인: PDF 언어를 직접 확인해 주세요');
      if (unread.length) warn.push(`${unread.join(', ')}쪽은 글자를 읽을 수 없어 정답 쪽인지 알 수 없습니다. 그림을 보고 확인해 주세요`);
      const replaced = before.entry.pdf.stored && !result.same, mine = series.find((one) => one.key === str(before.entry.item?.content.shared.collection)) ?? null;
      // What was typed while the file was read stays: only what comes from the file is taken from the result.
      patch(id, (row) => {
        let next = otherFile(row.entry, { name, sha: pdf!.sha256, pages: pdf!.pages, paper: pdf!.paper }, pages).entry, asks = row.asks ?? [];
        if (!result.same && row.sha && row.sha !== pdf!.sha256) { next = forget(next); asks = []; }
        if (book) { const filled = fromBook(next, { info: suggest, mine, found: book.found, asks }); next = filled.entry; asks = filled.asks; warn.push(...filled.warn); }
        if (suggest && !result.same) next = { ...next, pages: next.pages.map((one) => ({ ...one, text: { ...one.text, ...Object.fromEntries(Object.entries(suggest.notes[one.page] ?? {}).map(([code, line]) => [code, line!.includes('|') ? line! : `${line}|`])) } })) };
        const script = scriptsIn(text), { language } = next; if (text.trim() && language in script && !script[language as Code]) warn.push(`${codeNames[language as Code]} 글자가 거의 없습니다. PDF 언어를 확인해 주세요`);
        return { ...row, entry: row.coverFile && next.item ? { ...next, cover: 'file' } : next, pdf: file, sha: pdf!.sha256, sent: row.sha === pdf!.sha256 ? row.sent : {}, state: 'drawing', warn, asks, lost: [], why: Object.fromEntries(offers.map((one) => [one.page, one.why])), info: suggest, said: '' };
      });
      const lost = await thumb(id, pdf, shownPages(result.entry), true);
      drawn(id, lost, replaced ? '전에 등록한 PDF와 다른 파일입니다. 표지와 공개 내지를 새 파일에서 다시 골랐고, 이전 확인 표시는 지웠습니다.' : result.same ? '등록한 것과 같은 파일입니다.' : '');
    } catch (error) { patch(id, (row) => ({ ...row, state: row.sha && row.sha === pdf?.sha256 ? 'short' : row.sha ? 'ready' : 'broken', said: pdfProblem(error) })); } finally { skip.current.delete(id); await pdf?.close(); }
  };
  const take = async (list: File[]) => {
    const all = list.map((file) => ({ file, path: (file.webkitRelativePath || file.name).normalize('NFC') })), infos = new Map<string, Info[]>(), told: string[] = [];
    for (const one of all.filter(({ path }) => /(^|\/)product\.json$/i.test(path))) { const { infos: found, problems, notes: aside } = one.file.size > 1_000_000 ? { infos: [], notes: [], problems: [`${one.path}: 너무 큰 파일이라 읽지 않았습니다.`] } : readInfo(await one.file.text(), one.path); infos.set(one.path, found); told.push(...problems, ...aside); }
    const found = sortFolder(all, infos); told.push(...found.problems);
    const sheets = []; for (const sheet of found.sheets) { const { rows: lines, problems } = readGoodsCsv(await sheet.file.text()); sheets.push(...lines); told.push(`CSV에서 ${lines.length}줄을 읽었습니다.`, ...problems); }
    const added: { row: Row; file: File; info: Info | null }[] = [];
    for (const book of found.books) {
      const name = book.file.name.normalize('NFC'), info = book.info, diary = diaryOf(name), warn = [...book.unclear], id = nextId(); let asks: Ask[] = [];
      // The same unfinished work, its file chosen again.
      let entry = newEntry(id, { file: name });
      if (diary) entry = { ...entry, item: null, key: diary.edition, language: diary.language ?? 'ko', pdf: { ...entry.pdf, content: { ...entry.pdf.content, shared: { ...entry.pdf.content.shared, all_colours: true, colour: diary.colour } } } };
      else {
        const fit = chosenSeries === 'auto' ? seriesFor(name, info, series) : { key: chosenSeries || null, note: '' }, mine = series.find((one) => one.key === fit.key) ?? null;
        if (fit.note) warn.push(fit.note);
        const set = (field: string, text: string, spoken: Code = 'ko') => { entry = write(entry, fieldOf(field), text, spoken); }, texts: Partial<Record<Code, string>> = {};
        for (const each of codes) if (book.texts[each]) { const text = introduction(await book.texts[each]!.text()); texts[each] = text.text; if (text.cut) warn.push(`${codeNames[each]} 소개 글이 길어 첫 문단만 넣었습니다`); }
        // Nothing says the language yet: it stays open until the book was read, and is asked for after that.
        const filled = fromNames({ ...entry, language: '' }, { name, info, mine, texts, spoken: languagesOf(name), categories }), main = (['ko', 'en', 'ja'].includes(filled.entry.language) ? filled.entry.language : 'ko') as Code;
        entry = filled.entry; warn.push(...filled.warn); asks = filled.asks;
        const line = sheets.find((one) => one.file === name);
        if (line) { if (line.key) set('row.key', line.key); if (line.title) set('item.title', line.title, main); if (line.summary) set('item.summary', line.summary, main); if (line.price !== null) set('pdf.price_minor', dollars(line.price)); if (line.url) set('pdf.sale_url', line.url); if (line.volume && !line.key) entry = joinSeries({ ...entry, own: { ...entry.own, 'item.volume': undefined as never } }, mine, line.volume); }
        added.push({ file: book.file, info: line?.pages.length ? { ...(info ?? blankInfo), pages: [...line.pages] } : info, row: { entry, state: 'reading', said: '차례를 기다립니다', warn, asks, sha: '', sent: {}, coverFile: book.cover?.file } });
        continue;
      }
      added.push({ file: book.file, info, row: { entry, state: 'reading', said: '차례를 기다립니다', warn, sha: '', sent: {} } });
    }
    if (!found.books.length) told.push(found.sheets.length ? '' : 'PDF를 찾지 못했습니다. 폴더 선택이 되지 않는 브라우저에서는 PDF를 여러 개 골라 주세요.');
    setNotes(told.filter(Boolean)); setSkipped(found.skipped);
    if (!added.length) return;
    const start = latest.current.length; setRows([...latest.current, ...added.map(({ row }) => row)]); setAt(start); if (added.length > 1 && mode === 'steps') setMode('table');
    for (const { row, file, info } of added) queue.current = queue.current.then(async () => {
      await look(row.entry.id, file, info);
      // An edition that is registered already is not written over: it is opened, and this file can take the place of the old one there.
      const mine = find(row.entry.id); if (!mine || mine.state === 'known') return;
      const twice = clash(mine.entry, known.current.items, known.current.pdfs, latest.current.filter((one) => one.state !== 'known' && one.state !== 'broken').map((one) => one.entry)), held = known.current.pdfs.has(pdfKey(mine.entry.key, mine.entry.language));
      patch(row.entry.id, (one) => ({ ...one, warn: [...row.warn, ...one.warn], asks: [...one.asks ?? [], ...twice.asks], ...(held ? { said: `${one.state === 'short' ? `${one.said} ` : ''}같은 상품에 같은 언어의 PDF가 등록되어 있습니다. 개정판이면 ‘등록된 상품에서 교체’를 누르세요.` } : {}) }));
    });
  };
  /** The registered product in this row's place, with this row's file as its new one. */
  const replaceStored = async (row: Row) => {
    setBusy(true); const answer = await readGoods(names(row.entry)).catch(() => null); setBusy(false);
    if (!answer?.ok) return patch(row.entry.id, (one) => ({ ...one, said: answer?.message ?? '등록된 상품을 읽지 못했습니다. 연결을 확인해 주세요.' }));
    const item = answer.held.find((one) => one.kind === 'item') ?? null, file = answer.held.find((one) => one.kind === 'pdf') ?? null;
    patch(row.entry.id, (one) => ({ ...one, entry: { ...heldEntry(one.entry.id, item, file, one.entry.key, one.entry.language) }, sent: {}, asks: [] }));
    if (row.pdf) queue.current = queue.current.then(() => look(row.entry.id, row.pdf!, null));
  };
  const view = async (row: Row) => { const open2 = viewed; setViewed(null); await open2?.pdf.close(); if (open2?.id === row.entry.id || !row.pdf) return; try { setViewed({ id: row.entry.id, pdf: await openPdf(row.pdf) }); } catch (error) { patch(row.entry.id, (one) => ({ ...one, said: pdfProblem(error) })); } };
  useEffect(() => () => { void viewed?.pdf.close(); }, [viewed]);

  // ---- Writing. Every way of editing ends here.
  const mark = () => { undo.current = [...undo.current.slice(-19), latest.current]; setUndos(undo.current.length); };
  const edit = (id: string, change: (entry: Entry) => Entry) => patch(id, (row) => { const entry = change(row.entry); if (entry === row.entry) return row; const lost = (row.lost ?? []).filter((page) => needed(entry).includes(page)); return { ...row, entry, lost, state: row.state === 'saved' || row.state === 'failed' ? lost.length ? 'short' : 'ready' : row.state === 'short' && !lost.length ? 'ready' : row.state, said: row.state === 'short' && !lost.length ? '' : row.said }; });
  const reply = (row: Row, ask: Ask, value: string) => { mark(); edit(row.entry.id, (entry) => answer(entry, ask, value, series.find((one) => one.key === str(entry.item?.content.shared.collection)) ?? null)); patch(row.entry.id, (one) => ({ ...one, asks: (one.asks ?? []).filter((each) => each.id !== ask.id) })); };
  /** What the operator wrote by hand needs no answer any more. */
  const patchAsks = (id: string, field: string) => queueMicrotask(() => patch(id, (row) => (row.asks?.length ? { ...row, asks: row.asks.filter((one) => one.id !== field.split('.')[1]) } : row)));
  const put = (id: string, field: FieldDef, text: string | boolean, spoken = code) => edit(id, (entry) => { if (field.id === 'row.language' || field.id === 'row.key' || field.id === 'item.volume') patchAsks(id, field.id); const next = write(entry, field, text, spoken, seoulToday()); return field.id === 'item.collection' || field.id === 'item.volume' ? (field.id === 'item.collection' ? chooseSeries : joinSeries)(next, series.find((one) => one.key === str(next.item?.content.shared.collection)) ?? null, Number(next.item?.content.shared.volume ?? 0) || null) : next; });
  const takeBack = () => { const before = undo.current.pop(); setUndos(undo.current.length); if (!before) return; // the words go back; what the server holds stays known
    setRows(latest.current.map((row) => { const old = before.find((one) => one.entry.id === row.entry.id); if (!old) return row; const hold = <T extends Entry['pdf'] | null>(was: T, is: T): T => (was && is ? { ...is, content: was.content } : is); return { ...row, entry: { ...old.entry, item: hold(old.entry.item, row.entry.item), pdf: hold(old.entry.pdf, row.entry.pdf) as Entry['pdf'], key: row.entry.pdf.stored ? row.entry.key : old.entry.key }, state: 'ready' }; })); };
  const pasted = (event: ClipboardEvent, line: number, name: string) => {
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n').replace(/\n$/, '');
    if (!/[\t\n]/.test(text)) return;
    event.preventDefault(); mark();
    const start = columns.indexOf(name as (typeof columns)[number]);
    text.split('\n').forEach((cells, down) => { const row = latest.current[line + down]; if (!row || locked(row)) return; cells.split('\t').forEach((cell, along) => { const field = columns[start + along]; if (field && !(field === 'item.title' && isDiary(row.entry))) edit(row.entry.id, (entry) => paste(entry, fieldOf(field), cell, mainOf(entry), options)); }); });
  };
  const mainOf = (entry: Entry): Code => { const spoken = spokenIn(entry, seriesOf); return spoken.length === 1 ? spoken[0] : 'ko'; };
  const locked = (row: Row) => !listening || busy || row.state === 'saving' || row.state === 'reading' || row.state === 'known' || row.entry.pdf.planned || !!row.entry.item?.planned;
  useEffect(() => { if (now) setCode(mainOf(now.entry)); }, [now?.entry.id]); // eslint-disable-line react-hooks/exhaustive-deps -- a new product starts in the language it is sold in

  // ---- Storing. What is said afterwards is what the database holds, read again after every attempt.
  const attempt = async (id: string) => {
    const row = find(id); if (!row) return;
    const { entry } = row, wrong = wrongs(entry), need = wanted(entry), say = (said: string) => patch(id, (one) => ({ ...one, said }));
    if (wrong.length) return patch(id, (one) => ({ ...one, state: 'failed', said: `저장하지 않았습니다. ${fieldDefs.find((field) => field.id === wrong[0].id)?.label ?? '내지'}: ${wrong[0].text}` }));
    if (need.some((page) => page > 0 && !row.sent[page]) && !row.pdf) return patch(id, (one) => ({ ...one, state: 'failed', said: '저장하지 않았습니다. 새로 고른 표지나 내지가 있어 PDF를 다시 골라야 합니다.' }));
    if (!entry.pdf.stored && known.current.pdfs.has(pdfKey(entry.key, entry.language))) return patch(id, (one) => ({ ...one, state: 'failed', said: '저장하지 않았습니다. 같은 상품에 같은 언어의 PDF가 이미 등록되어 있습니다.' }));
    if (entry.item && !entry.item.stored && known.current.items.has(entry.key) && entry.pdf.stored) return;
    let pdf: OpenPdf | null = null, touched = false, problem = '', sent: { item: string | null; pdf: string | null } = { item: null, pdf: null };
    const pictures = { ...row.sent }, missed: number[] = [];
    patch(id, (one) => ({ ...one, state: 'saving', said: '저장하고 있습니다' }));
    try {
      for (const [n, page] of need.entries()) {
        if (pictures[page]) continue;
        const talk = (text: string) => say(`그림 ${n + 1}/${need.length} · ${text}`);
        try {
        if (page === 0) { const picture = await createImageBitmap(row.coverFile!), scale = Math.min(1, 1600 / picture.width); pictures[0] = (await sendMade(await sized(picture, Math.round(picture.width * scale), Math.round(picture.height * scale), 0.86, goodsWidths), `${entry.key} 표지`, { ko: '', en: '' }, talk)).id; picture.close(); }
        else { if (!pdf) { pdf = await openPdf(row.pdf!); if (pdf.sha256 !== row.sha) throw new SendError('파일이 그 사이 바뀌었습니다. 다시 골라 주세요.'); } pictures[page] = (await pagePicture(pdf, page, entry.key, talk)).id; }
        } catch (error) { if (!(error instanceof DrawError)) throw error; missed.push(page); continue; } // the words and the other pictures are stored without it
        patch(id, (one) => ({ ...one, sent: { ...pictures } }));
      }
      const content = contentsOf(entry, (page) => pictures[page] ?? null), due = changed(entry);
      // The product of a second language is there already: only its file is new.
      const item = content.item && due.item && !(known.current.items.has(entry.key) && !entry.item!.stored) ? content.item : null;
      if (content.item && due.item && !item) throw new SendError('이 주소 이름의 상품이 이미 있습니다. 다른 이름을 쓰거나, 등록된 상품을 열어 PDF 언어를 더해 주세요.');
      // Without the missing pictures it may be just what is stored already: then there is nothing to store.
      const again = { item: !!missed.length && !!item && entry.item!.stored && shape('item', item) === entry.item!.saved, pdf: !!missed.length && entry.pdf.stored && shape('pdf', content.pdf) === entry.pdf.saved }, sendItem = again.item ? null : item, sendPdf = due.pdf && !again.pdf;
      if (missed.length && !sendItem && !sendPdf) throw new DrawError(`${spokenPages(missed.map((page) => page || 1))} 그림을 아직 만들지 못했습니다.`);
      sent = { item: sendItem && shape('item', sendItem), pdf: sendPdf ? shape('pdf', content.pdf) : null };
      say('초안을 저장하는 중입니다'); touched = true;
      const add: NewGoods[] = [...(sendItem && !entry.item!.stored ? [{ kind: 'item', key: entry.key, content: sendItem }] : []), ...(sendPdf && !entry.pdf.stored ? [{ kind: 'pdf', key: pdfKey(entry.key, entry.language), content: content.pdf }] : [])];
      const answers = [() => (add.length ? addGoods(add) : null), () => (sendItem && entry.item!.stored ? saveContent('item', entry.key, entry.item!.draft, sendItem, '') : null), () => (sendPdf && entry.pdf.stored ? saveContent('pdf', pdfKey(entry.key, entry.language), entry.pdf.draft, content.pdf, '') : null)];
      for (const send of answers) { const answer = await send(); if (answer && !answer.ok) { problem = answer.message; if (['CN_SESSION_EXPIRED', 'CN_MFA_REQUIRED', 'CN_ADMIN_REQUIRED', 'CN_CONTENT_INVALID'].includes(answer.code) && add.length) touched = false; break; } }
    } catch (error) { problem = error instanceof SendError || error instanceof DrawError ? error.message : error instanceof TypeError || (error as Error)?.message === 'send' || touched ? '인터넷 연결이 끊겼습니다.' : pdfProblem(error); } finally { await pdf?.close(); }
    const count = Object.keys(pictures).length;
    if (!touched) return patch(id, (one) => ({ ...one, sent: pictures, lost: missed.map((page) => page || 1), state: 'failed', said: `${problem} ${count ? `그림 ${count}장은 올렸지만 상품은 저장되지 않았습니다. 다시 누르면 이어서 저장합니다.` : '저장된 것은 없습니다.'}` }));
    await verify(id, entry, pictures, sent, problem, missed);
  };
  const pending = useRef(new Map<string, { entry: Entry; pictures: Record<number, string>; sent: { item: string | null; pdf: string | null }; missed: number[] }>());
  const verify = async (id: string, entry: Entry, pictures: Record<number, string>, sent: { item: string | null; pdf: string | null }, problem: string, missed: number[] = []) => {
    let answer = await readGoods(names(entry)).catch(() => null); if (!answer?.ok) answer = await readGoods(names(entry)).catch(() => null);
    const item = answer?.ok ? answer.held.find((one) => one.kind === 'item') ?? null : null, file = answer?.ok ? answer.held.find((one) => one.kind === 'pdf') ?? null : null;
    const verdict = verdictOf(sent, answer?.ok ? { item: item && shape('item', item.content), pdf: file && shape('pdf', file.content) } : null, { item: entry.item?.saved ?? '', pdf: entry.pdf.saved });
    if (verdict === 'unknown') { pending.current.set(id, { entry, pictures, sent, missed }); return patch(id, (one) => ({ ...one, sent: pictures, state: 'unsure', said: '저장되었는지 확인하지 못했습니다. 연결을 확인한 뒤 ‘서버에서 결과 확인’을 눌러 주세요.' })); }
    pending.current.delete(id);
    const good = { item: sent.item !== null && item && shape('item', item.content) === sent.item ? item : null, pdf: sent.pdf !== null && file && shape('pdf', file.content) === sent.pdf ? file : null };
    for (const held of [good.item, good.pdf]) if (held) { fresh.current.add(`${held.kind}/${held.key}`); if (held.kind === 'item') known.current.items.add(held.key); else { known.current.pdfs.add(held.key); const sha = str(held.content.shared.source_sha256); if (sha) known.current.files[sha] = held.key; } }
    const words = { saved: '초안으로 저장했고, 서버에서 다시 읽어 확인했습니다.', partial: `일부만 저장되었습니다 (${good.item ? '상품 정보' : 'PDF 판본'}). ${problem} 다시 누르면 나머지를 저장합니다.`, conflict: `다른 창에서 먼저 바뀌어 덮어쓰지 않았습니다. 이 화면의 내용을 복사해 둔 뒤 상품을 다시 열어 주세요.`, none: `저장되지 않았습니다. ${problem}` };
    patch(id, (one) => ({ ...one, sent: pictures, entry: verdict === 'saved' || verdict === 'partial' ? settle(one.entry, good, new Map(Object.entries(pictures).map(([page, media]) => [Number(page), media]))) : one.entry, lost: missed.map((page) => page || 1), state: verdict === 'saved' ? missed.length ? 'short' : 'saved' : 'failed', said: verdict === 'saved' && missed.length ? `초안은 저장했지만 ${spokenPages(missed.map((page) => page || 1))} 그림은 만들지 못해 빠졌습니다. 다시 저장하면 그 그림만 다시 만듭니다.` : words[verdict] }));
  };
  const store = async (ids: string[]) => { if (saving.current) return; saving.current = true; setBusy(true); for (const id of ids) { const row = find(id); if (!row || row.state === 'unsure' || row.state === 'known' || row.state === 'broken' || row.state === 'reading' || row.entry.pdf.planned || row.entry.item?.planned || !isChanged(row.entry)) continue; await attempt(id); } saving.current = false; setBusy(false); };
  const lookAgain = async () => { setBusy(true); for (const [id, one] of [...pending.current]) await verify(id, one.entry, one.pictures, one.sent, '서버에 없습니다.', one.missed); setBusy(false); };
  const storeAll = () => store(latest.current.map((row) => row.entry.id)), storeRef = useRef(storeAll); storeRef.current = storeAll;
  const leaveFocus = () => { const to = back.current; setMode(to.mode); setStep(to.step); requestAnimationFrame(() => scrollTo(0, to.y)); }, leave = useRef(leaveFocus); leave.current = leaveFocus;
  useEffect(() => { const press = (event: KeyboardEvent) => { if (event.isComposing) return; if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void storeRef.current(); } if (event.key === 'Escape' && mode === 'focus' && !document.querySelector('dialog[open]')) leave.current(); }; addEventListener('keydown', press); return () => removeEventListener('keydown', press); }, [mode]);
  const publish = (list: Row[]) => { try { sessionStorage.setItem(justMade, JSON.stringify([...new Set(list.flatMap((row) => names(row.entry)))])); } catch { /* then nothing is chosen on the list */ } router.push('/studio/goods'); };
  const turn = (to: Mode) => { if (to === mode) return; if (to === 'focus') { back.current = { mode, step, y: scrollY }; if (step === 0 || step === 7) setStep(1); } setMode(to); setFilter('all'); scrollTo(0, 0); };

  // ---- The start: nothing is open yet.
  const intake = <div className={r.intake}><div className={r.start}>
    <DropZone many label="PDF 한 권 또는 여러 권" hint="PDF는 이 컴퓨터에서만 엽니다. 고른 내지 그림만 올라가고 PDF 원본은 서버로 보내지 않습니다. CSV와 product.json도 함께 넣을 수 있습니다." accept="application/pdf,.pdf,.csv,text/csv,.json,application/json,.txt,text/plain" disabled={busy || !listening} onFiles={(list) => void take(list)} />
    <label className={g.drop} data-folder><b>폴더 통째로</b><span>PDF와 등록 정보(product.json, Description_KO.txt, Cover.png)만 골라 읽습니다. Source 폴더와 압축 파일은 건너뜁니다.</span><em className={g.pickFile} aria-hidden>폴더 고르기</em><input type="file" multiple disabled={busy || !listening} {...{ webkitdirectory: '' }} onChange={(event) => { const list = [...event.currentTarget.files ?? []]; event.currentTarget.value = ''; if (list.length) void take(list); }} /></label></div>
    <div className={r.bar}><NativeSelect label="교재 시리즈" value={chosenSeries} data={[{ value: 'auto', label: '등록 정보와 파일 이름으로 찾기' }, { value: '', label: '시리즈 없음' }, ...options.series]} onChange={(event) => setChosenSeries(event.currentTarget.value)} />
      <div className={r.row}><Button variant="default" onClick={() => { const entry = joinSeries(newEntry(nextId()), series.find((one) => one.key === chosenSeries) ?? null, null); setRows([...latest.current, { entry, state: 'ready', said: '', warn: [], sha: '', sent: {} }]); setAt(latest.current.length - 1); }}>파일 없이 직접 입력</Button>
        <NativeSelect aria-label="다이어리 PDF 언어 추가" value="" data={[{ value: '', label: '다이어리에 PDF 언어 추가…' }, ...diaries.map((one) => ({ value: one.key, label: one.name }))]} onChange={(event) => { const { value } = event.currentTarget; if (!value) return; const blank = newEntry(nextId()), entry = { ...blank, item: null, key: value, language: 'ja', pdf: { ...blank.pdf, content: { ...blank.pdf.content, shared: { ...blank.pdf.content.shared, all_colours: true } } } }; setRows([...latest.current, { entry, state: 'ready', said: '', warn: [], sha: '', sent: {} }]); setAt(latest.current.length - 1); }} />
        <Link className={s.studioActionQuiet} href={`${studioGoodsPath('collection', 'x').replace(/\/collection\/x$/, '')}#new`}>새 시리즈 만들기</Link></div></div></div>;
  const told = (notes.length > 0 || skipped.length > 0) && <section className={r.note} role="status">{notes.map((line) => <p key={line}>{line}</p>)}{skipped.length > 0 && <details><summary>등록에 쓰지 않은 파일 {skipped.length}개 (서버로 보내지 않았습니다)</summary><ul>{skipped.slice(0, 60).map((one) => <li key={one.path}>{one.path} · {one.why}</li>)}</ul></details>}</section>;
  const [find2, setFind] = useState(''), lines = waiting.filter((one) => !find2 || `${one.name} ${one.key} ${one.edition}`.toLowerCase().includes(find2.toLowerCase())), drafts = lines.filter((one) => one.draft);
  if (!now) return <div className={r.flow} data-register="start"><div className={r.title}><div><h1>상품 등록</h1><p>PDF를 넣거나, 쓰던 초안을 이어 쓰세요. 저장해도 방문자에게는 보이지 않습니다.</p></div></div>
    {missing && <p className={r.note} role="alert">찾는 상품이 없습니다. 아래 목록에서 골라 주세요.</p>}
    {left && <section className={r.note} data-register-left><p><b>저장하지 않은 작업 {left.rows.length}개가 이 브라우저에 있습니다.</b> {new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(new Date(left.at))}에 쓰던 내용입니다. 새로 고른 내지가 있으면 그 PDF만 다시 넣으면 됩니다.</p><div className={r.row}><Button size="xs" onClick={() => { setRows(left.rows.map((row) => ({ ...row, entry: { ...row.entry, id: nextId() } }))); setAt(0); setLeft(null); }}>이어 쓰기</Button><Button size="xs" variant="default" onClick={() => { try { localStorage.removeItem(memory); } catch { /* it stays */ } setLeft(null); }}>이 기록 지우기</Button></div></section>}
    {intake}{told}
    <section className={r.box}><div className={r.boxHead}><h2>쓰던 초안 <small>{drafts.length}개</small></h2><TextInput aria-label="상품 찾기" placeholder="상품명 또는 주소 이름" value={find2} onChange={(event) => setFind(event.currentTarget.value)} /></div>
      {drafts.length ? <ul className={r.list}>{drafts.slice(0, 30).map((one) => <li key={one.key}><Link href={`${studioRegisterPath}?edit=${one.key}`} prefetch={false}><b>{one.name}</b><small>{one.edition} · {one.key}</small></Link><span className={r.tag} data-tone="draft">{one.status}</span></li>)}</ul> : <p className={r.empty}>이어 쓸 초안이 없습니다.</p>}</section>
    <section className={r.box}><div className={r.boxHead}><h2>기존 상품으로 시작</h2><small>문구와 분류만 가져옵니다. 구매 주소, 확인 표시, 예약은 가져오지 않습니다.</small></div>
      {lines.some((one) => one.copy) ? <ul className={r.list}>{lines.filter((one) => one.copy).slice(0, find2 ? 30 : 5).map((one) => <li key={one.key}><span><b>{one.name}</b><small>{one.edition} · {one.status}</small></span><Link className={s.studioActionQuiet} href={`${studioRegisterPath}?copy=${one.key}`} prefetch={false} aria-label={`${one.name} 복제해서 새 초안 만들기`}>복제</Link></li>)}</ul> : <p className={r.empty}>아직 등록한 상품이 없습니다.</p>}</section></div>;

  // ---- One product, in any of the four ways.
  const { entry } = now, lock = locked(now), problems = wrongs(entry), lacking = gaps(entry, seriesOf), spoken = spokenIn(entry, seriesOf), done = Math.round(100 * (1 - Math.min(lacking.length, 12) / 12));
  const src = (row: Row, page: number, media: string | null) => (media ? mediaPath(media, 320) : thumbs[`${row.sha}:${page}`] ?? null), coverOf = (row: Row) => { const own = row.entry; if (!own.item) return src(row, own.pages[0]?.page ?? 1, own.pages[0]?.media ?? null); return own.cover === 'pdf' ? thumbs[`${row.sha}:1`] ?? null : own.cover === 'file' ? null : str(own.item.content.shared.cover_media) ? mediaPath(str(own.item.content.shared.cover_media), 320) : null; };
  const titleOf = (own: Entry) => (own.item ? str(own.item.content[mainOf(own)]?.title) || str(own.item.content.ko.title) : diaries.find((one) => one.key === own.key)?.name) || own.file || '이름 없는 상품';
  const cell = (row: Row, field: FieldDef, spokenAs: Code, table = false): ReactNode => {
    const own = row.entry, id = own.id, frozen = locked(row) || (field.side === 'row' && (own.pdf.stored || (field.name === 'key' && (!!own.item?.stored || !own.item)))), wrong = wrongs(own).find((one) => one.id === field.id && (own.raw[field.id] || textOf(own, field, spokenAs))), ground = own.auto?.[field.spoken ? `${field.id}.${spokenAs}` : field.id]?.from, label = `${field.label}${field.spoken && !table ? ` (${codeNames[spokenAs]})` : ''}`;
    const shared = { ...(table ? { 'aria-label': `${titleOf(own)} ${field.label}` } : { label, description: ground ? `${ground}에서 자동으로 넣었습니다.${field.help ? ` ${field.help}` : ''}` : field.help }), disabled: frozen, error: wrong?.text, 'data-field': field.id };
    const text = textOf(own, field, spokenAs), change = (event: { currentTarget: { value: string } }) => put(id, field, event.currentTarget.value, spokenAs), focus = () => mark();
    if (field.kind === 'switch') return <Checkbox {...shared} checked={valueOf(own, field, spokenAs) === true} onChange={(event) => { mark(); put(id, field, event.currentTarget.checked); }} />;
    if (field.kind === 'select') return <NativeSelect {...shared} value={text} data={[...((field.id === 'row.language' && text) || field.id === 'pdf.sale_state' ? [] : [{ value: '', label: '고르지 않음' }]), ...optionsOf(field, options)]} onChange={(event) => { mark(); change(event); }} />;
    if (field.kind === 'long' || field.kind === 'lines') return <Textarea {...shared} autosize minRows={mode === 'focus' ? 8 : 2} value={text} onFocus={focus} onChange={change} />;
    return <TextInput {...shared} value={text} inputMode={field.kind === 'money' ? 'decimal' : field.kind === 'number' ? 'numeric' : undefined} autoCapitalize={field.side === 'row' ? 'none' : undefined} onFocus={focus} onChange={change} onPaste={table ? (event) => pasted(event, rows.indexOf(row), field.id) : undefined} />;
  };
  /** What only the operator can decide, with the answers ready; and what can be done about a missing picture. */
  const questions = (row: Row) => <>{(row.asks ?? []).map((ask) => <span key={ask.id} className={r.ask} data-ask={ask.id}><span>{ask.text}</span>{ask.choices.map((one) => <button key={one.value} type="button" disabled={locked(row)} onClick={() => reply(row, ask, one.value)}>{one.label}</button>)}</span>)}
    {(row.lost?.length ?? 0) > 0 && row.pdf && row.state !== 'drawing' && row.state !== 'saving' && <span className={r.ask}><button type="button" disabled={busy} data-redraw onClick={() => redraw(row)}>그림 다시 만들기 ({row.lost!.length})</button></span>}
    {row.state === 'reading' && /분석/.test(row.said) && <span className={r.ask}><button type="button" onClick={() => skip.current.add(row.entry.id)}>분석 건너뛰기</button></span>}</>;
  const tongues = entry.item && <div className={r.tabs} role="group" aria-label="쓰는 언어">{codes.map((each) => <button key={each} type="button" aria-pressed={code === each} onClick={() => setCode(each)}>{codeNames[each]}{spoken.includes(each) ? ' *' : ''}</button>)}</div>;
  const pagesPanel = <div className={r.flow} data-register-pages>
    <div className={r.row}><div className={r.cover}>{coverOf(now) ? <img src={coverOf(now)!} alt="표지" /> : <span>표지 없음</span>}</div><div className={r.flow}><p><b>{entry.file || 'PDF를 고르지 않았습니다'}</b></p><p className={r.dim}>{Number(entry.pdf.content.shared.pages ?? 0) ? `${Number(entry.pdf.content.shared.pages)}쪽 · ${str(entry.pdf.content.shared.paper) || '규격 모름'}` : '쪽 수는 파일에서 읽습니다.'}{entry.cover === 'pdf' ? ' · 표지는 1쪽에서 만듭니다' : entry.cover === 'file' ? ` · 표지: ${now.coverFile?.name ?? '그림 파일'}` : ''}</p>
      {entry.item && now.coverFile && <div className={r.row}><Button size="xs" variant={entry.cover === 'file' ? 'filled' : 'default'} disabled={lock} onClick={() => edit(entry.id, (one) => ({ ...one, cover: 'file' }))}>{now.coverFile.name} 쓰기</Button><Button size="xs" variant={entry.cover === 'pdf' ? 'filled' : 'default'} disabled={lock} onClick={() => edit(entry.id, (one) => ({ ...one, cover: 'pdf' }))}>PDF 1쪽 쓰기</Button></div>}</div></div>
    <DropZone label={entry.file ? 'PDF 바꾸기 또는 다시 고르기' : 'PDF 고르기'} hint="이 컴퓨터에서만 엽니다. 다른 파일로 바꾸면 내지와 확인 표시를 다시 받습니다." accept="application/pdf,.pdf" disabled={lock} onFiles={([file]) => { queue.current = queue.current.then(() => look(entry.id, file, null)); }} />
    <div className={r.between}><b>공개할 내지 {entry.pages.length}쪽</b><small>이 순서대로 방문자에게 보입니다{Object.keys(now.why ?? {}).length ? '. 추천은 저장 전에 바꿀 수 있습니다' : ''}</small></div>
    {entry.pages.length > 0 && <ol className={r.pages}>{entry.pages.map((page, n) => { const picture = src(now, page.page, page.media), big = page.media ? mediaPath(page.media, 960) : picture; return <li key={`${page.page}-${page.media ?? ''}`} data-page-row={page.page}>{picture ? <button type="button" className={r.zoom} aria-label={`${page.page}쪽 크게 보기`} onClick={() => { setZoom(big); zoomed.current?.showModal(); }}><img src={picture} alt="" /></button> : <span className={r.noPicture}>그림 없음</span>}<span>{page.page}쪽{page.media ? '' : now.why?.[page.page] ? ` · 추천: ${now.why[page.page]}` : ' · 새로 고름'}</span><span className={r.row}><button type="button" disabled={lock || n === 0} aria-label={`${page.page}쪽을 앞으로`} onClick={() => { mark(); edit(entry.id, (one) => movePage(one, n, -1)); }}>←</button><button type="button" disabled={lock || n === entry.pages.length - 1} aria-label={`${page.page}쪽을 뒤로`} onClick={() => { mark(); edit(entry.id, (one) => movePage(one, n, 1)); }}>→</button><button type="button" disabled={lock} aria-label={`${page.page}쪽 빼기`} onClick={() => { mark(); edit(entry.id, (one) => ({ ...one, pages: one.pages.filter((_, at2) => at2 !== n) })); }}>빼기</button></span></li>; })}</ol>}
    {now.pdf ? <Button variant="default" disabled={lock} onClick={() => void view(now)}>{viewed?.id === entry.id ? '쪽 고르기 닫기' : '쪽 고르기'}</Button> : entry.pages.length > 0 && <p className={r.dim}>다른 쪽을 고르려면 같은 PDF를 다시 넣어 주세요. 쓰던 내용은 그대로입니다.</p>}
    {viewed?.id === entry.id && <PagePicker pdf={viewed.pdf} chosen={entry.pages.map((row) => row.page)} onToggle={(page) => { mark(); edit(entry.id, (one) => addPage(one, page)); void thumb(entry.id, viewed.pdf, [page]).then((lost) => { if (lost.length) patch(entry.id, (row) => ({ ...row, lost: [...new Set([...row.lost ?? [], ...lost])], state: row.state === 'ready' ? 'short' : row.state, said: `${page}쪽 그림을 만들지 못했습니다. 다시 만들거나 다른 쪽을 골라 주세요.` })); }); }} />}</div>;
  /** One video from 미디어 and the picture before it. Left alone, nothing is asked for. */
  const videoPanel = entry.item && <fieldset className={r.video} disabled={lock} data-register-video><legend>영상</legend>{!media ? <p className={r.dim}>미디어 목록을 읽지 못했습니다. 지금 고른 영상은 그대로입니다.</p> : fieldsOf('item').filter((field) => field.key === 'video_media' || field.key === 'video_poster_media').map((field) => { const now = str(entry.item!.content.shared[field.key]); return field.key === 'video_poster_media' && !now && !str(entry.item!.content.shared.video_media) ? null : <div key={field.key} data-field={`item.${field.key}`}><b>{field.label}</b><p className={r.dim}>{field.hint}</p><MediaPicker label={field.label} kind={field.kind === 'video' ? 'video' : 'image'} files={library} onFiles={(file) => setLibrary((all) => [file, ...all])} value={now ? [now] : []}
    onChange={(ids) => { mark(); edit(entry.id, (one) => (one.item ? { ...one, item: { ...one.item, content: { ...one.item.content, shared: { ...one.item.content.shared, [field.key]: ids[0] ?? null } } } } : one)); }} /></div>; })}</fieldset>;
  const price = Number(entry.pdf.content.shared.price_minor), priced = typeof entry.pdf.content.shared.price_minor === 'number', booth = entry.pdf.content.checked?.booth_price;
  const copies = <div className={r.copies}><b>판매처에 옮겨 적기</b><p className={r.dim}>판매처가 묻는 순서입니다. PDF와 옵션은 판매처에서 직접 등록합니다.</p><dl>{([['상품명', entry.item ? str(entry.item.content[code]?.title) : titleOf(entry)], ['소개', entry.item ? str(entry.item.content[code]?.summary) : ''], ['가격 (USD)', priced ? dollars(price) : ''], ['가격 (JPY)', typeof booth === 'number' ? String(booth) : '']] as const).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ? <><span>{value}</span><CopyButton value={value} label={label} /></> : <small>아직 없음</small>}</dd></div>)}</dl></div>;
  const jump = (to: number) => { setStep(to); if (mode === 'all') document.getElementById(`step-${to}`)?.scrollIntoView(); else { if (mode === 'table') setMode('steps'); scrollTo(0, 0); } };
  const review = <div className={r.flow} data-register-review><div className={r.readout}><b>{titleOf(entry)}</b><p>{entry.item ? '상품과 ' : ''}{goodsName(entry.language)} PDF · {priced ? (price ? `$${dollars(price)}` : '무료') : '가격 없음'} · 내지 {entry.pages.length}쪽</p></div>
    {[...problems, ...lacking].length ? <ul className={r.review}>{[...problems.map((one) => ({ ...one, hard: true })), ...lacking.map((one) => ({ ...one, hard: false }))].map((one) => <li key={one.id + one.text}><button type="button" onClick={() => jump(one.step)}><span>{one.hard ? '고쳐야 저장됩니다: ' : '공개 전에 필요: '}{one.text}</span><small>{steps[one.step]} ›</small></button></li>)}</ul> : <p>공개에 필요한 내용이 모두 채워졌습니다.</p>}
    <p className={r.dim}>초안은 이 내용이 비어 있어도 저장할 수 있습니다. 공개는 다음 화면에서 상품명·판본·가격·수량을 확인한 뒤에만 됩니다.</p>
    <div className={r.row}><Button disabled={busy || lacking.length > 0 || problems.length > 0 || isChanged(entry) || (!entry.pdf.draft && !entry.item?.draft)} onClick={() => publish([now])}>이 상품 공개 확인하기</Button>{entry.pdf.stored && <Link className={s.studioActionQuiet} href={studioGoodsPath('pdf', pdfKey(entry.key, entry.language))}>PDF 판본 세부 · 이력</Link>}{entry.item?.stored && <Link className={s.studioActionQuiet} href={studioGoodsPath('item', entry.key)}>상품 세부 · 예약 · 비공개</Link>}</div>{isChanged(entry) && <p className={r.dim}>먼저 초안을 저장해 주세요.</p>}</div>;
  const card = (n: number) => <article key={n} id={`step-${n}`} className={r.card} data-step={n}><div className={r.between}><h2><span className={r.no}>0{n + 1}</span>{steps[n]}</h2>{mode === 'all' && n < 7 && <button type="button" className={r.link} onClick={() => { back.current = { mode: 'all', step: n, y: scrollY }; setStep(n); setMode('focus'); scrollTo(0, 0); }}>집중 편집 ↗</button>}</div>
    {(n === 1 || n === 5 || n === 0) && tongues}{n === 1 && !entry.item && <p>다이어리의 이름과 소개는 기존 상품에서 관리합니다. 내지 설명은 PDF 판본 세부에서 씁니다.</p>}{n === 2 && <>{pagesPanel}{videoPanel}</>}
    <div className={r.grid}>{shownFields(entry, n).map((field) => <div key={field.id + (field.spoken ? code : '')} className={field.wide ? r.wide : undefined}>{cell(now, field, code)}</div>)}</div>
    {n === 4 && <>{str(entry.pdf.content.shared.sale_url) && !problems.some((one) => one.id === 'pdf.sale_url') && <p><a href={str(entry.pdf.content.shared.sale_url)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">구매 주소 열어 보기 ↗</a> <span className={r.dim}>{str(entry.pdf.content.checked?.sale_seen) ? `${str(entry.pdf.content.checked?.sale_seen)}에 확인함` : '아직 확인하지 않음'}</span></p>}{copies}</>}
    {n === 5 && entry.item && <div className={r.readout}><b>{str(entry.item.content[code]?.meta_title) || `${str(entry.item.content[code]?.title) || '상품명'} · coconenne`}</b><p>{str(entry.item.content[code]?.meta_description) || str(entry.item.content[code]?.summary) || '비우면 한 문장 소개를 씁니다.'}</p></div>}
    {n === 6 && <p className={r.dim}>저장은 언제나 비공개 초안입니다. 구매 주소나 가격, PDF를 바꾸면 그에 대한 확인 표시는 지워집니다.</p>}{n === 7 && review}</article>;
  const preview = <div className={r.preview}><div className={r.stage}>{coverOf(now) ? <img src={coverOf(now)!} alt="" /> : <span>표지 없음</span>}</div><p><span className={r.tag}>{entry.item ? '상품' : '다이어리'}</span> <small>{goodsName(entry.language)} PDF</small></p><h3>{entry.item ? str(entry.item.content[code]?.title) || '상품명을 입력하세요' : titleOf(entry)}</h3><p>{entry.item ? str(entry.item.content[code]?.summary) || '한 문장 소개를 작성해 보세요.' : ''}</p><hr /><p className={r.between}><small>Gumroad</small><b>{priced ? (price ? `$${dollars(price)}` : '무료') : '가격 없음'}</b></p></div>;
  const marks = (n: number) => (problems.some((one) => one.step === n) ? '!' : lacking.some((one) => one.step === n) ? '·' : '✓'), list = rows.filter((row) => row.state !== 'known' && row.state !== 'broken');
  const state = rows.some((row) => row.state === 'unsure') ? '확인 불가' : rows.some((row) => row.state === 'saving') ? '저장 중' : unsaved.length ? `저장 안 됨 ${unsaved.length}개` : rows.some((row) => row.state === 'reading') ? 'PDF 읽는 중' : rows.some((row) => row.state === 'drawing') ? '그림 만드는 중' : '모두 저장됨';
  const choose = (next: Set<string>) => setPicked(next), applyPrice = () => { if (cents(bulk) === null) return; mark(); for (const row of latest.current) if (picked.has(row.entry.id) && !locked(row)) edit(row.entry.id, (one) => write(one, fieldOf('pdf.price_minor'), bulk, 'ko')); };
  const ready = list.filter((row) => !isChanged(row.entry) && (row.entry.pdf.draft || row.entry.item?.draft) && !gaps(row.entry, seriesOf).length);
  const sheet = () => { const link = document.createElement('a'), own = (row: Row, id: string) => textOf(row.entry, fieldOf(id), mainOf(row.entry)); link.href = URL.createObjectURL(new Blob([goodsCsv(list.map((row) => [row.entry.file, own(row, 'item.volume'), row.entry.key, row.entry.item ? own(row, 'item.title') : titleOf(row.entry), row.entry.item ? own(row, 'item.summary') : '', own(row, 'pdf.price_minor'), own(row, 'pdf.sale_url'), row.entry.pages.map((page) => page.page).join(' ')]))], { type: 'text/csv' })); link.download = 'coconenne-goods.csv'; link.click(); URL.revokeObjectURL(link.href); };
  const table = <div className={r.box}><div className={r.boxHead}><div><h2>일괄 편집 <small>{rows.length}개</small></h2><p>표에서 고치거나 스프레드시트의 칸을 복사해 붙여 넣으세요.</p></div><div className={r.row}><b>{picked.size}개 선택</b><TextInput aria-label="바꿀 가격 (USD)" placeholder="3.99" value={bulk} className={r.price} onChange={(event) => setBulk(event.currentTarget.value)} /><Button variant="default" disabled={!picked.size || cents(bulk) === null || busy} onClick={applyPrice}>선택한 {picked.size}개 가격 바꾸기</Button><Button variant="default" disabled={!undos || busy} onClick={takeBack}>실행 취소</Button><Button variant="default" onClick={sheet}>CSV로 받기</Button></div></div>
    <div className={r.scroll}><table className={r.table}><thead><tr><th><input type="checkbox" aria-label="모두 선택" checked={picked.size === rows.length && rows.length > 0} onChange={(event) => choose(new Set(event.currentTarget.checked ? rows.map((row) => row.entry.id) : []))} /></th><th>표지</th><th>상품명</th><th>PDF 언어</th><th>USD</th><th>Gumroad 주소</th><th>JPY</th><th>상태</th><th>편집</th></tr></thead>
      <tbody>{rows.map((row, line) => { const own = row.entry, need = gaps(own, seriesOf).length; return <tr key={own.id} data-register-row={own.key} data-state={row.state} data-current={line === at || undefined} onFocus={() => setAt(line)}><td><input type="checkbox" aria-label={`${titleOf(own)} 선택`} checked={picked.has(own.id)} onChange={(event) => { const next = new Set(picked); if (event.currentTarget.checked) next.add(own.id); else next.delete(own.id); choose(next); }} /></td><td>{coverOf(row) ? <img src={coverOf(row)!} alt="" /> : '–'}</td>{columns.map((name) => <td key={name} data-column={name}>{name === 'item.title' && !own.item ? titleOf(own) : cell(row, fieldOf(name), mainOf(own), true)}</td>)}<td className={r.status}>{stateNames[row.state] || (isChanged(own) ? '저장 안 됨' : '저장됨')}<small>{need ? `공개 전 ${need}개` : '준비됨'}</small>{row.said && <small>{row.said}</small>}{row.warn.map((one) => <small key={one} data-warn>{one}</small>)}{questions(row)}</td><td className={r.status}><button type="button" className={r.link} onClick={() => { setAt(line); setStep(0); setMode('steps'); scrollTo(0, 0); }}>열기 ›</button>{!own.pdf.stored && known.current.pdfs.has(pdfKey(own.key, own.language)) && row.pdf && <button type="button" className={r.link} disabled={busy} onClick={() => void replaceStored(row)}>등록된 상품에서 교체</button>}<button type="button" className={r.link} disabled={busy} aria-label={`${titleOf(own)} 목록에서 빼기`} onClick={() => { setRows(latest.current.filter((one) => one.entry.id !== own.id)); setAt(0); }}>빼기</button></td></tr>; })}</tbody></table></div></div>;
  const main = mode === 'table' ? table : <div className={r.workspace} data-mode={mode}>{mode !== 'focus' && <nav className={r.left} aria-label="등록 단계"><p className={r.between}><b>공개 준비</b><span>{done}%</span></p><progress max={100} value={done} aria-label="공개 준비" />{steps.map((name, n) => <button key={name} type="button" aria-current={n === step ? 'step' : undefined} onClick={() => jump(n)}><small>0{n + 1}</small>{name}<b data-mark={marks(n)}>{n === 7 ? '›' : marks(n)}</b></button>)}</nav>}
    <div className={r.flow}>{mode === 'all' ? <><div className={r.between}><b>표시 항목</b><NativeSelect aria-label="항목 필터" value={filter} data={[{ value: 'all', label: '전체' }, { value: 'empty', label: '공개 전에 필요한 것' }, { value: 'wrong', label: '고쳐야 하는 것' }]} onChange={(event) => setFilter(event.currentTarget.value)} /></div>{steps.map((_, n) => n).filter((n) => filter === 'all' || (filter === 'wrong' ? problems : lacking).some((one) => one.step === n)).map(card)}{filter !== 'all' && !(filter === 'wrong' ? problems : lacking).length && <p className={r.note}>해당하는 항목이 없습니다.</p>}</> : card(step)}</div>
    <aside className={r.right} aria-label="실시간 미리보기"><h2>실시간 미리보기</h2>{preview}</aside></div>;
  return <div className={r.flow} data-register={mode}>
    <div className={r.title}><div><h1>상품 등록</h1><p>{{ steps: '항목을 따라 입력하고 공개 전 내용을 확인하세요.', all: '모든 항목을 한 화면에서 편집하세요.', table: '한 번에 여러 상품의 정보를 고치세요.', focus: '한 가지 작업에 집중하세요. Esc로 돌아갑니다.' }[mode]}</p></div><div className={r.row}><span className={r.dim} data-register-state role="status">{state}</span>{mode === 'focus' && <Button variant="default" onClick={leaveFocus}>← 돌아가기</Button>}<Button className={r.narrowOnly} variant="default" onClick={() => previewed.current?.showModal()}>미리보기</Button><Button variant="default" onClick={() => { if (mode === 'focus') setMode('steps'); jump(7); setStep(7); }}>검수하기</Button></div></div>
    <div className={r.bar}><div className={r.tabs} role="group" aria-label="편집 방식">{modes.map(([name, label]) => <button key={name} type="button" aria-pressed={mode === name} onClick={() => turn(name)}>{label}</button>)}</div><NativeSelect aria-label="편집할 상품" value={String(Math.min(at, rows.length - 1))} data={rows.map((row, n) => ({ value: String(n), label: `${n + 1}  ${titleOf(row.entry)} · ${goodsName(row.entry.language)}` }))} onChange={(event) => { setAt(Number(event.currentTarget.value)); void viewed?.pdf.close(); setViewed(null); }} /></div>
    {mode === 'focus' && <div className={r.bar}><b>집중할 항목</b><NativeSelect aria-label="집중할 항목" value={String(step)} data={steps.slice(0, 7).map((name, n) => ({ value: String(n), label: name }))} onChange={(event) => setStep(Number(event.currentTarget.value))} /></div>}
    {told}{mode !== 'table' && (now.said || now.warn.length > 0 || (now.asks?.length ?? 0) > 0) && <div className={r.note} role={now.state === 'failed' || now.state === 'unsure' || now.state === 'broken' || now.state === 'short' ? 'alert' : 'status'} data-row-state={now.state}>{now.said && <p>{now.said}</p>}{now.warn.map((line) => <p key={line}>확인해 주세요: {line}</p>)}{questions(now)}{!entry.pdf.stored && known.current.pdfs.has(pdfKey(entry.key, entry.language)) && now.pdf && <Button size="xs" variant="default" disabled={busy} onClick={() => void replaceStored(now)}>등록된 상품에서 교체</Button>}</div>}
    {main}
    {mode !== 'focus' && <details className={r.more}><summary>상품 더 넣기</summary>{intake}</details>}
    <div className={r.actions}><div className={r.row}>{mode === 'steps' && step > 0 ? <Button variant="default" onClick={() => jump(step - 1)}>← 이전</Button> : <CatalogReturn className={r.link}>상품 목록</CatalogReturn>}<span className={r.dim}>{lacking.length ? `공개 전 ${lacking.length}개 남음` : '공개 준비됨'}</span></div>
      <div className={r.row}>{rows.some((row) => row.state === 'unsure') && <Button variant="default" disabled={busy} onClick={() => void lookAgain()}>서버에서 결과 확인</Button>}{rows.length > 1 && ready.length > 0 && !unsaved.length && <Button variant="default" disabled={busy} onClick={() => publish(ready)}>준비된 {ready.length}개 공개 확인하기</Button>}<Button variant={mode === 'steps' ? 'default' : 'filled'} loading={busy} disabled={!unsaved.length} onClick={() => void storeAll()}>{unsaved.length > 1 ? `초안 ${unsaved.length}개 저장` : '초안 저장'}</Button>{mode === 'steps' && step < 7 && <Button onClick={() => jump(step + 1)}>다음 단계 ›</Button>}</div></div>
    <dialog ref={zoomed} className={r.dialog} aria-label="내지 크게 보기" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}><form method="dialog"><Button type="submit" size="xs" variant="default">닫기</Button></form>{zoom && <img src={zoom} alt="내지" />}</dialog>
    <dialog ref={previewed} className={r.dialog} aria-label="미리보기"><form method="dialog"><Button type="submit" size="xs" variant="default">닫기</Button></form>{preview}</dialog></div>;
}
const goodsName = (language: string) => optionsOf(fieldOf('row.language'), { series: [], categories: [] }).find((one) => one.value === language)?.label ?? language;
