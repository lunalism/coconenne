'use client';

import { useEffect } from 'react';
import { localSet, localTwin } from '@/lib/shop/picture-twin';

const patience = 6000; // ms without an answer before this site's own file is tried beside it
/**
 * A product picture that the storage does not send is asked for from this site instead (docs/IMAGES.md): at once when it is refused, and
 * after a while when nothing comes at all. This site decides anew whether a picture registered in Studio may be seen, so one taken back
 * stays away. When neither has it, its place is kept and its description is read.
 */
export function PictureGuard() {
  useEffect(() => {
    const since = new WeakMap<HTMLImageElement, { address: string; at: number; asked?: boolean }>(); let silent = false;
    // An address on this site has no twin, so nothing is tried twice.
    const again = (img: HTMLImageElement): boolean => {
      const twin = localTwin(img.src);
      if (!twin) return false;
      for (const source of img.parentElement?.tagName === 'PICTURE' ? img.parentElement.querySelectorAll('source') : []) source.srcset = localSet(source.srcset);
      if (img.srcset) img.srcset = localSet(img.srcset);
      img.src = twin;
      return true;
    };
    const missing = (img: HTMLImageElement) => { const [w, h] = [img.getAttribute('width'), img.getAttribute('height')]; if (w && h) img.style.height = `${Math.round((img.clientWidth * Number(h)) / Number(w))}px`; img.dataset.missing = ''; };
    // Before the picture's own handler, which would tell the visitor that it cannot be shown.
    const failed = (event: Event) => { const img = event.target; if (!(img instanceof HTMLImageElement)) return; if (again(img)) event.stopImmediatePropagation(); else missing(img); };
    const loaded = (event: Event) => { const img = event.target; if (img instanceof HTMLImageElement && 'missing' in img.dataset) { delete img.dataset.missing; img.style.height = ''; } };
    // Safari may answer an address that failed from its own memory, so it is asked for under a new one.
    const online = () => {
      const fresh = (address: string) => { const plain = address.replace(/[?&]again=\d+$/, ''); return `${plain}${plain.includes('?') ? '&' : '?'}again=${Date.now()}`; };
      for (const img of document.querySelectorAll<HTMLImageElement>('img[data-missing]')) {
        for (const one of [...(img.parentElement?.tagName === 'PICTURE' ? img.parentElement.querySelectorAll('source') : []), img]) if (one.srcset) one.srcset = one.srcset.split(/,\s+/).map((part) => part.replace(/^\S+/, fresh)).join(', ');
        img.src = fresh(img.getAttribute('src')!);
      }
    };
    const watch = () => { for (const img of document.images) {
      // Not by currentSrc: Chrome names no file there until something has come.
      if (img.complete || !localTwin(img.src)) continue;
      const box = img.getBoundingClientRect(), seen = since.get(img);
      if (box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) continue;
      if (seen?.address !== img.src) { since.set(img, { address: img.src, at: performance.now() }); if (!silent) continue; }
      if (silent) { again(img); continue; }
      if (seen!.asked || performance.now() - seen!.at < patience) continue;
      // On a slow line the first request goes on: whichever comes first is shown.
      seen!.asked = true;
      const copy = (img.parentElement?.tagName === 'PICTURE' ? img.parentElement : img).cloneNode(true) as HTMLElement, own = copy instanceof HTMLImageElement ? copy : copy.querySelector('img')!;
      own.onload = () => { if (!img.complete && img.src === seen!.address) { silent = true; again(img); } }; own.loading = 'eager'; again(own);
    } };
    document.addEventListener('error', failed, true); document.addEventListener('load', loaded, true); window.addEventListener('online', online);
    for (const img of document.images) if (img.complete && !img.naturalWidth && img.currentSrc && !again(img)) missing(img);
    const timer = setInterval(watch, 1000);
    return () => { clearInterval(timer); document.removeEventListener('error', failed, true); document.removeEventListener('load', loaded, true); window.removeEventListener('online', online); };
  }, []);
  return null;
}
