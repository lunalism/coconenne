import { Fragment } from 'react';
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
