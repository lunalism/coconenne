import { calm, clock } from './mellow/playback';

// A small pixel aquarium for EOHANG: a concept drawn for this page, not the app. One canvas at a third of its size, no
// library. Coordinates are art pixels; everything lands on whole pixels, so the fish stay square-edged.
const guppy = [
  '..............ff........',
  '.vtt.........fff........',
  'vttttt......ffff........',
  'vtutttt....fff.dddd.....',
  'vtttuttt..ddddddddddd...',
  'vtutttttdbbbbbbbbbbbbd..',
  'vttttuttbbobbbbbbbbebbb.',
  'vtutttttbboobbblbbbbbb..',
  'vtttuttt..lllllllllll...',
  'vtutttt......lllll......',
  'vttttt........ff........',
  '.vtt..........f.........',
];
const W = 24, H = guppy.length, base = { d: '#59666a', b: '#8d9c98', l: '#c9d0c4', e: '#0b0d0f' };
const coats = [
  { ...base, t: '#e0702f', u: '#7c2f1d', v: '#f4b45c', f: '#e0702f', o: '#e0702f' },
  { ...base, t: '#3f82b8', u: '#1c3f6e', v: '#8cc8d8', f: '#5a9cc4', o: '#d9a441' },
  { ...base, t: '#c9b458', u: '#5b5630', v: '#eee3a2', f: '#c9b458', o: '#4f8f86' },
] as Record<string, string>[];

type Fish = { x: number; y: number; vx: number; vy: number; face: number; tx: number; ty: number; rest: number; beat: number; coat: Record<string, string> };
type Dot = { x: number; y: number; age: number };

export type Aquarium = { feed: (x?: number) => void; run: (on: boolean) => void; stop: () => void };

