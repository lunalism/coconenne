'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { findProducts } from '@/app/[locale]/studio/find-actions';
import { menuPlace, type MenuEntry } from '@/lib/admin/studio-menu';
import f from '@/app/studio-frame.module.css';

const paths: Record<string, string> = { home: 'M3 10 12 3l9 7v11h-7v-7h-4v7H3Z', box: 'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M8 4.5l9 5', store: 'M4 11v10h16V11M4 3h16l2 6q-2 5-5 1-2 4-5 0-3 4-5 0-3 4-5-1ZM9 21v-6h6v6', money: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M15 8h-4a2 2 0 0 0 0 4h2a2 2 0 1 1 0 4H9M12 6v12', page: 'M4 3h16v18H4ZM4 9h16M10 9v12', image: 'M3 3h18v18H3ZM3 17l6-6 4 4 3-3 5 5M17 7a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
  globe: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18', chart: 'M4 20V10M12 20V4M20 20v-7', search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6', doc: 'M5 3h9l5 5v13H5ZM14 3v5h5M9 12h6M9 16h5', case: 'M3 7h18v14H3ZM8 7V3h8v4M3 12h18M11 12v2h2v-2', time: 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2', settings: 'M3 7h6m4 0h8M3 17h10m4 0h4M13 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0', menu: 'M3 4h18v16H3ZM9 4v16', plus: 'M12 4v16M4 12h16', next: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6' };
export const StudioIcon = ({ name }: { name: string }) => <svg className={f.icon} viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
type Found = { name: string; also: string; note: string; href: string };
const plain = (text: string) => text.normalize('NFKC').toLowerCase();

