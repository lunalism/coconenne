'use client';

import { Button, Checkbox, NativeSelect, Select, Textarea, TextInput } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createProductRow } from '@/app/studio/products/actions';
import { CopyButton } from '@/components/copy-button';
import { uploadProductFile } from '@/components/studio-upload';
import {
  CSV_MAX_BYTES, exactFile, fieldLabel, importFields, planImport, readManifest, type Conflict, type ImportField, type ImportProblem, type ImportValues,
} from '@/lib/admin/csv-import';
import { affectedRows, duplicateNames, mergeSelection, SAME_FILE_HASH_MAX } from '@/lib/admin/file-selection';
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
  /** Fields the operator typed or chose: suggestions and CSV imports never overwrite them silently. */
  edited: ImportField[];
  /** CSV import (DEC-068): the PDF and cover names the CSV gave this row, its line, the fields it set, and
   *  differences with the operator's own values that were not applied. */
  csvPdf?: string; csvCover?: string; csvLine?: number; imported?: ImportField[]; conflicts?: Conflict[]; csvWarnings?: string[];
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
type CsvSummary = { file: string; rows: number; added: number; updated: number; unchanged: number; conflicts: number;
  skipped: { line: number; reason: string }[]; errors: ImportProblem[]; reference: string[]; unknown: string[] };
const valuesOf = (row: Row) => Object.fromEntries(importFields.map((field) => [field, row[field]])) as ImportValues;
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
      <li key={item.field}>{row.edited.includes(item.field) ? '직접 입력한' : 'CSV의'} {fieldName[item.field]} ‘{item.mine || '빈 값'}’ 유지 (파일 이름 제안: {item.suggested})</li>)}</ul>}
    {!locked && <div><Button size="xs" variant="subtle" color="gray" onClick={reapply}>파일 이름 다시 적용</Button></div>}
  </div>;
}

const listed = (names: string[], limit = 8) => (names.length > limit ? `${names.slice(0, limit).join(', ')} 외 ${names.length - limit}개` : names.join(', '));

