import { pictureElement } from '@/components/portfolio/img';
import type { Picture } from '@/lib/portfolio/assets';
import { calm, clock, drop, footage, patience, put, taken, thrifty, yields, type Files } from './playback';
import s from '@/app/portfolio.module.css';

export type LabText = {
  sec: string; record: string; stop: string; recording: string; added: string; short: string; full: string; clip: string; moved: string; removed: string;
  last: string; sample: string; play: string; pause: string; result: string; resetDone: string; loading: string; failed: string; note: string; realNote: string;
  media: readonly string[];
};
export type LabData = {
  text: LabText;
  /** Six sources: the three first clips, then the three the camera takes in turn. No video: a photograph. */
  media: readonly { poster: Picture; video: Files | null; seconds: number }[];
  screens: readonly { picture: Picture; alt: string }[];
};

type Caption = { text: string; color: number; size: number; pos: number };
type Clip = { id: number; m: number; src: number; a: number; b: number; vol: number; cap: Caption };
type State = { clips: Clip[]; sel: number; track: string; music: number };
type Act = 'record' | 'play' | 'restart' | 'back' | 'forward' | 'remove' | 'undo' | 'reset';

const limit = 6, first = 3, pictureSizes = '300px';
const fill = (template: string, values: Record<string, string | number>) => template.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));
const one = (n: number) => n.toFixed(1);

/**
 * The browser demonstration: record, edit, caption, music, preview, save. It never asks for a camera or microphone, never
 * sends or stores anything, starts nothing by itself, and downloads no video before something needs it. All state is the
 * small object below; the footage only shows the frame that state asks for. Returns the clean-up.
 */
