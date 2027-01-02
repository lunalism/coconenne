import { Checkbox, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ActionLink } from '@/components/action-link';
import { PendingButton } from '@/components/pending-button';
import { auditLabel } from '@/lib/admin/audit';
import type { LanguageState } from '@/lib/admin/languages';
import { exactKst } from '@/lib/admin/list';
import type { FilingView } from '@/lib/admin/seller-notices';
import type { LegalState } from '@/lib/admin/policy-release';
import { policyStatus, policyStatusLabel, policyStatusTone, seoulToday, type PolicyRow } from '@/lib/admin/policies';
import { filingStates, sellerFields, type Filing, type SellerKey, type SellerValues } from '@/lib/commerce/seller';
import { contentChanges, policyTexts } from '@/lib/policies/content';
import { japaneseGaps, legalDone, legalKinds, legalLines, legalMismatches, legalStates, storeTerms, type LegalItemState } from '@/lib/policies/japan-check';
import type { Clause, PolicyText } from '@/lib/policies/types';
import s from '@/app/site.module.css';

type Action = (form: FormData) => Promise<void>;
const field = (key: SellerKey) => sellerFields[key].label.replace(' (선택)', '');

/** What the page shows beside the versions. Undefined or null: it could not be read, and the screen says so instead of guessing. */
export type LegalFacts = { /** The details saved in Studio. */ seller: SellerValues | null; /** The Japanese pages. */ language: LanguageState; live: PolicyText | null; draft: PolicyText | null; /** As the published version names them. */ identity: readonly SellerKey[]; events: { id: number; at: string; label: string; by: string }[] | null; preview: ReactNode };
const tones: Record<LegalItemState, string> = { ok: 'ok', blank: 'danger', missing: 'danger', typed: 'warn', none: 'muted', ask: 'warn' };
const clauseText = (clause: Clause | undefined) => (clause ? policyTexts({ title: '', description: '', summary: [], clauses: [clause] }).join('\n') : '');

