'use client';

import { Button, Checkbox, NativeSelect, Select, Textarea, TextInput } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { createProductRow } from '@/app/studio/products/actions';
import { CopyButton } from '@/components/copy-button';
import { uploadProductFile } from '@/components/studio-upload';
import { applySuggestion, duplicateSuggestions, parseFilename, suggestCover, type Suggestion, type SuggestField } from '@/lib/admin/filename';
import {
  coverIssue, detailFields, diaryFields, doubleMapped, draftIssues, emptyDetails, issueFields, pdfIssue, type CategoryRow, type ProductDraft,
} from '@/lib/admin/products';
import { urlExample } from '@/lib/commerce/readiness';
import s from '@/app/site.module.css';

type Step = 'pending' | 'done' | 'failed' | 'skipped';
type Row = ProductDraft & {
  key: number; cover: string | null; pdf: string | null;
  /** A mapping suggested from file names stays unconfirmed until the operator confirms it; a file chosen by hand is confirmed. */
  pdfConfirmed: boolean; coverConfirmed: boolean;
  /** Fields the operator typed or chose: suggestions never overwrite them. */
  edited: SuggestField[];
  /** The filename suggestion applied to this row, and suggestions that differed from a manual value. */
  suggestion?: Suggestion; kept: { field: SuggestField; mine: string; suggested: string }[]; cleared?: string;
  id?: string; slug?: string; create: Step; coverStep: Step; pdfStep: Step; message?: string;
};
type Picked = { key: string; file: File };

const newRequest = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : '');
const blank = (key: number): Row => ({ key, request: newRequest(), category: '', title: '', description: '', price: '', order: '',
  ...emptyDetails, cover: null, pdf: null, pdfConfirmed: false, coverConfirmed: false, edited: [], kept: [],
  create: 'pending', coverStep: 'pending', pdfStep: 'pending' });
