import { chooseFile, clock, drop, footage, patience, put, taken, thrifty, yields, type Files } from './playback';
import s from '@/app/portfolio.module.css';

export type ReelData = {
  /** One entry per moment; null: the moment is a photograph, held for its seconds. */
  video: readonly (Files | null)[];
  seconds: readonly number[];
  play: string; pause: string; resume: string; loading: string; failed: string; note: string;
};

/** Three moments, together or one by one. Nothing downloads or moves until someone presses play. Returns the clean-up. */
export function startReel(reel: HTMLElement, data: ReelData) {
  const stop = new AbortController(), { signal } = stop;
  const find = <T extends Element = HTMLElement>(selector: string) => reel.querySelector<T>(selector)!;
  const frames = [...reel.querySelectorAll<HTMLElement>('[data-frame]')], play = find('[data-play]'), label = find('[data-play] span'), again = find('[data-again]'), say = find('[role="status"]');
  const films: (HTMLVideoElement | null)[] = frames.map(() => null), lost = frames.map(() => false);
  let i = 0, all = true, at = 0, waited = 0, on = false;

  const film = (n: number) => {
    const files = data.video[n];
    if (films[n] || lost[n] || !files) return films[n];
    const video = footage(frames[n].querySelector('[data-pic]')!, chooseFile(files, reel.clientWidth * (innerWidth > 900 ? 1 / 3 : .55)));
    films[n] = video;
    video.addEventListener('error', () => { if (films[n] === video) fail(n); }, { signal });
    // The system paused it (a call, another app): the page follows.
    video.addEventListener('pause', () => { if (on && n === i && films[n] === video && !video.ended && !video.dataset.held) pause(); }, { signal });
    return video;
  };
  const fail = (n: number) => { lost[n] = true; const video = films[n]; films[n] = null; if (video) video.remove(); };
  const hold = (video: HTMLVideoElement | null) => { if (!video || video.paused) return; video.dataset.held = '1'; video.pause(); setTimeout(() => { delete video.dataset.held; }); };
  const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

  function draw() {
    const started = on || at > 0 || i > 0, before = all ? sum(data.seconds.slice(0, i)) : 0, whole = all ? sum(data.seconds) : data.seconds[i];
    reel.classList.toggle(s.going, started);
    frames.forEach((frame, n) => {
      const now = started && n === i;
      frame.classList.toggle(s.now, now); frame.classList.toggle(s.on, on && n === i);
      frame.style.setProperty('--p', String(now ? at / data.seconds[i] : all && started && n < i ? 1 : 0));
    });
    reel.style.setProperty('--at', String((before + at) / whole));
    play.classList.toggle(s.on, on); put(label, on ? data.pause : started ? data.resume : data.play); again.hidden = !started;
    const slow = on && waited > 300 && !lost[i];
    reel.classList.toggle(s.waiting, slow); put(say, lost.some(Boolean) ? data.failed : slow ? data.loading : data.note);
  }
  const finish = () => { on = false; at = 0; i = 0; all = true; run.stop(true); films.forEach((video) => { if (video) { hold(video); video.currentTime = 0; } }); draw(); };
  const begin = (n: number, from = 0) => {
    films.forEach((video, k) => { if (k !== n) hold(video); });
    i = n; at = from; waited = 0;
    const video = film(n);
    if (!video) return;
    if (Math.abs(video.currentTime - from) > .05 || video.ended) video.currentTime = from;
    video.play().catch((error: Error) => { if (error.name === 'NotAllowedError') pause(); });
  };
  const pause = () => { if (!on) return; on = false; run.stop(true); films.forEach(hold); draw(); };
  const start = (n: number, from: number) => { on = true; taken(reel); begin(n, from); run.start(); draw(); };
  // The video sets the pace. While it loads nothing advances; a photograph, or a video that never comes, keeps its seconds.
  const run = clock(reel, signal, (passed) => {
    const video = films[i];
    if (video) {
      if (video.currentTime > at + .001) { at = video.currentTime; waited = 0; if (all && !thrifty() && i + 1 < frames.length) film(i + 1); } else waited += passed * 1000;
      if (waited > patience) fail(i);
    } else at += passed;
    if (video?.ended || at >= data.seconds[i]) { if (all && i + 1 < frames.length) begin(i + 1); else return finish(); }
    draw();
  }, pause);

  yields(reel, signal, pause);
  play.addEventListener('click', () => { if (on) pause(); else start(i, at); }, { signal });
  again.addEventListener('click', () => { const n = all ? 0 : i; play.focus({ preventScroll: true }); start(n, 0); }, { signal });
  reel.querySelectorAll('[data-one]').forEach((button, n) => button.addEventListener('click', () => {
    if (n === i && (on || at > 0)) { if (on) pause(); else start(i, at); } else { all = false; start(n, 0); }
  }, { signal }));
  reel.dataset.ready = '';
  return () => { on = false; stop.abort(); films.forEach((video) => { if (video) drop(video); }); delete reel.dataset.ready; };
}
