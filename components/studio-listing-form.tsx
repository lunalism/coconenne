'use client';

import { useActionState } from 'react';
import { PendingButton } from '@/components/pending-button';
import { priceField } from '@/lib/admin/listings';
import type { Listing } from '@/lib/commerce/listings';
import { currencies, offerStates } from '@/lib/commerce/offers';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import s from '@/app/site.module.css';

/** One outside product page: its address, name, versions and prices. */
export function ListingForm({ listing, action }: { listing: Listing; action?: (previous: OfferSaveState, form: FormData) => Promise<OfferSaveState> }) {
  const [state, submit] = useActionState(action ?? (async (previous: OfferSaveState) => previous), { status: 'idle' } as OfferSaveState);
  const errors: Record<string, string> = state.status === 'invalid' ? state.errors : {};
  const problem = (key: string) => errors[key] && <span role="alert" className={s.meta} id={`problem-${key}`}>{errors[key]}</span>;
  const states = Object.entries(offerStates).map(([value, label]) => <option key={value} value={value}>{label}</option>);
  return <form action={submit} className={s.listingForm} data-listing-form={listing.id}>
    {errors.form && <p role="alert">{errors.form}</p>}
    <label>상품 페이지 주소<input className={s.input} name="url" type="url" required defaultValue={listing.url} maxLength={400} autoComplete="off" aria-invalid={Boolean(errors.url)} aria-describedby={errors.url ? 'problem-url' : undefined} />{problem('url')}</label>
    <label>판매처의 상품 이름<input className={s.input} name="title" required defaultValue={listing.title} maxLength={200} autoComplete="off" />{problem('title')}</label>
    <div className={s.inline}>
      <label>판매 상태 <select className={s.input} name="state" defaultValue={listing.state}>{states}</select></label>
      <label>통화 <select className={s.input} name="currency" defaultValue={listing.currency}>{Object.keys(currencies).map((code) => <option key={code}>{code}</option>)}</select></label>
      {!listing.options.length && <label>가격 (0은 무료) <input className={s.input} name="price" inputMode="decimal" size={8} defaultValue={priceField(listing.priceMinor, listing.currency)} autoComplete="off" />{problem('price')}</label>}
    </div>
    {listing.kind === 'diary' && <label><input type="checkbox" name="all_colours" defaultChecked={listing.allColours} /> 한 번 구매하면 다섯 가지 색상을 모두 받는다고 안내</label>}
    {listing.options.length > 0 && <div className={s.scroll}><table className={`${s.table} ${s.stackTable}`}><thead><tr><th scope="col">연결된 상품</th><th scope="col">판매처의 옵션 이름</th><th scope="col">가격</th><th scope="col">상태</th><th scope="col">옵션 링크</th></tr></thead>
      <tbody>{listing.options.map((option) => <tr key={option.key} data-listing-option={option.key}><th scope="row">{optionLabel(option.key)}</th>
        <td data-label="옵션 이름"><input className={s.input} name={`name:${option.key}`} aria-label={`${optionLabel(option.key)} 옵션 이름`} defaultValue={option.name} maxLength={100} required autoComplete="off" />{problem(`option:${option.key}`)}</td>
        <td data-label="가격"><input className={s.input} name={`price:${option.key}`} aria-label={`${optionLabel(option.key)} 가격`} inputMode="decimal" size={7} defaultValue={priceField(option.priceMinor, listing.currency)} autoComplete="off" /></td>
        <td data-label="상태"><select className={s.input} name={`state:${option.key}`} aria-label={`${optionLabel(option.key)} 상태`} defaultValue={option.state}>{states}</select></td>
        <td data-label="옵션 링크">{option.checked ? '검증 완료' : '상품 주소만'}</td></tr>)}</tbody></table></div>}
    <PendingButton disabled={!action}>저장하고 상품 페이지 확인</PendingButton>
  </form>;
}

/** `24-dated-2027-2028` → 2년 날짜형 2027–2028; `03` → 3월호. */
export function optionLabel(key: string) {
  if (key === 'half') return '1~6월호 묶음';
  if (key === 'full') return '12개월 전권';
  if (/^\d{2}$/.test(key)) return `${Number(key)}월호`;
  const [months, kind, from, to] = key.split('-'), length = Number(months) % 12 ? `${months}개월` : `${Number(months) / 12}년`;
  return kind === 'dated' ? `${length} 날짜형 ${from}${to !== from ? `–${to}` : ''}` : `${length} 만년형`;
}
