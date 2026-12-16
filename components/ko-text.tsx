import { Fragment } from 'react';
import { diaryColours } from '@/lib/commerce/diary';
import { koSegments } from '@/lib/korean-wrap';
import s from '@/app/site.module.css';

/**
 * Korean prose on diary pages (DEC-078): the text unchanged, with colour names, dates, page labels and verb +
 * auxiliary pairs kept on one line (nowrap spans). Used inside `.koProse`, which breaks lines only at spaces.
 */
export function Ko({ text }: { text: string }) {
  // A run ending in a range dash (“2027년 1월–”) is followed by <wbr>: WebKit does not break after “–” under keep-all
  // on its own, so without it “2027년 1월–2028년 12월” could not wrap in a narrow diary card (session 60). <wbr> adds
  // a break opportunity only; the text is unchanged.
  return <>{koSegments(text).map((segment, index, all) => segment.glue
    ? <Fragment key={index}><span className={s.keep}>{segment.text}</span>{segment.text.endsWith('–') && index < all.length - 1 && <wbr />}</Fragment>
    : <Fragment key={index}>{segment.text}</Fragment>)}</>;
}

/** Diary colour names with a space in them (“더스티 블루”, “로즈 베이지”, “아쿠아 2027”), longest first. */
const spacedColours = Object.values(diaryColours).filter((name) => name.includes(' ')).sort((a, b) => b.length - a.length);
const colourPattern = new RegExp(`(${spacedColours.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`);

/**
 * Order and product titles: the text unchanged, wrapping normally, except that a diary colour name is never split
 * across lines (“… 아쿠아 / 2027”). Only the colour name is a nowrap span; no other rule from `Ko` applies.
 */
export function KeepColours({ text }: { text: string }) {
  if (!spacedColours.length) return <>{text}</>;
  return <>{text.split(colourPattern).map((part, index) => index % 2 === 1
    ? <span key={index} className={s.keep}>{part}</span>
    : part && <Fragment key={index}>{part}</Fragment>)}</>;
}
