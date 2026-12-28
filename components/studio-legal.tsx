import { Checkbox, NativeSelect, TextInput } from '@mantine/core';
import Link from 'next/link';
import { ActionLink } from '@/components/action-link';
import { PendingButton } from '@/components/pending-button';
import { exactKst } from '@/lib/admin/list';
import type { LegalState } from '@/lib/admin/policy-release';
import { policyStatus, policyStatusLabel, policyStatusTone, seoulToday, type PolicyRow } from '@/lib/admin/policies';
import { filingStates, sellerFields, type Filing, type SellerKey } from '@/lib/commerce/seller';
import s from '@/app/site.module.css';

type Action = (form: FormData) => Promise<void>;
const field = (key: SellerKey) => sellerFields[key].label.replace(' (선택)', '');

/** Studio → 설정 → 일본 법정표시: the versions of the page, and whether visitors can open it. */
export function LegalView({ state, code, base, now, saved, start, display }: { state: LegalState | null; code?: string; base: string; now: Date; saved?: string; start: Action; display: Action }) {
  if (!state) return <div className={s.studioBody}><p className={s.loadError} role="alert">불러오지 못했습니다 (오류 코드 <code>{code ?? 'unknown'}</code>). 마이그레이션 30이 적용되었는지 확인해 주세요. 방문자 화면은 바뀌지 않습니다.</p></div>;
  const { missing, open, rows } = state, live = rows.find((row) => row.id === state.in_force);
  const pill = (row: PolicyRow) => { const status = policyStatus(row, now); return <span className={s.pill} data-tone={policyStatusTone[status]}>{policyStatusLabel[status]}</span>; };
  return <div className={s.studioBody} data-legal={state.visible ? 'visible' : 'hidden'}>
    {saved === 'display' && <p className={s.note} role="status">표시 방법을 저장했습니다.</p>}
    <p className={s.meta}>일본어 화면의 ‘特定商取引法に基づく表記’ 페이지입니다. 정책 12종과 따로 관리합니다. 사업자 정보는 판매자·고객지원에 저장한 값이 그대로 들어갑니다. 이 표시가 필요한지와 내용이 충분한지는 전문가 확인이 필요합니다.</p>
    {missing.required.length > 0 && <p className={s.loadError} role="alert" data-legal-required>꼭 필요한 사업자 정보가 비어 있어 공개할 수 없습니다: {missing.required.map(field).join(', ')}. <Link href={`${base}/settings/seller`}>판매자·고객지원에서 저장</Link></p>}
    {missing.acceptable.includes('support_phone') && <div className={s.note} role="note" data-legal-phone><strong>전화번호가 없습니다</strong>
      <p>일본 법은 전화번호 표시를 요구합니다. 요청하면 바로 알려 준다는 조건으로 생략할 수 있지만, 그때도 알려 줄 번호는 있어야 합니다. 지금은 페이지에 “（準備中）”으로 나옵니다.</p></div>}
    <section className={s.studioSection} aria-labelledby="legal-text"><h2 id="legal-text" className={s.sectionTitle}>1. 글</h2>
      <p>{live ? <>시행 중: <Link href={`${base}/settings/policies/${live.id}`}>버전 {live.version}</Link> <span className={s.meta}>{live.effective_on} 시행</span></> : '아직 공개한 글이 없습니다.'}</p>
      <div className={s.inline}>{open ? <><ActionLink size="xs" href={`${base}/settings/policies/${open.document}`}>{open.state === 'scheduled' ? '예약 확인' : '초안 이어서 쓰기'}</ActionLink>
        <ActionLink size="xs" light href={`${base}/settings/policies/${open.document}/preview`}>미리보기</ActionLink></>
        : <form action={start}><input type="hidden" name="from" value={live?.id ?? ''} /><PendingButton size="xs" pendingLabel="만드는 중…">{live ? '새 버전 만들기' : '준비된 글로 초안 만들기'}</PendingButton></form>}</div>
      {rows.length > 0 && <details><summary>버전 {rows.length}개</summary><ul className={s.plainList}>{rows.map((row) => <li key={row.id} data-legal-version={row.version ?? 'draft'}>
        <Link href={`${base}/settings/policies/${row.id}`}>{row.version ? `버전 ${row.version}` : `${exactKst(row.created_at)} 작성`}</Link> {pill(row)} <span className={s.meta}>{[row.effective_on && `${row.effective_on} 시행`, row.change_note].filter(Boolean).join(' · ')}</span></li>)}</ul>
        <p className={s.meta}>이전 버전을 열면 그 글로 새 초안을 만들어 되돌릴 수 있습니다. 공개한 버전은 고치거나 지울 수 없습니다.</p></details>}
    </section>
    <section className={s.studioSection} aria-labelledby="legal-display"><h2 id="legal-display" className={s.sectionTitle}>2. 방문자에게 보이기</h2>
      <p className={s.meta}>글을 공개해도 여기서 켜기 전에는 방문자에게 보이지 않습니다. 정책 12종과 같은 순간에 공개하려면 <Link href={`${base}/settings/policies/release`}>정책 한 번에 공개</Link>에서 함께 공개해 주세요.</p>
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
export function FilingForm({ filing, action }: { filing: Filing | null; action: Action }) {
  return <section className={s.studioSection} aria-labelledby="filing" data-filing={filing?.status ?? 'none'}><h2 id="filing" className={s.sectionTitle}>통신판매업 신고 진행 상태 <span className={s.meta}>운영자만 봅니다</span></h2>
    <p className={s.meta}>방문자 화면의 신고번호는 바뀌지 않습니다. 접수번호 같은 민원 정보는 여기에 적지 마세요. 변경신고가 끝나면 신고증의 번호를 위 ‘통신판매업 신고번호’와 견주어 주세요.</p>
    <form action={action} className={s.stack}><NativeSelect name="status" label="상태" maw={260} defaultValue={filing?.status ?? 'reported'} data={Object.entries(filingStates).map(([value, label]) => ({ value, label }))} />
      <TextInput type="date" name="submitted_on" label="접수일 (선택)" maw={260} max={seoulToday()} defaultValue={filing?.submitted_on ?? ''} />
      <div><PendingButton size="sm" variant="default" pendingLabel="저장 중…">상태 저장</PendingButton></div></form>
    {filing && <p className={s.meta}>마지막 저장 {exactKst(filing.updated_at)}</p>}</section>;
}
