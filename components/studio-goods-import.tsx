'use client';

import { Button, Checkbox, NativeSelect, TextInput, Textarea } from '@mantine/core';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { addGoods, storedGoods, type NewGoods, type Stored } from '@/app/[locale]/studio/goods-actions';
import { DropZone, PagePicker, pagePicture } from '@/components/studio-pages';
import { openPdf, pdfProblem, smallPicture, type OpenPdf } from '@/components/studio-pdf';
import { SendError } from '@/components/studio-picture';
import { checkOfferUrl } from '@/lib/commerce/offers';
import { answerNames, answersOn } from '@/lib/goods/book';
import { cents, diaryOf, dollars, firstPages, goodsCsv, readGoodsCsv, scriptsIn, volumeKey, volumeOf, type CsvRow } from '@/lib/goods/import';
import { justMade } from '@/lib/goods/board';
import { resultOf, settled, stages, stateWords, unfinishedOf, type ImportState, type Stage, type Unfinished } from '@/lib/goods/import-state';
import { itemKeyOk, pdfKey } from '@/lib/goods/keys';
import g from '@/app/studio-goods.module.css';
import s from '@/app/site.module.css';

type Code = 'ko' | 'en' | 'ja';
export type ImportSeries = { key: string; name: string; titles: Partial<Record<Code, string>>; explanation: Code | null };
export type ImportProps = { series: ImportSeries[]; diaries: { key: string; name: string }[]; languages: { value: string; label: string }[]; /** Fingerprints of files already registered. */ files: Record<string, string>; items: string[]; pdfs: string[] };
type State = ImportState;
/** What the operator wrote for one file, and the pictures already sent for it: kept in this browser by the file's fingerprint. */
type Kept = { name?: string; target: string; volume: string; key: string; title: string; summary: string; price: string; url: string; pages: number[]; sent: Record<string, string> };
type Row = Kept & { /** The step it is at, or stopped at. */ stage: Stage | null; id: number; file: File; name: string; state: State; said: string; sha: string; total: number; paper: string; thumbs: Record<number, string>; colour: string; warn: string[]; mainOf?: string };
const volumeTitle: Record<Code, (title: string, n: string) => string> = { ko: (title, n) => `${title} ${n}권`, en: (title, n) => `${title} Volume ${n}`, ja: (title, n) => `${title} 第${n}巻` };
const memory = (scope: string) => `cn-goods-import:${scope}`;
const memories = 'cn-goods-import:';
/** Turned away before anything was written. Every other failure may hide a draft that was stored. */
const refused = ['CN_SESSION_EXPIRED', 'CN_MFA_REQUIRED', 'CN_ADMIN_REQUIRED', 'CN_CONTENT_INVALID'];
const recall = (scope: string): Record<string, Kept> => { try { return JSON.parse(localStorage.getItem(memory(scope)) ?? '{}') as Record<string, Kept>; } catch { return {}; } };

