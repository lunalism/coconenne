'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { productPath } from '@/lib/commerce/readiness';
import type { OptionGroup } from '@/lib/commerce/diary-series';
import s from '@/app/site.module.css';

/**
 * Diary options (DEC-069): duration, date format and colour of one series. Each option is a link to exactly one
 * published product (its own page and URL, so the choice is shareable and works without script). While the
 * chosen product's page loads, the order form below is disabled, so an order can only be placed for the product
 * whose title, price and notice are on screen; the server binds the order to that product again. Options with
 * no published product have no link and say why; nothing is substituted.
 */
export function DiaryOptions({ groups, selected, children }: { groups: OptionGroup[]; selected: string; children: React.ReactNode }) {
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
      <h2 id="diary-options-title">판 고르기</h2>
      <p className={s.meta}>기간·날짜 형식·색상을 고르면 그 판의 표지·가격·주문으로 바뀝니다. 고른 판의 주소를 그대로 공유할 수 있습니다.</p>
      {groups.map((group) => <fieldset key={group.name} className={s.optionGroup}>
        <legend>{group.name}</legend>
        <ul className={s.optionList}>{group.options.map((option) => <li key={option.key}>
          {option.slug && !option.current
            ? <Link href={productPath(option.slug)} scroll={false} className={s.option} aria-label={`${group.name} ${option.label}`}
                aria-busy={loading && target === option.slug ? true : undefined} onClick={(event) => go(event, option.slug!)}>{option.label}</Link>
            : option.current
              ? <span className={`${s.option} ${s.optionCurrent}`} aria-current="true" aria-label={`${group.name} ${option.label} (선택됨)`}>{option.label}</span>
              : <span className={`${s.option} ${s.optionOff}`} aria-disabled="true">{option.label}<small>{option.note}</small></span>}
        </li>)}</ul>
      </fieldset>)}
      {loading && <p className={s.meta} role="status">고른 판을 불러오는 중입니다. 불러온 뒤에 주문할 수 있습니다.</p>}
    </section>
    <fieldset className={s.bareFieldset} disabled={loading} aria-busy={loading || undefined}>{children}</fieldset>
  </>;
}
