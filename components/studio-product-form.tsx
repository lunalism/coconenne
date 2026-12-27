'use client';

import { NativeSelect, Textarea, TextInput } from '@mantine/core';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { DrawerPending } from '@/components/studio-drawer';
import { parseOrder, productDetails, type DetailField } from '@/lib/admin/products';
import { isIssueSlug } from '@/lib/catalog';
import s from '@/app/site.module.css';

type CategoryKind = 'diary' | 'workbook' | 'font' | string;
export type DetailDefaults = {
  category: string; title: string; description: string; order: string;
  dated: string; duration: string; colour: string; yearFrom: string; monthFrom: string; yearTo: string; monthTo: string; issueMonth: string; issueYear: string;
};
type Field = keyof DetailDefaults;
const labels: Record<Field, string> = {
  category: '분류', title: '제목', description: '소개', order: '표시 순서', dated: '날짜', duration: '기간(개월)', colour: '색상',
  yearFrom: '시작 연도', monthFrom: '시작 월', yearTo: '끝 연도', monthTo: '끝 월', issueMonth: '월호(월)', issueYear: '연도',
};
const order: Field[] = ['category', 'title', 'description', 'order', 'dated', 'duration', 'colour', 'yearFrom', 'monthFrom', 'yearTo', 'monthTo', 'issueMonth', 'issueYear'];
const stashKey = (slug: string) => `cn:product-form:${slug}`;

/** Field-level problems of the details form, with the same rules the server action and the database apply. */
export function detailsProblems(values: DetailDefaults, kind: CategoryKind | undefined): Partial<Record<Field, string>> {
  const out: Partial<Record<Field, string>> = {};
  const title = values.title.trim();
  if (!title) out.title = '제목을 입력해 주세요.';
  else if (title.length > 200) out.title = `제목은 200자까지입니다 (지금 ${title.length}자).`;
  if (values.description.trim().length > 2000) out.description = `소개는 2,000자까지입니다 (지금 ${values.description.trim().length}자).`;
  if (parseOrder(values.order) === 'invalid') out.order = '0~100000 사이의 정수로 입력해 주세요.';
  const details = productDetails(values as Record<DetailField, string>, kind as never);
  for (const issue of details.issues) {
    const field = issue.field as Field;
    if (!out[field]) out[field] = `${issue.message}.`;
  }
  return out;
}

/**
 * The 기본 정보 form of the product drawer (DEC-056). Checks every field before sending and, when something is wrong,
 * keeps what was typed, marks each field with its own message and lists them in an error summary whose links move
 * focus to the field. If the server still refuses (redirect with an error), the values typed are restored from this
 * tab's session storage — they are unsaved, so the drawer's unsaved-change guard applies to them.
 */
