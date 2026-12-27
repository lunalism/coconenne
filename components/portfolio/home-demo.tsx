'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent } from 'react';
import { completedFilm } from '@/lib/portfolio/film';
import { flushSync } from 'react-dom';
import { Img, preload } from '@/components/portfolio/img';
import type { Picture } from '@/lib/portfolio/assets';
import { fill } from '@/lib/i18n/messages';
import s from '@/app/portfolio.module.css';

const screenSizes = '(max-width: 860px) 34vw, (max-width: 1568px) 16vw, 250px';
const photoSizes = '(max-width: 860px) 40vw, (max-width: 1568px) 20vw, 306px';
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type DemoText = {
  group: string; steps: readonly string[]; alts: readonly string[]; prev: string; next: string; zoom: string; of: string; swap: string; close: string;
};
export type DemoPhoto = { picture: Picture; place: string; alt: string };

function Arrow({ by, label, onGo }: { by: 1 | -1; label: string; onGo: (by: 1 | -1) => void }) {
  // Safari does not focus a clicked button; the arrow keys below need the focus to be here.
  return <button type="button" className={s.arrow} aria-label={label} onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); onGo(by); }}>
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d={by < 0 ? 'M16 10H4m5-5-5 5 5 5' : 'M4 10h12m-5-5 5 5-5 5'} /></svg>
  </button>;
}

/**
 * Homepage hero: genuine Mellow screens between two travel photographs. Nothing moves by itself; other pictures are
 * requested only once a visitor points at, focuses or touches the area. Without scripts it is a screen and two photos.
 */
