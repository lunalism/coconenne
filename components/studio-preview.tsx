'use client';

import { Button } from '@mantine/core';
import { useState } from 'react';
import { endPreview } from '@/app/[locale]/studio/content-actions';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

const widths = [[390, '휴대폰'], [820, '태블릿'], [1280, 'PC']] as const;
export function PreviewFrame({ path }: { path: string }) {
  const [width, setWidth] = useState<number>(390), [language, setLanguage] = useState<'' | '/en' | '/ja'>(''), src = `${language}${path === '/' && language ? '' : path}`;
  return <div className={s.stack}><div className={e.devices}>
    {widths.map(([size, name]) => <Button key={size} size="xs" variant={width === size ? 'filled' : 'default'} aria-pressed={width === size} onClick={() => setWidth(size)}>{name} {size}px</Button>)}
    {([['', '한국어'], ['/en', '영어'], ['/ja', '일본어']] as const).map(([value, name]) => <Button key={name} size="xs" variant={language === value ? 'filled' : 'default'} aria-pressed={language === value} onClick={() => setLanguage(value)}>{name}</Button>)}
    <Button size="xs" variant="default" component="a" href={src} target="_blank">새 창으로 열기</Button><Button size="xs" variant="default" onClick={() => void endPreview()}>미리보기 끝내기</Button></div>
    <div className={e.frame}><iframe key={src} src={src} title="초안 미리보기" width={width} style={{ width }} /></div></div>;
}
