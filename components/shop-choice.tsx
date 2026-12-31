'use client';

import Link from 'next/link';
import { useState } from 'react';
import { OfferButton } from '@/components/offer-button';
import { useDiaryGo, useDiaryNear, useOptionsLoading } from '@/components/diary-options';
import { diarySwatches } from '@/lib/commerce/diary';
import g from '@/app/shop.module.css';

export type BuyRow = { key: string; name: string; note: string; price: string; url: string; label: string };
/** One volume or a set: chosen here, bought with the one button under it. Without JavaScript the single volume is what the button buys. */
export function BuyOptions({ rows, legend, tab }: { rows: readonly BuyRow[]; legend: string; tab: string }) {
  const [key, setKey] = useState(rows[0].key), chosen = rows.find((row) => row.key === key) ?? rows[0];
  return <>
    <fieldset className={g.options} data-buy-options><legend>{legend}</legend>{rows.map((row) => <label key={row.key}>
      <input type="radio" name="buy" value={row.key} checked={row.key === chosen.key} onChange={() => setKey(row.key)} />
      <span><b>{row.name}</b>{row.note && <small className={g.save}>{row.note}</small>}</span><strong data-offer-price={row.key}>{row.price}</strong></label>)}</fieldset>
    <div className={g.buy}><OfferButton href={chosen.url} label={`${chosen.label} · ${chosen.price}`} tab={tab} /></div>
  </>;
}

/** Another diary of the family. The page changes in place; until it has, nothing can be bought. */
export function OptionLink({ href, slug, current, children, ...rest }: { href: string; slug: string; current: boolean; children: React.ReactNode; 'data-option'?: string }) {
  const go = useDiaryGo(), near = useDiaryNear();
  return current ? <span aria-current="true" {...rest}>{children}</span> : <Link href={href} prefetch={false} scroll={false} onPointerDown={() => near(slug)} onClick={(event) => go(event, slug)} {...rest}>{children}</Link>;
}
export type Colour = { key: string; label: string; slug: string | null; href: string; current: boolean };
/** The colours of one diary, to look at: every purchase brings all of them. */
export function ColourPreview({ colours, legend, note, loading }: { colours: readonly Colour[]; legend: string; note: string; loading: string }) {
  const go = useDiaryGo(), near = useDiaryNear(), busy = useOptionsLoading(), current = colours.find((colour) => colour.current);
  return <fieldset data-diary-colours><legend>{legend}: <span data-colour-name>{current?.label}</span></legend>
    <div className={g.swatches}>{colours.filter((colour) => colour.slug).map((colour) => { const dot = <i style={{ background: diarySwatches[colour.key] ?? '#ddd' }} aria-hidden />;
      return colour.current ? <span key={colour.key} aria-current="true" title={colour.label}>{dot}<b className={g.hidden}>{colour.label}</b></span>
        : <Link key={colour.key} href={colour.href} prefetch={false} scroll={false} title={colour.label} aria-label={colour.label} onPointerDown={() => near(colour.slug!)} onClick={(event) => go(event, colour.slug!)}>{dot}</Link>; })}</div>
    <small data-colour-preview>{note}</small>{busy && <small role="status">{loading}</small>}</fieldset>;
}
