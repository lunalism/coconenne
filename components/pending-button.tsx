'use client';

import { Button, type ButtonProps } from '@mantine/core';
import type { MouseEvent, ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import s from '@/app/site.module.css';

/**
 * Submit button with immediate pending feedback for the form it is in: server actions, and next/form
 * GET navigations (filters), both reported by useFormStatus. While pending it says so, is marked busy
 * and ignores further clicks (no duplicate submissions). It stays focusable (aria-disabled rather than
 * disabled) so keyboard focus is not lost mid-submit.
 */
export function PendingButton({ children, pendingLabel, disabled, className, ...props }: ButtonProps & { children: ReactNode; pendingLabel?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  const block = (event: MouseEvent<HTMLButtonElement>) => { if (pending) event.preventDefault(); };
  return <Button type="submit" {...props} disabled={disabled} onClick={block} aria-disabled={pending || undefined} aria-busy={pending || undefined}
    data-pending={pending ? 'true' : undefined} className={[className, pending ? s.pending : ''].filter(Boolean).join(' ') || undefined}>
    {pending ? (pendingLabel ?? '처리 중…') : children}
  </Button>;
}
