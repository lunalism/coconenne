'use client';

import { Button } from '@mantine/core';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { MoveResult } from '@/lib/admin/policies';
import s from '@/app/site.module.css';

/** Takes a scheduled version back to a draft. Refused by the database once its time has come. */
export function PolicyScheduleCancel({ id, revision, cancel }: { id: string; revision: number; cancel: (id: string, revision: number, to: 'draft') => Promise<MoveResult> }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  return <div><Button size="sm" variant="default" disabled={busy} onClick={async () => {
    setBusy(true);
    const result = await cancel(id, revision, 'draft').catch(() => null);
    setBusy(false);
    if (result?.ok) router.refresh(); else setProblem(result?.message ?? '연결이 끊겨 처리하지 못했습니다.');
  }}>{busy ? '취소하는 중…' : '예약을 취소하고 다시 고치기'}</Button>{problem && <p className={s.note} role="alert">{problem}</p>}</div>;
}