export function HomeDemo({ text, screens, photos }: { text: DemoText; screens: readonly Picture[]; photos: readonly DemoPhoto[] }) {
  const count = screens.length;
  const [index, setIndex] = useState(0);
  const [layers, setLayers] = useState([{ key: 0, screen: 0, direction: 1 }]);
  const [shown, setShown] = useState<readonly number[]>([0, 1]);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);
  const turn = useRef(0), dealing = useRef(false), swiped = useRef(false), from = useRef<[number, number] | null>(null);
  const art = useRef<HTMLDivElement>(null), dialog = useRef<HTMLDialogElement>(null), steps = useRef<(HTMLButtonElement | null)[]>([]);
  const said = fill(text.of, { n: index + 1, name: text.steps[index] });

  const movie = useRef<HTMLVideoElement>(null);
  const finished = !!completedFilm && index === count - 1 && !open;
  useEffect(() => {
    const el = movie.current;
    if (!finished || !el) return;
    const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) el.pause(); });
    observer.observe(el);
    return () => { observer.disconnect(); el.pause(); };
  }, [finished]);

  const near = (at = index) => { for (const by of [1, count - 1]) void preload(screens[(at + by) % count], screenSizes); };
  async function show(target: number, direction: number) {
    const next = (target + count) % count;
    if (next === index) {
      if (movie.current) void movie.current.play().catch(() => {});
      return next;
    }
    setIndex(next);
    setStatus(fill(text.of, { n: next + 1, name: text.steps[next] }));
    const mine = ++turn.current;
    await preload(screens[next], screenSizes);
    if (mine !== turn.current) return next; // a later choice won
    setLayers((old) => [...(calm() ? [] : old.slice(-1)), { key: mine, screen: next, direction }]);
    near(next);
    return next;
  }
  const go = (by: 1 | -1) => { void show(index + by, by); };
  const keys = (event: KeyboardEvent) => {
    if (event.target === movie.current) return;
    const target = ({ ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: count - 1 } as Record<string, number>)[event.key];
    if (target === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    void show(target, event.key === 'ArrowLeft' || event.key === 'Home' ? -1 : 1);
    if (steps.current.includes(document.activeElement as HTMLButtonElement)) steps.current[(target + count) % count]?.focus();
  };

  // Swipe on the device or the photographs, and in the enlarged view. Vertical movement stays with the page.
  const swipe = {
    onPointerDown: (event: PointerEvent) => { from.current = [event.clientX, event.clientY]; swiped.current = false; },
    onPointerUp: (event: PointerEvent) => {
      if (!from.current) return;
      const x = event.clientX - from.current[0], y = event.clientY - from.current[1];
      from.current = null;
      if (Math.abs(x) > 36 && Math.abs(x) > Math.abs(y) * 1.4) { swiped.current = true; go(x < 0 ? 1 : -1); }
    },
    onPointerCancel: () => { from.current = null; },
    onDragStart: (event: { preventDefault: () => void }) => event.preventDefault(),
    onClickCapture: (event: MouseEvent) => { if (swiped.current && event.detail) { event.stopPropagation(); event.preventDefault(); swiped.current = false; } },
  };

  // Photographs: three prints, two places. Pressing one slides it out and deals the hidden one.
  const hidden = photos.findIndex((_, i) => !shown.includes(i));
  async function deal(print: HTMLElement, side: number) {
    if (dealing.current) return;
    dealing.current = true;
    const next = hidden, away = side ? 1 : -1, out = `translate(${away * 26}%, -3%) rotate(${away * 5}deg)`;
    await preload(photos[next].picture, photoSizes);
    if (!calm()) await print.animate([{ transform: 'none', opacity: 1 }, { transform: out, opacity: 0 }], { duration: 190, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' }).finished.catch(() => {});
    flushSync(() => { setShown((old) => old.map((photo, i) => (i === side ? next : photo))); setStatus(photos[next].alt); });
    print.getAnimations().forEach((animation) => animation.cancel());
    if (!calm()) print.animate([{ transform: out, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    dealing.current = false;
  }

  // Pointer response: mouse only, only over the photographs, eased, and it comes to rest (no idle loop).
  useEffect(() => {
    const area = art.current!, at = { x: 0, y: 0 }, to = { x: 0, y: 0 };
    let frame = 0;
    const tick = () => {
      at.x += (to.x - at.x) * .09; at.y += (to.y - at.y) * .09;
      const done = Math.abs(to.x - at.x) + Math.abs(to.y - at.y) < .002;
      if (done) Object.assign(at, to);
      area.style.setProperty('--x', at.x.toFixed(4)); area.style.setProperty('--y', at.y.toFixed(4));
      frame = done ? 0 : requestAnimationFrame(tick);
    };
    const aim = (x: number, y: number) => { to.x = x; to.y = y; if (!frame) frame = requestAnimationFrame(tick); };
    const move = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'mouse' || calm()) return;
      const box = area.getBoundingClientRect();
      aim(((event.clientX - box.left) / box.width) * 2 - 1, ((event.clientY - box.top) / box.height) * 2 - 1);
    };
    const rest = () => aim(0, 0);
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerleave', rest);
    return () => { cancelAnimationFrame(frame); area.removeEventListener('pointermove', move); area.removeEventListener('pointerleave', rest); };
  }, []);

  return <>
    <div role="group" aria-label={text.group} onKeyDown={keys} onPointerEnter={() => near()} onFocus={() => near()} data-home-demo>
      <div className={s.art} ref={art} {...swipe}>
        {shown.map((photo, side) => <div key={side} className={`${s.photo} ${side ? s.right : s.left}`}>
          <button type="button" className={s.print} data-photo={photo} aria-label={fill(text.swap, { place: photos[photo].place })}
            onPointerEnter={() => { void preload(photos[hidden].picture, photoSizes); }} onClick={(event) => { void deal(event.currentTarget, side); }}>
            <Img key={photo} picture={photos[photo].picture} alt={photos[photo].alt} sizes={photoSizes} eager />
            <span className={s.cap} lang="en">{photos[photo].place}</span>
          </button>
        </div>)}
        {finished && completedFilm ? <div className={s.phone}>
          <video className={s.homeMovie} ref={movie} src={Object.values(completedFilm.video)[0]} poster={completedFilm.poster}
            aria-label={text.steps[index]} muted playsInline controls autoPlay />
        </div> : <button type="button" className={s.phone} aria-label={text.zoom} aria-haspopup="dialog" onClick={() => { setOpen(true); dialog.current?.showModal(); }}>
          <span className={s.glass} data-glass>{layers.map((layer, i) => <span key={layer.key} className={`${s.layer} ${i ? s.enter : ''}`} style={{ '--dir': layer.direction } as React.CSSProperties}
            onAnimationEnd={() => setLayers((old) => old.slice(-1))}>
            <Img picture={screens[layer.screen]} alt={text.alts[layer.screen]} sizes={screenSizes} eager priority={!layer.key} />
          </span>)}</span>
        </button>}
      </div>
      <div className={s.steps}>
        <Arrow by={-1} label={text.prev} onGo={go} />
        <ol>{text.steps.map((step, i) => <li key={step}><button type="button" ref={(node) => { steps.current[i] = node; }} aria-pressed={i === index}
          onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); void show(i, Math.sign(i - index)); }}>{step}</button></li>)}</ol>
        <Arrow by={1} label={text.next} onGo={go} />
      </div>
      <p className={s.sr} aria-live="polite">{status}</p>
    </div>
    <dialog ref={dialog} className={s.zoom} aria-label={text.group} onKeyDown={keys} onClose={() => setOpen(false)}
      onClick={(event) => { if (event.target === event.currentTarget || (event.target as HTMLElement).hasAttribute('data-full')) dialog.current?.close(); }}>
      <div className={s.full} data-full {...swipe}>{open && <Img key={index} picture={screens[index]} alt={text.alts[index]} sizes="660px" eager />}</div>
      <div className={s.bar}>
        <Arrow by={-1} label={text.prev} onGo={go} /><p>{said}</p><Arrow by={1} label={text.next} onGo={go} />
        <button type="button" className={s.arrow} aria-label={text.close} onClick={() => dialog.current?.close()}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg></button>
      </div>
    </dialog>
  </>;
}