export function GoodsImport({ series, diaries, languages, files, items, pdfs }: ImportProps) {
  const [where, setWhere] = useState<'series' | 'diary'>('series'), [chosenSeries, setSeries] = useState(series[0]?.key ?? ''), mine = series.find((one) => one.key === chosenSeries) ?? null;
  const [language, setLanguage] = useState<string>(series[0]?.explanation ?? 'ko'), [price, setPrice] = useState(''), [selling, setSelling] = useState(true), [sure, setSure] = useState({ original: false, licence: false, sale: false });
  const [rows, setRows] = useState<Row[]>([]), [csv, setCsv] = useState<CsvRow[]>([]), [said, setSaid] = useState<string[]>([]), [busy, setBusy] = useState(false), [picking, setPicking] = useState<{ id: number; pdf: OpenPdf } | null>(null);
  /** Names of the drafts made since this page was opened: the list chooses these, and no other draft. */
  const made = useRef(new Set<string>()), remember = (names: string[]) => { for (const name of names) made.current.add(name); try { sessionStorage.setItem(justMade, JSON.stringify([...made.current])); } catch { /* then nothing is chosen on the list */ } };
  const latest = useRef(rows), serial = useRef(0), queue = useRef<Promise<void>>(Promise.resolve()), known = useRef({ files: { ...files }, items: new Set(items), pdfs: new Set(pdfs) }), stop = useRef(false);
  latest.current = rows;
  const scope = where === 'series' ? `${chosenSeries}:${language}` : `diary:${language}`, code: Code = mine?.explanation ?? 'ko';
  const change = (id: number, next: Partial<Row>) => { latest.current = latest.current.map((row) => (row.id === id ? { ...row, ...next } : row)); setRows(latest.current); };
  useEffect(() => { const ask = (event: BeforeUnloadEvent) => { if (busy) event.preventDefault(); }; addEventListener('beforeunload', ask); return () => removeEventListener('beforeunload', ask); }, [busy]);
  // Written down as it is typed, so the same files can be taken up again after the window was closed.
  useEffect(() => { if (!rows.some((row) => row.sha)) return; const all = recall(scope); for (const row of rows) if (row.sha && row.state !== 'known' && row.state !== 'extra') { if (row.state === 'done') { delete all[row.sha]; continue; } const { name, target, volume, key, title, summary, price: own, url, pages, sent } = row; all[row.sha] = { name, target, volume, key, title, summary, price: own, url, pages, sent }; } try { localStorage.setItem(memory(scope), JSON.stringify(all)); } catch { /* a full store only loses the resume */ } }, [rows, scope]);
  // Files that were taken up in this browser and never became a draft. What is registered by now is forgotten.
  const [left, setLeft] = useState<Unfinished[]>([]);
  useEffect(() => { const found: Unfinished[] = []; try { for (const name of Object.keys(localStorage).filter((one) => one.startsWith(memories))) { const scope2 = name.slice(memories.length), all = recall(scope2); found.push(...unfinishedOf(all, scope2, files)); const open = Object.fromEntries(Object.entries(all).filter(([sha]) => !(sha in files))); if (Object.keys(open).length) localStorage.setItem(name, JSON.stringify(open)); else localStorage.removeItem(name); } } catch { /* no memory, nothing to tell */ } setLeft(found); }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, with what was registered when the page was made
  const forget = () => { try { for (const name of Object.keys(localStorage).filter((one) => one.startsWith(memories))) localStorage.removeItem(name); } catch { /* it stays */ } setLeft([]); };
  useEffect(() => () => { for (const row of latest.current) for (const src of Object.values(row.thumbs)) URL.revokeObjectURL(src); }, []);

  const titleOf = (volume: string) => (mine && volume ? volumeTitle[code](mine.titles[code] ?? mine.name, volume) : '');
  const withCsv = (row: Pick<Row, 'name'> & Partial<Row>, list: readonly CsvRow[]): Partial<Row> => { const found = list.find((entry) => entry.file === row.name); if (!found) return {};
    const volume = found.volume ? String(found.volume) : row.volume ?? ''; return { ...(found.volume ? { volume, key: mine ? volumeKey(mine.key, found.volume) : row.key, title: titleOf(volume) } : {}), ...(found.key ? { key: found.key } : {}), ...(found.title ? { title: found.title } : {}), ...(found.summary ? { summary: found.summary } : {}), ...(found.price !== null ? { price: dollars(found.price) } : {}), ...(found.url ? { url: found.url } : {}), ...(found.pages.length ? { pages: found.pages } : {}) }; };
  const read = async (id: number) => {
    const row = latest.current.find((one) => one.id === id);
    if (!row) return;
    let pdf: OpenPdf | null = null;
    try {
      change(id, { state: 'reading', said: 'PDF를 여는 중입니다' });
      pdf = await openPdf(row.file);
      const base = { sha: pdf.sha256, total: pdf.pages, paper: pdf.paper }, before = known.current.files[pdf.sha256], twin = latest.current.find((one) => one.id !== id && one.sha === pdf!.sha256);
      if (before) return change(id, { ...base, state: 'known', said: `이미 ${before}(으)로 등록한 파일입니다. 다시 저장하지 않습니다.` });
      if (twin) return change(id, { ...base, state: 'known', said: `${twin.name}과(와) 내용이 같은 파일입니다.` });
      const main = where === 'diary' && latest.current.find((one) => one.id !== id && one.target === row.target && row.target && one.sha && one.state !== 'extra' && one.state !== 'known');
      if (main) return change(id, { ...base, state: 'extra', said: main.total === pdf.pages ? `같은 판본의 다른 색상입니다. 쪽수가 ${main.name}과(와) 같습니다.` : `같은 판본인데 쪽수가 다릅니다 (${pdf.pages}쪽, ${main.name}은 ${main.total}쪽). 파일을 확인해 주세요.`, warn: main.total === pdf.pages ? [] : ['쪽수 다름'] });
      const kept = recall(scope)[pdf.sha256], own = () => latest.current.find((one) => one.id === id)?.pages ?? [], asked = own(), pages = (kept?.pages ?? (asked.length ? asked : where === 'diary' ? [1, ...firstPages(pdf.pages, 4)] : firstPages(pdf.pages))).filter((page) => page <= pdf!.pages), thumbs: Record<number, string> = {}, warn: string[] = [];
      let text = '';
      for (const page of new Set([1, ...pages])) { change(id, { said: `${page}쪽 그림을 만드는 중입니다` }); thumbs[page] = await smallPicture(pdf, page, 84); const words = await pdf.text(page); text += words; const answers = answersOn(await pdf.rows(page), page); if (pages.includes(page) && answers !== 'none' && answers !== 'mention') warn.push(answers === 'answers' ? `${page}쪽이 정답 쪽으로 보입니다` : `${page}쪽: ${answerNames[answers]}`); }
      const found = scriptsIn(text);
      if (language in found && !found[language as Code]) warn.push(`${languages.find((one) => one.value === language)?.label} 글자가 거의 없습니다. PDF 언어를 확인해 주세요`);
      change(id, { ...base, ...(kept ?? {}), name: row.name, pages: own().length && !kept ? own() : pages, thumbs, warn, state: 'ready', said: kept ? '전에 쓰던 내용을 이어서 불러왔습니다.' : '' });
    } catch (error) { change(id, { state: 'failed', said: pdfProblem(error) }); } finally { await pdf?.close(); }
  };
  const take = async (list: File[]) => {
    const sheets = list.filter((file) => /\.csv$/i.test(file.name)), books = list.filter((file) => /\.pdf$/i.test(file.name)), other = list.length - sheets.length - books.length, notes: string[] = other ? [`PDF와 CSV가 아닌 파일 ${other}개는 넣지 않았습니다.`] : [];
    let sheetRows = csv;
    for (const sheet of sheets) { const { rows: found, problems } = readGoodsCsv(await sheet.text()); sheetRows = found; setCsv(found); notes.push(`CSV에서 ${found.length}줄을 읽었습니다.`, ...problems); latest.current = latest.current.map((row) => (row.state === 'done' || row.state === 'known' ? row : { ...row, ...withCsv(row, found) })); setRows(latest.current); }
    const fresh: Row[] = books.map((file) => {
      const name = file.name.normalize('NFC'), diary = where === 'diary' ? diaryOf(name) : null, volume = where === 'series' ? String(volumeOf(name) ?? '') : '', target = diary?.edition ?? '';
      const row = { id: serial.current += 1, file, name, state: 'reading' as State, said: '차례를 기다립니다', sha: '', total: 0, paper: '', thumbs: {}, warn: diary?.language && diary.language !== language ? ['파일 이름의 언어가 고른 언어와 다릅니다'] : [], colour: diary?.colour ?? '', target, volume, key: mine && volume ? volumeKey(mine.key, Number(volume)) : '', title: titleOf(volume), summary: '', price: '', url: '', pages: [], sent: {}, stage: null };
      return { ...row, ...withCsv(row, sheetRows) };
    });
    // The oatmeal file of a diary first: its pictures stand for the edition; the other colours are only compared with it.
    if (where === 'diary') fresh.sort((a, b) => a.target.localeCompare(b.target) || Number(b.colour === 'oatmeal') - Number(a.colour === 'oatmeal'));
    latest.current = [...latest.current, ...fresh]; setRows(latest.current); setSaid(notes);
    for (const row of fresh) queue.current = queue.current.then(() => read(row.id));
  };

  const wrong = (row: Row): string => {
    const cost = row.price || price, clash = rows.find((one) => one.id !== row.id && one.state !== 'known' && one.state !== 'extra' && (where === 'diary' ? one.target === row.target : one.key === row.key));
    if (where === 'diary' && !row.target) return '어느 다이어리인지 골라 주세요.';
    if (where === 'series' && !itemKeyOk(row.key)) return '주소 이름은 영문 소문자, 숫자, - 로 쓰고, 기존 상품이 쓰는 이름은 쓸 수 없습니다.';
    if (where === 'series' && !row.title.trim()) return '상품 이름을 써 주세요.';
    if (row.state !== 'done' && known.current.pdfs.has(pdfKey(where === 'diary' ? row.target : row.key, language))) return '이 상품에는 같은 언어의 PDF가 이미 등록되어 있습니다. 덮어쓰지 않습니다. 고치려면 등록된 판본을 여세요.';
    if (clash && row.state !== 'done') return `${clash.name}과(와) 같은 상품을 가리킵니다.`;
    if (!row.pages.length) return '공개할 내지를 골라 주세요.';
    if (row.pages.some((page) => page > row.total)) return '없는 쪽 번호가 있습니다.';
    if (row.url && !checkOfferUrl('gumroad', row.url).ok) return 'Gumroad 상품 주소가 아닙니다.';
    return cost && cents(cost) === null ? '가격은 3.99처럼 써 주세요.' : '';
  };
  const parentOf = (row: Row) => (where === 'diary' ? row.target : row.key), wantedOf = (row: Row) => (where === 'series' && !known.current.items.has(row.key) ? new Set([1, ...row.pages]).size : row.pages.length);
  const told = (row: Row) => ({ state: row.state, sent: Object.keys(row.sent).length, wanted: wantedOf(row) });
  /** What the database holds for these files; null for all of them when it could not be read, after a second try. */
  const ask = async (list: readonly Row[]): Promise<(Stored | null)[]> => {
    for (let turn = 0; turn < 2; turn += 1) { const answer = await storedGoods(list.map((row) => ({ key: pdfKey(parentOf(row), language), sha: row.sha }))).catch(() => null); if (answer?.ok) return answer.stored; }
    return list.map(() => null);
  };
  /** The state of a row from the database's answer; a draft that is there is known from now on, whoever made it. */
  const settle = (id: number, stored: Stored | null) => {
    const row = latest.current.find((one) => one.id === id)!, next = settled(stored, row.state);
    if (next.state === 'done') { const parent = parentOf(row), names = [...(where === 'series' && !items.includes(row.key) ? [`item/${row.key}`] : []), `pdf/${pdfKey(parent, language)}`]; known.current.files[row.sha] = parent; known.current.items.add(row.key); known.current.pdfs.add(pdfKey(parent, language)); remember(names); }
    if (next.state !== row.state || next.said) change(id, { state: next.state, ...(next.said ? { said: next.said } : {}), ...(next.state === 'done' ? { stage: null } : stored === 'none' ? { stage: 'draft' as const } : {}) });
  };
  const checkAll = async (which: (row: Row) => boolean) => { const list = latest.current.filter((row) => row.sha && which(row)); if (!list.length) return; const answers = await ask(list); list.forEach((row, at) => settle(row.id, answers[at])); };
  const save = async (id: number) => {
    const again = latest.current.find((one) => one.id === id)!;
    // Before a second try the database is asked: a draft whose answer got lost is there already.
    if (again.state === 'failed' || again.state === 'unsure') { change(id, { state: 'working', stage: 'check', said: '서버에 이미 저장되었는지 확인합니다' }); const [stored] = await ask([again]); if (stored !== 'none') return void (change(id, { state: 'failed' }), settle(id, stored)); }
    const row = latest.current.find((one) => one.id === id)!, isNew = where === 'series' && !known.current.items.has(row.key), parent = parentOf(row), sent = { ...row.sent };
    let pdf: OpenPdf | null = null, asked = false;
    try {
      change(id, { state: 'working', stage: 'read', said: 'PDF를 여는 중입니다' });
      pdf = await openPdf(row.file);
      if (pdf.sha256 !== row.sha) throw new SendError('파일이 그 사이 바뀌었습니다. 다시 넣어 주세요.');
      const wanted = isNew ? [...new Set([1, ...row.pages])] : row.pages;
      change(id, { stage: 'pictures' });
      for (const [at, page] of wanted.entries()) if (!sent[page]) { sent[page] = (await pagePicture(pdf, page, parent, (text) => change(id, { said: `그림 ${at + 1}/${wanted.length} · ${text}` }))).id; change(id, { sent: { ...sent } }); }
      const cost = row.price || price, amount = cost ? cents(cost) : null, code2 = code, title = row.title.trim(), summary = row.summary.trim(), next: NewGoods[] = [];
      if (isNew) next.push({ kind: 'item', key: row.key, content: { shared: { collection: mine!.key, ...(row.volume ? { volume: Number(row.volume) } : {}), cover_media: sent[1], ...(amount === 0 ? { free: true } : {}) },
        ko: code2 === 'ko' ? { title, summary } : { title: volumeTitle.ko(mine!.titles.ko ?? mine!.name, row.volume || '1') }, ...(code2 === 'ko' ? {} : { [code2]: { title, summary } }) } });
      next.push({ kind: 'pdf', key: pdfKey(parent, language), content: { shared: { pages: row.total, paper: row.paper, page_media: row.pages.map((page) => sent[page]), page_numbers: row.pages.map(String), sale_state: selling ? 'on_sale' : 'preparing', currency: 'USD', ...(amount === null ? {} : { price_minor: amount }), ...(row.url ? { sale_url: row.url } : {}),
        ...(where === 'diary' ? { all_colours: true, ...(row.colour ? { colour: row.colour } : {}) } : {}), original_ok: sure.original, licence_ok: sure.licence, sale_ok: sure.sale && !!row.url && amount !== null, source_name: row.name.slice(0, 200), source_sha256: row.sha }, ko: {} } });
      change(id, { stage: 'draft', said: '초안을 저장하는 중입니다' });
      asked = true;
      const done = await addGoods(next);
      if (!done.ok) { if (refused.includes(done.code)) asked = false; throw new SendError(done.message); }
      known.current.files[row.sha] = parent; known.current.items.add(row.key); known.current.pdfs.add(pdfKey(parent, language));
      remember(next.map((entry) => `${entry.kind}/${entry.key}`));
      change(id, { state: 'done', stage: null, said: '초안으로 저장했습니다.' });
    } catch (error) {
      const text = error instanceof SendError ? error.message : error instanceof TypeError || (error as Error)?.message === 'send' ? `인터넷 연결이 끊겨 멈췄습니다.${Object.keys(sent).length ? ' 이미 올린 그림은 다시 올리지 않습니다.' : ''}` : pdfProblem(error);
      // The request to save went out and no clear answer came back, or the name is taken: only the database knows by whom. Not a failure before it is asked.
      let stored: Stored | null = 'none';
      if (asked) { change(id, { stage: 'check', sent, said: '서버의 답을 받지 못해, 저장되었는지 확인합니다' }); [stored] = await ask([row]); }
      change(id, { state: 'failed', sent, said: text }); if (asked) settle(id, stored);
    } finally { await pdf?.close(); }
  };
  const going = rows.filter((row) => (row.state === 'ready' || row.state === 'failed') && row.sha && !wrong(row)), broken = rows.filter((row) => row.state === 'failed'), unsure = rows.filter((row) => row.state === 'unsure');
  const run = async (list: Row[]) => { setBusy(true); stop.current = false; for (const row of list) { if (stop.current) break; await save(row.id); } await checkAll((row) => row.state === 'done' || row.state === 'unsure'); setBusy(false); };
  const pick = async (row: Row) => { if (picking) { await picking.pdf.close(); setPicking(null); if (picking.id === row.id) return; } try { setPicking({ id: row.id, pdf: await openPdf(row.file) }); } catch (error) { change(row.id, { said: pdfProblem(error) }); } };
  const toggle = async (row: Row, page: number) => { const now = latest.current.find((one) => one.id === row.id)!, on = now.pages.includes(page); change(row.id, { pages: on ? now.pages.filter((one) => one !== page) : [...now.pages, page] }); if (!on && !now.thumbs[page] && picking) { const src = await smallPicture(picking.pdf, page, 84); change(row.id, { thumbs: { ...latest.current.find((one) => one.id === row.id)!.thumbs, [page]: src } }); } };
  const many = (state: State) => rows.filter((row) => row.state === state).length, set = (row: Row, key: 'title' | 'summary' | 'price' | 'url' | 'key') => ({ value: row[key], disabled: busy || row.state === 'done' || row.state === 'unsure', onChange: (event: { currentTarget: { value: string } }) => change(row.id, { [key]: event.currentTarget.value }) });
  const template = () => { const link = document.createElement('a'), text = goodsCsv(rows.filter((row) => row.state !== 'known' && row.state !== 'extra').map((row) => [row.name, row.volume, row.key, row.title, row.summary, row.price || price, row.url, row.pages.join(' ')])); link.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' })); link.download = 'coconenne-goods.csv'; link.click(); URL.revokeObjectURL(link.href); };
  const fixed = rows.length > 0;
  const results = rows.map((row) => resultOf(told(row))), tally = (one: ReturnType<typeof resultOf>) => results.filter((result) => result === one).length;
  return <div className={`${s.stack} ${g.fit}`} data-goods-import>
    {left.length > 0 && !fixed && <section className={s.note} data-unfinished><p><b>끝내지 못한 파일이 {left.length}개 있습니다.</b> 상품 초안은 만들어지지 않았습니다. 같은 곳을 고르고 같은 PDF를 다시 넣으면 쓰던 내용과 이미 올린 그림을 이어서 씁니다.</p><ul>{left.slice(0, 20).map((one) => <li key={one.scope + one.sha}>{one.name} · {one.sent ? `그림 ${one.sent}장까지 올림` : '아직 올린 것 없음'}</li>)}</ul>{left.length > 20 && <p>그 밖에 {left.length - 20}개</p>}<Button size="xs" variant="default" onClick={forget}>이 기록 지우기</Button></section>}
    <section className={s.card}><h2>1. 어디에 등록하나요</h2><div className={g.form}>
      <NativeSelect label="등록할 곳" value={where} disabled={fixed} data={[{ value: 'series', label: '교재 시리즈의 새 권' }, { value: 'diary', label: '기존 다이어리에 PDF 언어 추가' }]} onChange={(event) => setWhere(event.currentTarget.value as typeof where)} />
      {where === 'series' && (series.length ? <NativeSelect label="시리즈" value={chosenSeries} disabled={fixed} data={series.map((one) => ({ value: one.key, label: one.name }))} onChange={(event) => { const { value } = event.currentTarget; setSeries(value); setLanguage(series.find((one) => one.key === value)?.explanation ?? 'ko'); }} /> : <p>먼저 <Link href="/studio/goods">시리즈를 만들어 주세요</Link>.</p>)}
      <NativeSelect label="PDF 언어" description={where === 'series' ? '교재는 설명 언어를 고릅니다.' : undefined} value={language} disabled={fixed} data={languages} onChange={(event) => setLanguage(event.currentTarget.value)} />
      <TextInput label="기본 가격 (달러)" description="파일마다 따로 쓸 수도 있습니다." inputMode="decimal" placeholder="3.99" value={price} onChange={(event) => setPrice(event.currentTarget.value)} />
      <div className={`${g.wide} ${s.stack}`}><Checkbox label="판매 중으로 등록 (끄면 ‘준비 중’ 초안으로 남습니다)" checked={selling} onChange={(event) => setSelling(event.currentTarget.checked)} />
        <Checkbox label="모두 Gumroad에 올린 최종 PDF입니다" checked={sure.original} onChange={(event) => { const { checked } = event.currentTarget; setSure((now) => ({ ...now, original: checked })); }} /><Checkbox label="이용 조건(라이선스)이 이 상품들에도 맞습니다" checked={sure.licence} onChange={(event) => { const { checked } = event.currentTarget; setSure((now) => ({ ...now, licence: checked })); }} />
        <Checkbox label="구매 주소를 모두 열어 상품과 가격이 맞는지 확인했습니다" checked={sure.sale} onChange={(event) => { const { checked } = event.currentTarget; setSure((now) => ({ ...now, sale: checked })); }} /><p className={s.meta}>확인하지 못한 항목은 비워 두세요. 초안으로 저장한 뒤 상품마다 확인할 수 있고, 확인하기 전에는 공개되지 않습니다.</p></div></div></section>
    <section className={s.card}><h2>2. PDF 넣기</h2><DropZone many label="PDF 여러 개와 CSV를 여기에 끌어다 놓으세요" hint="PDF는 이 컴퓨터에서만 엽니다. 고른 내지 그림만 올라가고 PDF 파일은 서버에 올라가지 않습니다." accept="application/pdf,.pdf,.csv,text/csv" disabled={busy || (where === 'series' && !mine)} onFiles={(list) => void take(list)} />
      {said.map((line) => <p key={line} role="status" className={s.meta}>{line}</p>)}{rows.length > 0 && <div className={g.strip}><Button size="xs" variant="default" onClick={template}>지금 목록을 CSV로 받기</Button></div>}</section>
    {rows.length > 0 && <section className={s.card}><h2>3. 확인하고 저장하기</h2><p role="status" data-import-count>파일 {rows.length}개 · 준비 {many('ready')} · 초안 저장 {tally('success')} · 일부만 저장 {tally('partial')} · 실패 {tally('failure')}{unsure.length ? ` · 확인 불가 ${unsure.length}` : ''} · 이미 등록 {many('known')}{many('extra') ? ` · 다른 색상 ${many('extra')}` : ''}{many('reading') ? ` · 읽는 중 ${many('reading')}` : ''}</p><progress max={rows.length} value={rows.length - many('reading') - many('ready') - many('working')} aria-label="전체 진행" style={{ width: '100%' }} />
      <ul className={g.rows}>{rows.map((row) => { const stopWord = row.state === 'ready' || row.state === 'failed' ? (row.sha ? wrong(row) : '') : '', locked = busy || row.state === 'done' || row.state === 'unsure'; return <li key={row.id} data-import-row={row.name} data-state={row.state} data-result={resultOf(told(row)) ?? undefined}><div className={g.head}><p><b>{row.name}</b>{row.total > 0 && <span className={s.meta}> · {row.total}쪽 · {row.paper}</span>}</p><p className={g.state} data-tone={row.state === 'failed' || row.state === 'unsure' || stopWord ? 'wrong' : row.state === 'done' ? 'done' : undefined}>{stateWords(told(row))}{row.said ? ` · ${row.said}` : ''}</p></div>
        {row.stage && (row.state === 'working' || row.state === 'failed' || row.state === 'unsure') && <ol className={g.stages} aria-label="처리 단계">{stages.map(([stage, name], at) => { const here = stages.findIndex(([one]) => one === row.stage); return <li key={stage} data-at={at < here ? 'past' : at === here ? (row.state === 'working' ? 'now' : 'stopped') : 'next'} aria-current={at === here ? 'step' : undefined}>{name}{at < here ? ' 끝' : at === here ? (row.state === 'working' ? ' 중' : '에서 멈춤') : ''}</li>; })}</ol>}
        {stopWord && <p role="alert" className={g.state} data-tone="wrong">{stopWord}</p>}{row.warn.map((line) => <p key={line} className={g.state} data-tone="wrong">확인해 주세요: {line}</p>)}
        {row.sha && row.state !== 'known' && row.state !== 'extra' && <><div className={g.form}>{where === 'diary' ? <NativeSelect label="다이어리" value={row.target} disabled={locked} data={[{ value: '', label: '고르지 않음' }, ...diaries.map((one) => ({ value: one.key, label: one.name }))]} onChange={(event) => change(row.id, { target: event.currentTarget.value })} /> : <>
            <TextInput label="권 번호" inputMode="numeric" value={row.volume} disabled={locked} onChange={(event) => { const volume = event.currentTarget.value.replace(/\D/g, '').slice(0, 3), auto = row.title === titleOf(row.volume) || !row.title; change(row.id, { volume, key: mine && volume ? volumeKey(mine.key, Number(volume)) : row.key, ...(auto ? { title: titleOf(volume) } : {}) }); }} /><TextInput label="주소 이름" {...set(row, 'key')} />
            <TextInput label={`상품 이름 (${{ ko: '한국어', en: '영어', ja: '일본어' }[code]})`} maxLength={120} {...set(row, 'title')} /><Textarea className={g.wide} label={`한 문장 소개 (${{ ko: '한국어', en: '영어', ja: '일본어' }[code]})`} autosize maxLength={600} {...set(row, 'summary')} /></>}
            <TextInput label="가격 (달러)" placeholder={price || '3.99'} {...set(row, 'price')} /><TextInput label="Gumroad 주소" inputMode="url" {...set(row, 'url')} /></div>
          <div className={g.strip}>{row.pages.map((page) => <figure key={page} style={{ margin: 0 }}>{row.thumbs[page] && <img src={row.thumbs[page]} alt="" />}<figcaption className={s.meta}>{page}쪽</figcaption></figure>)}</div>
          <div className={g.strip}><Button size="xs" variant="default" disabled={locked} onClick={() => void pick(row)}>{picking?.id === row.id ? '쪽 고르기 닫기' : `공개할 쪽 고르기 (${row.pages.length}쪽)`}</Button><Button size="xs" variant="default" disabled={locked} onClick={() => { latest.current = latest.current.filter((one) => one.id !== row.id); setRows(latest.current); }}>목록에서 빼기</Button></div>
          {picking?.id === row.id && <PagePicker pdf={picking.pdf} chosen={row.pages} onToggle={(page) => void toggle(row, page)} />}</>}
        {row.state === 'done' && <p><Link href={`/studio/goods/pdf/${pdfKey(where === 'diary' ? row.target : row.key, language)}`} prefetch={false}>저장한 초안 열기</Link></p>}</li>; })}</ul>
      <div className={g.strip}><Button loading={busy} disabled={!going.length} onClick={() => void run(going)}>{going.length}개를 초안으로 저장</Button>{broken.length > 0 && !busy && <Button variant="default" onClick={() => { const unread = broken.filter((row) => !row.sha); for (const row of unread) queue.current = queue.current.then(() => read(row.id)); void run(broken.filter((row) => row.sha && !wrong(row))); }}>실패한 파일만 다시</Button>}{unsure.length > 0 && !busy && <Button variant="default" onClick={async () => { setBusy(true); await checkAll((row) => row.state === 'unsure'); setBusy(false); }}>서버에서 결과 확인</Button>}{busy && <Button variant="default" onClick={() => { stop.current = true; }}>이 파일까지만 하고 멈추기</Button>}{many('done') > 0 && !busy ? <Link href="/studio/goods" data-publish-new>방금 저장한 {many('done')}개 확인하고 공개하기</Link> : <Link href="/studio/goods">상품 등록 목록으로</Link>}</div>
      <p className={s.meta}>저장한 초안은 방문자에게 보이지 않습니다. 목록 화면에는 방금 저장한 것만 골라져 있고, 확인한 뒤 공개합니다. 창을 닫았다면 같은 파일을 다시 넣으세요. 쓰던 내용과 이미 올린 그림을 이어서 씁니다.</p></section>}
  </div>;
}
