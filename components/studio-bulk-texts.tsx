'use client';

import { Button, Checkbox, NativeSelect, TextInput } from '@mantine/core';
import { useMemo, useState } from 'react';
import { bulkContent, refreshAll } from '@/app/[locale]/studio/content-actions';
import { ContentCheck } from '@/components/content-check';
import { FieldInput, shownValue } from '@/components/studio-content-editor';
import type { Content, Value } from '@/lib/content/content';
import { fieldsOf } from '@/lib/content/fields';
import e from '@/app/content-editor.module.css';
import s from '@/app/site.module.css';

export type BulkTarget = { key: string; name: string; months: number; kind: string; colour: string; version: number; open: boolean; content: Content | null };
const choices = ['subtitle', 'summary', 'detail', 'features', 'audience', 'usage', 'contents', 'spec', 'pages'];

/** One text for many diaries: choose them, write it, see every one that changes, then publish all of them or none. */
export function BulkTexts({ targets }: { targets: BulkTarget[] }) {
  const [filter, setFilter] = useState({ months: '', kind: '', colour: '' }), [off, setOff] = useState<ReadonlySet<string>>(new Set()), [key, setKey] = useState('subtitle'), [part, setPart] = useState<'ko' | 'en' | 'ja'>('ko');
  const [value, setValue] = useState<Value>(''), [step, setStep] = useState<'write' | 'look'>('write'), [sure, setSure] = useState(false), [note, setNote] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [mark, setMark] = useState<string | null>(null);
  const field = fieldsOf('product').find((item) => item.key === key)!, where = field.shared ? 'shared' : part;
  const found = useMemo(() => targets.filter((item) => (!filter.months || String(item.months) === filter.months) && (!filter.kind || item.kind === filter.kind) && (!filter.colour || item.colour === filter.colour)), [targets, filter]);
  const chosen = found.filter((item) => !off.has(item.key)), blocked = chosen.filter((item) => item.open), options = (name: 'months' | 'kind' | 'colour', label: string) => [{ value: '', label }, ...[...new Set(targets.map((item) => String(item[name])))].filter(Boolean).map((item) => ({ value: item, label: name === 'months' ? `${item}개월` : item }))];
  const edit = <T,>(set: (value: T) => void) => (next: T) => { set(next); setStep('write'); setSure(false); setSaid(''); setMark(null); };
  const send = async () => {
    setBusy(true);
    const done = await bulkContent('product', chosen.map((item) => ({ key: item.key, base: item.version })), where, { [key]: value }, note);
    setBusy(false);
    if (done.ok) { setStep('write'); setSure(false); setSaid(`${chosen.length}개를 공개했습니다.`); setMark(done.mark); } else setSaid(done.message);
  };
  return <section className={s.card} data-bulk-texts><h2>다이어리 여러 개 한꺼번에 고치기</h2>
    <div className={e.toolbar}>{(['months', 'kind', 'colour'] as const).map((name) => <NativeSelect key={name} label={{ months: '기간', kind: '형식', colour: '색상' }[name]} data={options(name, '전체')} value={filter[name]} onChange={(event) => edit(setFilter)({ ...filter, [name]: event.currentTarget.value })} />)}</div>
    <details><summary>대상 {chosen.length}개 / {targets.length}개 (눌러서 빼거나 넣기)</summary><ul className={e.items}>{found.map((item) => <li key={item.key}><Checkbox label={`${item.name} · ${item.colour}${item.open ? ' (초안 있음)' : ''}`} checked={!off.has(item.key)} onChange={(event) => { const next = new Set(off); if (event.currentTarget.checked) next.delete(item.key); else next.add(item.key); edit(setOff)(next); }} /></li>)}</ul></details>
    <div className={e.toolbar}><NativeSelect label="고칠 항목" value={key} data={choices.map((name) => ({ value: name, label: fieldsOf('product').find((item) => item.key === name)!.label }))} onChange={(event) => { edit(setKey)(event.currentTarget.value); setValue(''); }} />
      {!field.shared && <NativeSelect label="언어" value={part} data={[{ value: 'ko', label: '한국어' }, { value: 'en', label: '영어' }, { value: 'ja', label: '일본어' }]} onChange={(event) => edit(setPart)(event.currentTarget.value as 'ko' | 'en' | 'ja')} />}</div>
    <FieldInput field={field} part={where} value={value} files={[]} onFiles={() => {}} onChange={edit(setValue)} />
    {blocked.length > 0 && <p className={s.note} role="alert">작성 중인 초안이 있는 상품 {blocked.length}개가 들어 있습니다. 그 초안을 먼저 공개하거나 버려야 합니다: {blocked.map((item) => item.name + ' ' + item.colour).join(', ')}</p>}
    {step === 'write' ? <Button disabled={!chosen.length || blocked.length > 0} onClick={() => setStep('look')}>바뀔 내용 미리 보기</Button> : <div className={s.note} data-bulk-look>
      <p><b>{chosen.length}개</b> 상품의 ‘{field.label}’이(가) 바뀝니다. 하나라도 문제가 있으면 전부 바뀌지 않습니다.</p>
      <ul className={e.changes}>{chosen.map((item) => <li key={item.key}><b>{item.name} · {item.colour}</b><del>{shownValue(field, item.content?.[where]?.[key])}</del><ins>{shownValue(field, value)}</ins></li>)}</ul>
      <TextInput label="바꾼 까닭 (기록용)" value={note} maxLength={300} onChange={(event) => setNote(event.currentTarget.value)} />
      <Checkbox my="sm" label={`${chosen.length}개를 지금 공개합니다.`} checked={sure} onChange={(event) => setSure(event.currentTarget.checked)} />
      <div className={e.buttons}><Button disabled={!sure} loading={busy} onClick={() => void send()}>한꺼번에 공개</Button><Button variant="default" onClick={() => setStep('write')}>취소</Button></div></div>}
    {said && <p role="status">{said}</p>}{mark && <ContentCheck mark={mark} path="/diaries" refresh={() => refreshAll('product')} />}
  </section>;
}
