'use client';

import Image from 'next/image';
import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Ko } from '@/components/ko-text';
import { MarkKorean } from '@/components/mark-korean';
import { fill } from '@/lib/i18n/fill';
import type { Shot } from '@/lib/shop/shots';
import g from '@/app/shop.module.css';

export type GalleryLabels = { gallery: string; enlarge: string; close: string; prev: string; next: string; zoomIn: string; zoomOut: string; position: string; loadError: string };
type Shop = { shots: readonly Shot[]; edition: string; editions: readonly string[]; labels: GalleryLabels; korean: boolean; at: number; go: (index: number) => void; open: (index: number, from: HTMLElement) => void };
const Context = createContext<Shop | null>(null);
const useShop = () => { const shop = useContext(Context); if (!shop) throw new Error('outside ShopGallery'); return shop; };

// The language of the PDF a visitor chose, kept while they move between lengths and colours; gone when the site is loaded again.
let chosen: string | null = null;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const chooseEdition = (edition: string) => { chosen = edition; listeners.forEach((listener) => listener()); };
/** The edition whose pages, price and button are on the page now. */
export const useEdition = () => useShop().edition;

/**
 * Everything on a product page that shows its pages: the large picture, its thumbnails, the pages explained further down and the
 * enlarged view are one list, so a picture is described once and opened the same way everywhere. Without JavaScript every
 * picture is a link to its file.
 */
export function ShopGallery({ sets, first, labels, korean = false, children }: { sets: Readonly<Record<string, readonly Shot[]>>; first: string; labels: GalleryLabels; korean?: boolean; children: React.ReactNode }) {
  const wanted = useSyncExternalStore(subscribe, () => chosen ?? first, () => first), edition = Object.hasOwn(sets, wanted) ? wanted : first, shots = sets[edition];
  const [at, setAt] = useState(0), [viewed, setViewed] = useState<number | null>(null), back = useRef<HTMLElement | null>(null);
  const open = useCallback((index: number, from: HTMLElement) => { back.current = from; setViewed(index); }, []);
  const shop = { shots, edition, editions: Object.keys(sets), labels, korean, at: Math.min(at, shots.length - 1), go: setAt, open };
  return <Context.Provider value={shop}>{children}
    {viewed !== null && viewed < shots.length && <Viewer index={viewed} onMove={setViewed} onClose={() => { setViewed(null); back.current?.focus({ preventScroll: true }); }} />}
  </Context.Provider>;
}

/** A page of the PDF, never cropped. Built-in pictures are made smaller by the host; those from Studio come in three sizes already. */
function Page({ shot, sizes, eager = false, alt = shot.alt, onError }: { shot: Shot; sizes: string; eager?: boolean; alt?: string; onError?: () => void }) {
  const size = { width: shot.width, height: shot.height, style: { '--shape': shot.width / shot.height } as React.CSSProperties };
  return shot.srcSet !== undefined
    ? <picture style={size.style}>{shot.avif && <source type="image/avif" srcSet={shot.avif} sizes={sizes} />}<img src={shot.src} srcSet={shot.srcSet || undefined} sizes={sizes} alt={alt} data-original={shot.original} {...size} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} decoding="async" onError={onError} /></picture>
    : <Image src={shot.src} alt={alt} data-original={shot.original} {...size} sizes={sizes} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} unoptimized={shot.unoptimized} onError={onError} />;
}
const Words = ({ text, korean }: { text: string; korean: boolean }) => (korean ? <Ko text={text} /> : <MarkKorean text={text} />);
const follow = (event: React.MouseEvent) => event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;

