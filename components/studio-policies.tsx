import { ActionLink } from '@/components/action-link';
import Link from 'next/link';
import { PendingButton } from '@/components/pending-button';
import { exactKst } from '@/lib/admin/list';
import { policyStatus, policyStatusLabel, policyStatusTone, type PolicyRow, type PolicySlot, type PolicyStatus } from '@/lib/admin/policies';
import { sellerFields, type SellerKey } from '@/lib/commerce/seller';
import { blockTexts, compareClauses, policyNames, type ClausePair } from '@/lib/policies/content';
import { policyLanguage, type Clause, type PolicyLocale, type PolicySlug, type PolicyText } from '@/lib/policies/types';
import s from '@/app/site.module.css';
import e from '@/app/policy-editor.module.css';

type Action = (form: FormData) => Promise<void>;
const Pill = ({ status }: { status: PolicyStatus }) => <span className={s.pill} data-tone={policyStatusTone[status]}>{policyStatusLabel[status]}</span>;
const saved: Record<string, string> = { imported: '사이트에 있던 정책을 초안으로 가져왔습니다. 공개한 것은 아닙니다.', published: '공개했습니다. 사이트에 바로 반영됩니다.', scheduled: '공개를 예약했습니다. 시각이 되면 저절로 공개됩니다.' };

/** Studio → 설정 → 정책 및 약관: four policies in three languages, what applies now and what is being written. */
export function PoliciesView({ result, base, now, saved: done, start, importAll }: { result: { ok: true; slots: PolicySlot[]; changed: SellerKey[] } | { ok: false; code: string }; base: string; now: Date; saved?: string; start?: Action; importAll?: Action }) {
  if (!result.ok) return <div className={s.studioBody}><p className={s.loadError} role="alert">정책을 불러오지 못했습니다 (오류 코드 <code>{result.code}</code>). 마이그레이션 22가 적용되었는지 확인해 주세요. 방문자 화면은 사이트에 들어 있던 정책을 그대로 씁니다.</p></div>;
  const { slots, changed } = result, off = !start;
  const slugs = [...new Set(slots.map(({ slug }) => slug))];
  const begin = (slot: PolicySlot, from: string, label: string, primary = false) => <form action={start}><input type="hidden" name="slug" value={slot.slug} /><input type="hidden" name="locale" value={slot.locale} /><input type="hidden" name="from" value={from} />
    <PendingButton size="xs" variant={primary ? 'filled' : 'default'} disabled={off} pendingLabel="만드는 중…">{label}</PendingButton></form>;
  return <div className={s.studioBody} data-policies>
    {done && saved[done] && <p className={s.note} role="status">{saved[done]}</p>}
    <p className={s.meta}>여기서 공개한 정책은 재배포 없이 사이트에 바로 반영됩니다. 공개하기 전의 내용은 방문자에게 보이지 않습니다. 공개한 버전은 고치거나 지울 수 없고, 새 버전으로만 바꿉니다.</p>
    <p><Link href={`${base}/settings/policies/release`}>정책 12종 한 번에 공개하기</Link> <span className={s.meta}>한국어, 영어, 일본어를 같은 시행일로 함께 공개하거나 이전 공개본으로 되돌립니다.</span></p>
    {changed.length > 0 && <p className={s.note} role="note" data-identity-changed>공개된 정책에 적힌 사업자 정보가 지금 저장된 정보와 다릅니다: {changed.map((key) => sellerFields[key].label.replace(' (선택)', '')).join(', ')}. 정책의 새 버전을 공개해야 바뀝니다.</p>}
    {slots.some((slot) => slot.rows.length === 0) && <form action={importAll} className={s.card}><p>아직 Studio로 옮기지 않은 정책이 있습니다. 사이트에 들어 있는 글을 초안으로 가져와 이어서 고칠 수 있습니다.</p>
      <PendingButton size="sm" disabled={!importAll} pendingLabel="가져오는 중…">초기 문서 가져오기</PendingButton></form>}
    {slugs.map((slug) => <section key={slug} className={s.studioSection} aria-labelledby={`policy-${slug}`} data-policy-row={slug}>
      <h2 id={`policy-${slug}`} className={s.sectionTitle}>{policyNames[slug]} <Link className={s.meta} href={`${base}/settings/policies/compare/${slug}`}>한국어·영어 비교</Link> <Link className={s.meta} href={`${base}/settings/policies/compare/${slug}?with=ja`}>한국어·일본어 비교</Link></h2>
      <div className={e.pair}>{slots.filter((slot) => slot.slug === slug).map((slot) => <div key={slot.locale} className={s.card} data-policy-slot={`${slug}-${slot.locale}`} data-status={slot.status}>
        <p><strong>{policyLanguage[slot.locale]}</strong> <Pill status={slot.status} />{slot.open && slot.live && <> <Pill status={policyStatus(slot.open, now)} /></>}</p>
        {slot.live && <p className={s.meta}>버전 {slot.live.version} · {slot.live.effective_on} 시행</p>}
        {slot.waiting && <p className={s.meta}>버전 {slot.waiting.version} · {slot.waiting.effective_on}부터 시행</p>}
        {slot.open?.state === 'scheduled' && slot.open.publish_at && <p className={s.meta}>{exactKst(slot.open.publish_at)} 공개 예정</p>}
        {slot.outdated && <p className={s.meta} data-outdated><b>번역 검토 필요</b> · 한국어 최신 버전과 대조해 주세요.</p>}
        <div className={e.buttons}>
          {slot.open ? <ActionLink size="xs" href={`${base}/settings/policies/${slot.open.id}`}>{slot.open.state === 'scheduled' ? '예약 확인' : '이어서 쓰기'}</ActionLink>
            : slot.waiting ?? slot.live ? begin(slot, (slot.waiting ?? slot.live)!.id, '새 버전 만들기', true) : <>{begin(slot, 'built-in', '사이트 글로 시작', true)}{begin(slot, 'blank', '빈 글로 시작')}</>}
        </div>
        {slot.rows.length > 0 && <details><summary className={s.meta}>버전 {slot.rows.length}개</summary><ul className={s.plainList}>{slot.rows.map((row) => <VersionLine key={row.id} row={row} base={base} now={now} />)}</ul></details>}
      </div>)}</div></section>)}
  </div>;
}
function VersionLine({ row, base, now }: { row: PolicyRow; base: string; now: Date }) {
  return <li><Link href={`${base}/settings/policies/${row.id}`}>{row.version ? `버전 ${row.version}` : `${exactKst(row.created_at)} 작성`}</Link> <Pill status={policyStatus(row, now)} />
    <span className={s.meta}> {[row.effective_on && `${row.effective_on} 시행`, row.change_note, row.updated_name].filter(Boolean).join(' · ')}</span></li>;
}

