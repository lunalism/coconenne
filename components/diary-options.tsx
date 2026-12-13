'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useTransition } from 'react';
import { diarySwatches } from '@/lib/commerce/diary';
import { productPath } from '@/lib/commerce/readiness';
import type { Option } from '@/lib/commerce/diary-series';
import s from '@/app/site.module.css';

/**
 * Colour of one diary edition (DEC-073, compact swatches DEC-076): only the colours of exactly this product (same
 * series, duration, date format and record period) that have a published SKU. Each swatch is a link to exactly one
 * published SKU (its own page and URL, so the choice is shareable and works without script). While that page loads,
 * the purchase button is disabled, so checkout can only be opened for the SKU whose title, cover and price are on
 * screen (DEC-075); the checkout page and the server bind the order to that SKU again.
 *
 * DiaryChoice holds the loading state for the whole hero; ColourSwatches and PurchaseGuard read it, so the swatches
 * and the purchase card can sit in different cells of one grid.
 */
type Choice = { loading: boolean; target: string | null; go: (event: React.MouseEvent<HTMLAnchorElement>, slug: string) => void };
const ChoiceContext = createContext<Choice>({ loading: false, target: null, go: () => undefined });
/** True while another colour's page is loading: the purchase button must not lead to the previous SKU. */
export const useOptionsLoading = () => useContext(ChoiceContext).loading;

export function DiaryChoice({ selected, children }: { selected: string; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<string | null>(null);
  const go = (event: React.MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return; // new tab: plain link
    event.preventDefault();
    setTarget(slug);
    start(() => router.push(productPath(slug), { scroll: false }));
  };
  const loading = pending && target !== null && target !== selected;
  return <ChoiceContext.Provider value={{ loading, target, go }}>{children}</ChoiceContext.Provider>;
}

/** Five (or fewer) small swatches; the selected one has a ring and a check mark, and its name is written beside the heading. */
export function ColourSwatches({ colours }: { colours: Option[] }) {
  const { loading, target, go } = useContext(ChoiceContext);
  const shown = colours.filter((option) => option.slug); // published SKUs of this edition only
  const current = shown.find((option) => option.current);
  return <section className={`${s.card} ${s.colourCard}`} aria-labelledby="diary-options-title" data-diary-colours>
    <div className={s.colourHead}>
      <h2 id="diary-options-title">색상</h2>
      {current && <p className={`${s.colourName} ${s.keep}`} data-colour-name>{current.label}</p>}
    </div>
    <fieldset className={s.optionGroup}>
      <legend className={s.visuallyHidden}>색상</legend>
      <ul className={s.swatchOptions}>{shown.map((option) => {
        const dot = <span className={s.swatchDot} style={{ background: diarySwatches[option.key] ?? '#ddd' }} aria-hidden>
          {option.current && <svg viewBox="0 0 16 16" className={s.swatchCheck}><path d="M3.5 8.5l3 3 6-7" /></svg>}</span>;
        return <li key={option.key}>{option.current
          ? <span className={`${s.swatchOption} ${s.swatchCurrent}`} aria-current="true" title={option.label}>
              {dot}<span className={s.visuallyHidden}>{option.label} (선택됨)</span></span>
          : <Link href={productPath(option.slug!)} scroll={false} className={s.swatchOption} aria-label={`색상 ${option.label}`} title={option.label}
              aria-busy={loading && target === option.slug ? true : undefined} onClick={(event) => go(event, option.slug!)}>
              {dot}<span className={s.visuallyHidden}>{option.label}</span></Link>}</li>;
      })}</ul>
    </fieldset>
    {loading && <p className={s.meta} role="status">고른 색상을 불러오는 중입니다. 불러온 뒤에 구매할 수 있습니다.</p>}
  </section>;
}

/** Disables everything inside (the purchase card) while another colour loads. */
export function PurchaseGuard({ children }: { children: React.ReactNode }) {
  const loading = useOptionsLoading();
  return <fieldset className={`${s.bareFieldset} ${s.heroFill}`} disabled={loading} aria-busy={loading || undefined}>{children}</fieldset>;
}
