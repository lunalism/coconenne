'use client';

import { Button } from '@mantine/core';
import type { Paddle } from '@paddle/paddle-js';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StartResult } from '@/app/[locale]/orders/card-actions';
import { errorMessage } from '@/lib/commerce/errors';
import type { Locale } from '@/lib/i18n/config';
import { priceIn } from '@/lib/i18n/format';
import { paymentCopy } from '@/lib/i18n/messages/payment';
import { cardPhase, refundedTotal, refundPending, type CardState } from '@/lib/payments/state';
import s from '@/app/site.module.css';

type Props = { order: string; state: CardState; locale: Locale; token: string | null; autoOpen: boolean;
  start: (order: string) => Promise<StartResult>; check: (order: string) => Promise<CardState | null> };
/** The provider's answers are polled this often, for this long, before the page says it is taking longer. */
const every = 2500, patience = 45_000;

/** The payment part of a card order: opens the provider's window and shows what the database knows, never what the window claims. */
export function CardPayment({ order, state: initial, locale, token, autoOpen, start, check }: Props) {
  const t = paymentCopy[locale], router = useRouter();
  const [state, setState] = useState(initial);
  const [step, setStep] = useState<'idle' | 'opening' | 'open' | 'checking' | 'slow'>('idle');
  const [message, setMessage] = useState('');
  const paddle = useRef<Paddle | undefined>(undefined);
  const paid = useRef(false), alive = useRef(true), opened = useRef(false);
  useEffect(() => { setState(initial); }, [initial]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const confirm = useCallback(async () => {
    setStep('checking'); setMessage('');
    const until = Date.now() + patience;
    while (alive.current && Date.now() < until) {
      const next = await check(order).catch(() => null);
      if (!alive.current) return;
      if (next) {
        setState(next);
        const phase = cardPhase(next);
        if (phase !== 'unpaid' && phase !== 'processing' && !(phase === 'failed' && paid.current)) { setStep('idle'); router.refresh(); return; }
      }
      await new Promise((done) => setTimeout(done, every));
    }
    if (alive.current) setStep('slow');
  }, [check, order, router]);

  const pay = useCallback(async () => {
    if (!token) return;
    setStep('opening'); setMessage('');
    const started = await start(order).catch((): StartResult => ({ ok: false, code: 'CN_NETWORK' }));
    if (!alive.current) return;
    if (!started.ok) { setStep('idle'); setMessage(errorMessage(started.code) ?? t.failedOpen); return; }
    if (started.transaction === null) { void confirm(); return; }
    try {
      const { initializePaddle } = await import('@paddle/paddle-js');
      paddle.current ??= await initializePaddle({ environment: 'sandbox', token, eventCallback: (event) => {
        if (event.name === 'checkout.completed') { paid.current = true; paddle.current?.Checkout.close(); void confirm(); }
        if (event.name === 'checkout.closed' && !paid.current) { setStep('idle'); setMessage(t.closed); }
        if (event.name === 'checkout.error') { setStep('idle'); setMessage(t.failedOpen); }
      } });
      if (!paddle.current) throw new Error('unavailable');
      paid.current = false;
      paddle.current.Checkout.open({ transactionId: started.transaction, settings: { displayMode: 'overlay', theme: 'light', locale: locale === 'ko' ? 'ko' : 'en', showAddDiscounts: false, allowLogout: false } });
      setStep('open');
    } catch { if (alive.current) { setStep('idle'); setMessage(t.failedOpen); } }
  }, [confirm, locale, order, start, t, token]);

  const phase = cardPhase(state);
  // Straight from the order form: open once, then forget it, so a reload never opens the window again.
  useEffect(() => {
    if (!autoOpen || opened.current || phase !== 'unpaid') return;
    opened.current = true;
    window.history.replaceState(null, '', window.location.pathname);
    void pay();
  }, [autoOpen, phase, pay]);

  const shown = step === 'checking' ? { title: t.checking, text: t.checkingText } : step === 'slow' ? { title: t.slowTitle, text: t.slowText } : t.phase[phase];
  const refunded = refundedTotal(state), won = (value: number) => priceIn(locale, value);
  return <section className={`${s.card} ${s.stack}`} aria-labelledby="card-payment-title" data-card-payment={phase} data-step={step}>
    <div role={phase === 'failed' || phase === 'attention' ? 'alert' : 'status'} aria-live="polite">
      <h2 id="card-payment-title">{shown.title}</h2><p>{shown.text}</p>
      {message && <p data-card-message>{message}</p>}
    </div>
    {state.environment === 'sandbox' && <p className={s.note} data-test-payment>{t.test}</p>}
    {phase === 'delivered' && refunded > 0 && <p>{t.partial(won(refunded))}</p>}
    {refundPending(state) && <p>{t.refunding}</p>}
    {phase === 'refunded' && refunded === 0 && <p>{t.disputed}</p>}
    {(phase === 'unpaid' || phase === 'failed') && step !== 'checking' && step !== 'slow' && (token
      ? <Button onClick={() => void pay()} loading={step === 'opening'} disabled={step === 'open'}>{phase === 'failed' ? t.retry : t.open}</Button> : <p>{errorMessage('CN_CARD_UNAVAILABLE')}</p>)}
    {(step === 'slow' || (phase === 'processing' && step === 'idle')) && <Button variant="default" onClick={() => void confirm()}>{t.check}</Button>}
    {phase === 'delivered' && <p><Link href="/library">{t.library}</Link></p>}
  </section>;
}