const sizeText = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`);
const stepText: Record<Step, string> = { pending: '대기', done: '완료', failed: '실패', skipped: '없음' };
const fieldName: Record<SuggestField, string> = {
  category: '분류', duration: '기간', dated: '날짜', yearFrom: '시작 연도', monthFrom: '시작 월', yearTo: '끝 연도', monthTo: '끝 월', colour: '색상',
  issueYear: '연도', issueMonth: '월호',
};
const suggestFields: SuggestField[] = ['category', ...detailFields];
const isEmpty = (row: Row) => !row.id && !row.pdf && !row.cover && !row.title.trim() && !row.category && detailFields.every((field) => !row[field]);

/** Final values of a row in words (the review table). */
function finalText(row: Row, categoryName: string | undefined) {
  const parts = [categoryName ?? '분류 없음'];
  if (row.dated) parts.push(row.dated === 'dated' ? '날짜 있음' : '날짜 없음');
  if (row.yearFrom) parts.push(row.monthFrom ? `${row.yearFrom}.${row.monthFrom}~${row.yearTo}.${row.monthTo}` : `${row.yearFrom}${row.yearTo && row.yearTo !== row.yearFrom ? `~${row.yearTo}` : ''}년`);
  if (row.duration) parts.push(`${row.duration}개월`);
  if (row.colour) parts.push(`색상 ${row.colour}`);
  if (row.issueMonth) parts.push(row.issueYear ? `${row.issueYear}년 ${row.issueMonth}월호` : `${row.issueMonth}월호`);
  return parts.join(' · ');
}

/** The full public URL of a saved product, with a copy button. */
function SavedUrl({ slug }: { slug: string }) {
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);
  const url = `${origin}/products/${slug}`;
  return <span className={s.savedUrl}><code>{url}</code><CopyButton value={url} label="상품 주소" /></span>;
}

/** A local preview of a chosen cover (object URL; nothing is uploaded to show it). */
function Thumb({ src, name }: { src: string | undefined; name: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- local object URL preview, not an optimisable asset
  return src ? <img src={src} alt={`표지 미리보기: ${name}`} className={s.coverThumb} /> : null;
}

/** Category select, the shared fields and the kind-specific details. Shared by single and bulk rows. */
function RowFields({ row, categories, locked, update }: {
  row: Row; categories: readonly CategoryRow[]; locked: boolean; update: (patch: Partial<Row>) => void;
}) {
  const category = categories.find((item) => item.code === row.category);
  const options = [{ value: '', label: '분류 선택' }, ...categories.filter((item) => item.status === 'active' || item.code === row.category)
    .map((item) => ({ value: item.code, label: `${item.name} (${item.code})` }))];
  const field = (name: (typeof detailFields)[number], label: string, description?: string) =>
    <TextInput label={label} value={row[name]} onChange={(e) => update({ [name]: e.currentTarget.value })} inputMode={name === 'colour' ? undefined : 'numeric'}
      maxLength={name === 'colour' ? 40 : 4} description={description} />;
  return <>
    <div className={s.accountFields}>
      <NativeSelect label="분류" data={options} value={row.category} disabled={locked}
        onChange={(event) => {
          const next = categories.find((item) => item.code === event.currentTarget.value)?.kind;
          // Details the new kind cannot carry are cleared, and the row says so.
          const drop = [...(next === 'diary' ? [] : diaryFields), ...(next === 'workbook' ? [] : issueFields)].filter((name) => row[name] !== '');
          update({ category: event.currentTarget.value, ...Object.fromEntries(drop.map((name) => [name, ''])),
            cleared: drop.length ? `분류를 바꿔 ${drop.map((name) => fieldName[name]).join(', ')} 값을 지웠습니다.` : undefined });
        }}
        description={row.slug ? '주소 고정 · 분류·제목을 바꿔도 유지' : row.category ? `형식 ${urlExample(row.category)} · 번호는 저장 때` : '분류가 주소 앞부분이 됩니다'} />
      <TextInput label="제목" value={row.title} onChange={(e) => update({ title: e.currentTarget.value })} disabled={locked} maxLength={200} />
      <TextInput label="가격(원)" value={row.price} onChange={(e) => update({ price: e.currentTarget.value })} disabled={locked} inputMode="numeric" description="비워 두면 가격 미정" />
      <TextInput label="표시 순서" value={row.order} onChange={(e) => update({ order: e.currentTarget.value })} disabled={locked} inputMode="numeric" description="작을수록 앞 (기본 1000)" />
    </div>
    <Textarea label="소개" value={row.description} onChange={(e) => update({ description: e.currentTarget.value })} disabled={locked} autosize minRows={2} maxLength={2000}
      description="공개하려면 소개가 필요합니다." />
    {row.cleared && <p className={s.meta} role="status">{row.cleared}</p>}
    {category?.kind === 'diary' && <fieldset className={s.fieldset} disabled={locked}>
      <legend>다이어리 정보 (선택 · 주소에는 들어가지 않음)</legend>
      <div className={s.accountFields}>
        <NativeSelect label="날짜" value={row.dated} onChange={(e) => update({ dated: e.currentTarget.value })}
          data={[{ value: '', label: '정하지 않음' }, { value: 'dated', label: '날짜 있음' }, { value: 'undated', label: '날짜 없음' }]} />
        {field('duration', '기간(개월)', '1~60 · 날짜 범위와 맞아야 함')}
        {field('colour', '색상')}
      </div>
      <div className={s.accountFields}>
        {field('yearFrom', '시작 연도', '날짜 있는 다이어리만')}
        {field('monthFrom', '시작 월', '월을 알 때만 (끝 월과 함께)')}
        {field('yearTo', '끝 연도', '비우면 한 해')}
        {field('monthTo', '끝 월')}
      </div>
    </fieldset>}
    {category?.kind === 'workbook' && <fieldset className={s.fieldset} disabled={locked}>
      <legend>월호 정보 (선택 · 주소에는 들어가지 않음)</legend>
      <div className={s.accountFields}>
        {field('issueMonth', '월호(월)', '1~12')}
        {field('issueYear', '연도', '내용에 연도가 적힌 경우만')}
      </div>
    </fieldset>}
    {category?.kind === 'font' && <p className={s.meta}>폰트 분류는 파일·라이선스 절차가 준비될 때까지 ‘준비 중’으로만 둘 수 있고 공개·판매할 수 없습니다.</p>}
  </>;
}

/** What the file name suggested for this row, what needs checking, and suggestions kept back. */
function SuggestionPanel({ row, duplicate, reapply, locked }: { row: Row; duplicate: boolean; reapply: () => void; locked: boolean }) {
  const suggestion = row.suggestion;
  if (!suggestion) return null;
  const warnings = [...suggestion.warnings, ...(duplicate ? ['다른 파일과 같은 분류·정보로 제안됨 (중복 확인)'] : [])];
  return <div className={s.suggestion} role="group" aria-label="파일 이름 제안">
    <p className={s.meta}><strong>파일 이름</strong> <code>{suggestion.file}</code></p>
    <p className={s.meta}>제안: {suggestion.notes.length ? suggestion.notes.join(' · ') : '없음'} <span className={s.scope}>제안일 뿐이며 아래 입력값이 최종 값입니다</span></p>
    {warnings.length > 0 && <ul className={s.checklist} aria-label="확인 필요">{warnings.map((text) => <li key={text}><span aria-hidden="true">! </span>확인 필요: {text}</li>)}</ul>}
    {row.kept.length > 0 && <ul className={s.checklist} aria-label="직접 입력한 값 유지">{row.kept.map((item) =>
      <li key={item.field}>직접 입력한 {fieldName[item.field]} ‘{item.mine || '빈 값'}’ 유지 (파일 이름 제안: {item.suggested})</li>)}</ul>}
    {!locked && <div><Button size="xs" variant="subtle" color="gray" onClick={reapply}>파일 이름 다시 적용</Button></div>}
  </div>;
}

/**
 * Product registration (DEC-052, DEC-053, DEC-054), single or bulk. The URL is allocated by the database
 * on the first successful save (/products/{category}-{sequence}); there is no slug input and file names
 * never decide it. File names may *suggest* a category and details (lib/admin/filename.ts) and a
 * PDF–cover pairing; suggestions never overwrite values typed by the operator, every suggested mapping
 * must be confirmed, and the batch is confirmed once more before saving. The server action and the
 * database validate the final values again. Each row carries a request id generated once in this
 * browser: a retry repeats only unfinished steps and the database returns the product it already made.
 * Nothing is published here; new products are drafts.
 */
export function ProductRegistration({ mode, categories, disabled = false }: { mode: 'single' | 'bulk'; categories: readonly CategoryRow[]; disabled?: boolean }) {
  const router = useRouter();
  const single = mode === 'single';
  const [rows, setRows] = useState<Row[]>(() => (single ? [blank(1)] : [blank(1), blank(2)]));
  const [pdfs, setPdfs] = useState<Picked[]>([]);
  const [covers, setCovers] = useState<Picked[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState('');

  const [thumbs, setThumbs] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    const map = new Map(covers.map((item) => [item.key, URL.createObjectURL(item.file)]));
    setThumbs(map);
    return () => { for (const url of map.values()) URL.revokeObjectURL(url); };
  }, [covers]);
  const analysis = useMemo(() => pdfs.map((item) => parseFilename(item.file.name, categories)), [pdfs, categories]);
  const duplicates = useMemo(() => duplicateSuggestions(analysis), [analysis]);
  const duplicateOf = (row: Row) => { const index = pdfs.findIndex((item) => item.key === row.pdf); return index >= 0 && duplicates[index] && !!row.suggestion; };

  const changed = () => { setReviewed(false); setConfirmed(false); };
  /** A manual edit: the fields become the operator's and suggestions stop touching them. */
  const update = (key: number, patch: Partial<Row>) => {
    setRows((all) => all.map((row) => {
      if (row.key !== key) return row;
      const typed = (Object.keys(patch) as string[]).filter((name): name is SuggestField => (suggestFields as string[]).includes(name));
      return { ...row, ...patch, edited: [...new Set([...row.edited, ...typed])], kept: row.kept.filter((item) => !typed.includes(item.field)) };
    }));
    changed();
  };
  /** Applies the file-name suggestion of a row's PDF, keeping manual values (reported in `kept`). */
  const suggested = (row: Row, file: File | null): Row => {
    if (!file) return { ...row, suggestion: undefined, kept: [] };
    const suggestion = parseFilename(file.name, categories);
    const current = Object.fromEntries(suggestFields.map((name) => [name, row[name]])) as Record<SuggestField, string>;
    const { patch, kept } = applySuggestion(current, new Set(row.edited), suggestion);
    return { ...row, ...patch, suggestion, kept, cleared: undefined };
  };
  const pick = (list: FileList | null, prefix: string) => [...(list ?? [])].map((file, index) => ({ key: `${prefix}${index}:${file.name}`, file }));
  const pdfFile = (key: string | null) => pdfs.find((item) => item.key === key)?.file ?? null;
  const coverFile = (key: string | null) => covers.find((item) => item.key === key)?.file ?? null;
  const categoryOf = (row: Row) => categories.find((item) => item.code === row.category);

  /** Bulk: one row per PDF not yet used, with its file-name suggestion and a suggested cover, all unconfirmed. */
  const rowsFromNames = () => {
    setRows((all) => {
      const used = new Set(all.map((row) => row.pdf));
      const kept = all.filter((row) => !isEmpty(row));
      let next = Math.max(0, ...all.map((row) => row.key));
      const coverNames = covers.map((item) => item.file.name);
      const takenCovers = new Set(kept.map((row) => row.cover));
      const added = pdfs.filter((item) => !used.has(item.key)).map((item) => {
        const pair = suggestCover(item.file.name, coverNames);
        const cover = pair.index !== null && !takenCovers.has(covers[pair.index].key) ? covers[pair.index].key : null;
        if (cover) takenCovers.add(cover);
        return suggested({ ...blank(++next), pdf: item.key, cover, pdfConfirmed: false, coverConfirmed: false }, item.file);
      });
      const result = [...kept, ...added];
      return result.length ? result : [blank(++next)];
    });
    changed();
  };

  const twicePdf = doubleMapped(rows.map((row) => row.pdf));
  const twiceCover = doubleMapped(rows.map((row) => row.cover));
  const problems = (row: Row) => {
    const category = categoryOf(row);
    const list = row.id ? [] : draftIssues(row, category?.kind, category?.status === 'archived').map((issue) => issue.message);
    if (!row.id && !row.request) list.push('이 브라우저에서 요청 번호를 만들 수 없음');
    const cover = coverIssue(coverFile(row.cover)); if (cover) list.push(cover);
    const pdf = pdfIssue(pdfFile(row.pdf)); if (pdf) list.push(pdf);
    if (row.cover && twiceCover.has(row.cover)) list.push('같은 표지를 두 상품에 연결');
    if (row.pdf && twicePdf.has(row.pdf)) list.push('같은 PDF를 두 상품에 연결');
    if (row.pdf && !row.pdfConfirmed && row.pdfStep !== 'done') list.push('PDF 연결 확인 필요');
    if (row.cover && !row.coverConfirmed && row.coverStep !== 'done') list.push('표지 연결 확인 필요');
    return list;
  };
  const blocking = rows.some((row) => problems(row).length > 0);
  const unfinished = (row: Row) => row.create !== 'done' || (row.cover && row.coverStep !== 'done') || (row.pdf && row.pdfStep !== 'done');

  const save = async () => {
    if (running || blocking || !reviewed || !confirmed) return;
    setRunning(true);
    let current = rows;
    const set = (key: number, patch: Partial<Row>) => { current = current.map((row) => (row.key === key ? { ...row, ...patch } : row)); setRows(current); };
    for (const original of rows) {
      let row = current.find((item) => item.key === original.key)!;
      if (!unfinished(row)) continue;
      if (row.create !== 'done') {
        // Same request id on every attempt: the database answers with the product it already made, if any.
        const created = await createProductRow({ request: row.request, category: row.category, title: row.title, description: row.description,
          price: row.price, order: row.order, ...Object.fromEntries(detailFields.map((name) => [name, row[name]])) })
          .catch(() => ({ ok: false as const, code: 'CN_UNKNOWN', message: '처리하지 못했습니다.' }));
        if (!created.ok) { set(row.key, { create: 'failed', message: created.message }); continue; }
        set(row.key, { create: 'done', id: created.id, slug: created.slug, message: undefined });
        row = current.find((item) => item.key === original.key)!;
      }
      for (const kind of ['cover', 'pdf'] as const) {
        const file = kind === 'cover' ? coverFile(row.cover) : pdfFile(row.pdf);
        const field = kind === 'cover' ? 'coverStep' : 'pdfStep';
        if (!file) { set(row.key, { [field]: 'skipped' }); continue; }
        if (row[field] === 'done') continue;
        const outcome = await uploadProductFile(row.slug!, kind, file, (text) => set(row.key, { message: `${kind === 'cover' ? '표지' : 'PDF'}: ${text}` }))
          .catch(() => ({ ok: false as const, message: '처리하지 못했습니다.' }));
        set(row.key, outcome.ok ? { [field]: 'done', message: undefined } : { [field]: 'failed', message: `${kind === 'cover' ? '표지' : 'PDF'}: ${outcome.message}` });
        row = current.find((item) => item.key === original.key)!;
      }
    }
    setRunning(false);
    const left = current.filter(unfinished).length;
    setNotice(left ? `${current.length - left}개 완료 · ${left}개 미완료. ‘실패한 항목 다시 시도’는 끝나지 않은 단계만 다시 실행하고, 이미 만든 상품과 주소는 그대로 씁니다.`
      : `${current.length}개 상품을 준비 중 상태로 등록했습니다. 공개는 상품 화면에서 따로 합니다.`);
    router.refresh();
  };

  const fileOptions = (list: Picked[]) => [{ value: '', label: '선택 안 함' }, ...list.map((item) => ({ value: item.key, label: `${item.file.name} (${sizeText(item.file.size)})` }))];
  const attempted = rows.some((row) => row.create !== 'pending');
  const step = (n: number) => (single ? '' : `${n}. `);

  return <div className={s.studioBody}>
    {!single && <section aria-labelledby="bulk-files" className={s.studioSection}>
      <h2 id="bulk-files" className={s.sectionTitle}>1. 파일 고르기와 이름 분석 <span className={s.scope}>파일 이름은 분류·정보와 표지 짝을 제안만 합니다. 모든 값과 연결은 직접 확인합니다.</span></h2>
      <div className={s.accountFields}>
        <label className={s.stack}>PDF 여러 개<input type="file" multiple accept="application/pdf,.pdf" disabled={running}
          onChange={(event) => { const picked = pick(event.currentTarget.files, 'p'); setPdfs(picked);
            setRows((all) => all.map((row) => (row.pdfStep === 'done' ? row : { ...row, pdf: null, pdfConfirmed: false, suggestion: undefined, kept: [] }))); changed(); }} /></label>
        <label className={s.stack}>표지 이미지 여러 개<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={running}
          onChange={(event) => { setCovers(pick(event.currentTarget.files, 'c'));
            setRows((all) => all.map((row) => (row.coverStep === 'done' ? row : { ...row, cover: null, coverConfirmed: false }))); changed(); }} /></label>
      </div>
      <p className={s.meta}>PDF {pdfs.length}개 · 표지 {covers.length}개 선택됨. 파일 이름을 바꾸거나 파일을 고치지 않으며, 파일은 저장할 때 이 브라우저에서 저장소로 바로 올라갑니다.</p>
      {pdfs.length > 0 && <div className={s.scroll}><table className={`${s.table} ${s.wrapTable}`} aria-label="파일 이름 분석">
        <thead><tr><th scope="col">파일 이름</th><th scope="col">제안</th><th scope="col">확인 필요</th><th scope="col">표지 짝 제안</th></tr></thead>
        <tbody>{pdfs.map((item, index) => {
          const result = analysis[index];
          const pair = suggestCover(item.file.name, covers.map((cover) => cover.file.name));
          const warnings = [...result.warnings, ...(duplicates[index] ? ['다른 파일과 같은 분류·정보로 제안됨 (중복 확인)'] : [])];
          return <tr key={item.key}>
            <th scope="row"><code>{item.file.name}</code></th>
            <td>{result.notes.length ? result.notes.join(' · ') : <span className={s.meta}>없음</span>}</td>
            <td>{warnings.length ? <ul className={s.checklist}>{warnings.map((text) => <li key={text}>{text}</li>)}</ul> : <span className={s.check}>없음</span>}</td>
            <td>{pair.index !== null ? <span className={s.thumbCell}><Thumb src={thumbs.get(covers[pair.index].key)} name={covers[pair.index].file.name} />{covers[pair.index].file.name}</span>
              : <span className={s.meta}>{pair.reason}</span>}</td>
          </tr>;
        })}</tbody>
      </table></div>}
      {pdfs.length > 0 && <div><Button size="xs" variant="default" disabled={running} onClick={rowsFromNames}>분석 결과로 상품 행 만들기</Button>
        <span className={s.scope}> 아직 행에 연결되지 않은 PDF마다 행을 만들고 제안을 채웁니다. 연결은 각 행에서 확인해야 합니다.</span></div>}
    </section>}

    <section aria-labelledby="bulk-rows" className={s.studioSection}>
      <h2 id="bulk-rows" className={s.sectionTitle}>{step(2)}상품 정보{single ? '와 파일' : '와 파일 연결'} <span className={s.scope}>‘준비 중’으로 등록되고 고객에게 보이지 않습니다</span></h2>
      <ol className={s.accountList}>{rows.map((row, index) => {
        const locked = !!row.id || running;
        const coverSrc = row.cover ? thumbs.get(row.cover) : undefined;
        return <li key={row.key} id={`product-row-${row.key}`} className={s.accountItem} aria-label={`상품 ${index + 1}`}>
          {row.slug && <p className={s.meta}>저장된 주소 <SavedUrl slug={row.slug} /></p>}
          <SuggestionPanel row={row} duplicate={duplicateOf(row)} locked={locked}
            reapply={() => { setRows((all) => all.map((item) => (item.key === row.key ? suggested(item, pdfFile(item.pdf)) : item))); changed(); }} />
          <RowFields row={row} categories={categories} locked={locked} update={(patch) => update(row.key, patch)} />
          {single ? <div className={s.accountFields}>
            <label className={s.stack}>PDF<input type="file" accept="application/pdf,.pdf" disabled={running || row.pdfStep === 'done'}
              onChange={(event) => { const picked = pick(event.currentTarget.files, 'p'); setPdfs(picked);
                setRows((all) => all.map((item) => (item.key === row.key ? suggested({ ...item, pdf: picked[0]?.key ?? null, pdfConfirmed: true }, picked[0]?.file ?? null) : item))); changed(); }} /></label>
            <label className={s.stack}>표지 이미지<input type="file" accept="image/jpeg,image/png,image/webp" disabled={running || row.coverStep === 'done'}
              onChange={(event) => { const picked = pick(event.currentTarget.files, 'c'); setCovers(picked); update(row.key, { cover: picked[0]?.key ?? null, coverConfirmed: true }); }} /></label>
            <Thumb src={coverSrc} name={coverFile(row.cover)?.name ?? ''} />
          </div> : <div className={s.accountFields}>
            <div className={s.stack}>
              <Select label="PDF" data={fileOptions(pdfs)} value={row.pdf ?? ''} disabled={running || row.pdfStep === 'done'} allowDeselect={false}
                onChange={(value) => { setRows((all) => all.map((item) => (item.key === row.key ? suggested({ ...item, pdf: value || null, pdfConfirmed: !!value }, pdfFile(value || null)) : item))); changed(); }} />
              {row.pdf && !row.pdfConfirmed && row.pdfStep !== 'done' && <Checkbox size="xs" label="제안된 PDF 연결 확인" checked={false}
                onChange={() => update(row.key, { pdfConfirmed: true })} />}
            </div>
            <div className={s.stack}>
              <Select label="표지" data={fileOptions(covers)} value={row.cover ?? ''} disabled={running || row.coverStep === 'done'} allowDeselect={false}
                onChange={(value) => update(row.key, { cover: value || null, coverConfirmed: !!value })} />
              {row.cover && !row.coverConfirmed && row.coverStep !== 'done' && <Checkbox size="xs" label="제안된 표지 연결 확인" checked={false}
                onChange={() => update(row.key, { coverConfirmed: true })} />}
              <Thumb src={coverSrc} name={coverFile(row.cover)?.name ?? ''} />
            </div>
          </div>}
          {!single && !row.id && <div><Button size="xs" variant="subtle" color="gray" disabled={running || rows.length === 1}
            onClick={() => { setRows((all) => all.filter((item) => item.key !== row.key)); changed(); }}>이 행 빼기</Button></div>}
        </li>;
      })}</ol>
      {!single && <div><Button size="xs" variant="default" disabled={running || rows.length >= 50}
        onClick={() => { setRows((all) => [...all, blank(Math.max(...all.map((row) => row.key)) + 1)]); changed(); }}>행 추가</Button></div>}
    </section>

    <section aria-labelledby="bulk-review" className={s.studioSection}>
      <h2 id="bulk-review" className={s.sectionTitle}>{step(3)}검토와 저장</h2>
      <div className={s.accountActions}>
        <Button size="xs" variant="default" onClick={() => { setNotice(''); setReviewed(true); setConfirmed(false); }} disabled={running}>검토하기</Button>
        <Button size="xs" onClick={save} disabled={disabled || running || !reviewed || !confirmed || blocking || !rows.some(unfinished)} loading={running}>
          {attempted && rows.some(unfinished) ? '실패한 항목 다시 시도' : '준비 중 상태로 저장'}</Button>
      </div>
      {reviewed && !blocking && rows.some(unfinished) && <Checkbox label="표의 최종 값과 파일 연결을 모두 확인했습니다 (파일 이름 제안은 확인 전에는 저장되지 않습니다)"
        checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} disabled={running} />}
      {notice && <p className={s.note} role="status">{notice}</p>}
      {disabled && <p className={s.meta}>검토용 합성 화면에서는 저장되지 않고 주소 번호도 정해지지 않습니다.</p>}
      {reviewed || attempted ? <div className={s.scroll}><table className={`${s.table} ${s.wrapTable}`} aria-label="검토">
        <thead><tr><th scope="col">상품</th><th scope="col">파일</th><th scope="col">파일 이름 제안</th><th scope="col">최종 값</th><th scope="col">검토</th>
          <th scope="col">등록·주소</th><th scope="col">표지·PDF 올리기</th></tr></thead>
        <tbody>{rows.map((row, index) => {
          const list = problems(row);
          const category = categoryOf(row);
          const warnings = [...(row.suggestion?.warnings ?? []), ...(duplicateOf(row) ? ['다른 파일과 같은 제안'] : []),
            ...row.kept.map((item) => `${fieldName[item.field]}: 직접 입력 유지`)];
          return <tr key={row.key}>
            <th scope="row">{row.title.trim() || `상품 ${index + 1}`}<span className={s.cellNote}>{category ? category.name : '분류 없음'}</span></th>
            <td>{pdfFile(row.pdf)?.name ?? <span className={s.meta}>PDF 없음</span>}<span className={s.cellNote}>{coverFile(row.cover)?.name ?? '표지 없음'}</span></td>
            <td>{row.suggestion ? <>{row.suggestion.notes.join(' · ') || '없음'}{warnings.length > 0 && <span className={s.cellNote}>확인 필요: {warnings.join(' / ')}</span>}</> : <span className={s.meta}>없음</span>}</td>
            <td>{finalText(row, category?.name)}{!row.id && <span className={s.cellNote}><a href={`#product-row-${row.key}`}>수정</a></span>}</td>
            <td>{list.length ? <ul className={s.checklist}>{list.map((text) => <li key={text}><span aria-hidden="true">✕ </span>{text}</li>)}</ul> : <span className={s.check}>✓ 저장 가능</span>}</td>
            <td>{stepText[row.create]}{row.slug ? <span className={s.cellNote}>/products/{row.slug}</span> : row.category && <span className={s.cellNote}>형식 {urlExample(row.category)}</span>}</td>
            <td>{row.cover ? stepText[row.coverStep] : '없음'} · {row.pdf ? stepText[row.pdfStep] : '없음'}{row.message && <span className={s.cellNote} role="status">{row.message}</span>}</td>
          </tr>;
        })}</tbody>
      </table></div> : <p className={s.meta}>‘검토하기’를 누르면 빠진 정보, 분류·날짜 문제, 확인하지 않은 파일 연결을 모두 보여 줍니다. 주소는 저장할 때 데이터베이스가 정합니다.</p>}
    </section>
  </div>;
}

/** Bulk registration (kept name for the existing pages). */
export function BulkProducts({ categories, disabled = false }: { categories: readonly CategoryRow[]; disabled?: boolean }) {
  return <ProductRegistration mode="bulk" categories={categories} disabled={disabled} />;
}
