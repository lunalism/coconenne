'use client';

import { Checkbox, NativeSelect, TextInput } from '@mantine/core';
import { useActionState, useState } from 'react';
import { OfferCard } from '@/components/offer-card';
import { PendingButton } from '@/components/pending-button';
import { defaultVariant, editionUrls, parseOffer, variantField, type OfferProduct, type OfferRow } from '@/lib/admin/offers';
import { buttonLabel, checkOfferUrl, currencies, moneyText, offerLocales, offerStates, platforms, priceModes, urlProblems, type Offer, type OfferView, type PlatformCode } from '@/lib/commerce/offers';
import type { Locale } from '@/lib/i18n/config';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import s from '@/app/site.module.css';

type Save = (previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>;
type Draft = { platform: string; locale: string; url: string; external_ref: string; price_mode: string; price: string; currency: string; button_label: string; state: string; sort_order: string; visible: boolean };
const fromRow = (row: OfferRow | null, locale: string): Draft => ({ platform: row?.platform ?? 'gumroad', locale: row?.locale ?? locale, url: row?.url ?? '', external_ref: row?.external_ref ?? '', price_mode: row?.price_mode ?? 'at_seller',
  price: row?.price_minor && row.currency ? String(row.price_minor / 10 ** currencies[row.currency]) : '', currency: row?.currency ?? 'USD', button_label: row?.button_label ?? '', state: row?.state ?? 'on_sale', sort_order: String(row?.sort_order ?? 100), visible: row?.visible ?? true });

/** What the visitor will see with these values, before anything is saved. */
function previewOf(draft: Draft): OfferView {
  const parsed = parseOffer({ get: (name) => (name === 'visible' ? (draft.visible ? 'on' : null) : draft[name as keyof Draft] ?? null) });
  if (!parsed.ok || !draft.visible || draft.state === 'preparing') return { state: 'preparing' };
  if (draft.state === 'stopped' || draft.state === 'ended') return { state: draft.state };
  const { values } = parsed;
  const offer: Offer = { platform: parsed.platform, locale: parsed.locale, state: 'on_sale', url: values.url, priceMode: values.price_mode, priceMinor: values.price_minor, currency: values.currency, buttonLabel: values.button_label };
  return { state: 'on_sale', offers: [offer] };
}

/**
 * One offer, or with `edition` the same page for every colour of a diary. The preview follows the typing; visitors see the
 * change only after saving and after the address was found to open. Without `action` (the local review copy) nothing is sent.
 */
export function OfferForm({ row, locale, edition, action }: { row: OfferRow | null; locale: string; edition?: readonly OfferProduct[]; action?: Save }) {
  const [state, submit, pending] = useActionState<OfferSaveState, FormData>(async (previous, form) => (action ? action(previous, form) : previous), { status: 'idle' });
  const [draft, setDraft] = useState(() => fromRow(row, locale));
  const [split, setSplit] = useState(true);
  const [names, setNames] = useState<Record<string, string>>(() => Object.fromEntries((edition ?? []).map((product) => [product.slug, defaultVariant(product)])));
  const set = (key: keyof Draft) => (event: { currentTarget: { value: string } }) => { const { value } = event.currentTarget; setDraft((old) => ({ ...old, [key]: value })); };
  const errors: Record<string, string> = state.status === 'invalid' ? state.errors : {};
  const checked = checkOfferUrl(draft.platform as PlatformCode, draft.url);
  const view = previewOf(draft), shownIn: Locale = draft.locale === 'en' || draft.locale === 'ja' ? draft.locale : 'ko';
  const priced = ['exact', 'from', 'about'].includes(draft.price_mode), disabled = !action;
  return <div className={s.offerEditor}>
    <form action={submit} className={s.stack} noValidate aria-busy={pending || undefined} data-offer-form>
      {state.status === 'saved' && <p className={s.note} role="status">{state.count}개를 저장했습니다. 주소가 열리는지 확인된 상품만 방문자에게 구매 버튼이 보입니다.</p>}
      {errors.form && <p className={s.note} role="alert">{errors.form}</p>}
      <div className={s.fieldRow}>
        <NativeSelect label="판매처" name="platform" value={draft.platform} onChange={set('platform')} disabled={!!row}
          data={Object.entries(platforms).map(([value, item]) => ({ value, label: item.enabled ? item.name : `${item.name} (준비 중)`, disabled: !item.enabled }))} />
        <NativeSelect label="보여 줄 언어" name="locale" value={draft.locale} onChange={set('locale')} disabled={!!row} data={Object.entries(offerLocales).map(([value, label]) => ({ value, label }))} />
        <NativeSelect label="판매 상태" name="state" value={draft.state} onChange={set('state')} data={Object.entries(offerStates).map(([value, label]) => ({ value, label }))} />
      </div>
      {row && <><input type="hidden" name="platform" value={draft.platform} /><input type="hidden" name="locale" value={draft.locale} /></>}
      <TextInput label={edition ? '판매처 상품 주소 (색상을 붙이지 않은 기본 주소)' : '판매 주소'} name="url" value={draft.url} onChange={set('url')} type="url" inputMode="url" autoComplete="off" spellCheck={false}
        placeholder="https://이름.gumroad.com/l/상품" error={errors.url ?? (draft.url && !checked.ok ? urlProblems[checked.problem] : undefined)} />
      <div className={s.fieldRow}>
        <NativeSelect label="가격 표시" name="price_mode" value={draft.price_mode} onChange={set('price_mode')} data={Object.entries(priceModes).map(([value, label]) => ({ value, label }))} />
        {priced && <TextInput label="금액" name="price" value={draft.price} onChange={set('price')} inputMode="decimal" autoComplete="off" error={errors.price} />}
        {priced && <NativeSelect label="통화" name="currency" value={draft.currency} onChange={set('currency')} data={Object.keys(currencies)} />}
      </div>
      <div className={s.fieldRow}>
        <TextInput label="버튼 문구 (비우면 기본 문구)" name="button_label" value={draft.button_label} onChange={set('button_label')} maxLength={60} autoComplete="off" error={errors.label} />
        <TextInput label="판매처 상품 번호 (선택)" name="external_ref" value={draft.external_ref} onChange={set('external_ref')} autoComplete="off" error={errors.ref} />
        <TextInput label="표시 순서" name="sort_order" value={draft.sort_order} onChange={set('sort_order')} inputMode="numeric" autoComplete="off" />
      </div>
      <Checkbox name="visible" label="방문자에게 보이기" checked={draft.visible} onChange={(event) => { const { checked: on } = event.currentTarget; setDraft((old) => ({ ...old, visible: on })); }} />
      {edition && <fieldset className={s.fieldset}><legend>색상별 옵션</legend>
        <Checkbox name="split" label="색상마다 판매처의 해당 옵션을 바로 열기" checked={split} onChange={(event) => setSplit(event.currentTarget.checked)} />
        {split && <><p className={s.fieldNote}>판매처에 만든 옵션 이름과 글자까지 똑같아야 합니다.</p><div className={s.fieldRow}>{edition.map((product) => <TextInput key={product.slug} label={defaultVariant(product)} name={variantField(product.slug)} value={names[product.slug] ?? ''} autoComplete="off"
          onChange={(event) => { const { value } = event.currentTarget; setNames((old) => ({ ...old, [product.slug]: value })); }} />)}</div></>}
        {split && checked.ok && <ul className={s.plainList}>{editionUrls(checked.url, edition, (product) => names[product.slug] ?? '').map((item) => <li key={item.slug} className={s.offerUrl}>{item.url}</li>)}</ul>}
      </fieldset>}
      <div className={s.inline}><PendingButton disabled={disabled} pendingLabel="저장하고 주소 확인 중…">{edition ? `${edition.length}개 색상에 저장` : '저장'}</PendingButton>
        {disabled && <span className={s.meta}>검토용 합성 화면에서는 저장되지 않습니다.</span>}</div>
    </form>
    <section className={s.stack} aria-label="미리보기" data-offer-preview={view.state}>
      <h3 className={s.sectionTitle}>방문자에게 보이는 모습 <span className={s.scope}>저장 전 미리보기</span></h3>
      <div className={s.previewFrame} lang={shownIn}><OfferCard view={view} locale={shownIn} /></div>
      {view.state === 'on_sale' && <p className={s.cellNote}>버튼: {buttonLabel(view.offers[0], shownIn)} ↗{view.offers[0].priceMinor !== null && view.offers[0].currency ? ` · 금액 ${moneyText(view.offers[0].priceMinor, view.offers[0].currency, shownIn)}` : ''}</p>}
    </section>
  </div>;
}
