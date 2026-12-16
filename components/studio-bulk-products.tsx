'use client';

import Link from 'next/link';

import { Button, Checkbox, NativeSelect, Select, Textarea, TextInput } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { memo, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createProductRow } from '@/app/[locale]/studio/products/actions';
import { CopyButton } from '@/components/copy-button';
import { fileSha256, recordOf, RunPanel, useBatchRunner, type RunItem } from '@/components/studio-batch-run';
import { uploadProductFile } from '@/components/studio-upload';
import {
  approvedPricePlan, colourText, durationText, filterLabel, filterRows, importSentence, importTally, PRICE_WARNING, rangeText, statusLabel, type ReviewFilter,
} from '@/lib/admin/batch';
import {
  CSV_MAX_BYTES, exactFile, fieldLabel, importFields, planImport, readManifest, type Conflict, type ImportField, type ImportProblem, type ImportValues,
} from '@/lib/admin/csv-import';
import { affectedRows, duplicateNames, mergeSelection, SAME_FILE_HASH_MAX } from '@/lib/admin/file-selection';
import { applySuggestion, duplicateSuggestions, parseFilename, suggestCover, type Suggestion, type SuggestField } from '@/lib/admin/filename';
import {
  coverIssue, detailFields, diaryFields, doubleMapped, draftIssues, emptyDetails, issueFields, pdfIssue, type CategoryRow, type ProductDraft,
} from '@/lib/admin/products';
import { studioPath } from '@/lib/admin/paths';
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
  /** Bulk (DEC-070): the row's number in its batch, fixed when the batch is first recorded. */
  position?: number;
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
type RowActions = { toggle: (key: number) => void; toggleOpen: (key: number) => void };
type SummaryProps = { row: Row; index: number; category: CategoryRow | undefined; isOpen: boolean; selected: boolean; locked: boolean;
  blocking: string[]; sale: string[]; checks: number; outside: boolean; thumb: string | undefined; coverName: string;
  actions: { current: RowActions } };
/**
 * One compact review row (DEC-071). Memoised: typing in one expanded row re-renders only that row's summary,
 * not all 300 (measured, tests/review/perf.review.ts). Arrays are compared by value; callbacks come from a ref.
 */
const ReviewSummary = memo(function ReviewSummary({ row, index, category, isOpen, selected, locked, blocking, sale, checks, outside, thumb, coverName, actions }: SummaryProps) {
  return <>
            <div className={s.reviewSummary}>
              <Checkbox size="xs" aria-label={`상품 ${index + 1} 선택`} checked={selected} disabled={locked} onChange={() => actions.current.toggle(row.key)} />
              <span className={s.reviewThumb}>{row.cover ? <Thumb src={thumb} name={coverName} /> : <span className={s.noThumb}>표지 없음</span>}</span>
              <span className={s.reviewMain}>
                <strong className={s.clamp2} title={row.title}>{row.title.trim() || `상품 ${index + 1} (제목 없음)`}</strong>
                <span className={s.reviewFacts}>{category?.kind === 'diary' ? <>
                    <span>{durationText(row.duration)}</span><span>{rangeText(row)}</span><span>{colourText(row.colour)}</span></>
                  : <span>{category?.name ?? '분류 없음'}{category?.kind === 'workbook' && row.issueMonth ? ` · ${row.issueYear ? `${row.issueYear}년 ` : ''}${row.issueMonth}월호` : ''}</span>}
                  {row.csvLine ? <span className={s.meta}>CSV {row.csvLine}행</span> : null}</span>
                {outside && <span className={s.meta}>지금 필터에 맞지 않지만 수정 중이라 보여 줍니다</span>}
              </span>
              <span className={s.reviewPrice}>{row.price.trim() ? `₩${Number(row.price.replaceAll(',', '')).toLocaleString('ko-KR')}` : <span className={s.meta}>가격 없음</span>}</span>
              <span className={s.reviewStatus}>
                <span className={blocking.length ? s.badgeBlock : s.badgeOk}><span aria-hidden="true">{blocking.length ? '✕ ' : '✓ '}</span>{statusLabel({ blocking })}{blocking.length > 1 ? ` · ${blocking.length}건` : ''}</span>
                {blocking.length > 0 && <span className={s.reviewIssue}>{blocking[0]}</span>}
                {sale.map((text) => <span key={text} className={s.badgeWarn}><span aria-hidden="true">! </span>{text}</span>)}
                {checks > 0 && <span className={s.badgeWarn}><span aria-hidden="true">! </span>확인할 제안 {checks}</span>}
              </span>
              <Button size="compact-xs" variant={isOpen ? 'light' : 'default'} aria-expanded={isOpen} aria-controls={`row-editor-${row.key}`}
                onClick={() => actions.current.toggleOpen(row.key)}>{isOpen ? '접기' : blocking.length ? '문제 보기' : '수정'}</Button>
            </div>
  </>;
}, (a, b) => a.row === b.row && a.index === b.index && a.category === b.category && a.isOpen === b.isOpen && a.selected === b.selected
  && a.locked === b.locked && a.checks === b.checks && a.outside === b.outside && a.thumb === b.thumb && a.coverName === b.coverName
  && a.blocking.join('\n') === b.blocking.join('\n') && a.sale.join('\n') === b.sale.join('\n'));