/** The large picture with its thumbnails. Swiped by the browser's own scrolling; nothing moves by itself. */
export function Stage() {
  const { shots, labels, at, go, open, edition } = useShop(), strip = useRef<HTMLDivElement>(null), aimed = useRef<number | null>(null);
  const to = (index: number) => {
    const next = (index + shots.length) % shots.length, box = strip.current;
    aimed.current = next; go(next);
    box?.scrollTo({ left: next * box.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  const moved = () => {
    const box = strip.current;
    if (!box) return;
    const now = Math.round(box.scrollLeft / box.clientWidth), still = Math.abs(box.scrollLeft - now * box.clientWidth) < 4;
    if (aimed.current !== null) { if (still && now === aimed.current) aimed.current = null; return; }
    if (still && now !== at) go(now);
  };
  // Another edition or size of the window: the same place in the list.
  useEffect(() => {
    const box = strip.current, keep = () => box?.scrollTo({ left: at * box.clientWidth, behavior: 'instant' });
    keep(); window.addEventListener('resize', keep);
    return () => window.removeEventListener('resize', keep);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the list itself changes
  }, [edition]);
  const shown = shots[at];
  return <section className={g.gallery} aria-label={labels.gallery} data-shop-gallery data-edition-shown={edition}>
    <div className={g.stage} ref={strip} tabIndex={0} role="group" aria-label={labels.gallery} onScroll={moved} onPointerDown={() => { aimed.current = null; }} onWheel={() => { aimed.current = null; }}
      onKeyDown={(event) => { if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return; event.preventDefault(); to(at + (event.key === 'ArrowRight' ? 1 : -1)); }}>
      {shots.map((shot, index) => <a key={shot.src} className={g.slide} href={shot.src} tabIndex={index === at ? 0 : -1} aria-hidden={index === at ? undefined : true} aria-label={`${labels.enlarge}: ${shot.title}`}
        onClick={(event) => { if (follow(event)) return; event.preventDefault(); open(index, event.currentTarget); }}>
        <Page shot={shot} sizes="(max-width: 900px) 84vw, 470px" eager={index === 0} /></a>)}
    </div>
    <div className={g.bar}>
      <button type="button" onClick={() => to(at - 1)} aria-label={labels.prev}>‹</button>
      <p aria-live="polite"><b data-position>{fill(labels.position, { index: at + 1, count: shots.length })}</b> <span>{shown.title === shown.where ? shown.where : `${shown.title} · ${shown.where}`}</span></p>
      <button type="button" onClick={() => to(at + 1)} aria-label={labels.next}>›</button>
    </div>
    <ol className={g.thumbs}>{shots.map((shot, index) => <li key={shot.src}><button type="button" onClick={() => to(index)} aria-current={index === at ? 'true' : undefined} aria-label={`${index + 1}. ${shot.title}`}>
      <Page shot={shot} sizes="80px" alt="" /></button></li>)}</ol>
    {shown.pending && <p className={g.pending} data-pending>{shown.pending}</p>}
  </section>;
}

/** Pages with their explanation, by their place in the list. `steps`: a day's pages, named by what is done on them. */
export function Figures({ from, to, only, steps, wide = false, hint }: { from?: number; to?: number; only?: readonly number[]; steps?: readonly (readonly [string, string])[]; wide?: boolean; hint: string }) {
  const { shots, labels, korean, open, edition } = useShop();
  const list = (only ?? shots.map((_, index) => index).slice(from, to)).filter((index) => index < shots.length);
  return <>
    {list.length > 1 && <p className={g.hint} aria-hidden="true">{hint} <span>→</span></p>}
    <ol className={wide ? g.pages : g.day} data-figures data-edition-shown={edition}>{list.map((index, n) => { const shot = shots[index]; return <li key={shot.src}><figure>
      <a className={g.sheet} href={shot.src} aria-label={`${labels.enlarge}: ${shot.title}`} onClick={(event) => { if (follow(event)) return; event.preventDefault(); open(index, event.currentTarget); }}>
        <Page shot={shot} sizes="(max-width: 900px) 78vw, 376px" /></a>
      <figcaption><h3>{steps?.[n]?.[0] ?? shot.title}</h3><p><Words text={steps?.[n]?.[1] ?? shot.caption} korean={korean} /></p>{(shot.title !== shot.where || shot.note) && <small>{[shot.title === shot.where ? '' : shot.where, shot.note].filter(Boolean).join(' · ')}</small>}</figcaption>
    </figure></li>; })}</ol>
  </>;
}

function Viewer({ index, onMove, onClose }: { index: number; onMove: (index: number) => void; onClose: () => void }) {
  const { shots, labels, korean } = useShop(), dialog = useRef<HTMLDialogElement>(null), start = useRef<{ x: number; y: number } | null>(null), [near, setNear] = useState(false), [failed, setFailed] = useState(false), shot = shots[index];
  useEffect(() => {
    const box = dialog.current!, before = document.documentElement.style.overflow;
    box.showModal(); document.documentElement.style.overflow = 'hidden';
    return () => { document.documentElement.style.overflow = before; };
  }, []);
  const step = (by: number) => { setNear(false); setFailed(false); onMove((index + by + shots.length) % shots.length); };
  return <dialog ref={dialog} className={g.viewer} aria-label={shot.title} data-shop-viewer onClose={onClose}
    onKeyDown={(event) => { if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return; event.preventDefault(); step(event.key === 'ArrowRight' ? 1 : -1); }}>
    <div className={g.viewerBar}><span data-viewer-position aria-live="polite">{fill(labels.position, { index: index + 1, count: shots.length })}</span>
      <span><button type="button" aria-pressed={near} onClick={() => setNear(!near)}>{near ? labels.zoomOut : labels.zoomIn}</button><button type="button" onClick={() => dialog.current?.close()}>{labels.close}</button></span></div>
    <div className={g.viewerStage} data-near={near || undefined} tabIndex={near ? 0 : -1}
      onPointerDown={(event) => { start.current = { x: event.clientX, y: event.clientY }; }}
      onPointerUp={(event) => { const from = start.current; start.current = null; if (!from || near) return; const x = event.clientX - from.x; if (Math.abs(x) > 60 && Math.abs(event.clientY - from.y) < 80) step(x < 0 ? 1 : -1); }}>
      {failed ? <p role="alert">{labels.loadError}</p> : <Page key={`${shot.src}|${near}`} shot={shot} sizes={near ? `${shot.width}px` : '(max-width: 900px) 96vw, 640px'} eager onError={() => setFailed(true)} />}
    </div>
    <div className={g.viewerText}><button type="button" onClick={() => step(-1)} aria-label={labels.prev}>‹</button>
      <div><b>{shot.title}</b><p><Words text={shot.caption} korean={korean} /></p>{(shot.title !== shot.where || shot.note) && <small>{[shot.title === shot.where ? '' : shot.where, shot.note].filter(Boolean).join(' · ')}</small>}</div>
      <button type="button" onClick={() => step(1)} aria-label={labels.next}>›</button></div>
  </dialog>;
}

/** Children for one language of the PDF only. */
export function ForEdition({ edition, children }: { edition: string; children: React.ReactNode }) { return useShop().edition === edition ? <>{children}</> : null; }
export function EditionChoice({ legend, names, note }: { legend: string; names: Readonly<Record<string, string>>; note: string }) {
  const { edition, editions } = useShop();
  return <fieldset data-edition-choice><legend>{legend}</legend><div className={g.segments}>{editions.map((code) => <button key={code} type="button" aria-pressed={code === edition} onClick={() => chooseEdition(code)} data-edition-option={code}>{names[code]}</button>)}</div>{note && <small>{note}</small>}</fieldset>;
}
