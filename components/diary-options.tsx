'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { productPath } from '@/lib/commerce/readiness';
import type { Option } from '@/lib/commerce/diary-series';
import s from '@/app/site.module.css';

/**
 * Colour of one diary edition (DEC-073): only the colours of exactly this product (same series, duration, date
 * format and record period). Each colour is a link to exactly one published SKU (its own page and URL, so the
 * choice is shareable and works without script). While that page loads, the order form below is disabled, so an
 * order can only be placed for the SKU whose title, cover, price and notice are on screen; the server binds the
 * order to that SKU again, and the form (with its agreement) is keyed by SKU. A colour with no published SKU in
 * this edition has no link and says so; nothing is substituted.
 */
export function DiaryOptions({ edition, colours, selected, children }: { edition: string; colours: Option[]; selected: string; children: React.ReactNode }) {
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
  return <>
    <section className={s.card} aria-labelledby="diary-options-title">
      <h2 id="diary-options-title">색상 고르기</h2>
      <p className={s.meta}>{edition}의 색상입니다. 색상을 바꾸면 그 색상의 표지·가격·주문으로 함께 바뀌고, 고른 색상의 주소를 그대로 공유할 수 있습니다.</p>
      <fieldset className={s.optionGroup}>
        <legend>색상</legend>
        <ul className={s.optionList}>{colours.map((option) => <li key={option.key}>
          {option.slug && !option.current
            ? <Link href={productPath(option.slug)} scroll={false} className={s.option} aria-label={`색상 ${option.label}`}
                aria-busy={loading && target === option.slug ? true : undefined} onClick={(event) => go(event, option.slug!)}>{option.label}</Link>
            : option.current
              ? <span className={`${s.option} ${s.optionCurrent}`} aria-current="true" aria-label={`색상 ${option.label} (선택됨)`}>{option.label}</span>
              : <span className={`${s.option} ${s.optionOff}`} aria-disabled="true">{option.label}<small>{option.note}</small></span>}
        </li>)}</ul>
      </fieldset>
      {loading && <p className={s.meta} role="status">고른 색상을 불러오는 중입니다. 불러온 뒤에 주문할 수 있습니다.</p>}
    </section>
    <fieldset className={s.bareFieldset} disabled={loading} aria-busy={loading || undefined}>{children}</fieldset>
  </>;
}
