'use client';

import { Button, Checkbox, NativeSelect, TextInput } from '@mantine/core';
import { useMemo, useState } from 'react';
import { refreshAll } from '@/app/[locale]/studio/content-actions';
import { ContentCheck } from '@/components/content-check';
import { bulkOffers } from '@/app/[locale]/studio/offer-actions';
import { offerGroups, type OffersData } from '@/lib/admin/offers';
import { currencies, offerLocales, offerStates, priceModes, type PriceMode } from '@/lib/commerce/offers';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

/** Sale state or price of many links at once; products without a link are counted, not changed. */
export function BulkOffers({ data, mark }: { data: OffersData; mark: string }) {
  const [done, setDone] = useState(false);
  const groups = useMemo(() => offerGroups(data.products), [data]);
  const [group, setGroup] = useState(''), [state, setState] = useState(''), [priced, setPriced] = useState(false), [mode, setMode] = useState('exact'), [currency, setCurrency] = useState('USD'), [amount, setAmount] = useState(''), [look, setLook] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const products = groups.filter((item) => !group || item.key === group).flatMap((item) => item.products), slugs = new Set(products.map((item) => item.slug)), rows = data.offers.filter((row) => slugs.has(row.slug)), without = products.filter((item) => !data.offers.some((row) => row.slug === item.slug)).length;
  const again = <T,>(set: (value: T) => void) => (value: T) => { set(value); setLook(false); setSure(false); setSaid(''); }, needs = ['exact', 'from', 'about'].includes(mode);
  const send = async () => { setBusy(true); const answer = await bulkOffers(rows.map(({ id, revision }) => ({ id, revision })), state, priced ? { mode, currency, amount } : null); setBusy(false); setDone(answer.ok); setSaid(answer.message); setLook(false); setSure(false); };
  return <details className={s.card} data-bulk-offers><summary>판매 상태와 가격 한꺼번에 바꾸기</summary><div className={s.stack} style={{ marginTop: 12 }}>
    <div className={e.toolbar}><NativeSelect label="대상" value={group} data={[{ value: '', label: '모든 상품' }, ...groups.map((item) => ({ value: item.key, label: item.name }))]} onChange={(event) => again(setGroup)(event.currentTarget.value)} />
      <NativeSelect label="판매 상태" value={state} data={[{ value: '', label: '그대로 두기' }, ...Object.entries(offerStates).map(([value, label]) => ({ value, label }))]} onChange={(event) => again(setState)(event.currentTarget.value)} /></div>
    <Checkbox label="가격 표시도 바꾸기" checked={priced} onChange={(event) => again(setPriced)(event.currentTarget.checked)} />
    {priced && <div className={e.toolbar}><NativeSelect label="표시 방법" value={mode} data={Object.entries(priceModes).map(([value, label]) => ({ value, label }))} onChange={(event) => again(setMode)(event.currentTarget.value as PriceMode)} />
      {needs && <><TextInput label="금액" inputMode="decimal" value={amount} onChange={(event) => again(setAmount)(event.currentTarget.value)} /><NativeSelect label="통화" value={currency} data={Object.keys(currencies)} onChange={(event) => again(setCurrency)(event.currentTarget.value)} /></>}</div>}
    <p className={s.meta}>상품마다 따로 저장한 판매 링크 {rows.length}개가 바뀝니다. 따로 저장한 링크가 없는 상품 {without}개는 바뀌지 않으며, 공통 판매 페이지의 설정을 따릅니다. Gumroad의 상품은 바뀌지 않습니다.</p>
    {!look ? <div><Button disabled={!rows.length || (!state && !priced)} onClick={() => setLook(true)}>바뀔 내용 미리 보기</Button></div> : <div className={s.note}><ul className={e.changes}>{rows.map((row) => <li key={row.id}><b>{data.products.find((item) => item.slug === row.slug)?.title} · {offerLocales[row.locale]}</b><span>{offerStates[row.state]}{state ? ` → ${offerStates[state as keyof typeof offerStates]}` : ''}{priced ? ` · ${priceModes[mode as PriceMode]}${needs ? ` ${amount} ${currency}` : ''}` : ''}</span></li>)}</ul>
      <Checkbox my="sm" label={`${rows.length}개를 지금 바꿉니다.`} checked={sure} onChange={(event) => setSure(event.currentTarget.checked)} /><Button disabled={!sure} loading={busy} onClick={() => void send()}>한꺼번에 바꾸기</Button></div>}
    {said && <p role="status">{said}</p>}{done && said && <ContentCheck mark={mark} path="/books" refresh={refreshAll} />}</div></details>;
}
