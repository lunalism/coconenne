'use client';

import { Button } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { shareNext } from '@/app/[locale]/studio/goods-actions';
import { goesOn, shareWords, together, unknownShare, type Shared } from '@/lib/goods/share-state';
import g from '@/app/studio-goods.module.css';

/**
 * What happened to the public copies of pictures: taken away and checked, waiting, failed, or not known. Goes on by itself while there is
 * something to do and it gets somewhere; after a failure the operator presses again. A retry is safe: it starts from what is there now.
 */
export function PictureShare({ first }: { first: Shared }) {
  const [now, setNow] = useState(first), [busy, setBusy] = useState(false), running = useRef(false), alive = useRef(true), router = useRouter();
  const run = async () => {
    if (running.current) return;
    running.current = true; setBusy(true);
    let sum = now, next = now, moved = false;
    do {
      const answer = await shareNext().catch(() => null);
      next = answer?.ok ? answer.shared : unknownShare;
      sum = together(sum, next); moved ||= next.added + next.removed > 0;
      if (alive.current) setNow(sum);
    } while (alive.current && goesOn(next) && next.added + next.removed > 0);
    running.current = false;
    if (alive.current) { setBusy(false); if (moved) router.refresh(); }
  };
  const start = useRef(run); start.current = run;
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!running.current) setNow((was) => (first.state === 'clear' && !first.left.in && was.state === 'clear' ? was : first)); if (goesOn(first)) void start.current(); }, [first]);
  const words = shareWords(now), open = now.state === 'failed' || now.state === 'unknown' || now.state === 'waiting' || now.left.in > 0;
  if (!words) return null;
  return <div className={g.share} data-picture-share={busy ? 'busy' : open ? 'waiting' : 'done'} data-picture-state={now.state} data-tone={words.tone}>
    <p role={words.tone === 'wrong' ? 'alert' : 'status'}><b>{busy ? '정리하는 중' : words.title}</b> · {words.text}</p>
    {open && <Button size="xs" variant="default" loading={busy} onClick={() => void run()}>{now.state === 'unknown' ? '다시 확인하기' : '다시 시도하기'}</Button>}</div>;
}
