'use client';

import { useState } from 'react';
import { Img } from '@/components/portfolio/img';
import type { Picture } from '@/lib/portfolio/assets';
import s from '@/app/portfolio.module.css';

/** Two genuine FUMIUNE drafts of one letter, raster pictures only. A native slider, so touch and arrow keys work. */
export function LetterCompare({ before, now, text }: { before: Picture; now: Picture; text: { draftSa: string; compare: string; before: string; now: string } }) {
  const [cut, setCut] = useState(100);
  // At either end one letter stands alone, without the dividing line.
  return <div className={`${s.artIn} ${s.versions}`} data-moved={cut > 0 && cut < 100 ? '' : undefined} style={{ '--cut': `${cut}%` } as React.CSSProperties}>
    <div className={s.pair}>
      <Img picture={before} alt={text.draftSa} sizes="300px" className={s.before} />
      <Img picture={now} sizes="300px" className={s.now} />
      <i aria-hidden="true" />
    </div>
    <div className={s.wipe}><span>{text.before}</span><input type="range" min={0} max={100} value={cut} aria-label={text.compare} onChange={(event) => setCut(Number(event.target.value))} /><span>{text.now}</span></div>
  </div>;
}