/** Studio → 설정 → 일본 법정표시: what has to be there, the versions of the page, and whether visitors can open it. */
export function LegalView({ state, code, base, now, saved, start, display, facts }: { state: LegalState | null; code?: string; base: string; now: Date; saved?: string; start: Action; display: Action; facts: LegalFacts }) {
  if (!state) return <div className={s.studioBody}><p className={s.loadError} role="alert">불러오지 못했습니다 (오류 코드 <code>{code ?? 'unknown'}</code>). 마이그레이션 30이 적용되었는지 확인해 주세요. 방문자 화면은 바뀌지 않습니다.</p></div>;
  const { missing, open, rows } = state, live = rows.find((row) => row.id === state.in_force), text = facts.draft ?? facts.live, lines = legalLines(text, facts.seller), sum = legalDone(lines), gaps = japaneseGaps(facts.seller);
  const pill = (row: PolicyRow) => { const status = policyStatus(row, now); return <span className={s.pill} data-tone={policyStatusTone[status]}>{policyStatusLabel[status]}</span>; };
  const wrong = [...legalMismatches(text, facts.seller), ...(facts.identity.length ? [`공개한 글에는 바꾸기 전 정보가 적혀 있습니다: ${facts.identity.map(field).join(', ')}. 새 버전을 공개하면 지금 값으로 바뀝니다.`] : [])];
  const diff = facts.live && facts.draft ? contentChanges(facts.live, facts.draft) : null, moved = diff ? [...diff.changed, ...diff.added, ...diff.removed] : [], saves = [...rows].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0], shownAt = facts.events?.find((one) => one.label === auditLabel('legal_display_updated'));
  const japan = { public: '공개', private: '비공개', unknown: '확인 불가' }[facts.language];
  return <div className={s.studioBody} data-legal={state.visible ? 'visible' : 'hidden'}>
    {saved === 'display' && <p className={s.note} role="status">표시 방법을 저장했습니다.</p>}
    <p className={s.meta}>일본어 화면의 ‘特定商取引法に基づく表記’ 페이지입니다. 정책 12종과 따로 관리합니다. 사업자 정보는 판매자·고객지원에 저장한 값이 그대로 들어갑니다. 이 표시가 필요한지와 내용이 충분한지는 전문가 확인이 필요합니다.</p>
    <dl className={s.detailList} data-legal-summary>
      <div><dt>일본어 사이트</dt><dd data-legal-language={facts.language}>{japan} <Link href={`${base}/settings/languages`}>언어 관리</Link></dd></div>
      <div><dt>이 페이지</dt><dd>{state.visible ? '방문자에게 보임' : '숨김'}{state.visible && ` · 하단 링크 ${state.footer ? '있음' : '없음'}`}</dd></div>
      <div><dt>필수 항목</dt><dd data-legal-done={`${sum.done}/${sum.all}`}>{text ? `${sum.all}개 가운데 ${sum.done}개` : '아직 쓴 글이 없습니다'}{text && sum.lacking.length > 0 && ` · 남은 항목: ${sum.lacking.join(', ')}`}</dd></div>
      <div><dt>글 마지막 저장</dt><dd>{saves ? exactKst(saves.updated_at) : '없음'}</dd></div>
      <div><dt>표시 방법 변경</dt><dd>{facts.events === null ? '확인 불가' : shownAt ? exactKst(shownAt.at) : '기록 없음'}</dd></div>
      <div><dt>내용 확인 날짜</dt><dd>미수집 <span className={s.meta}>따로 저장하는 칸이 없습니다. 새 버전의 변경 내용에 적으면 이력에 남습니다.</span></dd></div>
    </dl>
    {facts.language === 'public' && !state.visible && <p className={s.note} role="note" data-legal-hidden>일본어 사이트는 공개되어 있지만 이 페이지는 숨겨져 있습니다. 판매 준비 화면에도 ‘오픈 전 확인’으로 나옵니다.</p>}
    {missing.required.length > 0 && <p className={s.loadError} role="alert" data-legal-required>꼭 필요한 사업자 정보가 비어 있어 공개할 수 없습니다: {missing.required.map(field).join(', ')}. <Link href={`${base}/settings/seller`}>판매자·고객지원에서 저장</Link></p>}
    {missing.acceptable.includes('support_phone') && <div className={s.note} role="note" data-legal-phone><strong>전화번호가 없습니다</strong>
      <p>일본 법은 전화번호 표시를 요구합니다. 요청하면 바로 알려 준다는 조건으로 생략할 수 있지만, 그때도 알려 줄 번호는 있어야 합니다. 지금은 페이지에 “（準備中）”으로 나옵니다.</p></div>}
    {!facts.seller && <p className={s.note} role="note">사업자 정보를 읽지 못해 대조하지 않았습니다. 새로 고친 뒤 다시 확인해 주세요.</p>}
    {wrong.length > 0 && <div className={s.note} role="note" data-legal-wrong><strong>사업자 정보와 맞지 않는 내용</strong><ul className={s.plainList}>{wrong.map((line) => <li key={line}>{line}</li>)}</ul></div>}
    {gaps.length > 0 && <p className={s.note} role="note" data-legal-spelling>일본어 표기가 저장되지 않아 영문이나 한글 값이 그대로 나옵니다: {gaps.join(', ')}. 자동으로 번역하지 않습니다. <Link href={`${base}/settings/seller`}>판매자·고객지원</Link></p>}
    <section className={s.studioSection} aria-labelledby="legal-items"><h2 id="legal-items" className={s.sectionTitle}>1. 표시할 내용 <span className={s.meta}>{facts.draft ? '작성 중인 글 기준' : facts.live ? '공개한 글 기준' : '글 없음'}</span></h2>
      <div className={s.scroll}><table className={s.table} data-legal-items><thead><tr><th scope="col">항목</th><th scope="col">구분</th><th scope="col">상태</th><th scope="col">알아둘 점</th></tr></thead>
        <tbody>{lines.map((line) => <tr key={line.key} data-legal-item={line.key} data-state={line.state}><td>{line.label}</td><td>{legalKinds[line.kind]}</td><td><span className={s.pill} data-tone={tones[line.state]}>{legalStates[line.state]}</span></td>
          <td>{line.note}{line.state === 'typed' && ' 사업자 정보를 바꿔도 이 칸은 따라 바뀌지 않습니다.'}</td></tr>)}</tbody></table></div>
      <p className={s.meta}>일본 소비자청의 안내를 바탕으로 나눈 것이며 법률 판단이 아닙니다. 한국에 있는 판매자에게 어떻게 적용되는지는 전문가에게 확인해 주세요.</p>
      <details data-legal-stores><summary>판매처마다 달라지는 내용</summary>{storeTerms.map((one) => <div key={one.store}><h3>{one.store}</h3><dl className={s.detailList}><div><dt>판매자</dt><dd>{one.who}</dd></div><div><dt>고객에게</dt><dd>{one.buyer}</dd></div><div><dt>이 페이지에서</dt><dd>{one.page}</dd></div></dl></div>)}</details>
    </section>
    <section className={s.studioSection} aria-labelledby="legal-text"><h2 id="legal-text" className={s.sectionTitle}>2. 글</h2>
      <p>{live ? <>시행 중: <Link href={`${base}/settings/policies/${live.id}`}>버전 {live.version}</Link> <span className={s.meta}>{live.effective_on} 시행</span></> : '아직 공개한 글이 없습니다.'}</p>
      <div className={s.inline}>{open ? <><ActionLink size="xs" href={`${base}/settings/policies/${open.document}`}>{open.state === 'scheduled' ? '예약 확인' : '초안 이어서 쓰기'}</ActionLink>
        <ActionLink size="xs" light href={`${base}/settings/policies/${open.document}/preview`}>미리보기</ActionLink></>
        : <form action={start}><input type="hidden" name="from" value={live?.id ?? ''} /><PendingButton size="xs" pendingLabel="만드는 중…">{live ? '새 버전 만들기' : '준비된 글로 초안 만들기'}</PendingButton></form>}</div>
      {facts.preview && <details data-legal-preview><summary>고객 화면으로 보기 ({facts.draft ? '작성 중인 글' : facts.live ? '공개한 글' : '준비된 글'})</summary><div className={s.card}>{facts.preview}</div></details>}
      {diff && <details data-legal-diff={moved.length + (diff.heading ? 1 : 0)}><summary>공개한 글과 초안 비교: {moved.length || diff.heading ? `바뀐 항목 ${moved.length + (diff.heading ? 1 : 0)}개` : '같음'}</summary>
        {diff.heading && <p>제목이나 소개 글이 바뀌었습니다.</p>}
        {moved.map((clause) => { const before = facts.live!.clauses.find(({ id }) => id === clause.id), after = facts.draft!.clauses.find(({ id }) => id === clause.id); return <div key={clause.id} lang="ja"><h3>{clause.title}</h3><dl className={s.detailList}><div><dt lang="ko">공개한 글</dt><dd style={{ whiteSpace: 'pre-line' }}>{before ? clauseText(before) : <span lang="ko">없음</span>}</dd></div><div><dt lang="ko">초안</dt><dd style={{ whiteSpace: 'pre-line' }}>{after ? clauseText(after) : <span lang="ko">지움</span>}</dd></div></dl></div>; })}</details>}
      {rows.length > 0 && <details><summary>버전 {rows.length}개</summary><ul className={s.plainList}>{rows.map((row) => <li key={row.id} data-legal-version={row.version ?? 'draft'}>
        <Link href={`${base}/settings/policies/${row.id}`}>{row.version ? `버전 ${row.version}` : `${exactKst(row.created_at)} 작성`}</Link> {pill(row)} <span className={s.meta}>{[row.effective_on && `${row.effective_on} 시행`, row.change_note].filter(Boolean).join(' · ')}</span></li>)}</ul>
        <p className={s.meta}>이전 버전을 열면 그 글로 새 초안을 만들어 되돌릴 수 있습니다. 공개한 버전은 고치거나 지울 수 없습니다.</p></details>}
      <details data-legal-events><summary>변경 이력{facts.events ? ` 최근 ${facts.events.length}건` : ''}</summary>{facts.events === null ? <p className={s.meta}>기록을 읽지 못했습니다.</p> : facts.events.length ? <ul className={s.plainList}>{facts.events.map((one) => <li key={one.id}>{one.label} <span className={s.meta}>{exactKst(one.at)} · {one.by}</span></li>)}</ul> : <p className={s.meta}>아직 기록이 없습니다.</p>}
        <p className={s.meta}>초안을 저장한 일은 기록하지 않습니다. <Link href={`${base}/audit?group=policy`}>변경 기록 전체 보기</Link></p></details>
    </section>
    <section className={s.studioSection} aria-labelledby="legal-display"><h2 id="legal-display" className={s.sectionTitle}>3. 방문자에게 보이기</h2>
      <p className={s.meta}>글을 공개해도 여기서 켜기 전에는 방문자에게 보이지 않습니다. 정책 12종과 같은 순간에 공개하려면 <Link href={`${base}/settings/policies/release`}>정책 한 번에 공개</Link>에서 함께 공개해 주세요. 판매를 시작할 준비는 <Link href={`${base}/settings/readiness`}>판매 준비</Link>에서 모아 봅니다.</p>
      <form action={display} className={s.stack} data-legal-display>
        <Checkbox name="visible" defaultChecked={state.visible} label="일본어 화면에서 이 페이지를 볼 수 있게 하기" />
        <Checkbox name="footer" defaultChecked={state.footer} label="일본어 화면 하단에 링크 보이기" />
        {missing.acceptable.map((key) => <Checkbox key={key} name="accepted" value={key} label={`${field(key)} 없이 공개하는 것을 확인함 (표시해도 법에서 정한 의무가 없어지지는 않습니다)`} />)}
        <div><PendingButton size="sm" variant="default" pendingLabel="저장 중…">표시 방법 저장</PendingButton></div>
      </form></section>
  </div>;
}

