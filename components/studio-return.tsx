'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { studioCatalogPath, studioPath } from '@/lib/admin/paths';

// The way from a list (전체 상품, 판매 링크, 미디어) to an editor and back. The address keeps the filters; the entry of the browser's history keeps the
// place, so that the back button finds it and a new visit through the menu does not. The buttons of Studio make a new entry: they say that they lead back.
export type ListName = 'catalog' | 'links' | 'media';
const pathOf = { catalog: studioCatalogPath, links: studioPath('links'), media: studioPath('media') } as const;
type Spot = { /** The line that was opened; empty when the list was only scrolled. */ id: string; most: number; top: number };
type Last = { query: string; spot: Spot };
const key = (list: ListName, what: 'last' | 'back' | 'from') => `cn-${list}-${what}`;
const spotOf = (value: unknown): Spot | null => { const one = value as Partial<Spot> | null | undefined; return one && typeof one.id === 'string' && Number.isFinite(one.most) && Number.isFinite(one.top) ? { id: one.id, most: Number(one.most), top: Number(one.top) } : null; };
const read = (name: string) => { try { return sessionStorage.getItem(name); } catch { return null; } };
const store = (name: string, value: string | null) => { try { if (value === null) sessionStorage.removeItem(name); else sessionStorage.setItem(name, value); } catch { /* then the list starts at its top */ } };
const lastList = (list: ListName): Last | null => { try { const kept = JSON.parse(read(key(list, 'last')) ?? 'null') as Partial<Last> | null, spot = spotOf(kept?.spot); return kept && spot && typeof kept.query === 'string' ? { query: new URLSearchParams(kept.query.slice(0, 600)).toString(), spot } : null; } catch { return null; } };
const hrefOf = (list: ListName, query: string) => `${pathOf[list]}${query ? `?${query}` : ''}`;

/** Where the list stands now. `history.state` goes along, so the router takes no notice of it. */
function keepSpot(list: ListName, query: string, spot: Spot) { store(key(list, 'last'), JSON.stringify({ query, spot })); try { history.replaceState({ ...history.state, cnSpot: spot }, ''); } catch { /* too many at once in Safari: the next one counts */ } }
/** Once, when the list appears: its place, if this is a return. */
function takeSpot(list: ListName): Spot | null { const returned = read(key(list, 'back')) === '1', kept = spotOf((history.state as { cnSpot?: unknown } | null)?.cnSpot); store(key(list, 'back'), null); store(key(list, 'from'), null); return kept ?? (returned ? lastList(list)?.spot ?? null : null); }
/** The address of 전체 상품 when this editor was opened from there, and the list will take up its place; null when it was opened elsewhere. */
export function backToList(): string | null { if (read(key('catalog', 'from')) !== location.pathname) return null; store(key('catalog', 'back'), '1'); return hrefOf('catalog', lastList('catalog')?.query ?? ''); }

/** A link to the list as it was left. `only`: shown only in an editor that was opened from there. */
export function CatalogReturn({ children, className, only = false, list = 'catalog' }: { children: string; className?: string; only?: boolean; list?: ListName }) {
  const [query, setQuery] = useState<string | null>(only ? null : '');
  useEffect(() => { if (!only || read(key(list, 'from')) === location.pathname) setQuery(lastList(list)?.query ?? ''); }, [only, list]);
  return query === null ? null : <><Link href={hrefOf(list, query)} className={className} prefetch={false} scroll={false} onNavigate={() => store(key(list, 'back'), '1')}>{children}</Link>{only && ' · '}</>;
}

/** The state of a list: its filters in the address, how much of it is loaded, and the place to come back to. `read` and `query` do not change. */
export function useListState<F>({ list, first, read: readFilter, query: queryOf, step }: { list: ListName; first: F; read: (from: URLSearchParams) => F; query: (filter: F) => string; step: number }) {
  const [filter, setFilter] = useState(first), [most, setMost] = useState(step), box = useRef<HTMLElement>(null), row = `data-${list}-row`;
  // The address keeps the filters. It is changed at once, and the router is told when the typing rests: it writes the address it knows at the
  // next occasion, and a page it does not know of would come back without its filters.
  const params = useSearchParams(), told = useRef(''), timer = useRef<ReturnType<typeof setTimeout>>(undefined), now = useRef({ filter, most }); now.current = { filter, most };
  const tell = () => { clearTimeout(timer.current); timer.current = undefined; const query = queryOf(now.current.filter); if (query === told.current) return; told.current = query; try { history.replaceState(null, '', query ? `?${query}` : location.pathname); } catch { /* the address stays behind */ } };
  /** `stay`: nothing is looked for anew, so the list keeps its length. */
  const apply = (next: F, stay = false) => { const length = stay ? now.current.most : step; now.current = { filter: next, most: length }; setFilter(next); setMost(length); const query = queryOf(next); try { history.replaceState({ ...history.state, cnSpot: undefined }, '', query ? `?${query}` : location.pathname); } catch { /* the address stays behind */ } clearTimeout(timer.current); timer.current = setTimeout(tell, 300); };
  // The line that was opened last counts for as long as any of it is in sight.
  const opened = useRef(''), lineOf = (id: string) => (id ? [...box.current?.querySelectorAll<HTMLElement>(`[${row}]`) ?? []].find((one) => one.getAttribute(row) === id) : undefined), inSight = (line: HTMLElement) => { const at = line.getBoundingClientRect(); return at.bottom > 0 && at.top < innerHeight; };
  const keep = () => { const line = lineOf(opened.current); keepSpot(list, queryOf(now.current.filter), { id: line && inSight(line) ? opened.current : '', most: now.current.most, top: Math.round(scrollY) }); };
  // What the server was asked for may be older than the address one comes back to: the address counts.
  useLayoutEffect(() => {
    const filter = readFilter(new URLSearchParams(location.search)), spot = takeSpot(list), most = Math.max(step, spot?.most ?? step); told.current = queryOf(filter); now.current = { filter, most }; setFilter(filter); setMost(most);
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => {
      if (spot) { scrollTo({ top: spot.top, behavior: 'instant' }); opened.current = spot.id; const line = lineOf(spot.id); if (line) { if (!inSight(line)) line.scrollIntoView({ block: 'center', behavior: 'instant' }); line.focus({ preventScroll: true }); } }
      keep(); }); });
    let rest: ReturnType<typeof setTimeout>; const moved = () => { clearTimeout(rest); rest = setTimeout(keep, 200); }; addEventListener('scroll', moved, { passive: true });
    return () => { cancelAnimationFrame(frame); clearTimeout(rest); clearTimeout(timer.current); removeEventListener('scroll', moved); };
  }, []);
  // A form of the page asks the server for something. Telling the router while it waits would throw the answer away: it is told before. Not at
  // every click: Safari allows only so many changes of the address in ten seconds.
  useEffect(() => { const before = () => { if (timer.current) tell(); }; addEventListener('submit', before, true); return () => removeEventListener('submit', before, true); }, []);
  // The address was changed by somebody else, as by the menu: the list follows. Not while one is typing.
  useEffect(() => { const filter = readFilter(new URLSearchParams(params.toString())), query = queryOf(filter); if (timer.current || query === told.current) return; told.current = query; now.current = { filter, most: step }; setFilter(filter); setMost(step); }, [params]);
  return { filter, most, box, apply, more: () => { now.current.most = most + step; setMost(most + step); keep(); },
    /** An editor is opened from this line. */
    leave: (id: string, edit: string) => { tell(); opened.current = id; keep(); store(key(list, 'from'), edit.split('?')[0]); } };
}
