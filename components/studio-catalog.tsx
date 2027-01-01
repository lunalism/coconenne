'use client';

import { Button, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { catalogSales, catalogSorts, catalogStates, catalogTypes, filterQuery, noFilter, pick, type CatalogFilter, type CatalogRow } from '@/lib/admin/catalog';
import { studioRegisterPath } from '@/lib/admin/paths';
import { savedFilters, storeFilters, type SavedFilter } from '@/components/studio-saved';
import r from '@/app/studio-register.module.css';

const named = (all: Record<string, string>, first: string) => [{ value: '', label: first }, ...Object.entries(all).map(([value, label]) => ({ value, label }))];
const tongue: Record<string, string> = { ko: '한국어', en: '영어', ja: '일본어' }, spot = 'cn-catalog-spot', step = 60;

/** Studio → 전체 상품: one list over the three places that keep products. Every line opens the editor of its own place; nothing is changed here. */
export function CatalogList({ rows, failed, first }: { rows: CatalogRow[]; failed: string[]; first: CatalogFilter }) {
  const [filter, setFilter] = useState(first), [most, setMost] = useState(step), [saved, setSaved] = useState<SavedFilter[]>([]), [name, setName] = useState(''), list = useRef<HTMLDivElement>(null);
  const found = pick(rows, filter), languages = [...new Set(rows.map((row) => row.language).filter(Boolean))].sort(), set = (more: Partial<CatalogFilter>) => { setFilter({ ...filter, ...more }); setMost(step); };
  useEffect(() => { setSaved(savedFilters()); }, []);
  // The address keeps the filters, so that coming back, reloading or sharing it shows the same list.
  useEffect(() => { const query = filterQuery(filter), to = `${location.pathname}${query ? `?${query}` : ''}`; if (to !== `${location.pathname}${location.search}`) history.replaceState(history.state, '', to); }, [filter]);
  useEffect(() => { try { const kept = JSON.parse(sessionStorage.getItem(spot) ?? 'null') as { query: string; id: string; most: number } | null; sessionStorage.removeItem(spot); if (!kept || kept.query !== location.search) return; setMost(Math.max(step, Number(kept.most) || step)); requestAnimationFrame(() => requestAnimationFrame(() => { const line = [...list.current?.querySelectorAll<HTMLElement>('[data-catalog-row]') ?? []].find((one) => one.dataset.catalogRow === kept.id); line?.scrollIntoView({ block: 'center' }); line?.focus({ preventScroll: true }); })); } catch { /* it starts at the top */ } }, []);
  const leave = (row: CatalogRow) => { try { sessionStorage.setItem(spot, JSON.stringify({ query: location.search, id: row.id, most })); } catch { /* it starts at the top */ } };
  const keep = (next: SavedFilter[]) => { setSaved(next); storeFilters(next); }, changed = filterQuery({ ...filter, view: 'list' }) !== '';
  return <div className={r.flow} data-catalog>
    <div className={r.title}><div><h1>전체 상품</h1><p>이전 상품, 기본 교재, 새로 등록한 상품을 한곳에서 찾습니다. 누르면 그 상품을 고치는 화면이 열립니다.</p></div><Button component={Link} href={studioRegisterPath} prefetch={false}>상품 등록</Button></div>
    {failed.length > 0 && <p className={r.note} role="alert">{failed.join(', ')}을(를) 읽지 못했습니다. 아래 목록과 개수는 전체가 아닙니다. 잠시 뒤 새로 고쳐 주세요.</p>}
    <section className={r.box} ref={list}><div className={r.boxHead}><h2><span data-catalog-count>{found.length}</span>개 <small>전체 {rows.length}개 중</small></h2><div className={r.tabs} role="group" aria-label="보기 방식">{([['list', '목록'], ['cards', '카드']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={filter.view === value} onClick={() => set({ view: value })}>{label}</button>)}</div></div>
      <div className={r.filters}><TextInput label="찾기" type="search" placeholder="세 언어 상품명, 주소 이름, 시리즈" value={filter.q} onChange={(event) => set({ q: event.currentTarget.value })} />
        <NativeSelect label="종류" value={filter.type} data={named(catalogTypes, '전체')} onChange={(event) => set({ type: event.currentTarget.value })} /><NativeSelect label="공개 상태" value={filter.state} data={[...named(catalogStates, '전체'), { value: 'waiting', label: '고치는 중' }]} onChange={(event) => set({ state: event.currentTarget.value })} />
        <NativeSelect label="판매" value={filter.sale} data={named(catalogSales, '전체')} onChange={(event) => set({ sale: event.currentTarget.value })} /><NativeSelect label="PDF 언어" value={filter.lang} data={[{ value: '', label: '전체' }, ...languages.map((value) => ({ value, label: tongue[value] ?? value }))]} onChange={(event) => set({ lang: event.currentTarget.value })} />
        <NativeSelect label="정렬" value={filter.sort} data={Object.entries(catalogSorts).map(([value, label]) => ({ value, label }))} onChange={(event) => set({ sort: event.currentTarget.value })} /></div>
      {(saved.length > 0 || changed) && <div className={r.edit} role="group" aria-label="저장한 필터">{saved.map((one) => <span key={one.name} className={r.row}><Button size="xs" variant="default" onClick={() => setFilter({ ...noFilter, ...one.filter })}>{one.name}</Button><button type="button" className={r.link} aria-label={`저장한 필터 ${one.name} 지우기`} onClick={() => keep(saved.filter((other) => other.name !== one.name))}>×</button></span>)}
        {changed && <><TextInput size="xs" aria-label="필터 이름" placeholder="이 필터의 이름" maxLength={24} value={name} onChange={(event) => setName(event.currentTarget.value)} /><Button size="xs" variant="default" disabled={!name.trim()} onClick={() => { const { view: _, ...rest } = filter; keep([...saved.filter((one) => one.name !== name.trim()), { name: name.trim(), filter: rest }].slice(-12)); setName(''); }}>필터 저장</Button><Button size="xs" variant="subtle" onClick={() => setFilter({ ...noFilter, view: filter.view })}>모두 지우기</Button></>}</div>}
      <div className={filter.view === 'cards' ? r.cards : undefined}>{found.slice(0, most).map((row) => <Link key={row.id} className={r.item} href={row.edit} prefetch={false} data-catalog-row={row.id} onClick={() => leave(row)}>{row.cover ? <img src={row.cover} alt="" loading="lazy" /> : <i />}<span><b>{row.name}</b><small>{[row.series !== row.name && row.series, row.key].filter(Boolean).join(' · ')}</small>{row.missing && <small>공개 전에 필요: {row.missing}</small>}</span>
        <span data-more>{catalogTypes[row.type]}<small>{tongue[row.language] ?? row.language}</small></span><span><span className={r.tag} data-tone={row.state}>{catalogStates[row.state]}</span>{row.draft && row.state === 'live' && <small>고치는 중</small>}</span><span data-more><span className={r.tag} data-tone={row.sale === 'on_sale' ? 'live' : row.sale}>{catalogSales[row.sale]}</span><small>{[row.store, row.price].filter(Boolean).join(' · ')}</small></span><span data-more><small>{row.updated ? row.updated.slice(0, 10) : '기본 제공'}</small></span></Link>)}</div>
      {!found.length && <p className={r.empty}>{rows.length ? '조건에 맞는 상품이 없습니다.' : '상품이 없습니다.'}</p>}
      {found.length > most && <div className={r.edit}><Button variant="default" onClick={() => setMost(most + step)}>{Math.min(step, found.length - most)}개 더 보기</Button></div>}</section>
    <p className={r.dim}>판매 표시는 한국어 홈페이지 기준입니다. 판매처 안의 상품 상태는 연결하지 않았으므로 판매처에서 직접 확인해 주세요.</p></div>;
}
