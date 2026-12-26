import s from '@/app/portfolio.module.css';

// Shared by the reel and the demonstration: silent footage, one clock, one thing playing at a time.
export type Files = Record<string, string>;

/** A video that has not shown a frame for this long gives way to its photograph. */
export const patience = 8000;
export const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Connection = { saveData?: boolean; effectiveType?: string };
export const thrifty = () => {
  const net = (navigator as Navigator & { connection?: Connection }).connection;
  return !!net?.saveData || /(^|-)[23]g$/.test(net?.effectiveType ?? '');
};

/** Write text only when it changes: Safari drops a click if the pressed button's text is replaced meanwhile. */
export const put = (element: Element, text: string) => { if (element.textContent !== text) element.textContent = text; };

/** The smallest file that still looks sharp at this width. */
export function chooseFile(files: Files, width: number) {
  const all = Object.keys(files).map(Number).sort((a, b) => a - b), want = thrifty() ? 0 : width * Math.min(devicePixelRatio, 2) * .8;
  return files[all.find((size) => size >= want) ?? all.at(-1)!];
}

/** A silent video laid over its poster; visible only once it has a picture to show. */
export function footage(box: Element, src: string) {
  const video = document.createElement('video');
  video.muted = true; video.defaultMuted = true; video.playsInline = true; video.disablePictureInPicture = true; video.disableRemotePlayback = true;
  video.preload = 'auto'; video.tabIndex = -1; video.setAttribute('aria-hidden', 'true');
  const seen = () => video.classList.add(s.live);
  if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(seen); else (video as HTMLVideoElement).addEventListener('playing', seen, { once: true });
  video.src = src;
  box.append(video);
  return video;
}

/** Releases a video's connection and decoder. */
export function drop(video: HTMLVideoElement) { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); }

/** One clock for everything that plays. It stops when the page is hidden or its area leaves the screen. */
export function clock(area: Element, signal: AbortSignal, step: (seconds: number) => void, onStop: () => void) {
  let id = 0, last = 0;
  const tick = (now: number) => { const passed = (now - last) / 1000; last = now; id = requestAnimationFrame(tick); step(passed); };
  const self = {
    get on() { return !!id; },
    start() { if (id) return; last = performance.now(); id = requestAnimationFrame(tick); },
    stop(quiet = false) { if (!id) return; cancelAnimationFrame(id); id = 0; if (!quiet) onStop(); },
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) self.stop(); }, { signal });
  const watch = new IntersectionObserver((seen) => { if (!seen.at(-1)!.isIntersecting) self.stop(); }); // the latest entry: a busy page delivers several at once
  watch.observe(area);
  signal.addEventListener('abort', () => { watch.disconnect(); self.stop(true); });
  return self;
}

// Whoever starts playing says so; everyone else pauses.
const played = 'mellow:play';
export const taken = (who: Element) => document.dispatchEvent(new CustomEvent(played, { detail: who }));
export const yields = (who: Element, signal: AbortSignal, pause: () => void) =>
  document.addEventListener(played, (event) => { if ((event as CustomEvent).detail !== who) pause(); }, { signal });
