'use client';

import { Button, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import { PendingButton } from '@/components/pending-button';
import { useListState } from '@/components/studio-return';
import { catalogStates } from '@/lib/admin/catalog';
import { checkNames, editionNames, linkQuery, noLinkFilter, pickLinks, readLinkFilter, saleNames, saleOf, statesOf, viaNames, worstOf, type Check, type Fact, type Link as StoreLink, type LinkFilter, type LinkRow, type Sale } from '@/lib/admin/links';
import type { Links } from '@/lib/admin/links-server';
import { exactKst, shortKst } from '@/lib/admin/list';
import { platforms, type PlatformCode } from '@/lib/commerce/offers';
import r from '@/app/studio-register.module.css';

const step = 60, choices = (all: Record<string, string>) => [{ value: '', label: '전체' }, ...Object.entries(all).map(([value, label]) => ({ value, label }))];
const saleTone: Record<Sale, string> = { on_sale: 'live', check: 'check', stopped: 'stopped', ended: 'ended', none: 'none' }, checkTone: Record<Check, string> = { ok: 'live', unchecked: 'check', option: 'bad', price: 'bad', link: 'bad', recheck: 'check', none: 'none' };
const day = (at: string) => (at.length === 10 ? at : shortKst(at)), Day = ({ at }: { at: string }) => <time dateTime={at} title={at.length === 10 ? at : exactKst(at)}>{day(at)}</time>;
const unique = (all: readonly string[]) => [...new Set(all)], few = (all: readonly string[]) => (all.length > 2 ? `${all.slice(0, 2).join(' · ')} 외 ${all.length - 2}` : all.join(' · '));
const words = { address: { ok: '열림', bad: '열리지 않음', unknown: '확인 전', none: '해당 없음' }, option: { ok: '일치', bad: '옵션이 맞지 않음', unknown: '확인 전', none: '옵션 없음' }, price: { ok: '일치', bad: '판매처와 다름', unknown: '비교 전', none: '비교할 가격 없음' } };

/** Studio → 판매 링크 → every product with the store pages it is really sold on. Nothing is changed here; each line opens its links below it. */
export function LinksList({ data: { rows, totals, failed, comparedAt }, first, compare }: { data: Links; first: LinkFilter; compare: (form: FormData) => Promise<void> }) {
  const { filter, most, box, apply, more, leave } = useListState({ list: 'links', first, read: readLinkFilter, query: linkQuery, step }), found = pickLinks(rows, filter), links = rows.flatMap((row) => row.links);
  const set = (next: Partial<LinkFilter>) => apply({ ...filter, open: '', ...next }), editions = unique(links.map((link) => link.edition).filter(Boolean)).sort(), stores = unique(links.map((link) => link.store)) as PlatformCode[], asked = linkQuery({ ...filter, open: '' }) !== '';
  return <section className={r.box} ref={box} data-links aria-labelledby="links-list"><div className={r.boxHead}><div><h2 id="links-list">상품별 판매 상태</h2><p>고객 화면의 구매 버튼과 같은 규칙으로 계산합니다. 상품을 누르면 판본별 연결이 펼쳐집니다.</p></div>
      <form action={compare} className={r.row}><small>{comparedAt ? <>판매처와 마지막으로 비교: <Day at={comparedAt} /></> : '아직 판매처와 비교하지 않았습니다'}</small><PendingButton size="xs" variant="default" pendingLabel="판매처를 읽는 중…">판매처와 비교</PendingButton></form></div>
    <dl className={r.totals} data-links-totals>{([['products', '상품', totals.products, ''], ['editions', '판매 연결 (상품 × 판본)', totals.editions, ''], ['pages', '판매처 페이지', totals.pages, totals.other ? `상품 목록에 연결되지 않은 무료·샘플 등 페이지 ${totals.other}개는 따로` : ''], ['versions', '판매처 옵션', totals.versions, [totals.bundles && `그중 묶음 ${totals.bundles}개`, totals.loose && `개별 주소로만 연결된 옵션 ${totals.loose}개 포함`, totals.apart && `연결된 상품이 없는 옵션 ${totals.apart}개는 빠짐`].filter(Boolean).join(' · ')]] as const).map(([key, name, n, note]) => <div key={key}><dt>{name}</dt><dd><b data-total={key}>{n}</b>개{note && <small>{note}</small>}</dd></div>)}</dl>
    {failed.length > 0 && <p className={r.note} role="alert">{failed.join(', ')}을(를) 읽지 못했습니다. 아래 상태와 개수는 정확하지 않을 수 있습니다. 잠시 뒤 새로 고쳐 주세요.</p>}
    <div className={r.filters}><TextInput label="찾기" type="search" placeholder="상품명, 주소 이름, 옵션" value={filter.q} onChange={(event) => set({ q: event.currentTarget.value })} />
      <NativeSelect label="판본" value={filter.edition} data={choices(Object.fromEntries(editions.map((code) => [code, editionNames[code] ?? code])))} onChange={(event) => set({ edition: event.currentTarget.value })} /><NativeSelect label="판매처" value={filter.store} data={choices(Object.fromEntries(stores.map((code) => [code, platforms[code].name])))} onChange={(event) => set({ store: event.currentTarget.value })} />
      <NativeSelect label="판매 상태" value={filter.sale} data={choices(saleNames)} onChange={(event) => set({ sale: event.currentTarget.value })} /><NativeSelect label="연결 방식" value={filter.via} data={choices(viaNames)} onChange={(event) => set({ via: event.currentTarget.value })} /><NativeSelect label="검증 상태" value={filter.check} data={choices(checkNames)} onChange={(event) => set({ check: event.currentTarget.value })} /></div>
    <div className={r.edit}><span><b data-links-count>{found.length}</b>개 <small>전체 {rows.length}개 중</small></span>{asked && <Button size="xs" variant="subtle" onClick={() => apply(noLinkFilter)}>모두 지우기</Button>}</div>
    {found.slice(0, most).map((row) => { const open = filter.open === row.id, sale = saleOf(row), check = worstOf(row), dates = row.links.map((link) => link.checkedAt).filter((at): at is string => !!at).sort(); return <div key={row.id} data-links-item={row.id}>
      <button type="button" className={`${r.item} ${r.linkItem}`} data-links-row={row.id} aria-expanded={open} aria-controls={open ? 'links-panel' : undefined} onClick={() => apply({ ...filter, open: open ? '' : row.id }, true)}>{row.cover ? <img src={row.cover} alt="" loading="lazy" /> : <i />}
        <span><b>{row.name}</b><small>{row.key}{row.state !== 'live' && ` · ${catalogStates[row.state]}`}</small></span><span data-more>{few(unique(row.links.map((link) => editionNames[link.edition] ?? (link.edition || '판본 기록 없음')))) || '–'}<small>{unique(row.links.map((link) => platforms[link.store].name)).join(' · ')}</small></span>
        <span data-more>{unique(row.links.map((link) => viaNames[link.via])).join(' · ') || '연결 없음'}<small>{few(unique(row.links.map((link) => link.price)))}</small></span><span><span className={r.tag} data-tone={saleTone[sale]}>{saleNames[sale]}</span>{row.links.length ? <small data-phone>{checkNames[check]}</small> : <small>판매 링크 없음</small>}</span>
        <span data-more>{row.links.length > 0 && <span className={r.tag} data-tone={checkTone[check]}>{checkNames[check]}</span>}<small>{dates[0] && day(dates[0])}</small></span><span aria-hidden="true" className={r.turn}>{open ? '▴' : '▾'}</span></button>
      {open && <Panel row={row} go={(to) => leave(row.id, to)} />}</div>; })}
    {!found.length && <p className={r.empty}>{rows.length ? '조건에 맞는 상품이 없습니다.' : '상품이 없습니다.'}</p>}
    {found.length > most && <div className={r.edit}><Button variant="default" onClick={more}>{Math.min(step, found.length - most)}개 더 보기</Button></div>}
    <p className={`${r.dim} ${r.empty}`}>‘정상’은 주소가 열리고, 옵션 이름과 가격까지 판매처와 비교해 같았던 연결입니다. 주소만 열린 연결은 ‘미검증’으로 남기고, 확인한 뒤 옵션이나 가격이 바뀐 연결은 ‘재검증 필요’로 표시합니다. 판매를 끝낸 연결은 검증하지 않습니다. 판매처 옵션에는 묶음과 잠시 멈춘 옵션도 들어가고, 무료 상품은 들어가지 않습니다. 고객이 구매 버튼을 눌렀을 때 옵션이 자동으로 선택되는지는 여기서 시험하지 않습니다.</p></section>;
}

function Panel({ row, go }: { row: LinkRow; go: (to: string) => void }) {
  return <div className={r.linkPanel} id="links-panel" data-links-panel={row.id}>{row.links.map((link) => <article key={link.id} data-link={link.id} data-link-sale={link.sale} data-link-check={link.check}>
      <div className={r.between}><h3>{link.edition ? `${editionNames[link.edition] ?? link.edition}판` : '판본 기록 없음'} <small>{platforms[link.store].name} · {viaNames[link.via]}</small></h3><span className={r.row}><span className={r.tag} data-tone={saleTone[link.sale]}>{saleNames[link.sale]}</span><span className={r.tag} data-tone={checkTone[link.check]}>{checkNames[link.check]}</span></span></div>
      <dl><div><dt>연결된 곳</dt><dd>{link.page}</dd></div><div><dt>적용 옵션</dt><dd data-link-option>{link.option || '옵션 없음'}</dd></div><div><dt>적용 가격</dt><dd data-link-price>{link.price}</dd></div>
        <Known name="주소" fact={link.addressFact} say={words.address} /><Known name="옵션" fact={link.optionFact} say={words.option} /><Known name="가격" fact={link.priceFact} say={words.price} /></dl>
      <dl className={r.states} data-link-states>{statesOf(row, link).map((state) => <div key={state.name}><dt>{state.name}</dt><dd>{state.text}</dd></div>)}</dl>
      {link.why && <p className={r.dim}>{link.why}</p>}{link.basis && link.check !== 'none' && <p className={r.dim} data-link-basis>{link.basis}</p>}<Goto link={link} go={go} /></article>)}
    {!row.links.length && <p>이 상품에는 판매처 연결이 없습니다. 고객 화면에는 ‘판매 준비 중’으로 보입니다.</p>}
    <div className={r.row}><Button component={Link} href={row.edit} prefetch={false} size="xs" variant="default" onClick={() => go(row.edit)}>상품 편집</Button>{row.own ? <Button component={Link} href={row.own} prefetch={false} size="xs" variant="default" onClick={() => go(row.own)}>{row.links.some((link) => link.via === 'own') ? '개별 링크 관리' : '이 상품만 따로 연결'}</Button> : row.id.startsWith('book/') && <small>이 교재는 공통 판매 페이지로만 연결합니다.</small>}</div></div>;
}
const Known = ({ name, fact, say }: { name: string; fact: Fact; say: Record<Fact['is'], string> }) => <div data-fact={name} data-is={fact.is}><dt>{name} 검증</dt><dd>{say[fact.is]}{fact.at ? <small> <Day at={fact.at} /></small> : fact.was && <small> <Day at={fact.was} /> 확인 뒤 바뀜</small>}</dd></div>;
const Goto = ({ link, go }: { link: StoreLink; go: (to: string) => void }) => <div className={r.row}>{link.url && <Button component="a" href={link.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" size="xs" variant="default">판매처 페이지 열기 ↗</Button>}<Button component={Link} href={link.edit} prefetch={false} size="xs" variant="default" onClick={() => go(link.edit)}>{link.via === 'shared' ? '공통 설정 편집' : '편집'}</Button></div>;
