'use client';

import { useState } from 'react';
import type { Locale } from '@/lib/i18n/config';
import { appScreens, pictures } from '@/lib/portfolio/assets';
import { completedFilm } from '@/lib/portfolio/film';
import { Img } from './img';
import s from '@/app/portfolio.module.css';

const labels = {
  ko: ['손글씨 교재', '촬영', '편집', '완성', '초기 시안', '현재 시안', '표지', '연습 1', '연습 2'],
  en: ['Handwriting', 'Capture', 'Edit', 'Finish', 'Early draft', 'Current draft', 'Cover', 'Practice 1', 'Practice 2'],
  ja: ['手書き教材', '撮影', '編集', '完成', '初期案', '現在の案', '表紙', '練習 1', '練習 2'],
};

export function ProcessGallery({ locale }: { locale: Locale }) {
  const [selected, select] = useState(0);
  const [book, ...captions] = labels[locale];
  const sizes = '(max-width: 640px) 66vw, 300px';
  const steps = [
    [<Img picture={pictures['scene-kamakura']} sizes={sizes} />, <Img picture={appScreens(locale)[1]} sizes={sizes} />,
      completedFilm ? <video aria-label={captions[2]} muted playsInline preload="none" controls poster={completedFilm.poster} src={Object.values(completedFilm.video)[0]} />
        : <Img picture={appScreens(locale)[4]} sizes={sizes} />],
    ['fumiune-sa-before', 'fumiune-sa-now'].map(key => <Img key={key} picture={pictures[key as keyof typeof pictures]} alt="사" sizes={sizes} />),
    ['covers/bimoji-free-workbook', 'previews/bimoji-free-workbook-p03', 'previews/bimoji-free-workbook-p05'].map((path,i) =>
      <a key={path} href={'/'+path+'.jpg'}><img loading="lazy" src={'/'+path+'.jpg'} alt={book+' · '+captions[5+i]} /></a>),
  ];
  return <div className={s.process}>
    <div className={s.choices}>{['Mellow', 'FUMIUNE', book].map((name,i) =>
      <button key={name} type="button" aria-pressed={selected === i} onClick={() => select(i)}>{name}</button>)}</div>
    <div className={s.examples} key={selected}>{steps[selected].map((item,i) =>
      <figure key={i}>{item}<figcaption>{captions[[0,3,5][selected]+i]}</figcaption></figure>)}</div>
  </div>;
}
