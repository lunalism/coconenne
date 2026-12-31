'use client';

import { Button, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { addGoods, publishGoods, shareNext } from '@/app/[locale]/studio/goods-actions';
import g from '@/app/studio-goods.module.css';
import s from '@/app/site.module.css';

export type BoardLine = { kind: string; key: string; name: string; note: string; href: string; status: string; open: { id: string; revision: number } | null; missing: string; /** Drafts that must go public with it. */ needs: readonly string[]; indent?: boolean };
export type BoardGroup = { title: string; lines: BoardLine[] };

/** Everything registered here, with what is still to do, and drafts published together. */
export function GoodsBoard({ groups }: { groups: BoardGroup[] }) {
  const router = useRouter(), all = groups.flatMap((group) => group.lines), ready = all.filter((line) => line.open && !line.missing), of = (key: string) => all.find((line) => `${line.kind}/${line.key}` === key);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [asked, setAsked] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState('');
  const name = (line: BoardLine) => `${line.kind}/${line.key}`, going = new Set<string>();
  const include = (key: string) => { const line = of(key); if (!line?.open || going.has(key)) return; going.add(key); line.needs.forEach(include); };
  picked.forEach(include);
  const rows = [...going].map((key) => of(key)!), stuck = rows.filter((line) => line.missing);
  const send = async () => { setBusy(true); const done = await publishGoods(rows.map((line) => line.open!)).catch(() => null); setBusy(false); setSaid(done?.ok ? `${done.count}개를 공개했습니다. 홈페이지에 바로 반영됩니다.` : done?.message ?? '공개하지 못했습니다. 인터넷 연결을 확인해 주세요. 아무것도 공개되지 않았습니다.'); if (done?.ok) { setPicked(new Set()); setAsked(false); router.refresh(); } };
  return <div className={s.stack} data-goods-board>
    {ready.length > 0 && <div className={g.strip}><Button size="xs" variant="default" onClick={() => setPicked(new Set(ready.map(name)))}>공개할 수 있는 초안 {ready.length}개 모두 고르기</Button>{picked.size > 0 && <Button size="xs" variant="default" onClick={() => setPicked(new Set())}>고르기 취소</Button>}<Button size="xs" disabled={!rows.length} onClick={() => setAsked(true)}>고른 {rows.length}개 공개…</Button></div>}
    {asked && rows.length > 0 && <section className={s.note} data-goods-publish><p>방문자에게 공개합니다. 하나라도 문제가 있으면 아무것도 공개하지 않습니다.</p><ul>{rows.map((line) => <li key={name(line)}>{line.name}{line.missing ? ` — 남은 일: ${line.missing}` : ''}</li>)}</ul><div className={g.strip}><Button loading={busy} disabled={stuck.length > 0} onClick={() => void send()}>{rows.length}개 지금 공개</Button><Button variant="default" onClick={() => setAsked(false)}>취소</Button></div></section>}
    {said && <p role="status" className={s.note}>{said}</p>}
    {groups.map((group) => <section key={group.title} className={s.card}><h2>{group.title}</h2>{group.lines.length === 0 ? <p>아직 없습니다.</p> : <ul className={g.board}>{group.lines.map((line) => <li key={name(line)} data-goods={name(line)} style={line.indent ? { paddingLeft: 18 } : undefined}>
      <input type="checkbox" aria-label={`${line.name} 고르기`} disabled={!line.open || !!line.missing} checked={going.has(name(line))} onChange={(event) => { const next = new Set(picked); if (event.currentTarget.checked) next.add(name(line)); else next.delete(name(line)); setPicked(next); }} />
      <div><p><Link href={line.href} prefetch={false}>{line.name}</Link></p>{line.note && <p className={s.meta}>{line.note}</p>}{line.missing && <p className={s.meta}>남은 일: {line.missing}</p>}</div><span className={s.meta}>{line.status}</span></li>)}</ul>}</section>)}
  </div>;
}

/** Copies the pictures of what is public to the storage that sends them to visitors, and takes away the others. Goes on by itself. */
export function PictureShare({ waiting }: { waiting: number }) {
  const [said, setSaid] = useState(''), [busy, setBusy] = useState(false), running = useRef(false), router = useRouter();
  const run = async () => {
    if (running.current) return;
    running.current = true; setBusy(true); let left = waiting, moved = 0;
    while (left > 0) {
      setSaid(`공개 그림을 정리하고 있습니다. ${left}개 남았습니다.`);
      const answer = await shareNext().catch(() => null), now = answer?.ok ? answer.shared : null;
      if (!now || now.done === 0) { setSaid('공개 그림을 다 정리하지 못했습니다. 홈페이지에는 그림이 그대로 보입니다. 잠시 뒤 다시 눌러 주세요.'); break; }
      moved += now.done; left = now.left;
      if (left <= 0) setSaid(`공개 그림 ${moved}개를 정리했습니다.`);
    }
    running.current = false; setBusy(false); if (moved) router.refresh();
  };
  const start = useRef(run); start.current = run;
  useEffect(() => { if (waiting > 0) void start.current(); }, [waiting]);
  return waiting > 0 || said ? <div className={g.strip} data-picture-share={busy ? 'busy' : waiting > 0 ? 'waiting' : 'done'}><p role="status">{said}</p>{waiting > 0 && !busy && <Button size="xs" variant="default" onClick={() => void run()}>다시 정리하기</Button>}</div> : null;
}

type Choice = { value: string; label: string };
/** The start of a new category, series or single product: only what cannot be left for later. */
export function NewGoodsForms({ categories, series, languages }: { categories: Choice[]; series: Choice[]; languages: Choice[] }) {
  const router = useRouter(), [what, setWhat] = useState<'collection' | 'item' | 'category'>('collection'), [v, setV] = useState<Record<string, string>>({ category: 'conversation', shelf: 'books' }), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const field = (key: string) => ({ value: v[key] ?? '', onChange: (event: { currentTarget: { value: string } }) => { const { value } = event.currentTarget; setV((now) => ({ ...now, [key]: value })); } }), explaining = languages.slice(0, 3), none = { value: '', label: '고르지 않음' };
  const make = async () => {
    const key = (v.key ?? '').trim().toLowerCase(), ko = { title: (v.title ?? '').trim() }, some = (entries: Record<string, string | undefined>) => Object.fromEntries(Object.entries(entries).filter(([, value]) => value));
    if (!ko.title || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(key)) return setSaid('이름과 주소 이름(영문 소문자, 숫자, -)을 써 주세요.');
    setBusy(true);
    const shared = what === 'category' ? { shelf: v.shelf } : what === 'collection' ? some({ category: v.category, learning: v.learning, explanation: v.explanation }) : some({ category: v.category, learning: v.learning, explanation: v.explanation });
    const spoken = v.explanation && v.explanation !== 'ko' && v.titleOwn?.trim() ? { [v.explanation]: { title: v.titleOwn.trim() } } : {};
    const done = await addGoods([{ kind: what, key, content: { shared, ko, ...spoken } }]).catch(() => null);
    setBusy(false);
    if (done?.ok) router.push(`/studio/goods/${what}/${key}`); else setSaid(done?.message ?? '만들지 못했습니다. 인터넷 연결을 확인해 주세요.');
  };
  return <section className={s.card} data-goods-new><h2>새로 만들기</h2><div className={g.form}>
    <NativeSelect label="무엇을 만드나요" value={what} data={[{ value: 'collection', label: '새 시리즈' }, { value: 'item', label: '시리즈가 없는 상품 하나' }, { value: 'category', label: '새 상품 분류' }]} onChange={(event) => setWhat(event.currentTarget.value as typeof what)} />
    <TextInput label="한국어 이름" maxLength={80} {...field('title')} /><TextInput label="주소 이름 (영문 소문자, 숫자, -)" description="나중에 바꿀 수 없습니다." placeholder={what === 'collection' ? 'korean-conversation-en' : what === 'item' ? 'my-planner' : 'grammar'} maxLength={56} autoCapitalize="none" {...field('key')} />
    {what === 'category' ? <NativeSelect label="보이는 곳" data={[{ value: 'books', label: '교재 페이지' }, { value: 'diaries', label: '다이어리 페이지' }]} {...field('shelf')} /> : <>
      <NativeSelect label="상품 분류" data={categories} {...field('category')} /><NativeSelect label="배우는 언어" data={[none, ...languages]} {...field('learning')} /><NativeSelect label="설명 언어" description="이 언어의 홈페이지에만 진열됩니다." data={[{ value: '', label: '언어 교재가 아님 (세 언어 모두)' }, ...explaining]} {...field('explanation')} />
      {v.explanation && v.explanation !== 'ko' && <TextInput label={`${explaining.find((one) => one.value === v.explanation)?.label} 이름`} description="방문자가 보는 이름입니다." maxLength={80} {...field('titleOwn')} />}</>}
    <Button loading={busy} onClick={() => void make()}>초안 만들기</Button></div>{said && <p role="alert">{said}</p>}
    {series.length > 0 && <p className={s.meta}>등록된 시리즈: {series.map((one) => one.label).join(', ')}</p>}</section>;
}

/** Another language of the PDF for something that is already sold. */
export function NewEdition({ parent, languages, taken }: { parent: string; languages: Choice[]; taken: readonly string[] }) {
  const router = useRouter(), left = languages.filter((one) => !taken.includes(one.value)), [language, setLanguage] = useState(left[0]?.value ?? ''), [said, setSaid] = useState(''), [busy, setBusy] = useState(false);
  const make = async () => { setBusy(true); const key = `${parent}--${language}`, done = await addGoods([{ kind: 'pdf', key, content: { shared: { sale_state: 'preparing', currency: 'USD' }, ko: {} } }]).catch(() => null); setBusy(false); if (done?.ok) router.push(`/studio/goods/pdf/${key}`); else setSaid(done?.message ?? '만들지 못했습니다.'); };
  return <div className={g.strip} data-new-edition style={{ alignItems: 'end' }}><NativeSelect label="PDF 언어" value={language} data={left} onChange={(event) => setLanguage(event.currentTarget.value)} /><Button variant="default" loading={busy} disabled={!language} onClick={() => void make()}>PDF 판본 추가</Button>{said && <p role="alert">{said}</p>}</div>;
}
