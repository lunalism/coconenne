'use client';

import { useEffect, useRef } from 'react';
import { Img } from '@/components/portfolio/img';
import { PlayIcon } from '@/components/portfolio/mellow/icons';
import { startReel, type ReelData } from '@/components/portfolio/mellow/reel-controller';
import type { Picture } from '@/lib/portfolio/assets';
import { fill } from '@/lib/i18n/messages';
import s from '@/app/portfolio.module.css';

export type ReelText = Omit<ReelData, 'video' | 'seconds'> & {
  title: string; group: string; names: readonly string[]; captions: readonly string[]; alts: readonly string[]; again: string; one: string;
};

/** The markup is the finished page (three captioned pictures); the controller only adds playback to it. */
export function Reel({ text, posters, video, seconds }: { text: ReelText; posters: readonly Picture[] } & Pick<ReelData, 'video' | 'seconds'>) {
  const root = useRef<HTMLDivElement>(null);
  const data = useRef({ ...text, video, seconds });
  useEffect(() => startReel(root.current!, data.current), []);
  return <div className={s.reel} ref={root} role="group" aria-label={text.group} data-reel>
    <h2 className={s.sr}>{text.title}</h2>
    <div className={s.frames}>{posters.map((poster, i) => <figure className={s.frame} key={text.names[i]} data-frame>
      <div className={s.pic} data-pic><Img picture={poster} alt={text.alts[i]} sizes="(max-width: 900px) 28vw, 26vw" eager priority={!i} /></div>
      <button type="button" className={s.one} data-one aria-label={fill(text.one, { name: text.names[i] })}><PlayIcon /></button>
      <figcaption><b>{text.names[i]}</b>{text.captions[i]}</figcaption>
    </figure>)}</div>
    <div className={s.reelBar}>
      <button type="button" className={s.play} data-play><PlayIcon /><span>{text.play}</span></button>
      <button type="button" className={s.again} data-again hidden>{text.again}</button>
      <i aria-hidden="true" /><small role="status">{text.note}</small>
    </div>
  </div>;
}