function RowFields({ row, categories, locked, update }: {
  row: Row; categories: readonly CategoryRow[]; locked: boolean; update: (patch: Partial<Row>) => void;
}) {
  const category = categories.find((item) => item.code === row.category);
  const options = [{ value: '', label: '분류 선택' }, ...categories.filter((item) => item.status === 'active' || item.code === row.category)
    .map((item) => ({ value: item.code, label: `${item.name} (${item.code})` }))];
  // Descriptions sit under the inputs so the inputs of one row line up.
  const below: ('label' | 'input' | 'description' | 'error')[] = ['label', 'input', 'description', 'error'];
  const field = (name: (typeof detailFields)[number], label: string, description?: string) =>
    <TextInput label={label} value={row[name]} onChange={(e) => update({ [name]: e.currentTarget.value })} inputMode={name === 'colour' ? undefined : 'numeric'}
      maxLength={name === 'colour' ? 40 : 4} description={description} inputWrapperOrder={below} />;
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
        description={row.slug ? '주소 고정 · 분류·제목을 바꿔도 유지' : row.category ? `형식 ${urlExample(row.category)} · 번호는 저장 때` : '분류가 주소 앞부분이 됩니다'} inputWrapperOrder={below} />
      <TextInput label="제목" value={row.title} onChange={(e) => update({ title: e.currentTarget.value })} disabled={locked} maxLength={200} inputWrapperOrder={below} />
      <TextInput label="가격(원)" value={row.price} onChange={(e) => update({ price: e.currentTarget.value })} disabled={locked} inputMode="numeric" description="비워 두면 가격 미정" inputWrapperOrder={below} />
      <TextInput label="표시 순서" value={row.order} onChange={(e) => update({ order: e.currentTarget.value })} disabled={locked} inputMode="numeric" description="작을수록 앞 (기본 1000)" inputWrapperOrder={below} />
    </div>
    <Textarea label="소개" value={row.description} onChange={(e) => update({ description: e.currentTarget.value })} disabled={locked} autosize minRows={2} maxLength={2000}
      description="공개하려면 소개가 필요합니다." inputWrapperOrder={below} />
    {row.cleared && <p className={s.meta} role="status">{row.cleared}</p>}
    {category?.kind === 'diary' && <fieldset className={s.fieldset} disabled={locked}>
      <legend>다이어리 정보 (선택 · 주소에는 들어가지 않음)</legend>
      <div className={s.accountFields}>
        <NativeSelect label="날짜" value={row.dated} onChange={(e) => update({ dated: e.currentTarget.value })}
          data={[{ value: '', label: '정하지 않음' }, { value: 'dated', label: '날짜 있음' }, { value: 'undated', label: '날짜 없음' }]} inputWrapperOrder={below} />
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
type Tone = 'ok' | 'warn' | 'block' | 'neutral';
const toneIcon: Record<Tone, string> = { ok: '✓', warn: '!', block: '✕', neutral: '·' };
/** One summary figure: tone by icon and words as well as colour. */
function Tally({ label, value, detail, tone }: { label: string; value: ReactNode; detail?: ReactNode; tone: Tone }) {
  return <li className={s.tally} data-tone={tone}><span className={s.tallyLabel}><span aria-hidden="true">{toneIcon[tone]} </span>{label}</span>
    <strong>{value}</strong>{detail && <span className={s.tallyDetail}>{detail}</span>}</li>;
}

/**
 * The file-preparation summary: rows read / accepted / excluded, PDF and cover matches, links to confirm and conflicts
 * to resolve. Name matching only (content is verified by the server when saving). A partial CSV import is stated
 * plainly; its excluded lines stay listed and must be acknowledged before going on. Reference columns and parser
 * notes are behind a disclosure.
 */
function PrepSummary({ csv, rows, pdfs, covers, exact, conflicts, unconfirmed, sameName, confirmExact, acceptAll, locked, ack, setAck }: {
  csv: CsvSummary | null; rows: readonly Row[]; pdfs: Picked[]; covers: Picked[]; exact: number; conflicts: number; unconfirmed: number; sameName: number;
  confirmExact: () => void; acceptAll: () => void; locked: boolean; ack: boolean; setAck: (value: boolean) => void;
}) {
  const pdfNames = pdfs.map((item) => item.file.name);
  const coverNames = covers.map((item) => item.file.name);
  const linkedPdf = rows.filter((row) => row.pdf).length;
  const linkedCover = rows.filter((row) => row.cover).length;
  const csvRows = rows.filter((row) => row.csvPdf);
  const count = (names: string[], name: string) => names.filter((item) => item === name).length;
  const missingPdf = csvRows.filter((row) => count(pdfNames, row.csvPdf!) === 0).map((row) => row.csvPdf!);
  const missingCover = csvRows.filter((row) => row.csvCover && count(coverNames, row.csvCover) === 0).map((row) => row.csvCover!);
  const extra = [...pdfs.filter((item) => !rows.some((row) => row.pdf === item.key)), ...covers.filter((item) => !rows.some((row) => row.cover === item.key))].map((item) => item.file.name);
  const tally = csv ? importTally(csv) : null;
  const total = rows.length;
  const problems = sameName + conflicts;
  if (!csv && !pdfs.length && !covers.length) return null;
  return <div className={s.prepSummary} role="region" aria-label="파일 맞추기">
    <p className={s.prepHead}><strong>파일 맞추기</strong> <span className={s.meta}>파일 이름으로 짝을 지은 결과입니다. 내용 검증이 아니며, PDF는 저장할 때 서버가 크기·SHA-256으로 검증합니다.</span></p>
    <ul className={s.tallies}>
      {tally && <Tally label="CSV 행" tone={tally.excluded.length || tally.fileErrors.length ? 'warn' : 'ok'} value={`${tally.accepted} / ${tally.read}`}
        detail={tally.excluded.length ? `가져옴 · ${tally.excluded.length}행 제외` : '모두 가져옴'} />}
      <Tally label="PDF 연결" tone={!total ? 'neutral' : linkedPdf === total && !missingPdf.length ? 'ok' : 'warn'} value={`${linkedPdf} / ${total}`}
        detail={missingPdf.length ? `${missingPdf.length}개 아직 고르지 않음` : `선택 ${pdfs.length}개`} />
      <Tally label="표지 연결" tone={!total ? 'neutral' : linkedCover === total && !missingCover.length ? 'ok' : 'warn'} value={`${linkedCover} / ${total}`}
        detail={missingCover.length ? `${missingCover.length}개 아직 고르지 않음` : `선택 ${covers.length}개`} />
      <Tally label="확인할 연결" tone={unconfirmed ? 'warn' : 'ok'} value={unconfirmed} detail={unconfirmed ? '이름으로 제안된 연결' : '모두 확인함'} />
      <Tally label="해결할 충돌" tone={problems ? 'block' : 'ok'} value={problems} detail={problems ? [sameName ? `같은 이름 ${sameName}` : '', conflicts ? `CSV와 다른 입력 ${conflicts}` : ''].filter(Boolean).join(' · ') : '없음'} />
    </ul>
    {(exact > 0 || conflicts > 0) && <div className={s.runActions}>
      {exact > 0 && <Button size="xs" variant="default" disabled={locked} onClick={confirmExact}>이름이 정확히 같은 연결 모두 확인 ({exact}개 행)</Button>}
      {conflicts > 0 && <Button size="xs" variant="default" disabled={locked} onClick={acceptAll}>직접 입력과 다른 값 {conflicts}개 모두 CSV 값으로 바꾸기</Button>}
    </div>}
    {tally && tally.fileErrors.length > 0 && <ul className={s.issueList} data-tone="block" role="alert" aria-label="CSV 오류">{tally.fileErrors.map((text) =>
      <li key={text}><span aria-hidden="true">✕ </span>{text}</li>)}</ul>}
    {tally && tally.excluded.length > 0 && <div className={s.callout} data-tone="warn" role="group" aria-label="제외된 CSV 행">
      <p><strong>{csv!.file}: {importSentence(tally)}</strong> 제외된 행은 등록되지 않습니다. CSV를 고쳐 다시 불러오면 같은 행을 갱신하고 새 행만 더합니다.</p>
      <ul className={s.issueList} data-tone="warn">{tally.excluded.map((item) => <li key={item.line}><span aria-hidden="true">! </span>{item.line}행: {item.reasons.join(' · ')}</li>)}</ul>
      <Checkbox size="sm" label={`제외된 ${tally.excluded.length}행은 이번 묶음에 넣지 않는 것을 확인했습니다`} checked={ack} disabled={locked}
        onChange={(event) => setAck(event.currentTarget.checked)} />
    </div>}
    {tally && !tally.excluded.length && !tally.fileErrors.length && <p className={s.meta}>{csv!.file}: {importSentence(tally)}</p>}
    {(missingPdf.length > 0 || missingCover.length > 0) && <p className={s.meta}><span aria-hidden="true">! </span>CSV가 이름을 적었지만 아직 고르지 않은 파일: {listed([...missingPdf, ...missingCover], 4)}</p>}
    {csv && <details className={s.disclosure}>
      <summary>CSV 읽기 세부 정보</summary>
      <ul className={s.checklist}>
        <li>새 행 {csv.added} · 바뀐 행 {csv.updated} · 그대로 {csv.unchanged}</li>
        {csv.reference.length > 0 && <li>참고용 열(가져오지 않음): {csv.reference.join(', ')}</li>}
        {csv.unknown.length > 0 && <li>알 수 없는 열(가져오지 않음): {csv.unknown.join(', ')}</li>}
        {extra.length > 0 && <li>어느 행에도 쓰이지 않은 선택 파일 {extra.length}개: {listed(extra, 6)}</li>}
        <li>CSV에 적힌 경로나 주소는 열지 않습니다. 직접 고른 파일 가운데 이름이 정확히 같은 파일만 연결하며, 저장하기 전까지 아무것도 만들거나 올리지 않습니다.</li>
      </ul>
    </details>}
  </div>;
}

const PAGE = 15;
type FileStatus = 'all' | 'linked' | 'unlinked' | 'conflict';
/**
 * The selected files, bounded: PDF/cover tabs, name search, linked/unlinked/conflict filters and pages of 15. Long
 * names are cut visually only (the full name is the element's text, its title, and can be copied). Each file shows
 * its size and linked product and has its own remove button; a removal that undoes links names the products first.
 */
function SelectedFiles({ pdfs, covers, rows, locked, removable, remove }: {
  pdfs: Picked[]; covers: Picked[]; rows: readonly Row[]; locked: boolean;
  removable: (kind: 'pdf' | 'cover', key: string) => boolean; remove: (kind: 'pdf' | 'cover', keys: string[]) => void;
}) {
  const [kind, setKind] = useState<'pdf' | 'cover'>('pdf');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<FileStatus>('all');
  const [page, setPage] = useState(0);
  const items = kind === 'pdf' ? pdfs : covers;
  const label = kind === 'pdf' ? 'PDF' : '표지';
  const twice = duplicateNames(items.map((item) => item.file));
  const linkOf = (item: Picked) => rows.findIndex((row) => (kind === 'pdf' ? row.pdf : row.cover) === item.key);
  const conflictOf = (item: Picked) => twice.has(item.file.name);
  const shown = items.filter((item) => (!query.trim() || item.file.name.toLowerCase().includes(query.trim().toLowerCase()))
    && (status === 'all' || (status === 'linked' ? linkOf(item) >= 0 : status === 'unlinked' ? linkOf(item) < 0 : conflictOf(item))));
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const at = Math.min(page, pages - 1);
  const slice = shown.slice(at * PAGE, at * PAGE + PAGE);
  const tally = (list: Picked[], k: 'pdf' | 'cover') => {
    const names = duplicateNames(list.map((item) => item.file));
    return { unlinked: list.filter((item) => !rows.some((row) => (k === 'pdf' ? row.pdf : row.cover) === item.key)).length, conflict: list.filter((item) => names.has(item.file.name)).length };
  };
  const pt = tally(pdfs, 'pdf'); const ct = tally(covers, 'cover');
  const statusLabel: Record<FileStatus, string> = { all: '전체', linked: '연결됨', unlinked: '연결 안 됨', conflict: '이름 충돌' };
  const reset = () => setPage(0);
  return <details className={s.disclosure}>
    <summary>선택한 파일 보기·빼기 <span className={s.meta}>PDF {pdfs.length}개 · 표지 {covers.length}개{pt.unlinked + ct.unlinked ? ` · 연결 안 됨 ${pt.unlinked + ct.unlinked}` : ''}{pt.conflict + ct.conflict ? ` · 이름 충돌 ${pt.conflict + ct.conflict}` : ''}</span></summary>
    <div className={s.fileBrowser}>
      <div className={s.segmented} role="group" aria-label="파일 종류">
        {(['pdf', 'cover'] as const).map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => { setKind(k); reset(); }}>
          {k === 'pdf' ? `PDF ${pdfs.length}` : `표지 ${covers.length}`}</button>)}
      </div>
      <div className={s.fileTools}>
        <TextInput size="xs" type="search" aria-label={`${label} 파일 이름 검색`} placeholder="파일 이름 검색" value={query} onChange={(event) => { setQuery(event.currentTarget.value); reset(); }} />
        <div className={s.filterBar} role="group" aria-label={`${label} 연결 상태`}>
          {(['all', 'linked', 'unlinked', 'conflict'] as const).map((key) => <button key={key} type="button" className={s.filterChip} aria-pressed={status === key}
            onClick={() => { setStatus(key); reset(); }}>{statusLabel[key]}</button>)}
        </div>
        {items.length > 0 && <Button size="compact-xs" variant="subtle" color="gray" disabled={locked} onClick={() => remove(kind, items.map((item) => item.key))}>{label} 선택 모두 비우기</Button>}
      </div>
      {slice.length === 0 ? <p className={s.meta}>{items.length ? '조건에 맞는 파일이 없습니다.' : `고른 ${label}가 없습니다.`}</p>
        : <ul className={s.fileRows} aria-label={`선택한 ${label}`}>{slice.map((item) => {
          const linked = linkOf(item);
          const row = linked >= 0 ? rows[linked] : null;
          return <li key={item.key}>
            <span className={s.fileName} title={item.file.name}>{item.file.name}</span>
            <CopyButton value={item.file.name} label={`파일 이름 ${item.file.name}`} />
            <span className={s.fileSize}>{sizeText(item.file.size)}</span>
            <span className={s.fileLink}>{row ? <>→ {linked + 1}. {row.title.trim() || '제목 없음'}</> : <span className={s.stateBadge} data-state="waiting">연결 안 됨</span>}</span>
            {conflictOf(item) && <span className={s.stateBadge} data-state="failed"><span aria-hidden="true">✕ </span>이름이 같은 다른 파일</span>}
            {removable(kind, item.key) ? <Button size="compact-xs" variant="default" disabled={locked} aria-label={`${label} ${item.file.name} 빼기`}
              onClick={() => remove(kind, [item.key])}>빼기</Button> : <span className={s.cellNote}>올림 완료</span>}
          </li>;
        })}</ul>}
      {shown.length > PAGE && <div className={s.pager}>
        <Button size="compact-xs" variant="default" disabled={at === 0} onClick={() => setPage(at - 1)}>이전</Button>
        <span className={s.meta} role="status">{at * PAGE + 1}–{Math.min(shown.length, at * PAGE + PAGE)} / {shown.length}</span>
        <Button size="compact-xs" variant="default" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>다음</Button>
      </div>}
      <p className={s.meta}>파일을 빼도 원본 파일은 바뀌지 않습니다. 이 화면의 선택에서만 빠집니다.</p>
    </div>
  </details>;
}

