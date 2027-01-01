'use client';

import { useEffect, useState } from 'react';
import { standIn } from '@/lib/shop/picture-twin';
import g from '@/app/shop.module.css';

const patience = 6000; // ms without an answer before a stand-in is tried beside it
const pause = 1500; // ms before the one repeat
const enough = 3; // pictures that failed before the storage is taken to be down: the rest go to their stand-ins at once
type Address = { src: string; srcset: string; sources: string[] };
type Way = { first: Address; now: string; /** 0 as the page came, 1 repeated, 2 the stand-in, 3 given up. */ step: 0 | 1 | 2 | 3; since: number; beside?: boolean; /** The file the browser had chosen when it failed. */ file?: string; /** Told to the viewer, which has words of its own. */ passed?: boolean; /** Its repeat has come. */ came?: boolean };

const sourcesOf = (img: HTMLImageElement) => (img.parentElement?.tagName === 'PICTURE' ? [...img.parentElement.querySelectorAll('source')] : []);
const encode = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
const plain = (text: string) => text.replace(/[<&]/g, (sign) => (sign === '<' ? '&lt;' : '&amp;'));

/**
 * What happens when the storage does not send a product picture (docs/IMAGES.md): it is asked for once more, then the original on this site
 * stands in, if there is one and the product is still public, and else a picture of the same size says so. The repeat is one request for
 * each file, however many places show it, and one more when the connection comes back. What is written and sold on the page does not wait for any of it.
 */
