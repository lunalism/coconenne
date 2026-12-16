'use client';
/* eslint-disable @next/next/no-img-element */
import { useRef, useState } from 'react';
import f from '@/app/concept-f.module.css';

/**
 * “View cover” for an edition that has no product page yet (English and Japanese homepage previews): opens the
 * cover larger in a native modal dialog (focus moves in, Escape or the close button closes it, focus returns to
 * the button). The image is rendered, and so requested, only once the dialog has been opened: before that the closed
 * dialog holds no <img> at all (a src-less <img> is invalid HTML and reads as a broken image to tools; session 60).
 * Its width and height reserve the cover's shape while it loads. No link, price, download or checkout.
 */
export function CoverButton({ src, alt, caption, label, closeLabel, light = false, describedBy }: {
  src: string; alt: string; caption: string; label: string; closeLabel: string; light?: boolean; describedBy?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const open = () => {
    setOpened(true);
    dialog.current?.showModal();
  };
  return <>
    <button type="button" className={`${f.button} ${light ? f.light : ''}`} onClick={open} aria-haspopup="dialog" aria-describedby={describedBy}>
      {label}<span aria-hidden="true">&nbsp;↗</span>
    </button>
    <dialog ref={dialog} className={f.coverDialog} aria-label={caption}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <figure>
        {opened && <img src={src} alt={alt} width={900} height={1273} decoding="async" />}
        <figcaption>{caption}</figcaption>
      </figure>
      <form method="dialog"><button type="submit" className={`${f.button} ${f.light}`}>{closeLabel}</button></form>
    </dialog>
  </>;
}