/** `onState`: whether the water is moving, for the pause button. Without motion preferences it starts by itself. */
export function startAquarium(canvas: HTMLCanvasElement, onState: (moving: boolean) => void): Aquarium {
  const quit = new AbortController(), g = canvas.getContext('2d')!;
  let w = 0, h = 0, time = 0, owed = 0, wanted = !calm(), nextBubble = 1.5, still = 0;
  let food: Dot[] = [], bubbles: Dot[] = [];
  const near = (a: number, b: number) => a + Math.random() * (b - a);
  const fish: Fish[] = coats.map((coat, i) => ({ x: 0, y: 0, vx: i === 1 ? -4 : 4, vy: 0, face: i === 1 ? -1 : 1, tx: 0, ty: 0, rest: 0, beat: i * 2, coat }));
  const aim = (one: Fish) => { one.tx = near(W * .7, w - W * .7); one.ty = near(H, h - 26); one.rest = near(3, 8); };

  function size() {
    const box = canvas.getBoundingClientRect(), scale = box.width < 420 ? 2.5 : 3, first = !w, oldW = w, oldH = h;
    w = Math.max(60, Math.round(box.width / scale)); h = Math.max(60, Math.round(box.height / scale));
    if (w === oldW && h === oldH) return;
    canvas.width = w; canvas.height = h;
    fish.forEach((one, i) => {
      if (first) { one.x = w * [.36, .68, .3][i]; one.y = h * [.3, .46, .64][i]; } else { one.x *= w / oldW; one.y *= h / oldH; }
      aim(one);
    });
    draw();
  }

  function step(dt: number) {
    time += dt;
    for (const one of fish) {
      let speed = 7, tx = one.tx, ty = one.ty;
      const meal = food.reduce<Dot | null>((best, bit) => (!best || Math.abs(bit.x - one.x) + Math.abs(bit.y - one.y) < Math.abs(best.x - one.x) + Math.abs(best.y - one.y) ? bit : best), null);
      if (meal) { speed = 24; tx = meal.x - Math.sign(meal.x - one.x || 1) * (W / 2 - 2); ty = meal.y; }
      const dx = tx - one.x, dy = ty - one.y, far = Math.hypot(dx, dy) || 1, pace = Math.min(1, far / 10) * speed;
      one.vx += ((dx / far) * pace - one.vx) * Math.min(1, dt * 1.8); one.vy += ((dy / far) * pace * .7 - one.vy) * Math.min(1, dt * 1.8);
      one.x += one.vx * dt; one.y += one.vy * dt;
      const side = meal ? Math.sign(meal.x - one.x) || 1 : Math.abs(one.vx) > .8 ? Math.sign(one.vx) : Math.sign(one.face) || 1;
      one.face = Math.max(-1, Math.min(1, one.face + side * dt * 3.2));
      one.beat += dt * (3.2 + Math.hypot(one.vx, one.vy) * .3);
      one.rest -= dt;
      if (!meal && (far < 6 || one.rest < 0)) aim(one);
      const mouth = one.x + one.face * (W / 2 - 1);
      food = food.filter((bit) => Math.abs(bit.x - mouth) > 3.5 || Math.abs(bit.y - one.y) > 4);
    }
    for (const bit of food) { bit.age += dt; bit.y = Math.min(h - 6, bit.y + dt * 6.5); bit.x += Math.sin(bit.age * 2 + bit.x) * dt * 1.5; }
    food = food.filter((bit) => bit.age < 24);
    nextBubble -= dt;
    if (nextBubble < 0) { nextBubble = near(2.5, 6); bubbles.push({ x: Math.round(w * (Math.random() < .6 ? .84 : .52)), y: h - 14, age: Math.random() * 6 }); }
    for (const bubble of bubbles) { bubble.age += dt; bubble.y -= dt * 9; }
    bubbles = bubbles.filter((bubble) => bubble.y > 2);
  }

  const dot = (x: number, y: number, colour: string, a = 1, b = 1) => { g.fillStyle = colour; g.fillRect(Math.round(x), Math.round(y), a, b); };

  function plant(x: number, tall: number, colour: string, phase: number) {
    for (let i = 0; i < tall; i += 1) {
      const sway = Math.round(Math.sin(time * .8 + phase - i * .16) * (i / tall) * 2.4);
      dot(x + sway, h - 5 - i, colour, 2);
      if (i % 5 === 3) dot(x + sway + (i % 10 === 3 ? 2 : -2), h - 6 - i, colour, 2, 2);
    }
  }

  function draw() {
    g.fillStyle = '#07090b'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 1) { const top = 4 + Math.round(Math.sin(x * .09) + Math.sin(x * .037 + 1)); dot(x, h - top, (x * 7) % 11 < 2 ? '#3a3a34' : '#24262a', 1, top); }
    [[.55, 24, '#245044', 0], [.585, 36, '#2f6a52', 1], [.62, 16, '#1d4038', 2], [.88, 32, '#2f6a52', 3], [.92, 20, '#245044', 4]].forEach(([x, tall, colour, phase]) => plant(Math.round(w * (x as number)), Math.min(h * .45, tall as number), colour as string, phase as number));
    // One small coral.
    const cx = Math.round(w * .78);
    [[0, 9], [-3, 6], [3, 7], [-6, 3], [6, 4]].forEach(([dx, tall]) => { dot(cx + dx, h - 5 - tall, '#a8505c', 2, tall); dot(cx + dx, h - 6 - tall, '#d98a86', 2, 1); });
    dot(cx - 6, h - 6, '#a8505c', 14, 2);
    for (const bubble of bubbles) { const x = bubble.x + Math.round(Math.sin(bubble.age * 1.7)); dot(x, bubble.y, '#5f7f8c', 2, 2); dot(x, bubble.y, '#b6d2da'); }
    for (const bit of food) dot(bit.x, bit.y, '#d9a066', 2, 2);
    for (const one of fish) {
      const wide = Math.max(3, Math.round(W * Math.abs(one.face))), left = Math.round(one.x - wide / 2), top = Math.round(one.y - H / 2);
      for (let i = 0; i < wide; i += 1) {
        const part = Math.floor(((i + .5) / wide) * W), col = one.face >= 0 ? part : W - 1 - part, back = (W - 1 - col) / (W - 1);
        const bend = Math.round(Math.sin(one.beat - back * 4.2) * 2 * back ** 1.6);
        for (let y = 0; y < H; y += 1) { const c = one.coat[guppy[y][col]]; if (c) dot(left + i, top + y + bend, c); }
      }
    }
  }

  // Fifteen drawings a second: calm to look at, and light on the battery.
  const run = clock(canvas, quit.signal, (passed) => {
    owed += Math.min(passed, .2);
    if (owed < 1 / 15) return;
    step(owed); owed = 0; draw();
    if (still && time > still) { still = 0; halt(); }
  }, () => {});
  function go() { run.start(); onState(true); }
  function halt() { run.stop(true); onState(false); }
  const seen = new IntersectionObserver((list) => { if (list.at(-1)!.isIntersecting && wanted) run.start(); });
  seen.observe(canvas);
  document.addEventListener('visibilitychange', () => { const box = canvas.getBoundingClientRect(); if (!document.hidden && wanted && box.bottom > 0 && box.top < innerHeight) run.start(); }, { signal: quit.signal });
  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  size(); onState(wanted);

  return {
    /** Feeding while the water is still moves it just long enough to be eaten. */
    feed(x) {
      const at = x === undefined ? near(w * .3, w * .7) : Math.max(6, Math.min(w - 6, x * w));
      for (let i = 0; i < 3 && food.length < 12; i += 1) food.push({ x: at + (i - 1) * 4 + near(-1, 1), y: 15 + i * 2, age: 0 });
      if (!wanted) { still = time + 12; go(); }
    },
    run(on) { wanted = on; still = 0; if (on) go(); else halt(); },
    stop() { quit.abort(); seen.disconnect(); resize.disconnect(); },
  };
}