export function PictureGuard({ lost }: { lost: readonly [string, string] }) {
  const [told, setTold] = useState(false), [line, more] = lost;
  useEffect(() => {
    const ways = new WeakMap<HTMLImageElement, Way>(), timers = new Set<ReturnType<typeof setTimeout>>(), failures = new Set<string>(), repeats = new Map<string, Promise<HTMLImageElement | null>>(); let down = false, back = -Infinity;
    const put = (img: HTMLImageElement, way: Way, to: Address) => {
      sourcesOf(img).forEach((source, at) => { source.srcset = to.sources[at] ?? ''; });
      if (to.srcset) img.srcset = to.srcset; else img.removeAttribute('srcset');
      img.src = to.src; way.now = img.getAttribute('src')!; way.since = performance.now();
    };
    // React may have put another picture in the same place: that one starts anew.
    const wayOf = (img: HTMLImageElement): Way => {
      const now = img.getAttribute('src') ?? '', known = ways.get(img);
      if (known?.now === now) return known;
      const way: Way = { first: { src: now, srcset: img.getAttribute('srcset') ?? '', sources: sourcesOf(img).map((source) => source.srcset) }, now, step: 0, since: performance.now() };
      ways.set(img, way); delete img.dataset.missing;
      return way;
    };
    // As large as the picture would be, so that nothing on the page moves.
    const card = (img: HTMLImageElement, words: boolean) => {
      const w = img.clientWidth || Number(img.getAttribute('width')) || 300, h = Math.round((w * (Number(img.getAttribute('height')) || 400)) / (Number(img.getAttribute('width')) || 300)), css = getComputedStyle(img), colour = (name: string) => css.getPropertyValue(name).trim();
      const text = (y: number, size: number, what: string, more_ = '') => `<text x="${w / 2}" y="${y}" text-anchor="middle" font-size="${size}" ${more_}>${plain(what)}</text>`, small = Math.min(13, w / 24);
      const mark = text(h / 2 - (w >= 200 ? 14 : -w / 24), Math.max(8, Math.min(26, w / 7)), 'coconenne', `font-family="Georgia,'Times New Roman',serif" fill="${colour('--color-accent')}"`);
      return encode(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${colour('--color-surface')}"/>${words ? `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" fill="none" stroke="${colour('--color-border')}"/>${mark}${w >= 200 ? `<g font-family="system-ui,sans-serif" fill="${colour('--color-muted')}">${text(h / 2 + 14, small + 1, line)}${text(h / 2 + 36, small, more)}</g>` : ''}` : ''}</svg>`);
    };
    const give = (img: HTMLImageElement, way: Way) => { way.step = 3; put(img, way, { src: card(img, true), srcset: '', sources: [] }); img.dataset.missing = ''; setTold(true); };
    const other = (img: HTMLImageElement, way: Way) => {
      const own = standIn(way.first.src, img.dataset.original);
      if (!own) return give(img, way);
      way.step = 2; put(img, way, { src: own, srcset: '', sources: [] });
    };
    /**
     * The one repeat of a file. Apart from the page, by an image with nothing but this address: Safari starts anew at every change of a
     * <picture>, which made two requests of one. It is kept, so that the page takes the picture from it and not from the network. Under a new address, as Safari may answer one that failed from its own memory.
     */
    const askAgain = (file: string) => {
      const known = repeats.get(file), address = `${file}${file.includes('?') ? '&' : '?'}again=${Date.now()}`;
      if (known) return known;
      const asked = new Promise<HTMLImageElement | null>((done) => { const probe = new window.Image(); probe.onload = () => done(probe); probe.onerror = () => done(null); probe.src = address; });
      repeats.set(file, asked);
      return asked;
    };
    const instead = (img: HTMLImageElement, way: Way) => {
      failures.add(way.first.src); down ||= failures.size >= enough;
      if (standIn(way.first.src, img.dataset.original)) return other(img, way);
      if (!img.closest('dialog')) return give(img, way);
      way.passed = true; img.dispatchEvent(new Event('error')); // the viewer says so in words
    };
    /** The card stays in its place meanwhile. */
    const repeat = (img: HTMLImageElement, way: Way) => {
      way.step = 1; const card_ = way.now, waiting = () => img.isConnected && ways.get(img) === way && way.now === img.getAttribute('src') && way.now === card_ && way.step === 1, own = standIn(way.first.src, img.dataset.original);
      void askAgain(way.file ?? way.first.src).then((come) => {
        if (!waiting()) return;
        if (!come) return instead(img, way);
        delete img.dataset.missing; way.came = true; put(img, way, { src: come.src, srcset: '', sources: [] });
      });
      // No answer to the repeat either: the original beside it, and whichever comes first is shown.
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!waiting() || !own) return;
        const beside = new window.Image();
        beside.onload = () => { if (waiting()) { down = true; other(img, way); } };
        beside.src = own;
      }, patience);
      timers.add(timer);
    };
    /** True: something else is tried, so nobody needs to be told yet. */
    const failed = (img: HTMLImageElement): boolean => {
      const way = wayOf(img), viewer = !!img.closest('dialog');
      if (way.passed) return false;
      if (way.now.startsWith('data:')) return true;
      if (way.step === 0) way.file = img.currentSrc || undefined;
      if (way.step < 2) { failures.add(way.first.src); down ||= failures.size >= enough; }
      if (way.step === 0 && !down) {
        put(img, way, { src: card(img, false), srcset: '', sources: [] });
        const waiting = way.now, timer = setTimeout(() => { timers.delete(timer); if (img.isConnected && ways.get(img) === way && way.now === waiting) repeat(img, way); }, pause);
        timers.add(timer);
        return true;
      }
      if (way.step < 2 && standIn(way.first.src, img.dataset.original)) { other(img, way); return true; }
      if (viewer) return false; // it says so in words
      give(img, way);
      return true;
    };
    const onError = (event: Event) => { if (event.target instanceof HTMLImageElement && failed(event.target)) event.stopImmediatePropagation(); };
    const online = () => {
      if (performance.now() - back < 5000) return;
      back = performance.now(); down = false; failures.clear(); repeats.clear(); setTold(false);
      for (const img of document.querySelectorAll<HTMLImageElement>('img[data-missing]')) repeat(img, wayOf(img));
    };
    const watch = () => { for (const img of document.images) {
      // Not by currentSrc: Chrome names no file there until something has come.
      if (img.complete || img.src.startsWith('data:') || !img.closest(`.${g.page}`)) continue;
      const way = wayOf(img), own = standIn(way.first.src, img.dataset.original), box = img.getBoundingClientRect(), seen = !(box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth);
      if (way.step >= 2) continue;
      if (down && own && !way.came) { other(img, way); continue; }
      if (!seen) { way.since = performance.now(); continue; }
      if (way.beside || performance.now() - way.since < patience) continue;
      way.beside = true;
      if (!own) { if (down) give(img, way); continue; }
      // On a slow line the first request goes on: whichever comes first is shown.
      const beside = new window.Image(), asked = way.now;
      beside.onload = () => { if (img.isConnected && !img.complete && way.now === asked) { down = true; other(img, way); } };
      beside.src = own;
    } };
    document.addEventListener('error', onError, true); window.addEventListener('online', online);
    for (const img of document.images) if (img.complete && !img.naturalWidth && img.currentSrc && img.closest(`.${g.page}`)) failed(img);
    const timer = setInterval(watch, 1000);
    return () => { clearInterval(timer); timers.forEach(clearTimeout); document.removeEventListener('error', onError, true); window.removeEventListener('online', online); };
  }, [line, more]);
  return <p role="status" className={g.hidden} data-pictures-lost={told || undefined}>{told && `${line}. ${more}.`}</p>;
}
