'use client';

import { useEffect, useRef, useState } from 'react';
import { PlayIcon } from '@/components/portfolio/mellow/icons';
import { chooseFile, taken, yields } from '@/components/portfolio/mellow/playback';
import type { Film } from '@/lib/portfolio/film';
import s from '@/app/portfolio.module.css';

export type FilmText = { alt: string; play: string; pause: string; resume: string; again: string; seek: string; failed: string };
type State = 'idle' | 'playing' | 'paused' | 'ended' | 'failed';

/** One finished film. Nothing but the poster loads before play; silent, inline, and it stops when it leaves the screen. */
export function FilmPlayer({ film, text }: { film: Film; text: FilmText }) {
  const root = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>('idle'), [at, setAt] = useState(0);
  const pause = () => video.current?.pause();
  const play = (from?: number) => {
    const el = video.current!;
    if (!el.src) el.src = chooseFile(film.video, el.clientWidth);
    if (from !== undefined && el.readyState) el.currentTime = from;
    taken(root.current!);
    // A refused or interrupted start leaves the poster and the play button.
    el.play().catch(() => { if (!el.error) setState(el.currentTime ? 'paused' : 'idle'); });
  };
  useEffect(() => {
    const stop = new AbortController(), box = root.current!;
    yields(box, stop.signal, pause);
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); }, { signal: stop.signal });
    const watch = new IntersectionObserver((seen) => { if (!seen.at(-1)!.isIntersecting) pause(); });
    watch.observe(box);
    return () => { stop.abort(); watch.disconnect(); pause(); };
  }, []);
  // Safari reports time only four times a second: read it every frame while the film plays.
  useEffect(() => {
    if (state !== 'playing') return;
    let id = requestAnimationFrame(function step() { const el = video.current; if (el?.duration) setAt(el.currentTime / el.duration); id = requestAnimationFrame(step); });
    return () => cancelAnimationFrame(id);
  }, [state]);
  const on = state === 'playing', started = state !== 'idle' && state !== 'failed';
  const label = on ? text.pause : state === 'paused' ? text.resume : state === 'ended' ? text.again : text.play;
  return <div ref={root} data-film data-state={state}>
    <div className={s.filmView}>
      <video ref={video} poster={film.poster} width={film.width} height={film.height} muted playsInline preload="none" disablePictureInPicture disableRemotePlayback
        role="img" aria-label={text.alt} onClick={() => (on ? pause() : play())}
        onPlaying={() => setState('playing')} onPause={() => setState((now) => (now === 'playing' ? 'paused' : now))}
        onEnded={() => { setState('ended'); setAt(1); }} onError={() => { if (video.current?.src) setState('failed'); }} />
      {!on && state !== 'failed' && <span className={s.filmStart} aria-hidden="true"><PlayIcon /></span>}
    </div>
    <div className={s.filmBar}>
      <button type="button" className={`${s.play} ${on ? s.on : ''}`} onClick={() => (on ? pause() : play())} disabled={state === 'failed'}><PlayIcon /><span>{label}</span></button>
      {started && <input type="range" min={0} max={1000} value={Math.round(at * 1000)} aria-label={text.seek}
        onChange={(event) => { const el = video.current!, to = Number(event.target.value) / 1000; setAt(to); if (el.duration) el.currentTime = to * el.duration; if (state === 'ended') setState('paused'); }} />}
      {state === 'paused' && <button type="button" className={s.again} onClick={() => play(0)}>{text.again}</button>}
    </div>
    <p className={s.filmNote} role="status">{state === 'failed' ? text.failed : ''}</p>
  </div>;
}
