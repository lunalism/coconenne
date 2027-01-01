'use client';

import { NativeSelect, TextInput } from '@mantine/core';
import { useEffect, useState } from 'react';
import { inWon, leftOf, priceFor, units } from '@/lib/goods/money';
import r from '@/app/studio-register.module.css';

type Sheet = { currency: 'USD' | 'JPY'; price: string; rate: string; fixed: string; won: string; day: string; goal: string };
const blank: Sheet = { currency: 'USD', price: '', rate: '', fixed: '', won: '', day: '', goal: '' }, key = 'cn-studio-pricing';
const why = { missing: '빈칸이 있어 계산하지 않았습니다. 수수료가 없으면 0이라고 써 주세요.', rate: '비율 수수료가 100% 이상이면 계산할 수 없습니다.', loss: '수수료가 가격보다 커서 남는 금액이 없습니다.' } as const;

/** Studio → 수익 계산기: what is left of a price after the fees the operator writes down. Nothing is filled in or looked up. */
export function Calculator() {
  const [now, setNow] = useState(blank), [listening, setListening] = useState(false), set = (more: Partial<Sheet>) => setNow({ ...now, ...more });
  useEffect(() => { setListening(true); try { const kept = JSON.parse(localStorage.getItem(key) ?? 'null'); if (kept && typeof kept === 'object') setNow({ ...blank, ...Object.fromEntries(Object.entries(kept).filter(([name, value]) => name in blank && typeof value === 'string')), currency: kept.currency === 'JPY' ? 'JPY' : 'USD' }); } catch { /* it starts empty */ } }, []);
  useEffect(() => { if (now !== blank) try { localStorage.setItem(key, JSON.stringify(now)); } catch { /* not kept then */ } }, [now]);
  const digits = now.currency === 'USD' ? 2 : 0, minor = digits ? 100 : 1, show = (value: number) => (digits ? `$${(value / 100).toFixed(2)}` : `${value.toLocaleString('ko-KR')}엔`), wrong = (text: string, decimals: 0 | 2) => (text.trim() && units(text, decimals) === null ? (decimals ? '숫자로 써 주세요. 소수는 둘째 자리까지입니다.' : '정수로 써 주세요.') : undefined);
  const fee = { rate: units(now.rate, 2), fixed: units(now.fixed, digits) }, left = leftOf(units(now.price, digits), fee), goal = priceFor(units(now.goal, digits), fee), won = left.ok ? inWon(left.left, units(now.won, 2), minor) : null, unit = digits ? '달러' : '엔';
  const field = (name: keyof Sheet, label: string, decimals: 0 | 2, help: string) => <div><TextInput label={label} description={help} inputMode="decimal" value={now[name]} error={wrong(now[name], decimals)} onChange={(event) => set({ [name]: event.currentTarget.value })} /></div>;
  return <div className={r.flow} data-pricing><div className={r.title}><div><h1>수익 계산기</h1><p>판매처 수수료를 빼고 남는 예상 금액입니다. 세금, 결제 대행 수수료, 환불은 직접 넣은 것만 계산합니다.</p></div></div>
    <fieldset className={r.halves} disabled={!listening}><section className={r.card}><h2>가격과 수수료</h2><div className={r.grid}>
      <div><NativeSelect label="통화" description="판매처에 적은 통화" value={now.currency} data={[{ value: 'USD', label: '미국 달러 (USD)' }, { value: 'JPY', label: '일본 엔 (JPY)' }]} onChange={(event) => set({ currency: event.currentTarget.value === 'JPY' ? 'JPY' : 'USD', price: '', fixed: '', won: '', day: '', goal: '' })} /></div>
      {field('price', `판매 가격 (${unit})`, digits, '고객이 내는 금액')}{field('rate', '비율 수수료 (%)', 2, '판매처 안내에 적힌 비율')}{field('fixed', `건당 수수료 (${unit})`, digits, '없으면 0')}
      {field('won', `환율 (1${unit}에 원)`, 2, '확인한 환율을 직접 입력')}<div><TextInput type="date" label="환율을 확인한 날" description="오래된 환율인지 알아보기 위한 기록" value={now.day} onChange={(event) => set({ day: event.currentTarget.value })} /></div></div></section>
      <section className={r.card}><h2>한 건 팔면</h2>{left.ok ? <div className={r.sum} data-left={left.left}><span>예상 정산 금액</span><strong>{show(left.left)}</strong>{won !== null ? <span data-won={won}>약 {won.toLocaleString('ko-KR')}원{now.day ? ` · ${now.day} 환율` : ' · 환율 날짜 없음'}</span> : <span>환율을 넣으면 원으로도 보입니다.</span>}</div> : <p role="status">{why[left.why]}</p>}
        <div className={r.grid}><div className={r.wide}><TextInput label={`남기고 싶은 금액 (${unit})`} description="이만큼 남기려면 얼마에 팔아야 하는지 계산합니다" inputMode="decimal" value={now.goal} error={wrong(now.goal, digits)} onChange={(event) => set({ goal: event.currentTarget.value })} /></div></div>
        {now.goal.trim() && (goal.ok ? <p data-goal={goal.price}>가격을 <b>{show(goal.price)}</b> 이상으로 정하면 됩니다.</p> : <p role="status">{why[goal.why]}</p>)}<p className={r.dim}>실제 정산액은 판매처의 정산 기록이 기준입니다. 이 화면은 상품 가격을 바꾸지 않습니다.</p></section></fieldset></div>;
}
