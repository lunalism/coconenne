'use client';
/* eslint-disable @next/next/no-img-element */
import { useRef } from 'react';
import f from '@/app/concept-f.module.css';

/**
 * “View cover” for an edition that has no product page yet (English and Japanese homepage previews): opens the
 * cover larger in a native modal dialog (focus moves in, Escape or the close button closes it, focus returns to
 * the button). The image is requested only when the dialog first opens. No link, price, download or checkout.
 */
export function CoverButton({ src, alt, caption, label, closeLabel, light = false, describedBy }: {
  src: string; alt: string; caption: string; label: string; closeLabel: string; light?: boolean; describedBy?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const open = () => {
    if (image.current && !image.current.getAttribute('src')) image.current.setAttribute('src', src);
    dialog.current?.showModal();
  };
  return <>
    <button type="button" className={`${f.button} ${light ? f.light : ''}`} onClick={open} aria-haspopup="dialog" aria-describedby={describedBy}>
      {label}<span aria-hidden="true">&nbsp;↗</span>
    </button>
    <dialog ref={dialog} className={f.coverDialog} aria-label={caption}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <figure>
        <img ref={image} alt={alt} width={900} height={1273} />
        <figcaption>{caption}</figcaption>
      </figure>
      <form method="dialog"><button type="submit" className={`${f.button} ${f.light}`}>{closeLabel}</button></form>
    </dialog>
  </>;
}