/** What visitors also read beside the seller, kept in its one place elsewhere: shown here so the operator sees the whole picture. */
export function ElsewhereDetails({ base, hosting, checkHref }: { base: string; hosting: string | null; checkHref: string | null }) {
  return <section className={s.studioSection} aria-labelledby="elsewhere" data-seller-elsewhere><h2 id="elsewhere" className={s.sectionTitle}>다른 화면에서 관리하는 정보</h2>
    <ul className={s.plainList}>
      <li>호스팅 서비스 제공자: {hosting ?? '저장하지 않음'} <Link href={`${base}/settings/site`}>사이트 운영에서 수정</Link></li>
      <li>외부 판매 플랫폼: Gumroad <Link href={`${base}/links`}>판매 링크에서 상품별 주소 관리</Link></li>
      <li>공정거래위원회 사업자정보 확인: {checkHref ? <a href={checkHref} target="_blank" rel="noopener noreferrer">공개된 내용 확인 ↗</a> : '사업자등록번호와 통신판매업 신고번호를 저장하면 링크가 생깁니다'}
        <p className={s.meta}>공정거래위원회 화면에는 신고할 때 적은 전화번호와 주소가 나올 수 있습니다. 개인 번호가 보이는지 확인해 주세요.</p></li>
    </ul></section>;
}

