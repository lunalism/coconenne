'use client';

import { Button, Modal } from '@mantine/core';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import type { Preview } from '@/lib/previews';
import { Ko } from '@/components/ko-text';
import { MarkKorean } from '@/components/mark-korean';
import { fill } from '@/lib/i18n/fill';
import type { CatalogMessages } from '@/lib/i18n/messages/catalog';
import s from '@/app/site.module.css';

/** Workbook pages are A4 (1241×1754); other previews (diaries, 1200×1600) give their own size. */
const sizeOf = (item: Preview) => ({ width: item.width ?? 1241, height: item.height ?? 1754 });

/** Keys typed into a form control belong to that control, never to the viewer. */
function isEditable(target: EventTarget | null) {
  return target instanceof HTMLElement
    && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

/**
 * Whole interior pages, large enough to read in place. Each image links to
 * the full-size file (works without JavaScript); with JavaScript the link
 * opens a viewer that fits the entire page to the screen, with a thumbnail
 * rail (a strip on narrow screens), arrow-key paging and an optional zoom.
 */
/** koText: Korean captions (DEC-078, DEC-081) — keep colour names, dates, page labels and short phrases on one line. */
/** labels: the gallery's interface strings in the page's language (from the server page). */
/**
 * whole: the items are every page of one workbook (English free workbook). Only the `inline` pages are shown in
 * place, a button opens the viewer at the first page, the viewer drops the redundant "Preview n of m" counter and
 * says when a page is loading or failed. Without it the gallery is unchanged.
 */
export function PreviewGallery({ items, label, koText = false, labels, whole }: {
  items: readonly Preview[]; label: string; koText?: boolean; labels: CatalogMessages['gallery'];
  whole?: { inline: readonly number[]; browse: string };
}) {
  // Korean pages keep their phrases together; other languages mark any quoted Korean label as Korean.
  const text = (value: string) => (koText ? <Ko text={value} /> : <MarkKorean text={value} />);
  const [open, setOpen] = useState<number | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [stage, setStage] = useState<'loading' | 'ready' | 'error'>('loading');
  const viewer = useRef<HTMLDivElement>(null);
  const current = open === null ? null : items[open];
  const pageLabel = (item: Preview) => fill(labels.pageOf, { total: item.total, page: item.page });

  // Every page change starts from the whole page.
  const show = (index: number) => { if (index !== open) setStage('loading'); setOpen(index); setZoomed(false); };
  const shown = whole ? whole.inline.filter((index) => index >= 0 && index < items.length) : items.map((_, index) => index);

  // Arrow keys page through the previews only while this viewer is open and focus is inside it.
  useEffect(() => {
    if (open === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (isEditable(event.target)) return;
      const root = viewer.current;
      if (!root || !(event.target instanceof Node) || !root.contains(event.target)) return;
      const next = open + (event.key === 'ArrowRight' ? 1 : -1);
      event.preventDefault();
      if (next < 0 || next >= items.length) return; // no wrap-around at the first or last page
      show(next);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, items.length]);

  // Keep the selected thumbnail in view in the rail or strip.
  useEffect(() => {
    if (open === null) return;
    viewer.current?.querySelector<HTMLElement>('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [open]);

  return <>
    <ol className={s.previews} aria-label={label}>{shown.map((index) => { const item = items[index]; return <li key={item.src}>
      <figure className={s.preview}>
        <a className={s.previewLink} href={item.src} onClick={(event) => { event.preventDefault(); show(index); }}
          aria-label={fill(labels.open, { title: item.title, page: pageLabel(item) })}>
          <Image src={item.src} alt={item.alt} {...sizeOf(item)} sizes="(max-width: 700px) 92vw, 560px" unoptimized={item.unoptimized} />
          <span className={s.previewZoom} aria-hidden>{labels.zoomHint}</span>
        </a>
        <figcaption>
          <p className={s.previewPage}>{text(pageLabel(item))}{item.colourNote && <span className={s.previewColour} data-exact-colour={item.exactColour ? 'true' : 'false'}>{item.colourNote}</span>}</p>
          <h3>{text(item.title)}</h3>
          <p>{text(item.caption)}</p>
        </figcaption>
      </figure>
    </li>; })}</ol>
    {whole && <div className={s.browseAll}><Button variant="default" onClick={() => show(0)} aria-haspopup="dialog">{whole.browse}</Button></div>}
    <Modal.Root opened={current !== null} onClose={() => setOpen(null)} size="min(1320px, 100%)" yOffset={16} xOffset={16}
      classNames={{ inner: s.viewerInner, content: s.viewerContent }} returnFocus trapFocus>
      <Modal.Overlay />
      <Modal.Content ref={viewer} data-preview-viewer>
        {current && open !== null && <>
          <Modal.Header className={s.viewerHeader}>
            <div className={s.viewerHeading}>
              <Modal.Title className={s.viewerTitle}>{current.title}</Modal.Title>
              <p className={s.viewerIndicator} aria-live="polite">
                {pageLabel(current)}{whole ? '' : ` · ${fill(labels.position, { index: open + 1, count: items.length })}`}{current.colourNote ? ` · ${current.colourNote}` : ''}
              </p>
            </div>
            <div className={s.viewerActions}>
              <Button size="xs" variant="default" onClick={() => setZoomed(!zoomed)} aria-pressed={zoomed}>
                {zoomed ? labels.zoomOut : labels.zoomIn}
              </Button>
              <Button size="xs" variant="subtle" component="a" href={current.src} target="_blank" rel="noopener"
                className={s.viewerOriginal}>{labels.original}</Button>
              <Modal.CloseButton aria-label={labels.close} />
            </div>
          </Modal.Header>
          <Modal.Body className={s.viewerBody}>
            <nav className={s.viewerThumbs} aria-label={labels.thumbs}>
              <ol>{items.map((item, index) => <li key={item.src}>
                <button type="button" className={s.viewerThumb} onClick={() => show(index)}
                  aria-current={index === open ? 'page' : undefined} data-autofocus={index === open ? true : undefined}
                  aria-label={fill(labels.thumb, { page: item.page, title: item.title })}>
                  <Image src={item.thumb ?? item.src} alt="" {...sizeOf(item)} sizes="96px" unoptimized={item.unoptimized} />
                  <span className={s.viewerThumbPage}>{fill(labels.pageShort, { page: item.page })}</span>
                  <span className={s.viewerThumbLabel}>{item.title}</span>
                </button>
              </li>)}</ol>
            </nav>
            <div className={s.viewerStage} data-viewer-stage data-zoomed={zoomed || undefined} tabIndex={zoomed ? 0 : -1}
              style={{ '--page-w': sizeOf(current).width, '--page-h': sizeOf(current).height } as React.CSSProperties}
              aria-label={zoomed ? labels.zoomed : undefined} role={zoomed ? 'region' : undefined}>
              <Image key={current.src} src={current.src} alt={current.alt} {...sizeOf(current)}
                sizes={zoomed ? `${sizeOf(current).width}px` : '(max-width: 700px) 100vw, 760px'} priority unoptimized={current.unoptimized}
                onLoad={whole ? () => setStage('ready') : undefined} onError={whole ? () => setStage('error') : undefined} />
              {whole && stage === 'loading' && <p className={s.viewerStatus} role="status">{labels.loading}</p>}
              {whole && stage === 'error' && <p className={s.viewerStatus} role="alert">{labels.loadError}</p>}
            </div>
          </Modal.Body>
        </>}
      </Modal.Content>
    </Modal.Root>
  </>;
}
