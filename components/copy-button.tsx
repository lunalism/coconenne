'use client';

import { useState } from 'react';
import s from '@/app/site.module.css';

/**
 * Copies one payment detail (amount, account number, order number) to the clipboard. The value stays
 * visible and selectable, so the button is a convenience: if the clipboard is unavailable it says so.
 */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setState('copied');
    } catch {
      setState('failed');
    }
    window.setTimeout(() => setState('idle'), 2000);
  };
  return <span className={s.copy}>
    <button type="button" className={s.copyButton} onClick={copy} aria-label={`${label} 복사`}>복사</button>
    <span role="status" aria-live="polite" className={s.copyStatus}>{state === 'copied' ? '복사했습니다' : state === 'failed' ? '직접 선택해 복사해 주세요' : ''}</span>
  </span>;
}
