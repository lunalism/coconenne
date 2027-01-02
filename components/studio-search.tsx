'use client';

import { useActionState, useState } from 'react';
import type { OfferSaveState } from '@/app/[locale]/studio/offer-actions';
import { PendingButton } from '@/components/pending-button';
import { exactKst, shortKst } from '@/lib/admin/list';
import { closedSettings, engineNames, engines, engineStates, searchChanges, searchSettingsFrom, searchSwitches, searchSwitchNames, switchState, verificationCode, verificationNames, verifications, type EngineRow, type SearchRow, type SearchSettings, type SearchSwitch } from '@/lib/seo/settings';
import { SearchCheck } from '@/components/studio-search-check';
import type { SearchReason } from '@/lib/admin/search-reasons';
import s from '@/app/site.module.css';

export type SearchFacts = { /** Why this deployment stays closed whatever is saved. */ lock: 'not_the_real_site' | 'variable' | null; on: boolean; simulated: boolean; robots: string | null;
  pages: Record<'ko' | 'en' | 'ja', number> | null; left: { colours: number; workbooks: readonly string[] } | null;
  /** The candidates themselves, and why each product is one or not. */ paths: readonly string[] | null; origin: string; reasons: readonly SearchReason[] | null; unread: readonly string[] };
export type SearchActions = { save: (revision: number, previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; restore: (id: number, revision: number, form: FormData) => Promise<void>; engine: (engine: string, revision: number, form: FormData) => Promise<void> };
type Props = { stored: { settings: readonly SearchRow[]; engines: readonly EngineRow[] } | null; now: SearchSettings | null; missing: 'migration' | 'failed' | null; facts: SearchFacts; saved?: string; actions?: SearchActions };

const hints: Record<SearchSwitch, string> = {
  indexing: '끄면 모든 페이지가 검색에서 빼 달라고 답하고 사이트맵이 닫힙니다. 켠 뒤 검색 결과에 나오기까지는 며칠에서 몇 주가 걸릴 수 있습니다.',
  ai_search: 'ChatGPT, Claude, Perplexity 등이 답변에 출처로 보여 줄 페이지를 읽는 수집입니다.',
  ai_training: 'AI 모델을 학습시키려는 수집입니다. 지키지 않는 수집기까지 막지는 못합니다.',
  google_extended: '차단하면 Gemini 학습과 함께 Gemini 앱 답변의 근거에서도 빠집니다. Google 검색과 AI 개요에는 영향이 없습니다.',
  faq: '/faq 페이지를 세 언어로 열고 사이트 아래쪽 메뉴에 더합니다.',
};
const languages = { ko: '한국어', en: '영어', ja: '일본어' } as const;

/** Studio → 설정 → 검색·AI 노출. */
export function SearchView({ stored, now, missing, facts, saved, actions }: Props) {
  const rows = stored?.settings ?? [], newest = rows[0], can = stored ? actions : undefined;
  const reason = facts.lock === 'not_the_real_site' ? '이곳은 운영 사이트가 아니어서 무엇을 저장해도 검색에 열리지 않습니다.' : facts.lock === 'variable' ? '서버 설정(COCONENNE_SEARCH_INDEXING=off)이 검색을 막고 있어 여기서 켜도 열리지 않습니다.' : null;
  return <div className={s.studioBody} data-search-settings={newest?.id ?? 0}>
    {saved && <p className={s.note} role="status">{saved === 'engine' ? '기록했습니다.' : '저장했습니다. 다시 배포하지 않아도 바로 적용됩니다.'}</p>}
    {missing === 'migration' && <p className={s.note} role="status">아직 데이터베이스에 저장할 자리가 없어 보기만 할 수 있습니다 (마이그레이션 36 적용 전). 지금은 검색 노출이 꺼진 상태로 동작합니다.</p>}
    {missing === 'failed' && <p className={s.note} role="alert">설정을 불러오지 못했습니다. 잠시 뒤 화면을 새로 고쳐 주세요. 지금은 저장할 수 없습니다.</p>}
    {stored && !now && <p className={s.note} role="alert">저장된 설정을 읽을 수 없어 검색 노출을 꺼 두고 있습니다. 아래에서 다시 저장해 주세요.</p>}
    <section className={s.studioSection} aria-labelledby="search-now"><h2 id="search-now" className={s.sectionTitle}>지금 상태</h2>
      <p className={s.meta}>사이트가 방문자와 검색엔진에게 실제로 답하는 내용입니다. 이 화면을 열 때마다 다시 확인합니다.</p>
      {reason && <p className={s.note} data-search-lock>{reason}</p>}
      <div className={s.homeCards}>
        <Card title="검색 노출" value={facts.on ? '열림' : '닫힘'} tone={facts.on ? 'ok' : 'muted'} detail={facts.simulated ? '이 컴퓨터에서만 켠 것처럼 보여 주는 시험 상태입니다' : facts.on ? '페이지마다 검색에 실어도 된다고 답합니다' : '모든 페이지가 검색에서 빼 달라고 답합니다'} />
        <Card title="사이트맵" value={facts.pages === null ? '확인 안 됨' : facts.on ? '제공 중' : '닫힘'} tone={facts.pages === null ? 'warn' : facts.on ? 'ok' : 'muted'} detail={facts.pages === null ? '상품이나 문서를 읽지 못했습니다' : '검색 노출과 함께 열리고 닫힙니다'} />
        <Card title="검색 후보 페이지" value={facts.pages ? `${facts.pages.ko + facts.pages.en + facts.pages.ja}개` : '확인 안 됨'} tone="muted" detail={facts.pages ? Object.entries(languages).map(([code, name]) => `${name} ${facts.pages![code as 'ko']}`).join(' · ') : '잠시 뒤 다시 확인해 주세요'} />
        <Card title="robots.txt" value={facts.robots === null ? '안전한 기본값' : '설정대로'} tone={facts.robots === null ? 'warn' : 'ok'} detail="아래에서 전체 내용을 볼 수 있습니다" />
        <Card title="Google 색인" value="미확인" tone="muted" detail="Search Console과 연동하기 전이라 실제로 색인됐는지 알 수 없습니다" />
      </div>
      {facts.left && <ul className={s.meta} data-search-left>
        <li>다이어리는 종류마다 대표 색상 한 페이지를 검색에 싣습니다. 다른 색상 페이지 {facts.left.colours}개는 그대로 열리고, 대표 페이지를 가리킵니다.</li>
        <li>{facts.left.workbooks.length ? `판매하지 않아 제외한 월간 교재 ${facts.left.workbooks.length}권: ${facts.left.workbooks.join(', ')}` : '월간 교재 36권이 모두 판매 상태에 맞게 포함되어 있습니다.'}</li>
        <li>정책과 로그인 화면은 검색에 싣지 않습니다. 앱의 지원과 정책 문서는 싣습니다.</li></ul>}
      {facts.robots !== null && <details><summary style={{ cursor: 'pointer', padding: '11px 0' }}>robots.txt 전체 보기</summary><pre className={s.meta} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }} tabIndex={0} data-search-robots>{facts.robots}</pre></details>}
    </section>
    <section className={s.studioSection} aria-labelledby="search-products"><h2 id="search-products" className={s.sectionTitle}>상품별 검색 포함 여부</h2>
      <p className={s.meta}>검색 노출이 {facts.on ? '켜져 있어 포함된 상품이 사이트맵에 실립니다' : '꺼져 있어 지금은 아무것도 실리지 않습니다. 켜면 실릴 상품입니다'}. 후보 수는 지금 공개된 상품으로 계산하므로 사이트마다 다를 수 있습니다.</p>
      {facts.unread.length > 0 && <p className={s.note} role="alert">{facts.unread.join(', ')}을(를) 읽지 못해 일부가 빠졌을 수 있습니다.</p>}
      {facts.reasons === null ? <p className={s.meta}>미확인 · 상품이나 문서를 읽지 못했습니다.</p> : [true, false].map((inside) => { const mine = facts.reasons!.filter((row) => row.languages.length > 0 === inside);
        return <details key={String(inside)} data-search-products={inside ? 'in' : 'out'}><summary style={{ cursor: 'pointer', padding: '11px 0' }}>{inside ? '포함' : '제외'} {mine.length}개</summary><div className={s.scroll}><table className={s.table}><thead><tr><th scope="col">상품</th><th scope="col">{inside ? '검색 언어' : '제외 이유'}</th></tr></thead>
          <tbody>{mine.map((row) => <tr key={row.key} data-search-product={row.key}><th scope="row"><a href={row.edit}>{row.name}</a><br /><span className={s.meta}>{row.key}</span></th><td>{row.why.replace(/^(포함|제외) · /, '')}</td></tr>)}</tbody></table></div></details>; })}
    </section>
    <section className={s.studioSection} aria-labelledby="search-check"><h2 id="search-check" className={s.sectionTitle}>페이지 점검</h2>
      <SearchCheck paths={facts.paths ?? []} origin={facts.origin} open={facts.on} signed={facts.lock === 'not_the_real_site'} />
    </section>
    <section className={s.studioSection} aria-labelledby="search-settings"><h2 id="search-settings" className={s.sectionTitle}>설정</h2>
      <p className={s.meta}>마지막 변경: {newest ? <time dateTime={newest.at} title={exactKst(newest.at)}>{shortKst(newest.at)}</time> : '아직 없음 (처음 상태)'}</p>
      <SettingsForm key={newest?.id ?? 0} now={now ?? closedSettings} force={!!stored && !now} action={can?.save.bind(null, newest?.id ?? 0)} />
      {rows.length > 0 && <details className={s.notice} data-search-history><summary style={{ cursor: 'pointer', padding: '11px 0' }}>변경 기록 {rows.length}개{rows.length === 20 ? ' (최근 것만)' : ''}</summary>
        <ul className={s.plainList}>{rows.map((row, index) => { const data = searchSettingsFrom(row.data), before = rows[index + 1] ? searchSettingsFrom(rows[index + 1].data) : rows.length < 20 ? closedSettings : null, changes = data && before ? searchChanges(before, data) : [];
          return <li key={row.id} data-search-row={row.id}><strong><time dateTime={row.at} title={exactKst(row.at)}>{shortKst(row.at)}</time></strong>{index === 0 && ' · 지금 설정'}{row.restored_from !== null && ` · ${row.restored_from}번 설정으로 되돌림`}
            <br />{changes.length ? changes.join(', ') : before ? '처음 상태와 같음' : '이전 기록 없음'}{row.note && <span className={s.meta}> · {row.note}</span>}
            {index > 0 && data && <form action={can?.restore.bind(null, row.id, newest!.id)} className={s.inline}><label><input type="checkbox" name="confirmed" required disabled={!can} /> 이때의 설정을 다시 씁니다{data.indexing && !now?.indexing ? ' (검색 노출이 켜집니다)' : ''}</label><PendingButton size="xs" variant="default" disabled={!can}>되돌리기</PendingButton></form>}</li>; })}</ul></details>}
    </section>
    <section className={s.studioSection} aria-labelledby="search-engines"><h2 id="search-engines" className={s.sectionTitle}>검색엔진 등록 기록 <span className={s.pill} data-tone="muted">수동 기록</span></h2>
      <p className={s.meta}>운영자가 직접 적는 메모입니다. 사이트가 검색엔진에 물어본 결과가 아니며, 저장해도 검색엔진에 아무것도 보내지 않습니다.</p>
      <ul className={s.plainList}>{engineNames.map((name) => { const row = stored?.engines.find((item) => item.engine === name), { name: title, url, how } = engines[name];
        return <li key={name} data-search-engine={name}><strong>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{title} ↗</a> : title}</strong> <span className={s.pill} data-tone={row?.state === 'verified' ? 'ok' : row?.state === 'problem' ? 'danger' : 'muted'}>{engineStates[row?.state ?? 'none']}</span>
          <br /><span className={s.meta}>{how}</span>{row?.note && <><br />{row.note}</>}
          <details><summary style={{ cursor: 'pointer', padding: '11px 0' }}>기록 고치기{row?.checked_on && ` · 확인한 날 ${row.checked_on}`}</summary><form action={can?.engine.bind(null, name, row?.revision ?? 0)} className={s.listingForm} key={row?.revision ?? 0}>
            <label>상태 <select className={s.input} name="state" defaultValue={row?.state ?? 'none'} disabled={!can}>{Object.entries(engineStates).map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
            <label>확인한 날 <input className={s.input} type="date" name="checked_on" defaultValue={row?.checked_on ?? ''} disabled={!can} /></label>
            <label>메모 (비밀번호나 인증키는 적지 마세요) <input className={s.input} name="note" maxLength={300} autoComplete="off" defaultValue={row?.note ?? ''} disabled={!can} /></label>
            <PendingButton size="xs" variant="default" disabled={!can}>기록하기</PendingButton></form></details></li>; })}</ul>
    </section>
  </div>;
}