/** What the last CSV import did, what is missing or extra, and the one-step actions it offers. */
function CsvSummaryPanel({ csv, rows, pdfNames, coverNames, exact, conflicts, confirmExact, acceptAll, locked }: {
  csv: CsvSummary; rows: readonly Row[]; pdfNames: string[]; coverNames: string[]; exact: number; conflicts: number;
  confirmExact: () => void; acceptAll: () => void; locked: boolean;
}) {
  const csvRows = rows.filter((row) => row.csvPdf);
  const count = (names: string[], name: string) => names.filter((item) => item === name).length;
  const missingPdf = csvRows.filter((row) => count(pdfNames, row.csvPdf!) === 0).map((row) => row.csvPdf!);
  const missingCover = csvRows.filter((row) => row.csvCover && count(coverNames, row.csvCover) === 0).map((row) => row.csvCover!);
  const twice = [...new Set([...csvRows.filter((row) => count(pdfNames, row.csvPdf!) > 1).map((row) => row.csvPdf!),
    ...csvRows.filter((row) => row.csvCover && count(coverNames, row.csvCover) > 1).map((row) => row.csvCover!)])];
  const extraPdf = pdfNames.filter((name) => !csvRows.some((row) => row.csvPdf === name));
  const extraCover = coverNames.filter((name) => !csvRows.some((row) => row.csvCover === name));
  return <div className={s.csvSummary} role="region" aria-label="CSV 가져오기 결과">
    <p><strong>{csv.file}</strong> · 상품 행 {csv.rows}개 읽음 · 새 행 {csv.added} · 바뀐 행 {csv.updated} · 그대로 {csv.unchanged}
      {csv.skipped.length > 0 && ` · 건너뜀 ${csv.skipped.length}`}{csv.errors.length > 0 && ` · 오류 ${csv.errors.length}건`}</p>
    {csv.errors.length > 0 && <ul className={s.checklist} role="alert" aria-label="CSV 오류">{csv.errors.map((item, i) =>
      <li key={i}><span aria-hidden="true">✕ </span>{item.line ? `${item.line}행: ` : ''}{item.message}</li>)}</ul>}
    {csv.errors.some((item) => item.line !== null && item.line > 1) && <p className={s.meta}>오류가 있는 행은 가져오지 않았습니다. CSV를 고친 뒤 다시 불러오면 같은 행을 갱신하고 새 행만 더합니다.</p>}
    {csv.skipped.length > 0 && <ul className={s.checklist} aria-label="건너뛴 행">{csv.skipped.map((item) => <li key={item.line}>{item.line}행: {item.reason}</li>)}</ul>}
    {(csv.reference.length > 0 || csv.unknown.length > 0) && <p className={s.meta}>
      {csv.reference.length > 0 && <>참고용 열(가져오지 않음): {csv.reference.join(', ')}. </>}
      {csv.unknown.length > 0 && <>알 수 없는 열(가져오지 않음): {csv.unknown.join(', ')}.</>}</p>}
    <ul className={s.checklist} aria-label="파일 연결 상태">
      <li>PDF: CSV {csvRows.length}개 중 {csvRows.length - missingPdf.length}개를 고름{missingPdf.length > 0 && ` · 아직 고르지 않음: ${listed(missingPdf)}`}</li>
      <li>표지: CSV {csvRows.filter((row) => row.csvCover).length}개 중 {csvRows.filter((row) => row.csvCover).length - missingCover.length}개를 고름{missingCover.length > 0 && ` · 아직 고르지 않음: ${listed(missingCover)}`}</li>
      {twice.length > 0 && <li>이름이 같은 파일이 여러 개 선택됨 (연결하지 않음): {listed(twice)}</li>}
      {(extraPdf.length > 0 || extraCover.length > 0) && <li>CSV에 없는 선택 파일: {listed([...extraPdf, ...extraCover])}</li>}
    </ul>
    <div className={s.accountActions}>
      {exact > 0 && <Button size="xs" variant="default" disabled={locked} onClick={confirmExact}>이름이 정확히 같은 연결 모두 확인 ({exact}개 행)</Button>}
      {conflicts > 0 && <Button size="xs" variant="default" disabled={locked} onClick={acceptAll}>직접 입력과 다른 값 {conflicts}개 모두 CSV 값으로 바꾸기</Button>}
    </div>
    <p className={s.meta}>CSV에 적힌 경로나 주소는 열지 않습니다. 직접 고른 파일 가운데 이름이 정확히 같은 파일만 연결하며, 저장하기 전까지 아무것도 만들거나 올리지 않습니다.</p>
  </div>;
}

/** The selected files (collapsed), each with its link and a remove action; plus clearing a whole selection. */
function SelectedFiles({ pdfs, covers, rows, locked, removable, remove }: {
  pdfs: Picked[]; covers: Picked[]; rows: readonly Row[]; locked: boolean;
  removable: (kind: 'pdf' | 'cover', key: string) => boolean; remove: (kind: 'pdf' | 'cover', keys: string[]) => void;
}) {
  const list = (kind: 'pdf' | 'cover', items: Picked[]) => {
    const twice = duplicateNames(items.map((item) => item.file));
    const label = kind === 'pdf' ? 'PDF' : '표지';
    return <div className={s.stack}>
      <p className={s.meta}><strong>{label} {items.length}개</strong>{items.length > 0 && <> <Button size="compact-xs" variant="subtle" color="gray" disabled={locked}
        onClick={() => remove(kind, items.map((item) => item.key))}>{label} 선택 모두 비우기</Button></>}</p>
      {items.length > 0 && <ul className={s.fileList} aria-label={`선택한 ${label}`}>{items.map((item) => {
        const linked = rows.findIndex((row) => (kind === 'pdf' ? row.pdf : row.cover) === item.key);
        const when = new Date(item.file.lastModified).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' });
        return <li key={item.key}>
          <code>{item.file.name}</code> <span className={s.cellNote}>{sizeText(item.file.size)} · 수정 {when}{linked >= 0 ? ` · 상품 ${linked + 1}에 연결` : ''}</span>
          {twice.has(item.file.name) && <span className={s.cellNote} role="note">! 이름이 같은 다른 파일: 하나를 빼야 연결할 수 있음</span>}
          {removable(kind, item.key) ? <Button size="compact-xs" variant="subtle" color="gray" disabled={locked} aria-label={`${label} ${item.file.name} 빼기`}
            onClick={() => remove(kind, [item.key])}>빼기</Button> : <span className={s.cellNote}>올림 완료</span>}
        </li>;
      })}</ul>}
    </div>;
  };
  return <details className={s.fileDetails}>
    <summary>선택한 파일 보기·빼기 (PDF {pdfs.length}개 · 표지 {covers.length}개)</summary>
    <div className={s.accountFields}>{list('pdf', pdfs)}{list('cover', covers)}</div>
  </details>;
}

