'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import s from '@/app/site.module.css';

/**
 * Diary card cover with an aqua_2027 preview (DEC-074). The default cover is a normal lazy image. The preview image
 * is not requested until the card is first hovered with a fine pointer or focused from the keyboard, then fades in
 * over the default once loaded (no broken-image flash, no layout shift: both sit in the same A4 frame) and fades out
 * when the pointer or focus leaves. Touch never previews: a tap follows the link. The link and its target are not
 * touched; this is a picture only. Without a preview it renders just the default cover. `data-preview-ready` is set
 * once the listeners are attached (after hydration), so a test can wait for real interactivity instead of a delay.
 */
export function DiaryCardCover({ src, preview, missing = '표지 준비 중' }: { src: string | null; preview: string | null; missing?: string }) {
  const frame = useRef<HTMLSpanElement>(null);
  const [armed, setArmed] = useState(false); // preview image requested
  const [loaded, setLoaded] = useState(false);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false); // listeners attached
  useEffect(() => {
    const link = frame.current?.closest('a');
    if (!link || !preview) return;
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const on = () => { setArmed(true); setActive(true); };
    const off = () => setActive(false);
    const enter = (event: PointerEvent) => { if (event.pointerType === 'mouse' && fine.matches) on(); };
    const leave = (event: PointerEvent) => { if (event.pointerType === 'mouse') off(); };
    const focus = () => { if (link.matches(':focus-visible')) on(); };
    link.addEventListener('pointerenter', enter);
    link.addEventListener('pointerleave', leave);
    link.addEventListener('focus', focus);
    link.addEventListener('blur', off);
    // A mouse already resting on the card when the listeners attach sends no new pointerenter.
    if (fine.matches && link.matches(':hover')) on();
    setReady(true);
    return () => {
      setReady(false);
      link.removeEventListener('pointerenter', enter);
      link.removeEventListener('pointerleave', leave);
      link.removeEventListener('focus', focus);
      link.removeEventListener('blur', off);
    };
  }, [preview]);
  if (!src) return <div className={s.coverMissing} role="img" aria-label={missing}>{missing}</div>;
  return <span ref={frame} className={s.cardCover} data-preview={preview ? (active && loaded ? 'on' : 'off') : undefined}
    data-preview-ready={preview ? String(ready) : undefined}>
    <img className={`${s.coverImage} ${s.productCover}`} src={src} alt="" width={900} height={1273} loading="lazy" decoding="async" />
    {preview && armed && <img className={`${s.coverImage} ${s.productCover} ${s.cardPreview}`} src={preview} alt="" aria-hidden="true"
      width={900} height={1273} decoding="async" onLoad={() => setLoaded(true)}
      // A cached image can finish before React attaches onLoad; count it as loaded when it mounts complete.
      ref={(img) => { if (img?.complete && img.naturalWidth > 0) setLoaded(true); }} />}
  </span>;
}
