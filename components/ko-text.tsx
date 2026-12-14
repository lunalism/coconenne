import { Fragment } from 'react';
import { diaryColours } from '@/lib/commerce/diary';
import { koSegments } from '@/lib/korean-wrap';
import s from '@/app/site.module.css';

/**
 * Korean prose on diary pages (DEC-078): the text unchanged, with colour names, dates, page labels and verb +
 * auxiliary pairs kept on one line (nowrap spans). Used inside `.koProse`, which breaks lines only at spaces.
 */
export function Ko({ text }: { text: string }) {
  return <>{koSegments(text).map((segment, index) => segment.glue
    ? <span key={index} className={s.keep}>{segment.text}</span>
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
