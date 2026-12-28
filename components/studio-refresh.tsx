'use client';

import { Button } from '@mantine/core';
import { useState } from 'react';
import { refreshAll } from '@/app/[locale]/studio/content-actions';
import { ContentCheck } from '@/components/content-check';
import s from '@/app/site.module.css';

/** “캐시 새로고침”: for the rare case that visitors still see something old. */
export function RefreshSite() {
  const [mark, setMark] = useState<string | null>(null), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  return <section className={s.card} data-refresh-site><h2>캐시 새로고침</h2><p>저장해 둔 방문자 화면을 모두 버리고 새로 만듭니다. 공개하면 자동으로 새로 고쳐지므로, 바뀐 내용이 보이지 않을 때만 쓰세요.</p>
    <Button variant="default" loading={busy} onClick={async () => { setBusy(true); setMark(null); const done = await refreshAll(); setBusy(false); setSaid(done.ok ? '새로 고쳤습니다.' : done.message); if (done.ok) setMark(done.mark); }}>방문자 화면 새로 고치기</Button>
    {said && <p role="status">{said}</p>}{mark && <ContentCheck mark={mark} path="/" refresh={() => refreshAll()} />}</section>;
}