/** The frame of the new Studio: the grouped menu, where the reader is, the search, and which site this is. It authorizes nothing. */
export function StudioFrame({ menu, path, title, place, end, children }: { menu: MenuEntry[]; path: string; title: string; place: { word: string; tone: 'live' | 'test' | 'local' }; end: ReactNode; children: ReactNode }) {
  const here = menuPlace(menu, path), [fold, setFold] = useState<Record<string, boolean>>({}), [hidden, setHidden] = useState(false), [shown, setShown] = useState(false), dialog = useRef<HTMLDialogElement>(null), nav = useRef<HTMLElement>(null), router = useRouter();
  const [words, setWords] = useState(''), [found, setFound] = useState<Found[] | null>(null), [trouble, setTrouble] = useState(''), asked = useRef(false);
  useEffect(() => { try { setHidden(localStorage.getItem('cn-studio-menu') === 'closed'); } catch { /* it stays open */ } }, []);
  useEffect(() => { setShown(false); }, [path]);
  const open = () => {
    setShown(false); dialog.current?.showModal();
    if (asked.current) return;
    asked.current = true;
    findProducts().then((answer) => { if (answer.ok) { setFound(answer.rows); setTrouble(answer.failed.length ? `${answer.failed.join(', ')}을(를) 읽지 못해 결과가 일부일 수 있습니다.` : ''); } else throw new Error('closed'); }).catch(() => { asked.current = false; setTrouble('상품을 읽지 못했습니다. 메뉴만 찾습니다.'); });
  }, opener = useRef(open); opener.current = open;
  useEffect(() => { const press = (event: KeyboardEvent) => { if (event.isComposing) return; if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); if (dialog.current?.open) dialog.current.close(); else opener.current(); } else if (event.key === 'Escape') setShown(false); }; addEventListener('keydown', press); return () => removeEventListener('keydown', press); }, []);
  const toggle = () => { if (matchMedia('(max-width: 900px)').matches) { setShown(!shown); return; } setHidden(!hidden); try { localStorage.setItem('cn-studio-menu', hidden ? 'open' : 'closed'); } catch { /* for this page only */ } };
  const terms = plain(words).split(/\s+/).filter(Boolean), fits = (text: string) => terms.every((term) => plain(text).includes(term));
  const pages = menu.flatMap((entry) => entry.pages.map((page) => ({ name: page.name, note: entry.name, href: page.href }))).filter((page) => fits(`${page.name} ${page.note}`)), goods = terms.length ? (found ?? []).filter((row) => fits(`${row.name} ${row.also}`)).slice(0, 20) : [], go = (href: string) => { dialog.current?.close(); router.push(href); };
  let group = '';
  return <div className={f.frame} data-studio-frame data-menu={hidden ? 'closed' : undefined} data-shown={shown || undefined}>
    <button type="button" className={f.scrim} aria-label="메뉴 닫기" tabIndex={-1} onClick={() => setShown(false)} />
    <aside className={f.side}><Link className={f.brand} href="/studio" prefetch={false}>coconenne<em>.</em><small>STUDIO</small></Link>
      <nav ref={nav} aria-label="운영 메뉴">{menu.map((entry) => {
        const head = entry.group !== group ? (group = entry.group) : '', single = entry.pages.length === 1, on = here?.entry.name === entry.name, wide = !single && (fold[entry.name] ?? (on || entry.name === '상품 관리'));
        return <div key={entry.name}>{head && <h2>{head}</h2>}{single
          ? <Link className={f.entry} href={entry.pages[0].href} prefetch={false} aria-current={on ? 'page' : undefined}><StudioIcon name={entry.icon} />{entry.pages[0].name}</Link>
          : <><button type="button" className={f.entry} data-on={on || undefined} aria-expanded={wide} onClick={() => setFold({ ...fold, [entry.name]: !wide })}><StudioIcon name={entry.icon} />{entry.name}<span className={f.end}><StudioIcon name={wide ? 'down' : 'next'} /></span></button>
            <ul hidden={!wide}>{entry.pages.map((page) => <li key={page.href}><Link href={page.href} prefetch={false} aria-current={here?.page.href === page.href ? 'page' : undefined}>{page.name}</Link></li>)}</ul></>}</div>; })}</nav>
      <div className={f.who}><Link href="/" prefetch={false}>홈페이지 보기 ↗</Link>{end}</div></aside>
    <div className={f.body}><div className={f.top}><button type="button" aria-label="메뉴 열기 또는 닫기" aria-expanded={shown || !hidden} onClick={toggle}><StudioIcon name="menu" /></button>
      <span className={f.crumb}>{here?.entry.group && <span>{here.entry.name} / </span>}<b>{here?.page.name ?? title}</b></span><span className={f.place} data-place={place.tone}>{place.word}</span>
      <button type="button" className={f.find} aria-label="메뉴와 상품 검색" onClick={open}><StudioIcon name="search" /><span>메뉴·상품 검색</span><kbd>⌘K</kbd></button></div>
      <div className={f.page}>{children}</div></div>
    <dialog ref={dialog} className={f.dialog} aria-label="메뉴와 상품 검색" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <form onSubmit={(event) => { event.preventDefault(); const first = pages.length && !goods.length ? pages[0] : goods[0] ?? pages[0]; if (terms.length && first) go(first.href); }}><input type="search" aria-label="찾을 말" placeholder="상품명, 주소 이름, 메뉴" value={words} onChange={(event) => setWords(event.currentTarget.value)} /><button type="button" onClick={() => dialog.current?.close()}>닫기</button></form>
      {trouble && <p role="alert">{trouble}</p>}
      <div className={f.results}>{terms.length > 0 && <><h2>상품 {found ? goods.length : ''}</h2>{!found && !trouble && <p>상품을 읽는 중입니다</p>}{found && !goods.length && <p>맞는 상품이 없습니다.</p>}<ul>{goods.map((row) => <li key={row.href}><button type="button" onClick={() => go(row.href)}><b>{row.name}</b><small>{row.note}</small></button></li>)}</ul></>}
        <h2>메뉴</h2><ul>{pages.map((page) => <li key={page.href}><button type="button" onClick={() => go(page.href)}><b>{page.name}</b><small>{page.note}</small></button></li>)}</ul></div></dialog>
  </div>;
}