/** A styled file picker: the native input stays (keyboard, screen readers, drag-and-drop) but is visually hidden. */
function FilePicker({ label, hint, action, accept, multiple, disabled, onFiles, count }: {
  label: string; hint: string; action: string; accept: string; multiple: boolean; disabled: boolean; onFiles: (input: HTMLInputElement) => void; count?: string;
}) {
  const id = useId();
  return <label className={s.pickerCard} data-disabled={disabled || undefined}>
    <input type="file" className={s.pickerInput} accept={accept} multiple={multiple} disabled={disabled} aria-label={label} aria-describedby={`${id}-hint`}
      onChange={(event) => onFiles(event.currentTarget)} />
    <span className={s.pickerTitle}>{label}</span>
    <span className={s.pickerHint} id={`${id}-hint`}>{count ? <strong>{count}</strong> : null}{count ? ' · ' : ''}{hint}</span>
    <span className={s.pickerButton} aria-hidden="true">{action}</span>
  </label>;
}

/** Differences between the CSV and the operator's own values: the operator chooses per row (actionable, not collapsed). */
function CsvConflicts({ row, accept, keep, locked }: { row: Row; accept: () => void; keep: () => void; locked: boolean }) {
  if (!row.conflicts?.length) return null;
  return <div className={s.callout} data-tone="block" role="group" aria-label="직접 입력과 다른 CSV 값">
    <p><strong>CSV 값과 직접 입력이 다릅니다. 어느 값을 쓸지 고르세요.</strong></p>
    <ul className={s.checklist}>{row.conflicts.map((item) =>
      <li key={item.field}>{fieldLabel[item.field]}: 직접 입력 ‘{item.mine || '빈 값'}’ · CSV ‘{item.imported || '빈 값'}’</li>)}</ul>
    {!locked && <div className={s.runActions}><Button size="xs" variant="default" onClick={accept}>CSV 값으로 바꾸기</Button>
      <Button size="xs" variant="subtle" color="gray" onClick={keep}>직접 입력 유지</Button></div>}
  </div>;
}

