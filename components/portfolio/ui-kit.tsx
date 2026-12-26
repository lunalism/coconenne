'use client';

import { useId, useState } from 'react';
import s from '@/app/portfolio.module.css';

export type UiKitText = {
  framework: string; theme: string; light: string; dark: string; save: string; saved: string; alerts: string; volume: string;
  period: string; periods: readonly [string, string, string]; code: string;
};
type Framework = 'React' | 'SwiftUI';
type Part = 'button' | 'toggle' | 'slider' | 'segment';

/** UInela's idea in the browser: four working controls in two looks, and how the last one used would be written. */
export function UiKit({ text }: { text: UiKitText }) {
  const id = useId();
  const [framework, setFramework] = useState<Framework>('React'), [dark, setDark] = useState(false), [part, setPart] = useState<Part>('toggle');
  const [saved, setSaved] = useState(false), [alerts, setAlerts] = useState(true), [volume, setVolume] = useState(60), [period, setPeriod] = useState(1);
  const name = text.periods[period];
  const code = framework === 'React' ? {
    button: `<Button onPress={save}>${text.save}</Button>`, toggle: `<Toggle label="${text.alerts}" isOn={${alerts}} />`,
    slider: `<Slider label="${text.volume}" value={${volume}} />`, segment: `<Segmented value="${name}" />`,
  } : {
    button: `Button("${text.save}") { save() }`, toggle: `Toggle("${text.alerts}", isOn: $alerts) // ${alerts}`,
    slider: `Slider(value: $volume) // ${volume / 100}`, segment: `Picker("${text.period}", selection: $period) // ${name}`,
  };
  const segments = <T extends string | number>(label: string, group: string, options: readonly (readonly [T, string])[], value: T, pick: (value: T) => void) =>
    <fieldset className={s.seg}><legend className={s.sr}>{label}</legend>{options.map(([key, shown]) =>
      <label key={key}><input type="radio" name={`${id}${group}`} checked={value === key} onChange={() => pick(key)} /><span>{shown}</span></label>)}</fieldset>;
  return <div className={s.kit} data-kit data-look={framework} data-dark={dark || undefined}>
    <div className={s.kitTop}>
      {segments<Framework>(text.framework, 'framework', [['React', 'React'], ['SwiftUI', 'SwiftUI']], framework, setFramework)}
      <button type="button" className={s.kitTheme} aria-pressed={dark} aria-label={text.theme} onClick={() => setDark(!dark)}><i aria-hidden="true" />{dark ? text.dark : text.light}</button>
    </div>
    <div className={s.kitParts}>
      <label className={s.kitRow}><span>{text.alerts}</span><input type="checkbox" role="switch" className={s.switch} checked={alerts} onChange={(event) => { setAlerts(event.target.checked); setPart('toggle'); }} /></label>
      <label className={s.kitRow}><span>{text.volume}</span><input type="range" className={s.kitRange} min={0} max={100} value={volume} style={{ '--v': `${volume}%` } as React.CSSProperties} onChange={(event) => { setVolume(Number(event.target.value)); setPart('slider'); }} /></label>
      <div className={s.kitRow}>
        {segments(text.period, 'period', text.periods.map((label, i) => [i, label] as const), period, (value) => { setPeriod(value); setPart('segment'); })}
        <button type="button" className={s.kitButton} onClick={() => { setSaved(!saved); setPart('button'); }}>{saved ? text.saved : text.save}</button>
      </div>
    </div>
    <code className={s.kitCode} lang="en" aria-label={text.code}>{code[part]}</code>
  </div>;
}
