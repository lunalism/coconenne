'use client';

import { useActionState } from 'react';
import { checkStore, type StoreCheck } from '@/app/[locale]/studio/apps/actions';
import { PendingButton } from '@/components/pending-button';
import s from '@/app/site.module.css';

/** Compares the saved facts with Apple's public record of the app. Changes nothing. */
export function StoreCheckForm({ app }: { app: string }) {
  const [result, run] = useActionState(checkStore.bind(null, app), { state: 'idle' } as StoreCheck);
  return <form action={run} data-store-check={result.state}><PendingButton size="xs" variant="default" pendingLabel="확인하는 중…">App Store 정보와 대조</PendingButton>
    <div role="status">{result.state === 'same' && <p className={s.meta}>버전, 최소 OS, 번들 ID, 앱 ID가 App Store와 같습니다.</p>}{result.state === 'failed' && <p className={s.meta}>App Store에 물어보지 못했습니다. 앱 ID를 확인하거나 잠시 뒤 다시 해 주세요.</p>}
      {result.state === 'different' && <ul>{result.lines.map((line) => <li key={line}>{line}</li>)}</ul>}</div></form>;
}