/** CSV line of a row, its warnings, and differences with the operator's own values (choose per row). */
function CsvRowPanel({ row, accept, keep, locked }: { row: Row; accept: () => void; keep: () => void; locked: boolean }) {
  if (!row.csvPdf) return null;
  return <div className={s.suggestion} role="group" aria-label="CSV 가져오기">
    <p className={s.meta}><strong>CSV {row.csvLine}행</strong> <code>{row.csvPdf}</code>{row.csvCover && <> · 표지 <code>{row.csvCover}</code></>}</p>
    {row.csvWarnings && row.csvWarnings.length > 0 && <ul className={s.checklist} aria-label="CSV 확인 필요">{row.csvWarnings.map((text) => <li key={text}>확인 필요: {text}</li>)}</ul>}
    {row.conflicts && row.conflicts.length > 0 && <>
      <ul className={s.checklist} aria-label="직접 입력과 다른 CSV 값">{row.conflicts.map((item) =>
        <li key={item.field}>{fieldLabel[item.field]}: 직접 입력 ‘{item.mine || '빈 값'}’ · CSV ‘{item.imported || '빈 값'}’</li>)}</ul>
      {!locked && <div className={s.accountActions}><Button size="xs" variant="default" onClick={accept}>CSV 값으로 바꾸기</Button>
        <Button size="xs" variant="subtle" color="gray" onClick={keep}>직접 입력 유지</Button></div>}
    </>}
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
  /** Bulk file selection accumulates across pickers (DEC-068): one folder at a time, nothing replaced. */
  const [adding, setAdding] = useState(false);
  const [selectionNote, setSelectionNote] = useState('');
  const [removal, setRemoval] = useState<{ kind: 'pdf' | 'cover'; keys: string[]; rows: number[] } | null>(null);
  const seq = useRef(0);
  const hashes = useRef(new WeakMap<File, Promise<string | null>>());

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
      const typed = (Object.keys(patch) as string[]).filter((name): name is ImportField => (importFields as readonly string[]).includes(name));
      return { ...row, ...patch, edited: [...new Set([...row.edited, ...typed])], kept: row.kept.filter((item) => !(typed as string[]).includes(item.field)),
        conflicts: row.conflicts?.filter((item) => !typed.includes(item.field)) };
    }));
    changed();
  };
  /** Applies the file-name suggestion of a row's PDF, keeping manual values (reported in `kept`). */
  const suggested = (row: Row, file: File | null): Row => {
    if (!file) return { ...row, suggestion: undefined, kept: [] };
    const suggestion = parseFilename(file.name, categories);
    const current = Object.fromEntries(suggestFields.map((name) => [name, row[name]])) as Record<SuggestField, string>;
    // Values the CSV set are kept like typed ones; a differing file-name suggestion is reported, never applied.
    const { patch, kept } = applySuggestion(current, new Set([...row.edited, ...(row.imported ?? [])] as SuggestField[]), suggestion);
    return { ...row, ...patch, suggestion, kept, cleared: undefined };
  };
  const pick = (list: FileList | null, prefix: string) => [...(list ?? [])].map((file, index) => ({ key: `${prefix}${index}:${file.name}`, file }));
  const pdfFile = (key: string | null) => pdfs.find((item) => item.key === key)?.file ?? null;
  const coverFile = (key: string | null) => covers.find((item) => item.key === key)?.file ?? null;
  const categoryOf = (row: Row) => categories.find((item) => item.code === row.category);

  /** SHA-256 of a local file, computed once, only to recognise a file picked twice. Null when too large or unreadable. */
  const digest = (file: File) => {
    let value = hashes.current.get(file);
    if (!value) {
      value = file.size > SAME_FILE_HASH_MAX || typeof crypto === 'undefined' || !crypto.subtle ? Promise.resolve(null)
        : file.arrayBuffer().then((bytes) => crypto.subtle.digest('SHA-256', bytes))
          .then((hash) => [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('')).catch(() => null);
      hashes.current.set(file, value);
    }
    return value;
  };
  const described = (item: Picked) => ({ ...item, name: item.file.name, size: item.file.size, lastModified: item.file.lastModified });
  /**
   * Adds picked files to the selection. A file already selected (same name, size, time and SHA-256) is not added
   * again; a different file with a selected file's name is added, flagged, and the mapping that used that name must
   * be confirmed again. Existing links, edits, confirmations and request ids stay. A cancelled picker changes nothing.
   */
  const addFiles = async (kind: 'pdf' | 'cover', list: FileList | null) => {
    const files = [...(list ?? [])];
    if (!files.length) return;
    const current = kind === 'pdf' ? pdfs : covers;
    const incoming = files.map((file) => described({ key: `${kind === 'pdf' ? 'p' : 'c'}${++seq.current}:${file.name}`, file }));
    setAdding(true);
    try {
      const merged = await mergeSelection(current.map(described), incoming, async (a, b) => {
        const [x, y] = await Promise.all([digest(a.file), digest(b.file)]);
        return x !== null && x === y;
      });
      const next = [...current, ...merged.added.map(({ key, file }) => ({ key, file }))];
      const shared = new Set(merged.ambiguous);
      if (kind === 'pdf') setPdfs(next); else setCovers(next);
      setRows((all) => relink(all.map((row) => {
        const key = kind === 'pdf' ? row.pdf : row.cover;
        const done = (kind === 'pdf' ? row.pdfStep : row.coverStep) === 'done';
        const name = next.find((item) => item.key === key)?.file.name;
        if (done || !name || !shared.has(name)) return row;
        return kind === 'pdf' ? { ...row, pdfConfirmed: false } : { ...row, coverConfirmed: false };
      }), kind === 'pdf' ? next : pdfs, kind === 'cover' ? next : covers));
      const label = kind === 'pdf' ? 'PDF' : '표지';
      setSelectionNote([`${label} ${merged.added.length}개를 더했습니다 (모두 ${next.length}개).`,
        merged.repeated.length ? `이미 고른 같은 파일 ${merged.repeated.length}개는 다시 넣지 않았습니다.` : '',
        merged.ambiguous.length ? `이름이 같은 다른 파일이 있습니다: ${listed(merged.ambiguous)}. 하나를 빼기 전에는 그 이름으로 연결·저장할 수 없습니다.` : '']
        .filter(Boolean).join(' '));
      changed();
    } finally { setAdding(false); }
  };
  /** Removes files from the selection; links to them are undone and must be made and confirmed again. */
  const removeFiles = (kind: 'pdf' | 'cover', keys: string[]) => {
    const drop = new Set(keys);
    const nextPdfs = kind === 'pdf' ? pdfs.filter((item) => !drop.has(item.key)) : pdfs;
    const nextCovers = kind === 'cover' ? covers.filter((item) => !drop.has(item.key)) : covers;
    if (kind === 'pdf') setPdfs(nextPdfs); else setCovers(nextCovers);
    setRows((all) => relink(all.map((row) => {
      if (kind === 'pdf' && row.pdf && drop.has(row.pdf) && row.pdfStep !== 'done') return { ...row, pdf: null, pdfConfirmed: false, suggestion: undefined, kept: [] };
      if (kind === 'cover' && row.cover && drop.has(row.cover) && row.coverStep !== 'done') return { ...row, cover: null, coverConfirmed: false };
      return row;
    }), nextPdfs, nextCovers));
    setSelectionNote(`${kind === 'pdf' ? 'PDF' : '표지'} ${keys.length}개를 선택에서 뺐습니다.`);
    setRemoval(null);
    changed();
  };
  /** Files used by an uploaded row stay (the row needs them no more, but its record names them). */
  const removable = (kind: 'pdf' | 'cover', key: string) => !rows.some((row) => (kind === 'pdf' ? row.pdf === key && row.pdfStep === 'done' : row.cover === key && row.coverStep === 'done'));
  /** Asks first when a removal would undo row mappings, naming the rows. */
  const askRemove = (kind: 'pdf' | 'cover', keys: string[]) => {
    const list = keys.filter((key) => removable(kind, key));
    if (!list.length) return;
    const hit = affectedRows(rows.map((row) => ({ key: row.key, file: kind === 'pdf' ? row.pdf : row.cover,
      done: (kind === 'pdf' ? row.pdfStep : row.coverStep) === 'done' })), new Set(list));
    if (!hit.length) removeFiles(kind, list);
    else setRemoval({ kind, keys: list, rows: hit.map((row) => rows.findIndex((item) => item.key === row.key) + 1) });
  };

  /**
   * CSV rows are linked to picked files only by exactly the same file name, never by order or path; the link is
   * a suggestion like any other and stays unconfirmed. Only rows without a file are linked (a choice the
   * operator made is never replaced).
   */
  const nameKey = (name: string, list: Picked[]) => exactFile(name, list.map((item) => ({ name: item.file.name, key: item.key }))).file?.key ?? null;
  const relink = (all: Row[], pdfList: Picked[], coverList: Picked[]) => all.map((row) => {
    let next = row;
    if (row.csvPdf && !row.pdf && row.pdfStep !== 'done') {
      const key = nameKey(row.csvPdf, pdfList);
      if (key) next = suggested({ ...next, pdf: key, pdfConfirmed: false }, pdfList.find((item) => item.key === key)!.file);
    }
    if (row.csvCover && !row.cover && row.coverStep !== 'done') {
      const key = nameKey(row.csvCover, coverList);
      if (key) next = { ...next, cover: key, coverConfirmed: false };
    }
    return next;
  });

  const [csv, setCsv] = useState<CsvSummary | null>(null);
  /** Reads a CSV the operator chose (in this browser only) into editable preview rows. Nothing is saved or uploaded. */
  const importCsv = async (file: File | undefined) => {
    if (!file) return;
    const empty = { file: file.name, rows: 0, added: 0, updated: 0, unchanged: 0, conflicts: 0, skipped: [], reference: [], unknown: [] };
    if (file.size > CSV_MAX_BYTES) { setCsv({ ...empty, errors: [{ line: null, message: 'CSV가 1MB를 넘습니다' }] }); return; }
    let text: string;
    try { text = await file.text(); } catch { setCsv({ ...empty, errors: [{ line: null, message: 'CSV 파일을 읽지 못했습니다' }] }); return; }
    const read = readManifest(text, categories);
    const plan = planImport(rows.map((row) => ({ key: row.key, csvPdf: row.csvPdf, pdfName: pdfFile(row.pdf)?.name ?? null,
      locked: !!row.id || row.create !== 'pending', values: valuesOf(row), edited: row.edited })), read.entries);
    let next = Math.max(0, ...rows.map((row) => row.key));
    const byKey = new Map(plan.updates.map((item) => [item.key, item]));
    const updated = rows.map((row) => {
      const change = byKey.get(row.key);
      if (!change) return row;
      const { entry, patch, conflicts } = change;
      // A suggested (unconfirmed) cover with another name gives way to the CSV's cover.
      const coverName = coverFile(row.cover)?.name;
      const dropCover = !!row.cover && !row.coverConfirmed && row.coverStep !== 'done' && coverName !== entry.cover;
      return { ...row, ...patch, csvPdf: entry.pdf, csvCover: entry.cover || undefined, csvLine: entry.line, csvWarnings: entry.warnings,
        imported: importFields.filter((field) => !row.edited.includes(field)), conflicts: conflicts.length ? conflicts : undefined,
        ...(dropCover ? { cover: null, coverConfirmed: false } : {}), cleared: undefined };
    });
    const added = plan.added.map((entry) => ({ ...blank(++next), ...entry.values, csvPdf: entry.pdf, csvCover: entry.cover || undefined,
      csvLine: entry.line, csvWarnings: entry.warnings, imported: [...importFields] }));
    const kept = updated.filter((row) => !isEmpty(row) || !!row.csvPdf);
    setRows(relink([...kept, ...added], pdfs, covers));
    changed();
    setCsv({ file: file.name, rows: read.entries.length + new Set(read.errors.filter((item) => item.line !== null && item.line > 1).map((item) => item.line)).size,
      added: added.length, updated: plan.updates.filter((item) => Object.keys(item.patch).length || item.conflicts.length).length,
      unchanged: plan.updates.filter((item) => !Object.keys(item.patch).length && !item.conflicts.length).length,
      conflicts: plan.updates.reduce((sum, item) => sum + item.conflicts.length, 0),
      skipped: plan.skipped.map((item) => ({ line: item.entry.line, reason: item.reason })), errors: read.errors,
      reference: read.columns.reference, unknown: read.columns.unknown });
  };
  /** The operator chose the CSV values over their own (one row, or all). */
  const acceptConflicts = (key?: number) => {
    setRows((all) => all.map((row) => {
      if (!row.conflicts?.length || (key !== undefined && row.key !== key)) return row;
      const fields = row.conflicts.map((item) => item.field);
      return { ...row, ...Object.fromEntries(row.conflicts.map((item) => [item.field, item.imported])),
        edited: row.edited.filter((field) => !fields.includes(field)), imported: [...new Set([...(row.imported ?? []), ...fields])], conflicts: undefined };
    }));
    changed();
  };
  const keepMine = (key: number) => { setRows((all) => all.map((row) => (row.key === key ? { ...row, conflicts: undefined } : row))); changed(); };
  /** Confirms, in one action, every link whose file name is exactly the one the CSV gave. */
  const exactLinks = rows.filter((row) => (row.csvPdf && !row.pdfConfirmed && pdfFile(row.pdf)?.name === row.csvPdf)
    || (row.csvCover && !row.coverConfirmed && coverFile(row.cover)?.name === row.csvCover));
  const confirmExact = () => {
    setRows((all) => all.map((row) => ({ ...row,
      pdfConfirmed: row.pdfConfirmed || (!!row.csvPdf && pdfFile(row.pdf)?.name === row.csvPdf),
      coverConfirmed: row.coverConfirmed || (!!row.csvCover && coverFile(row.cover)?.name === row.csvCover) })));
    changed();
  };

  /** Bulk: one row per PDF not yet used, with its file-name suggestion and a suggested cover, all unconfirmed. */
  const rowsFromNames = () => {
    setRows((all) => {
      const used = new Set(all.map((row) => row.pdf));
      // A PDF a CSV row names belongs to that row, even while its link is unresolved.
      const named = new Set(all.map((row) => row.csvPdf).filter(Boolean));
      const kept = all.filter((row) => !isEmpty(row));
      let next = Math.max(0, ...all.map((row) => row.key));
      const coverNames = covers.map((item) => item.file.name);
      const takenCovers = new Set(kept.map((row) => row.cover));
      const added = pdfs.filter((item) => !used.has(item.key) && !named.has(item.file.name)).map((item) => {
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
  const pdfNamesTwice = duplicateNames(pdfs.map((item) => item.file));
  const coverNamesTwice = duplicateNames(covers.map((item) => item.file));
  const problems = (row: Row) => {
    const category = categoryOf(row);
    const list = row.id ? [] : draftIssues(row, category?.kind, category?.status === 'archived').map((issue) => issue.message);
    if (!row.id && !row.request) list.push('이 브라우저에서 요청 번호를 만들 수 없음');
    const cover = coverIssue(coverFile(row.cover)); if (cover) list.push(cover);
    const pdf = pdfIssue(pdfFile(row.pdf)); if (pdf) list.push(pdf);
    if (row.cover && twiceCover.has(row.cover)) list.push('같은 표지를 두 상품에 연결');
    if (row.pdf && twicePdf.has(row.pdf)) list.push('같은 PDF를 두 상품에 연결');
    if (row.pdf && row.pdfStep !== 'done' && pdfNamesTwice.has(pdfFile(row.pdf)?.name ?? '')) list.push(`이름이 같은 다른 PDF가 함께 선택됨: 하나를 빼야 함`);
    if (row.cover && row.coverStep !== 'done' && coverNamesTwice.has(coverFile(row.cover)?.name ?? '')) list.push(`이름이 같은 다른 표지가 함께 선택됨: 하나를 빼야 함`);
    if (row.pdf && !row.pdfConfirmed && row.pdfStep !== 'done') list.push('PDF 연결 확인 필요');
    if (row.cover && !row.coverConfirmed && row.coverStep !== 'done') list.push('표지 연결 확인 필요');
    if (row.csvPdf && row.pdfStep !== 'done') {
      if (!row.pdf) list.push(`CSV의 PDF ‘${row.csvPdf}’를 아직 고르지 않음`);
      else if (pdfFile(row.pdf)?.name !== row.csvPdf) list.push(`연결한 PDF가 CSV의 ‘${row.csvPdf}’와 다름`);
    }
    if (row.csvCover && row.coverStep !== 'done') {
      if (!row.cover) list.push(`CSV의 표지 ‘${row.csvCover}’를 아직 고르지 않음`);
      else if (coverFile(row.cover)?.name !== row.csvCover) list.push(`연결한 표지가 CSV의 ‘${row.csvCover}’와 다름`);
    }
    if (row.conflicts?.length) list.push(`CSV와 다른 직접 입력 ${row.conflicts.length}개: 어느 값을 쓸지 선택 필요`);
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
        <label className={s.stack}>PDF 여러 개<input type="file" multiple accept="application/pdf,.pdf" disabled={running || adding}
          onChange={(event) => { const input = event.currentTarget; void addFiles('pdf', input.files).finally(() => { input.value = ''; }); }} />
          <span className={s.meta}>폴더마다 차례로 고르면 계속 더해집니다.</span></label>
        <label className={s.stack}>표지 이미지 여러 개<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={running || adding}
          onChange={(event) => { const input = event.currentTarget; void addFiles('cover', input.files).finally(() => { input.value = ''; }); }} />
          <span className={s.meta}>고른 파일은 빼기 전까지 유지됩니다.</span></label>
        <label className={s.stack}>CSV 불러오기<input type="file" accept=".csv,text/csv" disabled={running || adding}
          onChange={(event) => { const input = event.currentTarget; void importCsv(input.files?.[0]).finally(() => { input.value = ''; }); }} />
          <span className={s.meta}>제목·소개·분류·다이어리 정보·가격을 미리보기 행에 채웁니다. 저장·업로드는 하지 않습니다.</span></label>
      </div>
      <p className={s.meta}>PDF {pdfs.length}개 · 표지 {covers.length}개 선택됨. 파일 이름을 바꾸거나 파일을 고치지 않으며, 파일은 저장할 때 이 브라우저에서 저장소로 바로 올라갑니다.</p>
      {adding && <p className={s.meta} role="status">고른 파일을 확인하는 중…</p>}
      {selectionNote && !adding && <p className={s.meta} role="status">{selectionNote}</p>}
      {removal && <div className={s.csvSummary} role="alertdialog" aria-label="파일 빼기 확인">
        <p>{removal.kind === 'pdf' ? 'PDF' : '표지'} {removal.keys.length}개를 빼면 상품 {removal.rows.join(', ')}의 {removal.kind === 'pdf' ? 'PDF' : '표지'} 연결이 풀립니다.
          입력한 값과 요청 번호는 그대로이고, 연결은 다시 고르고 확인해야 합니다.</p>
        <div className={s.accountActions}><Button size="xs" color="red" variant="light" onClick={() => removeFiles(removal.kind, removal.keys)}>빼기</Button>
          <Button size="xs" variant="subtle" color="gray" onClick={() => setRemoval(null)}>취소</Button></div>
      </div>}
      {(pdfs.length > 0 || covers.length > 0) && <SelectedFiles pdfs={pdfs} covers={covers} rows={rows} locked={running || adding}
        removable={removable} remove={askRemove} />}
      {csv && <CsvSummaryPanel csv={csv} rows={rows} pdfNames={pdfs.map((item) => item.file.name)} coverNames={covers.map((item) => item.file.name)}
        exact={exactLinks.length} conflicts={rows.reduce((sum, row) => sum + (row.conflicts?.length ?? 0), 0)} confirmExact={confirmExact}
        acceptAll={() => acceptConflicts()} locked={running} />}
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
          <CsvRowPanel row={row} locked={locked} accept={() => acceptConflicts(row.key)} keep={() => keepMine(row.key)} />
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
            <th scope="row">{row.title.trim() || `상품 ${index + 1}`}<span className={s.cellNote}>{category ? category.name : '분류 없음'}{row.csvLine ? ` · CSV ${row.csvLine}행` : ''}</span></th>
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
