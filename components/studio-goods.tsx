'use client';

import { Button, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { addGoods, publishedGoods, publishGoods } from '@/app/[locale]/studio/goods-actions';
import { agreedOf, amountOf, goingPublic, justMade, lineName, unseenBy, type Agreed, type BoardGroup, type BoardLine } from '@/lib/goods/board';
import g from '@/app/studio-goods.module.css';
import s from '@/app/site.module.css';

const amount = (lines: readonly BoardLine[]) => amountOf(lines.map(lineName));

/**
 * Everything registered here, with what is still to do. What was registered last in this window is chosen by itself; every other draft only when
 * the operator chooses it. Before anything goes public the exact list is shown, and the server compares it with what it finds.
 */
export function GoodsBoard({ groups }: { groups: BoardGroup[] }) {
  const router = useRouter(), all = groups.flatMap((group) => group.lines), ready = (line: BoardLine) => !!line.open && !line.missing;
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set()), [asked, setAsked] = useState<Agreed[] | null>(null), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [lost, setLost] = useState<Agreed[] | null>(null), [fresh, setFresh] = useState({ chosen: 0, waiting: 0 }), sending = useRef(false);
  const going = goingPublic(all, picked), rows = [...going.picked, ...going.along], names = new Set(rows.map(lineName)), chosen = new Set(going.picked.map(lineName)), stuck = rows.filter((line) => line.missing), unseen = useMemo(() => unseenBy(groups.flatMap((group) => group.lines)), [groups]);
  /** Public, and still in no visitor's sight. */
  const dark = (list: ReadonlySet<string>) => all.filter((line) => list.has(lineName(line))).map((line) => ({ line, why: unseen(line, list) })).filter(({ why }) => why);
  const [count, setCount] = useState(0);
  useEffect(() => {
    let made: string[] = [];
    try { const kept: unknown = JSON.parse(sessionStorage.getItem(justMade) ?? '[]'); if (Array.isArray(kept)) made = kept.filter((name): name is string => typeof name === 'string'); } catch { /* nothing is chosen then */ }
    const drafts = all.filter((line) => made.includes(lineName(line)) && line.open);
    if (drafts.length) { setPicked(new Set(drafts.filter(ready).map(lineName))); setFresh({ chosen: drafts.filter(ready).length, waiting: drafts.filter((line) => !ready(line)).length }); }
  }, []); // once, when the list opens
  const forget = () => { try { sessionStorage.removeItem(justMade); } catch { /* it ends with the window */ } setFresh({ chosen: 0, waiting: 0 }); };
  const pick = (next: Set<string>) => { setPicked(next); setAsked(null); };
  const now = JSON.stringify(agreedOf(going)), moved = asked !== null && JSON.stringify(asked) !== now;
  const finish = (list: readonly Agreed[]) => { const hidden = dark(new Set(list.map((one) => one.name))); setCount(list.length); setSaid(`${amountOf(list.map((one) => one.name))}를 공개했습니다. ${hidden.length ? `다만 ${hidden.length}개는 아직 방문자에게 보이지 않습니다. 목록에서 까닭을 확인해 주세요.` : '홈페이지에 바로 반영됩니다.'}`); setPicked(new Set()); setAsked(null); setLost(null); forget(); router.refresh(); };
  const look = async (list: Agreed[]) => {
    const found = await publishedGoods(list).catch(() => null);
    if (!found?.ok) { setLost(list); setSaid('서버의 답을 받지 못했고, 공개되었는지도 확인하지 못했습니다. 인터넷 연결을 확인한 뒤 ‘결과 확인하기’를 눌러 주세요.'); } else if (found.done) finish(list); else { setLost(null); setAsked(null); setSaid('서버에서 확인했습니다. 아무것도 공개되지 않았습니다. 목록을 확인한 뒤 다시 공개해 주세요.'); router.refresh(); }
  };
  const send = async () => {
    if (sending.current || !asked) return; // a second press in the same moment
    sending.current = true; setBusy(true); setSaid(''); setCount(0);
    const done = await publishGoods(asked).catch(() => null);
    if (done?.ok) finish(asked); else if (done && done.code !== 'CN_UNCERTAIN') { setSaid(done.message); setAsked(null); router.refresh(); } else await look(asked);
    sending.current = false; setBusy(false);
  };
  const row = (line: BoardLine) => <tr key={lineName(line)} data-publish-row={lineName(line)}><td>{line.name}{line.missing ? <em> 남은 일: {line.missing}</em> : ''}</td><td>{line.volume ? `${line.volume}권` : '–'}</td><td>{line.edition || (line.kind === 'item' ? '상품 정보' : line.kind === 'collection' ? '시리즈 정보' : '상품 분류')}</td><td>{line.price || '–'}</td></tr>;
  const table = (title: string, lines: readonly BoardLine[]) => lines.length > 0 && <div className={g.table}><table><caption>{title} · {amount(lines)}</caption><thead><tr><th scope="col">이름</th><th scope="col">권 번호</th><th scope="col">판본</th><th scope="col">가격</th></tr></thead><tbody>{lines.map(row)}</tbody></table></div>;
  return <div className={`${s.stack} ${g.fit}`} data-goods-board>
    {fresh.chosen + fresh.waiting > 0 && <p className={s.note} data-just-made>{fresh.chosen > 0 ? `방금 저장한 초안 ${fresh.chosen}개만 골라 두었습니다. 전부터 있던 다른 초안은 고르지 않았습니다.` : ''}{fresh.waiting > 0 ? ` 방금 저장한 초안 가운데 ${fresh.waiting}개는 남은 일이 있어 고르지 않았습니다.` : ''}</p>}
    {all.some(ready) && <div className={g.strip}>{picked.size > 0 && <Button size="xs" variant="default" disabled={busy} onClick={() => { pick(new Set()); forget(); }}>고르기 취소</Button>}<Button size="xs" data-publish-ask={rows.length} disabled={!rows.length || rows.length > 200 || busy} onClick={() => { setSaid(''); setCount(0); setAsked(agreedOf(going)); }}>{rows.length ? `${amount(rows)} 공개…` : '공개할 초안을 골라 주세요'}</Button>{rows.length > 200 && <p className={s.meta}>한 번에 200개까지 공개할 수 있습니다.</p>}</div>}
    {asked && <section className={s.note} data-goods-publish aria-label="공개 확인"><p><b>모두 {rows.length}개를 공개합니다: {amount(rows)}.</b> 아래에 없는 초안은 공개하지 않습니다. 하나라도 문제가 있거나 그 사이 내용이 바뀌었으면 아무것도 공개하지 않습니다.</p>
      {table('고른 것', going.picked)}{table('함께 공개되는 것 (처음 공개하는 상품·시리즈 정보)', going.along)}
      {dark(names).length > 0 && <div data-unseen><p><b>공개해도 방문자에게는 아직 보이지 않는 것</b></p><ul>{dark(names).map(({ line, why }) => <li key={lineName(line)}>{line.name}: {why}</li>)}</ul></div>}
      {moved && <p role="alert">확인하는 동안 목록이 바뀌었습니다. ‘{amount(rows)} 공개…’를 다시 눌러 확인해 주세요.</p>}
      <div className={g.strip}><Button loading={busy} disabled={stuck.length > 0 || moved} data-publish-go={rows.length} onClick={() => void send()}>{amount(rows)} 지금 공개</Button><Button variant="default" disabled={busy} onClick={() => setAsked(null)}>취소</Button></div></section>}
    {said && <p role="status" className={s.note} data-published={count || undefined}>{said}{lost && <> <Button size="xs" variant="default" loading={busy} onClick={async () => { setBusy(true); await look(lost); setBusy(false); }}>결과 확인하기</Button></>}</p>}
    {groups.map((group) => { const can = group.lines.filter(ready); return <section key={group.title} className={s.card}><div className={g.head}><h2>{group.title}</h2>{can.length > 1 && <Button size="xs" variant="default" disabled={busy} aria-label={`${group.title}: 준비된 초안 ${can.length}개 고르기`} onClick={() => pick(new Set([...chosen, ...can.map(lineName)]))}>준비된 초안 {can.length}개 고르기</Button>}</div>
      <ul className={g.board}>{group.lines.map((line) => { const name = lineName(line), along = names.has(name) && !chosen.has(name); return <li key={name} data-goods={name} style={line.indent ? { paddingLeft: 18 } : undefined}>
        <input type="checkbox" aria-label={`${line.name} 고르기`} disabled={!ready(line) || along || busy} checked={names.has(name)} onChange={(event) => { const next = new Set(chosen); if (event.currentTarget.checked) next.add(name); else next.delete(name); pick(next); }} />
        <div><p><Link href={line.href} prefetch={false}>{line.name}</Link></p>{line.note && <p className={s.meta}>{line.note}</p>}{line.missing && <p className={s.meta}>남은 일: {line.missing}</p>}{along && <p className={s.meta}>고른 상품과 함께 공개됩니다.</p>}{unseen(line) && <p className={s.meta} data-unseen-line>{unseen(line)}</p>}</div><span className={s.meta}>{line.status}</span></li>; })}</ul></section>; })}
  </div>;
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