/** Inside Studio → 판매자·고객지원: the state of the report to the authority. For the operator only. */
export function FilingForm({ filing, view, action }: { /** Undefined: it could not be read. */ filing: Filing | null | undefined; view: FilingView; action: Action }) {
  return <section className={s.studioSection} id="filing" aria-labelledby="filing-title" data-filing={view.state}><h2 id="filing-title" className={s.sectionTitle}>통신판매업 신고 진행 상태 <span className={s.meta}>운영자만 봅니다</span></h2>
    <p className={s.meta}>방문자 화면의 신고번호는 바뀌지 않습니다. 접수번호 같은 민원 정보는 여기에 적지 마세요. 변경신고가 끝나면 신고증의 번호를 위 ‘통신판매업 신고번호’와 견주어 주세요.</p>
    <dl className={s.detailList}>
      <div><dt>저장된 진행 상태</dt><dd><span className={s.pill} data-tone={view.state === 'reported' || view.state === 'accepted' ? 'ok' : 'warn'} data-filing-state>{view.label}</span>{view.state === 'unknown' && ' 저장한 기록이 없습니다'}</dd></div>
      <div><dt>홈페이지 신고번호</dt><dd data-filing-number={view.number ? 'set' : 'empty'}>{view.number ? '입력됨' : '비어 있음'}</dd></div>
      <div><dt>홈페이지 신고 기관</dt><dd data-filing-authority={view.authority ? 'set' : 'empty'}>{view.authority ? '입력됨' : '비어 있음'}</dd></div>
    </dl>
    <p className={s.meta}>번호를 입력해도 진행 상태는 저절로 바뀌지 않습니다. 두 가지를 따로 확인합니다.</p>
    {view.problem && <p className={s.note} role="note" data-filing-problem>{view.problem}</p>}
    {filing === undefined ? <p className={s.note} role="note">저장된 진행 상태를 읽지 못했습니다. 새로 고친 뒤 다시 확인해 주세요.</p> : <form action={action} className={s.stack}><NativeSelect name="status" label="상태" maw={260} required defaultValue={filing?.status ?? ''}
      data={[...(filing ? [] : [{ value: '', label: '미확인 (골라 주세요)' }]), ...Object.entries(filingStates).map(([value, label]) => ({ value, label }))]} />
      <TextInput type="date" name="submitted_on" label="변경신고 접수일 (선택)" description="처음 신고한 날이 아니라 변경신고를 접수한 날입니다" maw={260} max={seoulToday()} defaultValue={filing?.submitted_on ?? ''} />
      <div><PendingButton size="sm" variant="default" pendingLabel="저장 중…">상태 저장</PendingButton></div></form>}
    {filing && <p className={s.meta}>마지막 저장 {exactKst(filing.updated_at)}</p>}</section>;
}