const issues: Record<Exclude<ClausePair['issue'], null>, string> = { missing_other: '번역에 없음', missing_ko: '한국어에 없음', shape: '문단·목록·표 구성이 다름', order: '순서가 다름' };
/** Korean and one translation beside each other. It finds missing and differently built clauses; the meaning is for a person to check. */
export function PolicyCompare({ slug, ko, other, locale, base, back = { href: `${base}/settings/policies`, label: '정책 목록으로' } }: { slug: string; back?: { href: string; label: string }; locale: 'en' | 'ja'; ko: { text: PolicyText; label: string } | null; other: { text: PolicyText; label: string } | null; base: string }) {
  if (!ko || !other) return <div className={s.studioBody}><p className={s.note}>{ko ? policyLanguage[locale] : '한국어'} 문서가 아직 없어 비교할 수 없습니다.</p></div>;
  const pairs = compareClauses(ko.text, other.text), found = pairs.filter(({ issue }) => issue);
  const side = (clause: Clause | null) => (clause ? <div><h3>{clause.title}</h3>{clause.body.map((block, n) => { const lines = blockTexts(block); return lines.length > 1 ? <ul key={n}>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul> : <p key={n}>{lines[0] ?? '(사업자 정보)'}</p>; })}</div> : <div><p className={s.missingValue}>없음</p></div>);
  return <div className={s.studioBody} data-policy-compare={slug}>
    <p>{found.length ? <strong>확인할 조항 {found.length}개</strong> : '조항의 수, 순서와 구성이 같습니다.'} <span className={s.meta}>한국어 {ko.text.clauses.length}개({ko.label}) · {policyLanguage[locale]} {other.text.clauses.length}개({other.label})</span></p>
    <p className={s.meta}>이 화면은 빠진 조항과 구성 차이만 찾습니다. 번역의 뜻이 맞는지는 직접 읽고 확인해 주세요.</p>
    {pairs.map(({ id, ko: left, other: right, issue }) => <section key={id} className={s.card} data-pair={id} data-issue={issue ?? undefined}>
      {issue && <p><span className={s.pill} data-tone="warn">{issues[issue]}</span></p>}
      <div className={e.pair}>{side(left)}<div lang={locale} style={{ display: 'contents' }}>{side(right)}</div></div></section>)}
    <p><Link href={back.href}>{back.label}</Link></p>
  </div>;
}

/** Which policy versions applied when this order was made. A record of what was shown, not of a separate agreement. */
export function OrderPolicies({ record }: { record: { policies: { slug: PolicySlug; locale: PolicyLocale; version: number; title: string; effective_on: string; document_id: string }[] | null } | null }) {
  const list = record?.policies ?? [];
  return <section className={s.studioSection} aria-labelledby="order-policies" data-order-policies={list.length}><h2 id="order-policies" className={s.sectionTitle}>주문 당시 정책</h2>
    {list.length === 0 ? <p className={s.meta}>기록이 없습니다. Studio에서 정책을 공개하기 전에 만든 주문입니다.</p>
      : <ul className={s.plainList}>{list.map((item) => <li key={item.slug}><Link href={`/studio/settings/policies/${item.document_id}`}>{policyNames[item.slug]} 버전 {item.version}</Link> <span className={s.meta}>{policyLanguage[item.locale]} · {item.effective_on} 시행</span></li>)}</ul>}</section>;
}