export function startLab(lab: HTMLElement, { text, media, screens }: LabData) {
  const ending = new AbortController(), { signal } = ending;
  const $ = <T extends Element = HTMLElement>(selector: string, from: Element = lab) => from.querySelector<T>(selector)!;
  const $$ = <T extends Element = HTMLElement>(selector: string, from: Element = lab) => [...from.querySelectorAll<T>(selector)];
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '') => { const element = document.createElement(tag); element.className = className; return element; };
  const listen = <E extends Event>(target: EventTarget, type: string, fn: (event: E) => void) => target.addEventListener(type, fn as EventListener, { signal });

  const say = $('[data-say]'), glass = $('[data-glass]'), device = $('[data-device]'), note = $('[data-note]'), list = $('[data-clips]');
  const steps = $$('[data-step]'), tabs = $$('[data-tab]'), wide = window.matchMedia('(min-width: 901px)');
  const input = Object.fromEntries($$<HTMLInputElement>('[data-in]').map((element) => [element.dataset.in!, element]));
  const words = $<HTMLTextAreaElement>('[data-words]'), track = $<HTMLSelectElement>('[data-track]');
  const length = () => Number($<HTMLInputElement>('[name="length"]:checked').value);

  // The screen of the demonstration, built once.
  const stage = make('div', s.stage), view = make('div', s.view), pics = make('div', s.pics), box = make('p', s.capText), wait = make('span', s.wait);
  const recording = make('span', s.rec), recordingTime = make('b'), under = make('div', s.under), shutter = make('span', s.shutter), miniPlay = make('button', s.miniPlay), mini = make('div', s.mini), stamp = make('span', s.time);
  box.dataset.caption = ''; pics.dataset.pics = ''; stamp.dataset.time = ''; stage.dataset.stage = '';
  recording.append(make('i'), recordingTime);
  shutter.dataset.shutter = ''; shutter.append(make('i'));
  miniPlay.type = 'button'; miniPlay.dataset.act = 'play'; miniPlay.dataset.mini = ''; miniPlay.append($('[data-play-icon] svg').cloneNode(true));
  mini.setAttribute('aria-hidden', 'true');
  view.append(pics, box, recording, wait); under.append(shutter, miniPlay, mini, stamp); stage.append(view, under);

  const begin = (): State => ({ sel: 0, track: track.options[1].value, music: 50,
    clips: media.slice(0, first).map(({ seconds }, m) => ({ id: m, m, src: seconds, a: 0, b: seconds, vol: 100, cap: { text: m ? '' : text.sample, color: 0, size: 1, pos: 1 } })) });
  let state = begin(), step = 0, time = 0, next = first, past: string[] = [], editing = '';
  let take: { t: number; max: number } | null = null;
  const len = (clip: Clip) => clip.b - clip.a, total = () => state.clips.reduce((n, clip) => n + len(clip), 0);
  const startOf = (i: number) => state.clips.slice(0, i).reduce((n, clip) => n + len(clip), 0), chosen = () => state.clips[state.sel];
  const at = () => {
    let n = 0;
    for (const [i, clip] of state.clips.entries()) { if (time < n + len(clip) - 1e-6) return { i, inside: time - n }; n += len(clip); }
    const i = state.clips.length - 1;
    return { i, inside: time - startOf(i) };
  };
  const announce = (message: string) => { say.textContent = ''; requestAnimationFrame(() => { say.textContent = message; }); };
  /** The scene in the viewfinder: the three places in turn. */
  const shot = () => first + ((next - first) % first);
  const picture = (m: number) => {
    let holder = pics.querySelector<HTMLElement>(`[data-m="${m}"]`);
    if (!holder) { holder = make('div'); holder.dataset.m = String(m); holder.append(pictureElement(media[m].poster, { sizes: pictureSizes })); pics.append(holder); }
    return holder;
  };

  // Footage follows the timeline, not the other way round: order, trims and captions are data, the video shows the right frame.
  const reels = new Map<number, HTMLVideoElement>(), lost = new Set<number>();
  let waited = 0, peek = false;
  const load = (m: number) => {
    const files = media[m].video, ready = reels.get(m);
    if (ready || !files || lost.has(m)) return ready ?? null;
    const video = footage(picture(m), files[540]);
    video.addEventListener('error', () => { if (reels.get(m) === video) { lose(m); draw(); } }, { signal });
    reels.set(m, video);
    return video;
  };
  const lose = (m: number) => { lost.add(m); const video = reels.get(m); reels.delete(m); video?.remove(); };
  /** True when the clock may advance. A video that never arrives gives way to its photograph. */
  const pace = (m: number, passed: number) => {
    const video = load(m);
    if (!video || (video.readyState > 1 && !video.seeking)) { waited = 0; return true; }
    waited += passed * 1000;
    if (waited > patience) lose(m);
    return false;
  };
  const follow = (m: number, t: number, going: boolean) => {
    for (const [k, video] of reels) if ((k !== m || !going) && !video.paused) video.pause();
    if (!going && !reels.has(m) && t < .05) return; // the poster is that frame already
    const video = load(m);
    if (!video) return;
    if (Math.abs(video.currentTime - t) > (going ? .25 : .03) && !video.seeking) video.currentTime = t;
    if (going && video.paused && !video.ended) video.play().catch(() => {});
  };

  let drawn = '';
  function drawClips() {
    const thumb = (clip: Clip) => pictureElement(media[clip.m].poster, { sizes: '100px' });
    const now = JSON.stringify(state.clips.map((clip) => [clip.id, one(len(clip))]));
    if (now !== drawn) {
      drawn = now;
      const active = document.activeElement as HTMLElement | null, held = active && list.contains(active) ? active.dataset.id : undefined;
      list.replaceChildren(...state.clips.map((clip, i) => {
        const button = make('button'), size = make('small'), seconds = one(len(clip));
        button.type = 'button'; button.dataset.id = String(clip.id); button.style.flexGrow = String(len(clip));
        button.setAttribute('aria-label', fill(text.clip, { n: i + 1, name: text.media[clip.m], s: seconds }));
        size.textContent = fill(text.sec, { n: seconds }); button.append(thumb(clip), size);
        return button;
      }));
      mini.replaceChildren(...state.clips.map((clip) => { const part = make('i'); part.style.flexGrow = String(len(clip)); part.append(thumb(clip)); return part; }), make('b'));
      if (held !== undefined) list.querySelector<HTMLElement>(`[data-id="${held}"]`)?.focus({ preventScroll: true });
    }
    [...list.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === state.sel)));
    [...mini.children].forEach((part, i) => part.classList.toggle(s.sel, i === state.sel));
  }
  function drawLevels() {
    const svg = $<SVGElement>('[data-levels]'), width = 300, all = total();
    let x = 0;
    $('g', svg).replaceChildren(...state.clips.map((clip) => {
      const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect'), w = (len(clip) / all) * width, h = Math.max(1, clip.vol * .28);
      for (const [key, value] of Object.entries({ x: x + 1, y: 30 - h, width: Math.max(1, w - 2), height: h })) bar.setAttribute(key, String(value));
      x += w;
      return bar;
    }));
    const h = state.track ? Math.max(1, state.music * .28) : 0;
    $('path', svg).setAttribute('d', h ? `M0 64L${width * .08} ${64 - h}H${width * .92}L${width} 64Z` : '');
    $('line', svg).setAttribute('transform', `translate(${(time / all) * width})`);
  }
  // The caption shrinks until it fits, so a long text never leaves the picture.
  let fitted = '';
  function drawCaption(cap: Caption | null) {
    const said = step && cap ? cap.text.trim() : '', key = JSON.stringify([said, cap, stage.clientWidth]);
    if (key === fitted) return;
    fitted = key; box.textContent = said; box.hidden = !said;
    if (!said || !cap) return;
    box.dataset.pos = String(cap.pos); box.classList.toggle(s.dark, cap.color === 1);
    box.style.color = $<HTMLInputElement>(`[name="color"][value="${cap.color}"]`).parentElement!.style.getPropertyValue('--c');
    let size = [6, 8.6, 12.5][cap.size];
    box.style.fontSize = `${size}cqw`;
    while (size > 3.2 && (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1)) { size *= .92; box.style.fontSize = `${size}cqw`; }
  }
  const set = (element: HTMLInputElement, value: number, label: string) => {
    if (Number(element.value) !== value) element.value = String(value);
    put(element.nextElementSibling!, label); element.setAttribute('aria-valuetext', label);
  };
  const button = (act: Act) => $<HTMLButtonElement>(`[data-act="${act}"]`);
  function draw() {
    const here = at(), clip = state.clips[here.i], capture = step === 0, all = total();
    stage.classList.toggle(s.capture, capture); stage.classList.toggle(s.recording, !!take);
    const m = capture ? shot() : clip.m;
    picture(m);
    for (const holder of pics.children) holder.classList.toggle(s.now, Number((holder as HTMLElement).dataset.m) === m);
    const going = run.on || !!take;
    follow(m, capture ? take?.t ?? 0 : peek ? clip.b - .04 : clip.a + here.inside, going);
    wait.classList.toggle(s.show, going && waited > 300 && !lost.has(m)); wait.classList.toggle(s.lost, lost.has(m)); put(wait, lost.has(m) ? text.failed : text.loading);
    // A photograph drifts a little while it plays; footage never does.
    pics.style.setProperty('--drift', String(calm() || (media[m].video && !lost.has(m)) ? 0 : capture ? (take ? take.t / take.max : 0) : here.inside / 5));
    drawCaption(capture ? null : clip.cap); drawClips(); drawLevels();
    mini.style.setProperty('--at', String(time / all));
    stamp.textContent = capture ? fill(text.sec, { n: take ? one(take.t) : length() }) : `${one(time)} / ${one(all)}`;
    recordingTime.textContent = take ? fill(text.sec, { n: one(take.t) }) : '';
    shutter.style.setProperty('--p', String(take ? take.t / take.max : 0));
    put(button('record'), take ? text.stop : text.record);
    const name = run.on ? text.pause : text.play;
    miniPlay.classList.toggle(s.on, run.on); miniPlay.setAttribute('aria-label', name);
    put($('[data-step] [data-act="play"]'), name);
    const mine = chosen();
    input.start.max = input.end.max = String(mine.src); input.seek.max = one(all);
    set(input.start, mine.a, fill(text.sec, { n: one(mine.a) })); set(input.end, mine.b, fill(text.sec, { n: one(mine.b) }));
    set(input.original, mine.vol, `${mine.vol}%`); set(input.music, state.music, `${state.music}%`); set(input.seek, time, `${one(time)} / ${one(all)}`);
    input.music.disabled = !state.track;
    if (track.value !== state.track) track.value = state.track;
    if (words.value !== mine.cap.text) words.value = mine.cap.text;
    for (const key of ['color', 'size', 'pos'] as const) $<HTMLInputElement>(`[name="${key}"][value="${mine.cap[key]}"]`).checked = true;
    button('back').disabled = state.sel === 0; button('forward').disabled = state.sel === state.clips.length - 1;
    button('remove').disabled = state.clips.length < 2; button('undo').disabled = !past.length;
    $('[data-result]').textContent = fill(text.result, { c: state.clips.length, t: one(all) });
  }

  const run = clock(device, signal, (passed) => {
    const here = at();
    if (!pace(state.clips[here.i].m, passed)) return draw();
    const following = state.clips[here.i + 1];
    if (following && !thrifty()) load(following.m);
    time += passed;
    if (time >= total()) { time = 0; run.stop(); }
    state.sel = at().i; draw();
  }, () => draw());
  const camera = clock(device, signal, (passed) => {
    if (!take) return;
    if (!pace(shot(), passed)) return draw();
    take.t += passed;
    if (take.t >= take.max) finish(); else draw();
  }, () => { if (take) { take = null; draw(); } });

  // Every change goes through here, so Undo always has the state before it. One drag of a slider is one change.
  // Stopping quietly matters: a redraw here would put the old value back into the control being changed.
  const change = (fn: () => void, key = '') => {
    run.stop(true); peek = key === 'end';
    if (!key || key !== editing) { past.push(JSON.stringify(state)); if (past.length > 40) past.shift(); }
    editing = key; fn(); time = Math.min(startOf(state.sel), total()); draw();
  };
  const pick = (i: number) => { run.stop(true); peek = false; editing = ''; state.sel = i; time = startOf(i); draw(); };
  const move = (from: number, to: number) => {
    if (to < 0 || to >= state.clips.length || to === from) return;
    change(() => { state.clips.splice(to, 0, ...state.clips.splice(from, 1)); state.sel = to; });
    announce(fill(text.moved, { n: to + 1 }));
  };
  const hint = $('[data-hint]');
  function finish() {
    if (!take) return;
    const t = Math.min(take.t, take.max);
    take = null; camera.stop();
    if (t < 1) { announce(text.short); hint.textContent = text.short; draw(); return; }
    const src = Number(one(t)), id = next, m = shot();
    change(() => { state.clips.push({ id, m, src, a: 0, b: src, vol: 100, cap: { text: '', color: 0, size: 1, pos: 1 } }); state.sel = state.clips.length - 1; });
    next++; draw();
    const said = fill(text.added, { n: one(src), c: state.clips.length });
    announce(said); hint.textContent = said;
  }
  const acts: Record<Act, () => void> = {
    record() {
      if (take) return finish();
      if (state.clips.length >= limit) { announce(text.full); hint.textContent = text.full; return; }
      run.stop(); hint.textContent = ''; taken(lab); take = { t: 0, max: length() }; announce(text.recording); camera.start(); draw();
    },
    play() { peek = false; if (run.on) run.stop(); else { taken(lab); run.start(); } draw(); },
    restart() { peek = false; time = 0; state.sel = 0; taken(lab); run.start(); draw(); },
    back() { move(state.sel, state.sel - 1); },
    forward() { move(state.sel, state.sel + 1); },
    remove() {
      if (state.clips.length < 2) return announce(text.last);
      change(() => { state.clips.splice(state.sel, 1); state.sel = Math.min(state.sel, state.clips.length - 1); });
      announce(text.removed);
    },
    undo() { const before = past.pop(); if (!before) return; run.stop(true); peek = false; state = JSON.parse(before); editing = ''; time = startOf(state.sel); draw(); },
    reset() {
      take = null; peek = false; camera.stop(); run.stop(true); state = begin(); past = []; editing = ''; time = 0; next = first;
      $<HTMLInputElement>('[name="length"][value="3"]').checked = true; words.value = ''; hint.textContent = ''; draw(); announce(text.resetDone);
    },
  };
  yields(lab, signal, () => { run.stop(); camera.stop(); });

  listen<MouseEvent>(lab, 'click', (event) => {
    const target = event.target as Element, pressed = target.closest<HTMLButtonElement>('[data-act]');
    if (pressed) {
      pressed.focus({ preventScroll: true }); acts[pressed.dataset.act as Act]();
      if (pressed.disabled) list.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
      return;
    }
    if (target.closest('[data-shutter]')) return acts.record();
    const clip = target.closest('[data-clips] button'); if (clip) pick([...list.children].indexOf(clip));
    const mode = target.closest<HTMLElement>('[data-mode-to]'); if (mode) setMode(mode.dataset.modeTo!);
  });
  listen(input.start, 'input', () => change(() => { const clip = chosen(); clip.a = Math.min(Number(input.start.value), Number((clip.b - .1).toFixed(1))); }, 'start'));
  listen(input.end, 'input', () => change(() => { const clip = chosen(); clip.b = Math.max(Number(input.end.value), Number((clip.a + .1).toFixed(1))); }, 'end'));
  listen(input.original, 'input', () => change(() => { chosen().vol = Number(input.original.value); }, 'original'));
  listen(input.music, 'input', () => change(() => { state.music = Number(input.music.value); }, 'music'));
  listen(input.seek, 'input', () => { run.stop(true); peek = false; time = Math.min(Number(input.seek.value), total()); state.sel = at().i; draw(); });
  listen(words, 'input', () => change(() => { chosen().cap.text = words.value; }, 'text'));
  listen(track, 'change', () => change(() => { state.track = track.value; }));
  listen(lab, 'change', (event) => {
    editing = '';
    if (peek) { peek = false; draw(); }
    const { name, value } = event.target as HTMLInputElement;
    if (name === 'color' || name === 'size' || name === 'pos') change(() => { chosen().cap[name] = Number(value); });
    if (name === 'length') draw();
  });

  // Reorder by dragging. The page keeps vertical movement; the buttons do the same job.
  let drag: { button: HTMLElement; x: number; id: number; from: number; moved: boolean } | null = null;
  listen<PointerEvent>(list, 'pointerdown', (event) => {
    const held = (event.target as Element).closest<HTMLElement>('button');
    if (held && event.button === 0) drag = { button: held, x: event.clientX, id: event.pointerId, from: [...list.children].indexOf(held), moved: false };
  });
  listen<PointerEvent>(list, 'pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const by = event.clientX - drag.x;
    if (!drag.moved && Math.abs(by) > 8) { drag.moved = true; drag.button.setPointerCapture(event.pointerId); drag.button.classList.add(s.drag); }
    if (drag.moved) drag.button.style.translate = `${by}px`;
  });
  const release = (event: PointerEvent) => {
    if (!drag) return;
    const { button: held, from, moved } = drag;
    drag = null;
    if (!moved) return;
    const middle = (element: Element) => { const { left, width } = element.getBoundingClientRect(); return left + width / 2; }, x = middle(held);
    held.style.translate = ''; held.classList.remove(s.drag);
    if (event.type !== 'pointerup') return;
    const to = [...list.children].filter((other) => other !== held && middle(other) < x).length;
    if (to === from) pick(from); else move(from, to);
  };
  listen(list, 'pointerup', release); listen(list, 'pointercancel', release); listen(list, 'dragstart', (event) => event.preventDefault());

  // The demonstration, or genuine app screens.
  function setMode(mode: string) {
    if (mode === 'real') { run.stop(); camera.stop(); }
    lab.dataset.mode = mode;
    $$('[data-mode-to]').forEach((element) => element.setAttribute('aria-pressed', String(element.dataset.modeTo === mode)));
    note.textContent = mode === 'real' ? text.realNote : text.note;
    show();
  }
  function show() {
    if (lab.dataset.mode === 'real') { const { picture: screen, alt } = screens[step]; glass.replaceChildren(pictureElement(screen, { alt, sizes: pictureSizes })); }
    else { if (!stage.isConnected) glass.replaceChildren(stage); draw(); }
  }
  function setStep(i: number) {
    if (i === step) return;
    if (step === 0) camera.stop(); // leaving the camera discards an unfinished take
    if (i === 0) run.stop();
    step = i; lab.dataset.at = String(i); peek = false;
    tabs.forEach((tab, n) => { if (n === i) tab.setAttribute('aria-current', 'step'); else tab.removeAttribute('aria-current'); });
    steps.forEach((element, n) => element.classList.toggle(s.now, n === i));
    const captioned = state.clips.findIndex((clip) => clip.cap.text);
    if (i === 2 && !run.on && captioned >= 0 && !chosen().cap.text) { state.sel = captioned; time = startOf(captioned); }
    show();
  }
  const go = (to: number, focus = false) => {
    const i = Math.max(0, Math.min(tabs.length - 1, to));
    if (focus) tabs[i].focus({ preventScroll: true });
    if (wide.matches) steps[i].scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
    setStep(i);
  };
  tabs.forEach((tab, i) => {
    listen(tab, 'click', () => go(i, true));
    listen<KeyboardEvent>(tab, 'keydown', (event) => {
      const to = ({ ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 } as Record<string, number>)[event.key];
      if (to === undefined) return;
      event.preventDefault(); go(to, true);
    });
  });
  // Desktop: whichever step crosses the middle of the window is the current one, in both directions.
  const middle = new IntersectionObserver((seen) => { if (wide.matches) for (const entry of seen) if (entry.isIntersecting) setStep(Number((entry.target as HTMLElement).dataset.step)); }, { rootMargin: '-50% 0px -49% 0px' });
  steps.forEach((element) => middle.observe(element));
  // Phone: swipe the screen to change step.
  let from: [number, number] | null = null;
  listen<PointerEvent>(device, 'pointerdown', (event) => { from = event.pointerType === 'mouse' ? null : [event.clientX, event.clientY]; });
  listen<PointerEvent>(device, 'pointerup', (event) => {
    if (!from || wide.matches) return;
    const x = event.clientX - from[0], y = event.clientY - from[1];
    from = null;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.4) go(step + (x < 0 ? 1 : -1));
  });
  listen(window, 'resize', () => { fitted = ''; if (stage.isConnected) draw(); });

  steps[0].classList.add(s.now); words.value = '';
  // The stage and its pictures arrive once the section is really on screen, not with the page.
  const near = new IntersectionObserver((seen) => { if (!seen.at(-1)!.isIntersecting) return; near.disconnect(); setMode('try'); lab.dataset.ready = ''; }, { rootMargin: '0px 0px -15% 0px' });
  near.observe(lab);
  return () => { take = null; ending.abort(); middle.disconnect(); near.disconnect(); reels.forEach(drop); stage.remove(); delete lab.dataset.ready; };
}