const Card = ({ title, value, tone, detail }: { title: string; value: string; tone: string; detail: string }) => <article className={s.card} data-search-card={title}><h3 className={s.sectionTitle}>{title}</h3><p><span className={s.pill} data-tone={tone}>{value}</span></p><p className={s.cellNote}>{detail}</p></article>;

function SettingsForm({ now, action, force }: { now: SearchSettings; action?: (previous: OfferSaveState, form: FormData) => Promise<OfferSaveState>; force: boolean }) {
  const [state, submit] = useActionState(action ?? (async (previous: OfferSaveState) => previous), { status: 'idle' } as OfferSaveState);
  const [next, setNext] = useState(now), [codes, setCodes] = useState(() => Object.fromEntries(verificationNames.map((name) => [name, now[name] ?? ''])) as Record<(typeof verificationNames)[number], string>);
  const wrong = verificationNames.filter((name) => verificationCode(codes[name]) === undefined);
  const changes = searchChanges(now, { ...next, ...Object.fromEntries(verificationNames.map((name) => [name, verificationCode(codes[name]) ?? null])) }), problem = state.status === 'invalid' ? state.errors.form : null;
  return <form action={submit} className={s.listingForm} data-search-form>
    {problem && <p role="alert">{problem}</p>}
    <ul className={s.plainList} style={{ listStyle: 'none', paddingLeft: 0 }}>{searchSwitchNames.map((name) => <li key={name} data-search-switch={name}>
      <label><input type="checkbox" role="switch" name={name} checked={next[name]} disabled={!action} onChange={(event) => { const on = event.currentTarget.checked; setNext((value) => ({ ...value, [name]: on })); }} /> <strong>{searchSwitches[name]}</strong></label>{' '}
      <span className={s.pill} data-tone={next[name] ? 'ok' : 'muted'}>{name === 'indexing' ? (next[name] ? '켜짐' : '꺼짐') : switchState(name, next[name])}</span><br /><span className={s.meta}>{hints[name]}</span></li>)}</ul>
    <details open={wrong.length > 0 || undefined}><summary style={{ cursor: 'pointer', padding: '11px 0' }}>검색엔진 확인 코드</summary>
      <p className={s.meta}>검색엔진이 사이트 주인인지 확인하려고 주는 코드입니다. 첫 화면의 소스에 공개됩니다. 받은 태그를 통째로 붙여 넣어도 됩니다.</p>
      {verificationNames.map((name) => <label key={name}>{verifications[name].label}<input className={s.input} name={name} maxLength={300} autoComplete="off" spellCheck={false} disabled={!action} value={codes[name]} aria-invalid={wrong.includes(name) || undefined}
        onChange={(event) => { const text = event.currentTarget.value; setCodes((value) => ({ ...value, [name]: text })); }} />{wrong.includes(name) && <span role="alert">코드의 모양이 맞지 않습니다.</span>}</label>)}</details>
    {(changes.length > 0 || force) && <div className={s.note} style={{ display: 'grid', gap: 12, justifyItems: 'start' }} data-search-changes><p style={{ margin: 0 }}><strong>저장하면 바뀌는 것</strong></p><ul style={{ margin: 0 }}>{changes.map((change) => <li key={change}>{change}</li>)}</ul>
      {next.indexing && !now.indexing && <p style={{ margin: 0 }}>검색엔진이 사이트를 읽기 시작합니다. 나중에 꺼도 검색 결과에서 사라지기까지 시간이 걸립니다. 방문이 늘면 Netlify 크레딧도 더 듭니다.</p>}
      <label>메모 (선택) <input className={s.input} name="note" maxLength={200} autoComplete="off" /></label>
      <label><input type="checkbox" name="confirmed" required /> 바뀔 내용을 확인했습니다</label><PendingButton disabled={!action || wrong.length > 0}>저장</PendingButton></div>}
  </form>;
}