export function ProductDetailsForm({ id, slug, action, defaults, categories, kinds, disabled, problem, hidden }: {
  id: string; slug: string; action?: (form: FormData) => void | Promise<void>; defaults: DetailDefaults;
  categories: { value: string; label: string }[]; kinds: Record<string, CategoryKind>; disabled: boolean; problem?: string; hidden: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [category, setCategory] = useState(defaults.category);
  const [restored, setRestored] = useState(false);
  // Fields follow the saved category, as before: switching a diary to another category keeps its diary values on
  // screen, and the check (with the selected category) asks for them to be cleared first instead of dropping them.
  const kind = kinds[defaults.category];

  // After a refused save the typed values come back; after a successful one the stash is dropped.
  useEffect(() => {
    const raw = sessionStorage.getItem(stashKey(slug));
    sessionStorage.removeItem(stashKey(slug));
    if (!problem || !raw || !form.current) return;
    try {
      const values = JSON.parse(raw) as Partial<DetailDefaults>;
      if (values.category) setCategory(values.category);
      requestAnimationFrame(() => {
        for (const [name, value] of Object.entries(values)) {
          const input = form.current?.elements.namedItem(name);
          if (input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement || input instanceof HTMLSelectElement) input.value = String(value ?? '');
        }
        // The restored values are unsaved: let the drawer know (its guard listens for input events).
        form.current?.querySelector('input[name="title"]')?.dispatchEvent(new Event('input', { bubbles: true }));
        setRestored(true);
      });
    } catch { /* an unreadable stash is ignored */ }
  }, [problem, slug]);

  const read = (): DetailDefaults => {
    const data = new FormData(form.current!);
    return Object.fromEntries(order.map((name) => [name, String(data.get(name) ?? '')])) as DetailDefaults;
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    const values = read();
    const found = detailsProblems(values, kinds[values.category]);
    setErrors(found);
    if (Object.keys(found).length) {
      event.preventDefault();
      requestAnimationFrame(() => summary.current?.focus());
      return;
    }
    setRestored(false);
    sessionStorage.setItem(stashKey(slug), JSON.stringify(values));
  };
  const clear = (name: Field) => setErrors((all) => { if (!all[name]) return all; const next = { ...all }; delete next[name]; return next; });
  const below: ('label' | 'input' | 'description' | 'error')[] = ['label', 'input', 'error', 'description'];
  const fieldId = (name: Field) => `${id}-${name}`;
  const common = (name: Field) => ({ id: fieldId(name), name, error: errors[name], inputWrapperOrder: below, disabled, onInput: () => clear(name), onChange: () => clear(name) });
  const short = (name: Field, extra: object = {}) => <TextInput {...common(name)} label={labels[name]} size="xs" inputMode={name === 'colour' ? undefined : 'numeric'}
    defaultValue={defaults[name]} maxLength={name === 'colour' ? 40 : 4} {...extra} />;
  const list = order.filter((name) => errors[name]);
  // Visitors read the reviewed texts of these products from the code (lib/catalog.ts, lib/diary-intros.ts), not from here.
  const fixedText = isIssueSlug(slug) ? '이 교재의 방문자 화면 제목과 소개는 홈페이지에 정해 둔 문구를 씁니다. 여기서 바꾼 글은 스튜디오에만 보입니다.'
    : kinds[category] === 'diary' ? '시리즈로 묶인 다이어리는 방문자 화면에 시리즈 이름과 색상, 준비된 소개가 먼저 나옵니다. 그런 상품은 여기서 바꾼 제목과 소개가 보이지 않을 수 있습니다.' : '';

  return <form ref={form} id={id} data-scope={id} action={action} className={s.drawerForm} onSubmit={onSubmit} noValidate>
    {hidden}<DrawerPending scope={id} />
    {list.length > 0 && <div ref={summary} tabIndex={-1} className={s.callout} data-tone="error" role="alert" aria-labelledby={`${id}-errors`}>
      <p id={`${id}-errors`}><strong>저장하지 않았습니다. 고칠 항목 {list.length}개</strong> · 입력한 값은 그대로 있습니다.</p>
      <ul className={s.issueList} data-tone="block">{list.map((name) => <li key={name}><span aria-hidden="true">✕ </span>
        <a href={`#${fieldId(name)}`} onClick={(event) => { event.preventDefault(); document.getElementById(fieldId(name))?.focus(); }}>{labels[name]}</a>: {errors[name]}</li>)}</ul>
    </div>}
    {restored && problem && <p className={s.callout} data-tone="warn" role="status">서버가 저장하지 않았습니다. 입력한 값을 되살렸으니 확인한 뒤 다시 저장해 주세요.</p>}
    {categories.length > 0 && <NativeSelect {...common('category')} label="분류" data={categories} value={category}
      onChange={(event) => { setCategory(event.currentTarget.value); clear('category'); }} description="분류를 바꿔도 상품 주소는 바뀌지 않습니다. 다이어리 정보는 다이어리 분류에서만 저장됩니다." />}
    {fixedText && <p className={s.meta} data-fixed-text>{fixedText}</p>}
    <TextInput {...common('title')} label="제목" defaultValue={defaults.title} required maxLength={200} description="바꿔도 주소와 기존 주문의 제목은 그대로입니다." />
    <Textarea {...common('description')} label="소개" defaultValue={defaults.description} maxLength={2000} autosize minRows={4} maxRows={12} description="공개하려면 필요합니다 · 최대 2,000자" />
    <div className={s.fieldRow}>
      <TextInput {...common('order')} label="표시 순서" size="xs" inputMode="numeric" defaultValue={defaults.order} description="작을수록 앞" />
    </div>
    {kind === 'diary' && <fieldset className={s.fieldset} disabled={disabled}><legend>다이어리 정보 (선택 · 주소에는 들어가지 않음)</legend>
      <div className={s.fieldRow}>
        <NativeSelect {...common('dated')} label="날짜" size="xs" defaultValue={defaults.dated}
          data={[{ value: '', label: '정하지 않음' }, { value: 'dated', label: '날짜 있음' }, { value: 'undated', label: '날짜 없음' }]} />
        {short('duration')}{short('colour')}
      </div>
      <div className={s.fieldRow}>{short('yearFrom')}{short('monthFrom')}{short('yearTo')}{short('monthTo')}</div>
    </fieldset>}
    {kind === 'workbook' && <fieldset className={s.fieldset} disabled={disabled}><legend>월호 정보 (선택 · 주소에는 들어가지 않음)</legend>
      <div className={s.fieldRow}>{short('issueMonth')}{short('issueYear', { description: '내용에 연도가 적힌 경우만' })}</div>
    </fieldset>}
    {/* Fields of another kind stay empty so a category change never sends stale details. */}
  </form>;
}