/** CSV evidence of a row: its line, file names and warnings (inside the collapsed technical details). */
function CsvRowPanel({ row }: { row: Row }) {
  if (!row.csvPdf) return null;
  return <div className={s.suggestion} role="group" aria-label="CSV 가져오기">
    <p className={s.meta}><strong>CSV {row.csvLine}행</strong> <code>{row.csvPdf}</code>{row.csvCover && <> · 표지 <code>{row.csvCover}</code></>}</p>
    {row.csvWarnings && row.csvWarnings.length > 0 && <ul className={s.checklist} aria-label="CSV 확인 필요">{row.csvWarnings.map((text) => <li key={text}>확인 필요: {text}</li>)}</ul>}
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
export function ProductRegistration({ mode, categories, disabled = false, reopened = null }: { mode: 'single' | 'bulk'; categories: readonly CategoryRow[]; disabled?: boolean; reopened?: string | null }) {
  const router = useRouter();
  const single = mode === 'single';
  const [rows, setRows] = useState<Row[]>(() => (single ? [blank(1)] : []));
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
  /** Bulk stages (DEC-070): A file preparation, B review and edit, C registration progress and results. */
  const [stage, setStage] = useState<'files' | 'review' | 'run'>('files');
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [openRows, setOpenRows] = useState<Set<number>>(new Set());
  const [batch, setBatch] = useState<{ id: string; label: string } | null>(null);
  const [preparing, setPreparing] = useState<{ done: number; total: number; name: string } | null>(null);
  const [bulkPrice, setBulkPrice] = useState('');
  const [pending, setPending] = useState<{ title: string; lines: string[]; actions: { label: string; run: () => void; danger?: boolean }[] } | null>(null);
  /** A partial CSV import must be acknowledged (its excluded lines are listed) before the batch goes on. */
  const [excludedAck, setExcludedAck] = useState(false);
  const runner = useBatchRunner();
  const resultRef = useRef<HTMLHeadingElement>(null);
  /** Single: a fresh form for the next product (new request id; nothing of the previous product is reused). */
  // The result of a single registration takes focus when it replaces the form.
  const singleCreated = single && rows[0]?.create === 'done';
  useEffect(() => { if (singleCreated && !running) resultRef.current?.focus(); }, [singleCreated, running]);
  const startOver = () => {
    setRows([blank(Math.max(0, ...rows.map((item) => item.key)) + 1)]); setPdfs([]); setCovers([]);
    setReviewed(false); setConfirmed(false); setNotice('');
    requestAnimationFrame(() => document.getElementById('bulk-rows')?.scrollIntoView({ block: 'start' }));
  };
  // After a run, rows whose product exists are locked: their values and files belong to the batch record.
  useEffect(() => {
    const made = new Map(runner.rows.filter((row) => row.slug).map((row) => [row.position, row.slug!]));
    if (!made.size) return;
    setRows((all) => all.map((row) => (row.position !== undefined && made.has(row.position) && !row.slug
      ? { ...row, slug: made.get(row.position), id: 'created-in-batch', create: 'done' } : row)));
  }, [runner.rows]);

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
  // Key → file maps: problems() looks files up several times per row on every render (O(n) each with find).
  const pdfIndex = useMemo(() => new Map(pdfs.map((item) => [item.key, item.file])), [pdfs]);
  const coverIndex = useMemo(() => new Map(covers.map((item) => [item.key, item.file])), [covers]);
  const pdfFile = (key: string | null) => (key === null ? null : pdfIndex.get(key) ?? null);
  const coverFile = (key: string | null) => (key === null ? null : coverIndex.get(key) ?? null);
  const rowActions = useRef<RowActions>({ toggle: () => {}, toggleOpen: () => {} });
  const categoryOf = (row: Row) => categories.find((item) => item.code === row.category);

  /**
   * SHA-256 of a local file, only to recognise a file picked twice. Null when too large or unreadable. Shares the
   * per-File cache with preparation (fileSha256), so a file compared here is not read and hashed again at registration.
   */
  const digest = (file: File): Promise<string | null> =>
    file.size > SAME_FILE_HASH_MAX || typeof crypto === 'undefined' || !crypto.subtle ? Promise.resolve(null) : fileSha256(file).catch(() => null);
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
    setExcludedAck(false);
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
  // Computed once per row per render (used by the save gate and the review list).
  const problemCache = new Map<Row, string[]>();
  const problems = (row: Row) => { let found = problemCache.get(row); if (!found) { found = rowProblems(row); problemCache.set(row, found); } return found; };
  const rowProblems = (row: Row) => {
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

  if (!single) return bulkView();

  // ------------------------------------------------------------------------------------------
  // Bulk: three stages (DEC-070). The rules above (selection, CSV, suggestions, confirmations) are unchanged;
  // bulkView() is a plain function returning JSX (not a component), so nothing remounts while typing.
  function bulkView() {
    const live = rows;
    const warningsOf = (row: Row) => {
      const out: string[] = [];
      if (!row.price.trim()) out.push(PRICE_WARNING);
      if (!row.description.trim()) out.push('판매 전 소개 입력');
      if (!row.cover) out.push('판매 전 표지 필요');
      if (!row.pdf) out.push('판매 전 PDF 필요');
      for (const text of row.suggestion?.warnings ?? []) out.push(`확인: ${text}`);
      if (duplicateOf(row)) out.push('확인: 다른 파일과 같은 제안');
      return out;
    };
    const reviewed = live.map((row) => ({ row, key: row.key, blocking: problems(row), warnings: warningsOf(row), price: row.price, selected: selected.has(row.key) }));
    const matching = new Set(filterRows(reviewed, filter).map((item) => item.key));
    // A row being edited stays visible (and keeps focus) even when an edit makes it leave the current filter.
    const shown = reviewed.filter((item) => matching.has(item.key) || openRows.has(item.key));
    const blockedCount = reviewed.filter((item) => item.blocking.length).length;
    const locked = runner.running || !!preparing;
    const inBatch = (row: Row) => row.position !== undefined;
    const unconfirmed = live.filter((row) => (row.pdf && !row.pdfConfirmed && row.pdfStep !== 'done') || (row.cover && !row.coverConfirmed && row.coverStep !== 'done')).length;
    const sameName = new Set([...pdfNamesTwice, ...coverNamesTwice]).size;
    const conflictCount = rows.reduce((sum, row) => sum + (row.conflicts?.length ?? 0), 0);
    const tally = csv ? importTally(csv) : null;
    const needsAck = !!tally && tally.excluded.length > 0 && !excludedAck;

    // Groups: category, and for diaries the duration (products join a series only after registration, explicitly).
    const groupOf = (row: Row) => { const c = categoryOf(row); return c ? (c.kind === 'diary' && row.duration ? `${c.name} · ${durationText(row.duration)}` : c.name) : '분류 없음'; };
    const groups: { name: string; items: typeof shown }[] = [];
    for (const item of shown) {
      const name = groupOf(item.row);
      const group = groups.find((entry) => entry.name === name);
      if (group) group.items.push(item); else groups.push({ name, items: [item] });
    }
    const toggle = (key: number) => setSelected((all) => { const next = new Set(all); if (next.has(key)) next.delete(key); else next.add(key); return next; });
    const toggleOpen = (key: number) => setOpenRows((all) => { const next = new Set(all); if (next.has(key)) next.delete(key); else next.add(key); return next; });
    rowActions.current = { toggle, toggleOpen };
    const positions = new Map(rows.map((item, at) => [item.key, at]));
    const chosen = live.filter((row) => selected.has(row.key) && !row.id);
    const hiddenChosen = chosen.filter((row) => !shown.some((item) => item.key === row.key)).length;
    const visibleSelected = shown.filter((item) => selected.has(item.key)).length;

    /** Typed price for the selected rows; a different price already present is replaced only after confirmation. */
    const applyTypedPrice = () => {
      const value = bulkPrice.replaceAll(',', '').trim();
      if (!/^[1-9][0-9]{0,7}$/.test(value)) { setPending({ title: '가격은 1원 이상 정수로 입력해 주세요.', lines: [], actions: [] }); return; }
      const replace = chosen.filter((row) => row.price.trim() && row.price.replaceAll(',', '').trim() !== value);
      const blankRows = chosen.filter((row) => !row.price.trim());
      const put = (keys: Set<number>) => { setRows((all) => all.map((row) => (keys.has(row.key) ? { ...row, price: value, edited: [...new Set([...row.edited, 'price' as ImportField])] } : row))); changed(); setPending(null); };
      if (!replace.length) { put(new Set(chosen.map((row) => row.key))); return; }
      setPending({ title: `선택한 ${chosen.length}개 가운데 ${replace.length}개는 이미 다른 가격이 있습니다.`,
        lines: replace.map((row) => `${row.title || '제목 없음'}: ${row.price} → ${value}`),
        actions: [
          ...(blankRows.length ? [{ label: `빈 가격 ${blankRows.length}개만 채우기`, run: () => put(new Set(blankRows.map((row) => row.key))) }] : []),
          { label: `${replace.length}개도 ${Number(value).toLocaleString('ko-KR')}원으로 바꾸기`, run: () => put(new Set(chosen.filter((row) => row.price.replaceAll(',', '').trim() !== value).map((row) => row.key))), danger: true },
        ] });
    };
    /** The approved duration prices (same table as the series pricing) for the selected rows; existing prices are kept unless the operator chooses otherwise. */
    const applyApproved = () => {
      const plan = approvedPricePlan(chosen.map((row) => ({ key: row.key, duration: row.duration, price: row.price, priceEdited: row.edited.includes('price'), isDiary: categoryOf(row)?.kind === 'diary' })));
      const titleOf = (key: number) => live.find((row) => row.key === key)?.title || '제목 없음';
      const put = (items: { key: number; to: number }[]) => {
        const prices = new Map(items.map((item) => [item.key, String(item.to)]));
        setRows((all) => all.map((row) => (prices.has(row.key) ? { ...row, price: prices.get(row.key)!, edited: [...new Set([...row.edited, 'price' as ImportField])] } : row)));
        changed(); setPending(null);
      };
      const actions = [
        ...(plan.set.length ? [{ label: plan.replace.length ? `빈 가격 ${plan.set.length}개만 채우기` : `${plan.set.length}개에 적용`, run: () => put(plan.set) }] : []),
        ...(plan.replace.length ? [{ label: `이미 있는 가격 ${plan.replace.length}개도 바꾸기`, run: () => put([...plan.set, ...plan.replace]), danger: true }] : []),
      ];
      setPending({ title: `승인된 기간별 가격 · 선택 ${chosen.length}개: 빈 가격 ${plan.set.length}개${plan.replace.length ? ` · 다른 가격이 있는 행 ${plan.replace.length}개(그대로 둠)` : ''}${plan.same ? ` · 이미 같은 가격 ${plan.same}개` : ''}${plan.skipped.length ? ` · 제외 ${plan.skipped.length}개` : ''}`,
        lines: [...plan.replace.map((item) => `${item.source === 'typed' ? '직접 입력한' : 'CSV의'} 가격 유지 (바꾸려면 아래 버튼): ${titleOf(item.key)} ${item.from} → ${item.to}`),
          ...plan.skipped.map((item) => `제외: ${titleOf(item.key)} (${item.reason})`)],
        actions });
    };

    /** Starts (or retries) the batch: hashes the chosen files with progress, records the batch, then runs it. */
    const start = async () => {
      if (runner.running || preparing || blockedCount || !confirmed || !live.length || needsAck) return;
      setStage('run');
      const current = batch ?? { id: crypto.randomUUID(), label: csv?.file ?? `${live.length}개 상품 ${new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}` };
      if (!batch) {
        setBatch(current);
        const numbered = live.map((row, index) => ({ ...row, position: index + 1 }));
        setRows((all) => all.map((row) => numbered.find((item) => item.key === row.key) ?? row));
        live.splice(0, live.length, ...numbered);
        window.history.replaceState(null, '', `?batch=${current.id}`);
      }
      const files = live.flatMap((row) => [pdfFile(row.pdf), coverFile(row.cover)]).filter((file): file is File => !!file);
      const sums = new Map<File, string>();
      for (const [index, file] of files.entries()) {
        setPreparing({ done: index, total: files.length, name: file.name });
        // eslint-disable-next-line no-await-in-loop -- one file at a time keeps memory bounded and the page responsive
        sums.set(file, await fileSha256(file));
      }
      setPreparing(null);
      const items: RunItem[] = live.map((row) => {
        const pdf = pdfFile(row.pdf); const cover = coverFile(row.cover);
        const draft = { category: row.category, title: row.title, description: row.description, price: row.price, order: row.order,
          ...Object.fromEntries(detailFields.map((name) => [name, row[name]])) } as Record<string, string>;
        const p = pdf ? { file: pdf, sha256: sums.get(pdf)! } : null;
        const c = cover ? { file: cover, sha256: sums.get(cover)! } : null;
        return { position: row.position!, request: row.request, title: row.title, draft, pdf: p, cover: c, record: recordOf(row.position!, row.request, draft, p, c) };
      });
      await runner.run(current.id, current.label, items);
    };

    const stageButton = (key: typeof stage, n: string, label: string, detail: string, disabledStage = false) =>
      <button type="button" className={s.stageTab} aria-current={stage === key ? 'step' : undefined} disabled={disabledStage} onClick={() => setStage(key)}>
        <span className={s.stageNo} aria-hidden="true">{n}</span><span>{n}. {label}</span><span className={s.stageDetail}>{detail}</span></button>;
    const pickInput = (handler: (input: HTMLInputElement) => Promise<unknown>) => (input: HTMLInputElement) => { void handler(input).finally(() => { input.value = ''; }); };

    return <div className={s.studioBody}>
      {reopened && !batch && <p className={s.callout} data-tone="info" role="status">이 화면을 새로 열었습니다. 진행 중이던 묶음은 서버에 기록되어 있으며, 고른 파일은 브라우저에 남지 않습니다.{' '}
        <Link href={`/studio/products/bulk/${reopened}`}>등록 묶음에서 확인하고 이어서 하기</Link></p>}
      <nav aria-label="등록 단계" className={s.stageNav}>
        {stageButton('files', 'A', '파일 준비', `PDF ${pdfs.length} · 표지 ${covers.length}`, locked)}
        {stageButton('review', 'B', `검토·수정 (${live.length})`, blockedCount ? `저장 불가 ${blockedCount}` : live.length ? '저장 가능' : '행 없음', locked)}
        {stageButton('run', 'C', '등록 진행·결과', batch ? (runner.running ? '진행 중' : '결과') : '저장 후', !batch)}
      </nav>
      {stage === 'files' && <section aria-labelledby="bulk-files" className={s.studioSection}>
        <h2 id="bulk-files" className={s.sectionTitle}>A. 파일 준비 <span className={s.scope}>CSV와 파일은 어느 순서로 골라도 됩니다</span></h2>
        <div className={s.pickerRow}>
          <FilePicker label="CSV 불러오기" action="CSV 고르기" accept=".csv,text/csv" multiple={false} disabled={locked || adding} count={csv ? csv.file : undefined}
            hint={csv ? '다시 고르면 같은 행을 갱신' : '제목·소개·분류·가격 (UTF-8, 1MB 이하)'} onFiles={pickInput((input) => importCsv(input.files?.[0]))} />
          <FilePicker label="PDF 여러 개" action="PDF 더하기" accept="application/pdf,.pdf" multiple disabled={locked || adding} count={pdfs.length ? `${pdfs.length}개 선택` : undefined}
            hint="폴더마다 차례로 고르면 계속 더해집니다" onFiles={pickInput((input) => addFiles('pdf', input.files))} />
          <FilePicker label="표지 이미지 여러 개" action="표지 더하기" accept="image/jpeg,image/png,image/webp" multiple disabled={locked || adding} count={covers.length ? `${covers.length}개 선택` : undefined}
            hint="JPEG·PNG·WebP" onFiles={pickInput((input) => addFiles('cover', input.files))} />
        </div>
        {adding && <p className={s.meta} role="status">고른 파일을 확인하는 중…</p>}
        {selectionNote && !adding && <p className={s.meta} role="status">{selectionNote}</p>}
        {removal && <div className={s.callout} data-tone="warn" role="alertdialog" aria-label="파일 빼기 확인">
          <p><strong>{removal.kind === 'pdf' ? 'PDF' : '표지'} {removal.keys.length}개를 빼면 상품 {removal.rows.length}개의 {removal.kind === 'pdf' ? 'PDF' : '표지'} 연결이 풀립니다.</strong></p>
          <ul className={s.checklist}>{removal.rows.slice(0, 8).map((n) => <li key={n}>상품 {n}. {rows[n - 1]?.title.trim() || '제목 없음'}</li>)}{removal.rows.length > 8 && <li>외 {removal.rows.length - 8}개</li>}</ul>
          <p className={s.meta}>입력한 값과 요청 번호는 그대로이고, 연결은 다시 고르고 확인해야 합니다. 원본 파일은 바뀌지 않습니다.</p>
          <div className={s.runActions}><Button size="xs" color="red" variant="light" onClick={() => removeFiles(removal.kind, removal.keys)}>빼기</Button>
            <Button size="xs" variant="subtle" color="gray" onClick={() => setRemoval(null)}>취소</Button></div>
        </div>}
        <PrepSummary csv={csv} rows={rows} pdfs={pdfs} covers={covers} exact={exactLinks.length} conflicts={conflictCount} unconfirmed={unconfirmed} sameName={sameName}
          confirmExact={confirmExact} acceptAll={() => acceptConflicts()} locked={locked} ack={excludedAck} setAck={setExcludedAck} />
        {(pdfs.length > 0 || covers.length > 0) && <SelectedFiles pdfs={pdfs} covers={covers} rows={rows} locked={locked || adding}
          removable={removable} remove={askRemove} />}
        {pdfs.length > 0 && <details className={s.disclosure}>
          <summary>파일 이름 분석 {pdfs.length}개 <span className={s.meta}>제안·확인 필요·표지 짝</span></summary>
          <div className={s.scroll}><table className={`${s.table} ${s.wrapTable}`} aria-label="파일 이름 분석">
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
          </table></div>
        </details>}
        <div className={s.stageFooter}>
          {pdfs.length > 0 && <Button size="sm" variant="default" disabled={locked || !!batch} onClick={rowsFromNames}>분석 결과로 상품 행 만들기</Button>}
          <Button size="sm" disabled={locked || needsAck} onClick={() => { setNotice(''); setConfirmed(false); setStage('review'); }}>검토하기</Button>
          {needsAck && <span className={s.meta}>제외된 CSV 행을 확인해야 다음으로 갈 수 있습니다.</span>}
        </div>
      </section>}

      {stage === 'review' && <section aria-labelledby="bulk-review" className={s.studioSection}>
        <h2 id="bulk-review" className={s.sectionTitle}>B. 검토·수정 <span className={s.scope}>‘준비 중’ 초안으로 등록되고 고객에게 보이지 않습니다</span></h2>
        <ul className={s.tallies} role="status" aria-label="검토 요약">
          <Tally label="초안 저장 가능" tone={reviewed.length && !blockedCount ? 'ok' : 'neutral'} value={reviewed.length - blockedCount} detail="가격이 없어도 저장됨" />
          <Tally label="저장 불가" tone={blockedCount ? 'block' : 'ok'} value={blockedCount} detail={blockedCount ? '고치거나 빼야 함' : '없음'} />
          <Tally label="판매 전 확인" tone={reviewed.some((item) => item.warnings.length) ? 'warn' : 'ok'} value={reviewed.filter((item) => item.warnings.length).length} detail="저장은 막지 않음" />
          <Tally label="가격 없음" tone={reviewed.some((item) => !item.price.trim()) ? 'warn' : 'ok'} value={reviewed.filter((item) => !item.price.trim()).length} detail="판매 전 입력" />
        </ul>
        <div className={s.reviewTools}>
          <div className={s.filterBar} role="group" aria-label="행 거르기">
            {(['all', 'blocked', 'ready', 'warnings', 'noPrice', 'selected'] as const).map((key) =>
              <button key={key} type="button" className={s.filterChip} aria-pressed={filter === key} onClick={() => setFilter(key)}>{filterLabel[key]} {filterRows(reviewed, key).length}</button>)}
          </div>
          <div className={s.runActions}>
            {openRows.size > 0 && <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setOpenRows(new Set())}>펼친 행 모두 접기 ({openRows.size})</Button>}
            {blockedCount > 0 && <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setOpenRows(new Set(reviewed.filter((item) => item.blocking.length).map((item) => item.key)))}>저장 불가 행 펼치기</Button>}
          </div>
        </div>
        <div className={s.bulkTools} role="group" aria-label="선택과 가격">
          <p className={s.selectionLine} role="status"><strong>선택 {selected.size}개</strong> <span className={s.meta}>· 지금 보이는 {shown.length}개 중 {visibleSelected}개{selected.size > visibleSelected ? ` · 보이지 않는 행 ${selected.size - visibleSelected}개 포함` : ''}</span></p>
          <div className={s.runActions}>
            <Button size="compact-xs" variant="default" disabled={locked || !shown.length}
              onClick={() => setSelected((all) => new Set([...all, ...shown.map((item) => item.key)]))}>보이는 {shown.length}개 선택</Button>
            <Button size="compact-xs" variant="default" disabled={locked || !live.length} onClick={() => setSelected(new Set(live.map((row) => row.key)))}>전체 {live.length}개 선택</Button>
            <Button size="compact-xs" variant="subtle" color="gray" disabled={locked || !selected.size} onClick={() => setSelected(new Set())}>선택 해제</Button>
          </div>
          <div className={s.priceTools}>
            <TextInput size="xs" aria-label="선택한 행에 넣을 가격(원)" placeholder="가격(원)" inputMode="numeric" value={bulkPrice} disabled={locked || !chosen.length}
              onChange={(event) => setBulkPrice(event.currentTarget.value)} className={s.bulkPrice} />
            <Button size="xs" variant="default" disabled={locked || !chosen.length || !bulkPrice.trim()} onClick={applyTypedPrice}>선택한 {chosen.length}개에 가격 입력</Button>
            <Button size="xs" variant="default" disabled={locked || !chosen.length} onClick={applyApproved}>승인된 기간별 가격 적용</Button>
          </div>
          <p className={s.meta}>{hiddenChosen > 0 && <strong>보이지 않는 선택 행 {hiddenChosen}개에도 적용됩니다. </strong>}승인된 기간별 가격: 6개월 5,000 · 1년 10,000 · 2년 15,000 · 3년 20,000 · 4년 25,000 · 5년 30,000원. 이미 있는 가격은 확인 없이 바꾸지 않습니다.</p>
        </div>
        {pending && <div className={s.callout} data-tone="warn" role="alertdialog" aria-label="일괄 수정 확인">
          <p><strong>{pending.title}</strong></p>
          {pending.lines.length > 0 && <ul className={s.checklist}>{pending.lines.slice(0, 20).map((line) => <li key={line}>{line}</li>)}{pending.lines.length > 20 && <li>외 {pending.lines.length - 20}개</li>}</ul>}
          <div className={s.runActions}>{pending.actions.map((action) => <Button key={action.label} size="xs" variant={action.danger ? 'light' : 'filled'} color={action.danger ? 'orange' : undefined} onClick={action.run}>{action.label}</Button>)}
            <Button size="xs" variant="subtle" color="gray" onClick={() => setPending(null)}>{pending.actions.length ? '취소' : '닫기'}</Button></div>
        </div>}
        {shown.length === 0 ? <p className={s.meta}>‘{filterLabel[filter]}’에 해당하는 행이 없습니다. <button type="button" className={s.linkButton} onClick={() => setFilter('all')}>전체 보기</button></p> : groups.map((group) => <div key={group.name} className={s.reviewGroup}>
          <h3 className={s.groupTitle}>{group.name} <span className={s.meta}>{group.items.length}개</span></h3>
          <ul className={s.reviewList} aria-label={`${group.name} 상품`}>{group.items.map(({ row, blocking, warnings }) => {
            const index = positions.get(row.key) ?? 0;
            const category = categoryOf(row);
            const isOpen = openRows.has(row.key);
            const rowLocked = !!row.id || locked;
            const sale = warnings.filter((text) => !text.startsWith('확인:'));
            const checks = warnings.filter((text) => text.startsWith('확인:'));
            const outside = !matching.has(row.key);
            return <li key={row.key} id={`product-row-${row.key}`} className={s.reviewRow} aria-label={`상품 ${index + 1}`} data-blocked={blocking.length > 0 || undefined} data-open={isOpen || undefined}>
              <ReviewSummary row={row} index={index} category={category} isOpen={isOpen} selected={selected.has(row.key)} locked={locked}
                blocking={blocking} sale={sale} checks={checks.length} outside={outside} thumb={row.cover ? thumbs.get(row.cover) : undefined}
                coverName={coverFile(row.cover)?.name ?? ''} actions={rowActions} />
              {isOpen && <div id={`row-editor-${row.key}`} className={s.rowEditor}>
                {(blocking.length > 0 || checks.length > 0) && <div className={s.stack}>
                  {blocking.length > 0 && <ul className={s.issueList} data-tone="block" aria-label="저장을 막는 문제">{blocking.map((text) => <li key={text}><span aria-hidden="true">✕ </span>{text}</li>)}</ul>}
                  {checks.length > 0 && <ul className={s.issueList} data-tone="warn" aria-label="확인할 점">{checks.map((text) => <li key={text}><span aria-hidden="true">! </span>{text.replace(/^확인: /, '')}</li>)}</ul>}
                </div>}
                {row.pdf && !row.pdfConfirmed && row.pdfStep !== 'done' && !rowLocked && <Checkbox size="sm" label={`제안된 PDF 연결 확인: ${pdfFile(row.pdf)?.name ?? ''}`} checked={false} onChange={() => update(row.key, { pdfConfirmed: true })} />}
                {row.cover && !row.coverConfirmed && row.coverStep !== 'done' && !rowLocked && <Checkbox size="sm" label={`제안된 표지 연결 확인: ${coverFile(row.cover)?.name ?? ''}`} checked={false} onChange={() => update(row.key, { coverConfirmed: true })} />}
                {row.slug && <p className={s.meta}>저장된 주소 <SavedUrl slug={row.slug} /></p>}
                <CsvConflicts row={row} locked={rowLocked} accept={() => acceptConflicts(row.key)} keep={() => keepMine(row.key)} />
                <RowFields row={row} categories={categories} locked={rowLocked} update={(patch) => update(row.key, patch)} />
                <div className={s.accountFields}>
                  <Select label="PDF" data={fileOptions(pdfs)} value={row.pdf ?? ''} disabled={rowLocked || row.pdfStep === 'done'} allowDeselect={false} searchable
                    onChange={(value) => { setRows((all) => all.map((item) => (item.key === row.key ? suggested({ ...item, pdf: value || null, pdfConfirmed: !!value }, pdfFile(value || null)) : item))); changed(); }} />
                  <Select label="표지" data={fileOptions(covers)} value={row.cover ?? ''} disabled={rowLocked || row.coverStep === 'done'} allowDeselect={false} searchable
                    onChange={(value) => update(row.key, { cover: value || null, coverConfirmed: !!value })} />
                </div>
                {(row.suggestion || row.csvPdf) && <details className={s.disclosure}>
                  <summary>근거: 파일 이름 분석·CSV <span className={s.meta}>기술 정보</span></summary>
                  <SuggestionPanel row={row} duplicate={duplicateOf(row)} locked={rowLocked}
                    reapply={() => { setRows((all) => all.map((item) => (item.key === row.key ? suggested(item, pdfFile(item.pdf)) : item))); changed(); }} />
                  <CsvRowPanel row={row} />
                </details>}
                <div className={s.runActions}>
                  <Button size="xs" variant="default" onClick={() => toggleOpen(row.key)}>접기 (입력값 유지)</Button>
                  {!row.id && !inBatch(row) && <Button size="xs" variant="subtle" color="red" disabled={locked}
                    onClick={() => { setRows((all) => all.filter((item) => item.key !== row.key)); setOpenRows((all) => { const next = new Set(all); next.delete(row.key); return next; }); changed(); }}>이 행 빼기</Button>}
                </div>
              </div>}
            </li>;
          })}</ul>
        </div>)}
        {!batch && <div><Button size="xs" variant="default" disabled={locked || rows.length >= 300}
          onClick={() => { const key = Math.max(0, ...rows.map((row) => row.key)) + 1; setRows((all) => [...all, blank(key)]); setOpenRows((all) => new Set([...all, key])); setFilter('all'); changed(); }}>행 추가</Button></div>}
        {batch && <p className={s.meta}>이 묶음은 이미 기록되어 행을 더하거나 뺄 수 없습니다. 아직 만들지 않은 상품의 값과 파일만 고칠 수 있고, 새 상품은 새 묶음으로 등록합니다.</p>}
        <div className={s.finalReview}>
          <h3 className={s.subTitle}>최종 확인</h3>
          <p>{reviewed.length}개를 <strong>‘준비 중’ 초안</strong>으로 저장합니다. 저장해도 공개되지 않고 고객에게 보이지 않습니다. 가격·시리즈·공개는 저장 뒤 ‘등록 묶음 관리’에서 따로, 각각 확인한 뒤에만 합니다.</p>
          {needsAck ? <p className={s.meta} role="alert"><span aria-hidden="true">! </span>제외된 CSV 행 {tally!.excluded.length}개를 ‘A. 파일 준비’에서 확인해야 저장할 수 있습니다.</p>
            : blockedCount > 0 ? <p className={s.meta} role="alert"><span aria-hidden="true">✕ </span>저장 불가 {blockedCount}개를 고치거나 빼야 저장할 수 있습니다. <button type="button" className={s.linkButton} onClick={() => setFilter('blocked')}>저장 불가 행만 보기</button></p>
            : <Checkbox label="표의 최종 값과 파일 연결을 모두 확인했습니다 (파일 이름 제안은 확인 전에는 저장되지 않습니다)"
              checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} disabled={locked} />}
          {disabled && <p className={s.meta}>검토용 합성 화면에서는 저장되지 않고 주소 번호도 정해지지 않습니다.</p>}
          <div className={s.runActions}>
            <Button size="sm" variant="subtle" color="gray" disabled={locked} onClick={() => setStage('files')}>A. 파일 준비로</Button>
            <Button size="sm" onClick={() => void start()} disabled={disabled || locked || !confirmed || blockedCount > 0 || !reviewed.length || needsAck}>
              {batch ? '끝나지 않은 단계 다시 시도' : '준비 중 상태로 저장'}</Button>
          </div>
        </div>
      </section>}

      {stage === 'run' && <>
        {preparing && <section className={`${s.studioSection} ${s.runPanel}`} aria-labelledby="prep-heading">
          <h2 id="prep-heading" className={s.sectionTitle}>C. 등록 진행·결과 <span className={s.runState} data-tone="info">준비: 파일 지문 계산</span></h2>
          <label className={s.runBar}><span>파일 {preparing.done}/{preparing.total} 확인 · <span className={s.meta}>{preparing.name}</span></span><progress max={preparing.total} value={preparing.done} aria-label="파일 지문 계산" /></label>
          <p className={s.meta}>파일 내용은 이 브라우저 안에서만 읽어 SHA-256을 계산합니다. 다 끝나면 상품을 차례로 등록합니다.</p>
        </section>}
        {batch && !preparing && <RunPanel runner={runner} batch={batch.id} label={batch.label} canRetry={!disabled}
          retry={() => void start()} retryNote="값이나 파일을 고쳐야 하는 행은 ‘B. 검토·수정’에서 고친 뒤 다시 시도하세요. 이미 만든 상품의 값과 파일은 바뀌지 않습니다." />}
        {!runner.running && !preparing && <div className={s.runActions}>
          <Button size="xs" variant="subtle" color="gray" onClick={() => setStage('review')}>B. 검토·수정으로</Button></div>}
      </>}
    </div>;
  }

  // ------------------------------------------------------------------------------------------
  // Single product (DEC-052). After the product exists, the form gives way to a result summary: draft creation, file
  // uploads and sale readiness are reported separately; a failed upload offers to finish it (same request id, so no
  // second product), never a second create.
  const row = rows[0];
  const created = row.create === 'done';
  const coverDone = !row.cover || row.coverStep === 'done';
  const pdfDone = !row.pdf || row.pdfStep === 'done';
  if (created && row.slug && !running) {
    const complete = coverDone && pdfDone;
    const category = categoryOf(row);
    const saleMissing = [!row.price.trim() && '가격', !row.description.trim() && '소개', !row.cover && '표지', !row.pdf && 'PDF'].filter(Boolean) as string[];
    const fileLine = (kind: 'cover' | 'pdf') => {
      const file = kind === 'cover' ? row.cover : row.pdf;
      const stepOf = kind === 'cover' ? row.coverStep : row.pdfStep;
      if (!file) return <><span className={s.stateBadge} data-state="waiting">없음</span> 고르지 않음 · 상품 관리에서 올릴 수 있음</>;
      if (stepOf === 'done') return <><span className={s.stateBadge} data-state="done"><span aria-hidden="true">✓ </span>완료</span> {kind === 'pdf' ? '올림·서버 검증 통과' : '올림'}</>;
      return <><span className={s.stateBadge} data-state="failed"><span aria-hidden="true">✕ </span>끝나지 않음</span> {row.message ?? '다시 시도해 주세요.'}</>;
    };
    return <section className={s.resultCard} data-tone={complete ? 'ok' : 'warn'} aria-labelledby="single-result">
      <h2 id="single-result" tabIndex={-1} ref={resultRef}>{complete ? '상품 초안을 만들었습니다' : '상품은 만들었지만 파일 올리기가 끝나지 않았습니다'}</h2>
      <p className={s.resultTitle}>{row.title}</p>
      <dl className={s.resultFacts}>
        <dt>분류</dt><dd>{category?.name ?? row.category}</dd>
        <dt>상품 주소</dt><dd><SavedUrl slug={row.slug} /></dd>
        <dt>초안</dt><dd><span className={s.stateBadge} data-state="done"><span aria-hidden="true">✓ </span>완료</span> ‘준비 중’으로 생성 · 공개되지 않음</dd>
        <dt>표지</dt><dd>{fileLine('cover')}</dd>
        <dt>PDF</dt><dd>{fileLine('pdf')}</dd>
        <dt>판매 준비</dt><dd>{saleMissing.length ? <><span className={s.stateBadge} data-state="unresolved"><span aria-hidden="true">! </span>판매 전 필요</span> {saleMissing.join(' · ')}</>
          : <>공개 전 상품 관리에서 공개 준비 항목(안내·입금 계좌 포함)을 확인합니다.</>}</dd>
      </dl>
      {!complete && <p className={s.meta}>‘끝나지 않은 단계 다시 시도’는 이미 만든 상품과 주소를 그대로 쓰고 남은 파일만 올립니다. 상품이 두 번 만들어지지 않습니다.</p>}
      <div className={s.runActions}>
        {!complete && <Button size="sm" onClick={save} disabled={disabled}>끝나지 않은 단계 다시 시도</Button>}
        <Link className={complete ? s.studioAction : s.studioActionQuiet} href={`${studioPath('products')}?edit=${row.slug}&tab=${complete ? 'publish' : 'images'}`}>상품 관리</Link>
        <Button size="sm" variant="default" onClick={startOver}>새 상품 등록</Button>
      </div>
    </section>;
  }

  return <div className={s.studioBody}>
    <section aria-labelledby="bulk-rows" className={s.studioSection}>
      <h2 id="bulk-rows" className={s.sectionTitle}>상품 정보와 파일 <span className={s.scope}>‘준비 중’으로 등록되고 고객에게 보이지 않습니다</span></h2>
      {(() => {
        const locked = !!row.id || running;
        const coverSrc = row.cover ? thumbs.get(row.cover) : undefined;
        return <div id={`product-row-${row.key}`} className={s.accountItem} aria-label="상품 1">
          <RowFields row={row} categories={categories} locked={locked} update={(patch) => update(row.key, patch)} />
          <div className={s.accountFields}>
            <label className={s.stack}>PDF<input type="file" accept="application/pdf,.pdf" disabled={running || row.pdfStep === 'done'}
              onChange={(event) => { const picked = pick(event.currentTarget.files, 'p'); setPdfs(picked);
                setRows((all) => all.map((item) => (item.key === row.key ? suggested({ ...item, pdf: picked[0]?.key ?? null, pdfConfirmed: true }, picked[0]?.file ?? null) : item))); changed(); }} /></label>
            <label className={s.stack}>표지 이미지<input type="file" accept="image/jpeg,image/png,image/webp" disabled={running || row.coverStep === 'done'}
              onChange={(event) => { const picked = pick(event.currentTarget.files, 'c'); setCovers(picked); update(row.key, { cover: picked[0]?.key ?? null, coverConfirmed: true }); }} /></label>
            <Thumb src={coverSrc} name={coverFile(row.cover)?.name ?? ''} />
          </div>
          {row.suggestion && <details className={s.disclosure}><summary>파일 이름 제안 <span className={s.meta}>기술 정보</span></summary>
            <SuggestionPanel row={row} duplicate={false} locked={locked}
              reapply={() => { setRows((all) => all.map((item) => (item.key === row.key ? suggested(item, pdfFile(item.pdf)) : item))); changed(); }} /></details>}
        </div>;
      })()}
    </section>

    <section aria-labelledby="bulk-review" className={s.studioSection}>
      <h2 id="bulk-review" className={s.sectionTitle}>검토와 저장</h2>
      <div className={s.accountActions}>
        <Button size="xs" variant="default" onClick={() => { setNotice(''); setReviewed(true); setConfirmed(false); }} disabled={running}>검토하기</Button>
        <Button size="xs" onClick={save} disabled={disabled || running || !reviewed || !confirmed || blocking || !rows.some(unfinished)} loading={running}>
          {attempted && rows.some(unfinished) ? '실패한 항목 다시 시도' : '준비 중 상태로 저장'}</Button>
      </div>
      {reviewed && !blocking && rows.some(unfinished) && <Checkbox label="표의 최종 값과 파일 연결을 모두 확인했습니다 (파일 이름 제안은 확인 전에는 저장되지 않습니다)"
        checked={confirmed} onChange={(event) => setConfirmed(event.currentTarget.checked)} disabled={running} />}
      {notice && <p className={s.note} role="status">{notice}</p>}
      {running && <p className={s.meta} role="status">{row.create !== 'done' ? '상품 만드는 중…' : row.message ?? '파일 올리는 중…'}</p>}
      {disabled && <p className={s.meta}>검토용 합성 화면에서는 저장되지 않고 주소 번호도 정해지지 않습니다.</p>}
      {reviewed || attempted ? <div className={s.scroll}><table className={`${s.table} ${s.wrapTable}`} aria-label="검토">
        <thead><tr><th scope="col">상품</th><th scope="col">파일</th><th scope="col">최종 값</th><th scope="col">검토</th>
          <th scope="col">등록·주소</th><th scope="col">표지·PDF 올리기</th></tr></thead>
        <tbody>{rows.map((item, index) => {
          const list = problems(item);
          const category = categoryOf(item);
          return <tr key={item.key}>
            <th scope="row">{item.title.trim() || `상품 ${index + 1}`}<span className={s.cellNote}>{category ? category.name : '분류 없음'}</span></th>
            <td>{pdfFile(item.pdf)?.name ?? <span className={s.meta}>PDF 없음</span>}<span className={s.cellNote}>{coverFile(item.cover)?.name ?? '표지 없음'}</span></td>
            <td>{finalText(item, category?.name)}</td>
            <td>{list.length ? <ul className={s.issueList} data-tone="block">{list.map((text) => <li key={text}><span aria-hidden="true">✕ </span>{text}</li>)}</ul> : <span className={s.check}>✓ 저장 가능</span>}</td>
            <td>{stepText[item.create]}{item.slug ? <span className={s.cellNote}>/products/{item.slug}</span> : item.category && <span className={s.cellNote}>형식 {urlExample(item.category)}</span>}</td>
            <td>{item.cover ? stepText[item.coverStep] : '없음'} · {item.pdf ? stepText[item.pdfStep] : '없음'}{item.message && <span className={s.cellNote} role="status">{item.message}</span>}</td>
          </tr>;
        })}</tbody>
      </table></div> : <p className={s.meta}>‘검토하기’를 누르면 빠진 정보, 분류·날짜 문제, 확인하지 않은 파일 연결을 모두 보여 줍니다. 주소는 저장할 때 데이터베이스가 정합니다.</p>}
    </section>
  </div>;
}

/** Bulk registration (kept name for the existing pages). */
export function BulkProducts({ categories, disabled = false, reopened = null }: { categories: readonly CategoryRow[]; disabled?: boolean; reopened?: string | null }) {
  return <ProductRegistration mode="bulk" categories={categories} disabled={disabled} reopened={reopened} />;
}
