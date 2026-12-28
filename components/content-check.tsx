'use client';

import { Button } from '@mantine/core';
import { useCallback, useEffect, useState } from 'react';
import { settleChange } from '@/app/[locale]/studio/content-actions';
import type { Moved } from '@/lib/admin/content';
import s from '@/app/site.module.css';

/**
 * After a change: opens the visitors' page and looks for the mark of the new state (components/content-mark.tsx). It says so
 * when the page is current, and otherwise that it is not, with a way to refresh everything and look again.
 */
export function ContentCheck({ mark, path, refresh }: { mark: string; path: string; refresh: () => Promise<Moved> }) {
  const [state, setState] = useState<'looking' | 'current' | 'old' | 'unknown'>('looking'), [wanted, setWanted] = useState(mark), [seconds, setSeconds] = useState(0);
  const look = useCallback(async (value: string, alive: () => boolean) => {
    setState('looking');
    const started = Date.now();
    let read = false;
    for (let turn = 0; turn < 8 && alive(); turn++) {
      const page = await fetch(path, { cache: 'no-store' }).then((answer) => (answer.ok ? answer.text() : null)).catch(() => null);
      if (!alive()) return;
      read ||= page !== null;
      const marks = [...(page ?? '').matchAll(/data-content-mark="([^"]*)"/g)].flatMap((found) => found[1].split(' '));
      if (marks.includes(value)) { setSeconds((Date.now() - started) / 1000); setState('current'); return; }
      await new Promise((done) => setTimeout(done, 1500));
    }
    if (alive()) setState(read ? 'old' : 'unknown');
  }, [path]);
  useEffect(() => { const timer = setTimeout(() => void settleChange(mark.split('-')[0]), 4000); return () => clearTimeout(timer); }, [mark]);
  useEffect(() => { let on = true; setWanted(mark); void look(mark, () => on); return () => { on = false; }; }, [mark, look]);
  return <div className={s.note} role="status" data-content-check={state}>
    {state === 'looking' && <p>방문자 화면이 새 내용으로 바뀌었는지 확인하고 있습니다…</p>}
    {state === 'current' && <p>방문자 화면에 반영된 것을 확인했습니다. ({seconds < 1 ? '1초 안에' : `${Math.round(seconds)}초 만에`}) <a href={path} target="_blank" rel="noopener">방문자 화면 열기</a></p>}
    {(state === 'old' || state === 'unknown') && <>
      <p>{state === 'old' ? '저장은 되었지만 방문자 화면이 아직 이전 내용입니다.' : '저장은 되었지만 방문자 화면을 열지 못해 반영 여부를 확인하지 못했습니다.'}</p>
      <Button size="xs" variant="default" onClick={async () => { const done = await refresh(); if (done.ok) { const next = done.mark ?? wanted; setWanted(next); void look(next, () => true); } }}>캐시를 새로 고치고 다시 확인</Button>
    </>}
  </div>;
}
