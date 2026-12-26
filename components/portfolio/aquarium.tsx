'use client';

import { useEffect, useRef, useState } from 'react';
import { startAquarium, type Aquarium as Tank } from '@/components/portfolio/aquarium-controller';
import s from '@/app/portfolio.module.css';

export type AquariumText = { feed: string; hint: string; pause: string; move: string };

/** EOHANG's idea in the browser: press the water and food falls. The whole tank is one button, so keys work too. */
export function Aquarium({ text }: { text: AquariumText }) {
  const canvas = useRef<HTMLCanvasElement>(null), tank = useRef<Tank>(null);
  const [moving, setMoving] = useState(true);
  useEffect(() => { tank.current = startAquarium(canvas.current!, setMoving); return () => tank.current?.stop(); }, []);
  return <div className={s.tank} data-moving={moving}>
    <button type="button" className={s.water} aria-label={text.feed}
      onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); tank.current?.feed(event.detail ? (event.clientX - box.left) / box.width : undefined); }}>
      <canvas ref={canvas} aria-hidden="true" /></button>
    <span className={s.tankHint} aria-hidden="true">{text.hint}</span>
    <button type="button" className={s.tankPause} onClick={() => tank.current?.run(!moving)}>{moving ? text.pause : text.move}</button>
  </div>;
}
