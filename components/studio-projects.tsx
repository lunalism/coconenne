'use client';

import { Button, Checkbox } from '@mantine/core';
import Link from 'next/link';
import { useState } from 'react';
import { arrangeProjects, refreshAll } from '@/app/[locale]/studio/content-actions';
import { ContentCheck } from '@/components/content-check';
import { studioProjectPath } from '@/lib/admin/paths';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

export type BoardRow = { key: string; name: string; state: string; status: { label: string }; archived: boolean; revision: number; at: number; onHome: boolean; onList: boolean };

/** Order and places of all projects. Moved with buttons, so that it works the same by touch and by keyboard. */
export function ProjectsBoard({ rows }: { rows: BoardRow[] }) {
  const [mark, setMark] = useState<string | null>(null);
  // Saving draws the list again from the database; the check of the visitors' page stays.
  return <section className={s.card} data-projects-board><h2>순서와 보이는 곳</h2>{mark && <ContentCheck mark={mark} path="/projects" refresh={() => refreshAll('project')} />}
    <Board key={rows.map((row) => row.key + row.revision).join()} rows={rows} onMark={setMark} /></section>;
}
function Board({ rows: start, onMark }: { rows: BoardRow[]; onMark: (mark: string | null) => void }) {
  const [rows, setRows] = useState(start), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const changed = JSON.stringify(rows) !== JSON.stringify(start);
  const move = (at: number, by: number) => { const next = [...rows], [row] = next.splice(at, 1); next.splice(at + by, 0, row); setRows(next); };
  const put = (key: string, values: Partial<BoardRow>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...values } : row)));
  const save = async () => {
    setBusy(true);
    const done = await arrangeProjects(rows.map(({ key, revision, onHome, onList }) => ({ key, revision, on_home: onHome, on_list: onList })));
    setBusy(false);
    if (done.ok) { setSaid(''); onMark(done.mark); } else setSaid(done.message);
  };
  return <>
    <ol className={e.items}>{rows.map((row, at) => <li key={row.key} data-project-row={row.key}><div><p><Link href={studioProjectPath(row.key)}><b>{row.name}</b></Link></p><p className={s.meta}>{row.state} · {row.status.label}</p>
      <div className={e.toolbar}><Checkbox size="sm" label="홈페이지" checked={row.onHome} onChange={(event) => put(row.key, { onHome: event.currentTarget.checked })} /><Checkbox size="sm" label="프로젝트 목록" checked={row.onList} onChange={(event) => put(row.key, { onList: event.currentTarget.checked })} /></div></div>
      <div className={e.buttons}><button type="button" disabled={at === 0} aria-label={`${row.name} 위로`} onClick={() => move(at, -1)}>↑</button><button type="button" disabled={at === rows.length - 1} aria-label={`${row.name} 아래로`} onClick={() => move(at, 1)}>↓</button></div></li>)}</ol>
    <div className={e.buttons}><Button disabled={!changed} loading={busy} onClick={() => void save()}>순서 저장하고 바로 반영</Button><Button variant="default" disabled={!changed || busy} onClick={() => setRows(start)}>되돌리기</Button></div>
    {said && <p role="alert" className={e.wrong}>{said}</p>}</>;
}
