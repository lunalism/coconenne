'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Img } from '@/components/portfolio/img';
import { startLab, type LabData, type LabText } from '@/components/portfolio/mellow/lab-controller';
import { PlayIcon } from '@/components/portfolio/mellow/icons';
import { Phrases } from '@/components/portfolio/phrases';
import { fill } from '@/lib/i18n/messages';
import { captionColors, tracks, type mellow } from '@/lib/portfolio/mellow-copy';
import type { Locale } from '@/lib/i18n/config';
import s from '@/app/portfolio.module.css';

type Copy = (typeof mellow)[Locale]['lab'];

function Pick({ name, legend, items, now, className = '' }: { name: string; legend: string; items: readonly { value: number; label: ReactNode; style?: CSSProperties }[]; now: number; className?: string }) {
  return <fieldset className={`${s.pick} ${className}`}><legend>{legend}</legend>{items.map((item) => <label key={item.value} style={item.style}>
    <input type="radio" name={name} value={item.value} defaultChecked={item.value === now} /><span>{item.label}</span>
  </label>)}</fieldset>;
}
const Slide = ({ name, label, max, step, value }: { name: string; label: string; max: number; step: number; value: number }) =>
  <label className={s.slide}><span>{label}</span><input type="range" data-in={name} min={0} max={max} step={step} defaultValue={value} /><output /></label>;
const Button = ({ act, children, className = s.btn }: { act: string; children: ReactNode; className?: string }) =>
  <button type="button" className={className} data-act={act}>{children}</button>;

/** The interactive experience. Its markup is complete without scripts (each step shows a real app screen); see startLab. */
export function Lab({ copy, media, screens, status, store }: { copy: Copy; store: string; status: Pick<LabText, 'loading' | 'failed'> } & Pick<LabData, 'media' | 'screens'>) {
  const root = useRef<HTMLElement>(null), u = copy.ui, main = `${s.btn} ${s.main}`;
  const data = useRef<LabData>({ media, screens, text: { ...u, ...status, media: copy.media, note: copy.note, realNote: copy.realNote } });
  useEffect(() => startLab(root.current!, data.current), []);
  const named = (labels: readonly string[]) => labels.map((label, value) => ({ value, label }));
  const controls = [
    <><Pick name="length" legend={u.length} items={[1, 2, 3, 4, 5].map((value) => ({ value, label: fill(u.sec, { n: value }) }))} now={3} />
      <div><Button act="record" className={main}>{u.record}</Button><p data-hint aria-hidden="true" /></div></>,
    <><p className={s.ctlName} id="lab-clips">{u.clips}</p><div className={s.clips} role="group" aria-labelledby="lab-clips" data-clips />
      <p className={s.row}><Button act="back">{u.back}</Button><Button act="forward">{u.forward}</Button><Button act="remove">{u.remove}</Button><Button act="undo">{u.undo}</Button></p>
      <div className={s.two} role="group" aria-label={u.trim}><Slide name="start" label={u.start} max={5} step={.1} value={0} /><Slide name="end" label={u.end} max={5} step={.1} value={5} /></div></>,
    <><label className={s.ctlName} htmlFor="lab-caption">{u.caption}</label><textarea id="lab-caption" data-words rows={2} maxLength={200} autoComplete="off" spellCheck={false} placeholder={u.placeholder} />
      <Pick name="color" legend={u.color} now={0} className={s.swatches} items={captionColors.map((hex, value) => ({ value, label: <b className={s.sr}>{u.colors[value]}</b>, style: { '--c': hex } as CSSProperties }))} />
      <div className={s.two}><Pick name="size" legend={u.size} items={named(u.sizes)} now={1} /><Pick name="pos" legend={u.pos} items={named(u.positions)} now={1} /></div></>,
    <><label className={s.ctlName} htmlFor="lab-track">{u.music}</label><select id="lab-track" data-track defaultValue={tracks[0]}><option value="">{u.none}</option>{tracks.map((track) => <option key={track}>{track}</option>)}</select>
      <Slide name="original" label={u.original} max={100} step={1} value={100} /><Slide name="music" label={u.volume} max={100} step={1} value={50} />
      <svg className={s.levels} data-levels viewBox="0 0 300 64" preserveAspectRatio="none" role="img" aria-label={u.levels}><g /><path /><line y1="0" y2="64" /></svg></>,
    <><p className={s.row}><Button act="play" className={main}>{u.play}</Button><Button act="restart">{u.restart}</Button></p><Slide name="seek" label={u.seek} max={10} step={.1} value={0} /></>,
    <><p className={s.result} data-result /><p><a className={s.link} href={store} target="_blank" rel="noopener">{u.store}</a></p></>,
  ];
  return <section className={s.lab} id="try" ref={root} data-lab data-mode="try" aria-labelledby="lab-name">
    <div className={`${s.wrap} ${s.labHead}`}><h2 id="lab-name"><Phrases text={copy.title} /></h2><p>{copy.text}</p></div>
    <div className={`${s.wrap} ${s.labGrid}`}>
      <div className={s.labSide}><div className={s.labStick}>
        <ol className={s.labTabs} aria-label={copy.tabsLabel}>{copy.tabs.map((tab, i) => <li key={tab}><button type="button" data-tab aria-current={i ? undefined : 'step'}>{tab}</button></li>)}</ol>
        <div className={s.device} data-device><div className={s.glass} data-glass><Img picture={screens[0].picture} alt={screens[0].alt} sizes="300px" /></div></div>
        <div className={s.labFoot}><div className={s.mode} role="group" aria-label={copy.modeLabel}>{copy.mode.map((mode, i) => <button key={mode} type="button" data-mode-to={i ? 'real' : 'try'} aria-pressed={!i}>{mode}</button>)}</div>
          <Button act="reset" className={s.reset}>{copy.reset}</Button></div>
        <p className={s.labNote} data-note>{copy.note}</p><p className={s.sr} role="status" data-say /><span hidden data-play-icon><PlayIcon /></span>
      </div></div>
      <div className={s.labSteps}>{copy.steps.map(([title, text, note], i) => <article className={s.step} key={title} data-step={i}>
        <p className={s.label}>{copy.tabs[i]}</p><h3><Phrases text={title} /></h3><p>{text}</p>
        <div className={s.ctl}>{controls[i]}</div>
        {note && <p className={s.note}>{note}</p>}
        <div className={s.static}><Img picture={screens[i].picture} alt={screens[i].alt} sizes="220px" /></div>
      </article>)}</div>
    </div>
  </section>;
}
