'use client';

import { useRouter } from 'next/navigation';
import { useLayoutEffect, useRef, useTransition } from 'react';
import e from '@/app/policy-editor.module.css';

export type PickGroup = { name: 'a' | 'b'; label: string; value: string; options: { id: string; label: string }[] };

/** Which two versions are compared. Choosing another keeps the clause being read at the same height of the window. */
export function PolicyPicker({ path, pair, groups }: { path: string; pair: string; groups: readonly PickGroup[] }) {
  const router = useRouter(), [busy, start] = useTransition(), held = useRef<{ id: string; top: number } | null>(null), key = groups.map(({ value }) => value).join();
  useLayoutEffect(() => {
    const kept = held.current;
    held.current = null;
    const again = kept && document.querySelector(`[data-pair="${CSS.escape(kept.id)}"]`);
    if (again) window.scrollBy(0, again.getBoundingClientRect().top - kept.top);
  }, [key]);
  const choose = (name: 'a' | 'b', value: string) => {
    const reading = window.scrollY > 0 && [...document.querySelectorAll<HTMLElement>('[data-pair]')].find((item) => item.getBoundingClientRect().bottom > 120);
    held.current = reading ? { id: reading.dataset.pair!, top: reading.getBoundingClientRect().top } : null;
    const query = new URLSearchParams({ with: pair, ...Object.fromEntries(groups.map((group) => [group.name, group.name === name ? value : group.value])) });
    start(() => router.replace(`${path}?${query}`, { scroll: false }));
  };
  return <div className={e.picker} data-policy-picker aria-busy={busy}>{groups.map(({ name, label, value, options }) => <label key={name}>{label}
    <select value={value} onChange={(event) => choose(name, event.currentTarget.value)}>{options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>)}</div>;
}
