import { ActionLink } from '@/components/action-link';
import Link from 'next/link';
import { PendingButton } from '@/components/pending-button';
import { exactKst } from '@/lib/admin/list';
import { slotStates, type ReleaseCheck } from '@/lib/admin/policy-release';
import { PrivacyReadiness, type PrivacyDesk } from '@/components/studio-policy-privacy';
import { policyStatus, policyStatusLabel, policyStatusTone, reviewLabel, reviewNeeded, type PolicyRow, type PolicySlot, type PolicyStatus } from '@/lib/admin/policies';
import { sellerFields, type SellerKey } from '@/lib/commerce/seller';
import { blockTexts, compareClauses, contentChanges, policyNames, versionPairs, type ClausePair } from '@/lib/policies/content';
import { policyLanguage, type Clause, type PolicyLocale, type PolicySlug, type PolicyText } from '@/lib/policies/types';
import s from '@/app/site.module.css';
import e from '@/app/policy-editor.module.css';

type Action = (form: FormData) => Promise<void>;
const Pill = ({ status }: { status: PolicyStatus }) => <span className={s.pill} data-tone={policyStatusTone[status]}>{policyStatusLabel[status]}</span>;
const saved: Record<string, string> = { imported: '사이트에 있던 정책을 초안으로 가져왔습니다. 공개한 것은 아닙니다.', published: '공개했습니다. 사이트에 바로 반영됩니다.', scheduled: '공개를 예약했습니다. 시각이 되면 저절로 공개됩니다.' };

export type PolicyDesk = { /** The checks of the drafts. Null: they could not be read. */ checks?: readonly ReleaseCheck[] | null; /** Clauses of the Korean text that changed since a translation was compared, by document. */ changes?: Record<string, number>; privacy?: PrivacyDesk | null };
const Tone = ({ tone, children }: { tone: 'ok' | 'warn' | 'danger' | 'muted' | 'info'; children: React.ReactNode }) => <span className={s.pill} data-tone={tone}>{children}</span>;
const planned = (slot: PolicySlot) => !!slot.waiting || slot.open?.state === 'scheduled';

/** Studio → 설정 → 정책 및 약관: four policies in three languages, what applies now and what is being written. */
export function PoliciesView({ result, base, now, saved: done, start, importAll, desk = {} }: { result: { ok: true; slots: PolicySlot[]; changed: SellerKey[] } | { ok: false; code: string }; base: string; now: Date; saved?: string; start?: Action; importAll?: Action; desk?: PolicyDesk }) {
  if (!result.ok) return <div className={s.studioBody}><p className={s.loadError} role="alert">정책을 불러오지 못했습니다 (오류 코드 <code>{result.code}</code>). 마이그레이션 22가 적용되었는지 확인해 주세요. 방문자 화면은 사이트에 들어 있던 정책을 그대로 씁니다.</p></div>;
  const { slots, changed } = result, slugs = [...new Set(slots.map(({ slug }) => slug))], checkOf = (slot: PolicySlot) => desk.checks?.find((item) => item.slug === slot.slug && item.locale === slot.locale);
  const totals = [['live', '공개 중', slots.filter(({ live }) => live).length], ['draft', '작성 중 초안', slots.filter(({ open }) => open && open.state !== 'scheduled').length], ['planned', '시행 예정', slots.filter(planned).length],
    ['review', '번역 검토 필요', slots.filter(({ outdated }) => outdated).length], ['check', '공개 전 확인 필요', desk.checks ? slots.filter((slot) => slot.open && checkOf(slot)?.problems.length).length : null]] as const;
  return <div className={`${s.studioBody} ${e.desk}`} data-policies>
    {done && saved[done] && <p className={s.note} role="status">{saved[done]}</p>}
    <dl className={e.totals}>{totals.map(([key, label, count]) => <div key={key} data-policy-total={key}><dt>{label}</dt><dd>{count === null ? '읽지 못함' : <>{count}<small>{key === 'review' ? '/8' : '/12'}</small></>}</dd></div>)}</dl>
    <p className={s.meta}>여기서 공개한 정책은 재배포 없이 사이트에 바로 반영됩니다. 공개하기 전의 내용은 방문자에게 보이지 않습니다. 공개한 버전은 고치거나 지울 수 없고, 새 버전으로만 바꿉니다.</p>
    <p className={e.links}><Link href={`${base}/settings/policies/release`}>정책 12종 한 번에 공개하기</Link><a href="#privacy-ready">개인정보 처리방침 준비 상태</a></p>
    {changed.length > 0 && <p className={s.note} role="note" data-identity-changed>공개된 정책에 적힌 사업자 정보가 지금 저장된 정보와 다릅니다: {changed.map((key) => sellerFields[key].label.replace(' (선택)', '')).join(', ')}. 정책의 새 버전을 공개해야 바뀝니다.</p>}
    {slots.some((slot) => slot.rows.length === 0) && <form action={importAll} className={s.card}><p>아직 Studio로 옮기지 않은 정책이 있습니다. 사이트에 들어 있는 글을 초안으로 가져와 이어서 고칠 수 있습니다.</p>
      <PendingButton size="sm" disabled={!importAll} pendingLabel="가져오는 중…">초기 문서 가져오기</PendingButton></form>}
    {slugs.map((slug) => <section key={slug} className={s.studioSection} aria-labelledby={`policy-${slug}`} data-policy-row={slug}>
      <h2 id={`policy-${slug}`} className={s.sectionTitle}>{policyNames[slug]}</h2>
      <div className={e.trio}>{slots.filter((slot) => slot.slug === slug).map((slot) => <SlotCell key={slot.locale} slot={slot} base={base} now={now} start={start} check={checkOf(slot)} unread={desk.checks === null} changes={desk.changes} />)}</div></section>)}
    {desk.privacy && <PrivacyReadiness desk={desk.privacy} base={base} from="policies" />}
  </div>;
}

function SlotCell({ slot, base, now, start, check, unread, changes = {} }: { slot: PolicySlot; base: string; now: Date; start?: Action; check?: ReleaseCheck; unread: boolean; changes?: Record<string, number> }) {
  const { live, waiting, open, slug, locale } = slot, shown = open ?? waiting ?? live, newest = waiting ?? live, here = `${base}/settings/policies`, published = live?.published_at ?? live?.publish_at;
  const begin = (from: string, label: string, primary = false) => <form action={start}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="locale" value={locale} /><input type="hidden" name="from" value={from} />
    <PendingButton size="xs" variant={primary ? 'filled' : 'default'} disabled={!start} pendingLabel="만드는 중…">{label}</PendingButton></form>;
  const reviews = ([['live', live, '시행 중'], ['waiting', waiting, '시행 예정'], ['open', open, '초안']] as const).flatMap(([key, row, name]) => (row && slot.reviews[key] ? [{ name, row, review: slot.reviews[key] }] : []));
  return <div id={`slot-${slug}-${locale}`} className={e.slot} data-policy-slot={`${slug}-${locale}`} data-status={slot.status}>
    <h3>{policyLanguage[locale]} <Pill status={slot.status} />{open && newest && <> <Pill status={policyStatus(open, now)} /></>}</h3>
    <dl className={e.facts}>
      <div><dt>시행 중</dt><dd>{live ? `버전 ${live.version} · ${live.effective_on}` : '없음'}</dd></div>
      <div data-empty={!published || undefined}><dt>공개한 시각</dt><dd>{published ? exactKst(published) : '—'}</dd></div>
      <div data-empty={!planned(slot) || undefined}><dt>시행 예정</dt><dd>{waiting ? `버전 ${waiting.version} · ${waiting.effective_on}부터` : open?.state === 'scheduled' && open.publish_at ? `${exactKst(open.publish_at)} 공개 · ${open.effective_on} 시행` : '없음'}</dd></div>
      <div data-empty={!open || open.state === 'scheduled' || undefined}><dt>초안</dt><dd>{open && open.state !== 'scheduled' ? `${exactKst(open.updated_at)} 저장` : '없음'}</dd></div>
      <div data-outdated={slot.outdated || undefined} data-empty={locale === 'ko' || !reviews.length || undefined}><dt>번역 검토</dt><dd>{locale === 'ko' ? '원본' : reviews.length === 0 ? '—' : reviews.map(({ name, row, review }) => <span key={name} className={e.line} data-review={`${name}:${review.state}`}>{reviews.length > 1 && `${name}: `}
        {reviewNeeded(review) ? <Tone tone="warn">번역 검토 필요</Tone> : review.state === 'ok' ? <Tone tone="ok">{reviewLabel.ok}</Tone> : reviewLabel[review.state]}
        <span className={s.meta}>{reviewNeeded(review) && ` ${reviewLabel[review.state]}`}{review.source && ` · 한국어 ${review.source.version ? `버전 ${review.source.version}` : '초안'}`}{changes[row.id] ? ` · 바뀐 조항 ${changes[row.id]}개` : ''}</span></span>)}</dd></div>
      <div data-check={check?.problems.length ?? undefined}><dt>공개 전 확인</dt><dd>{!open ? '초안 없음' : unread ? '읽지 못함' : !check ? '—' : <><Tone tone={slotStates[check.state].tone}>{slotStates[check.state].label}</Tone>{check.problems.length + check.warnings.length > 0 && <details><summary className={s.meta}>{[check.problems.length && `고칠 것 ${check.problems.length}개`, check.warnings.length && `읽어 볼 것 ${check.warnings.length}개`].filter(Boolean).join(', ')}</summary><ul className={s.plainList}>{[...check.problems, ...check.warnings].map((line) => <li key={line}>{line}</li>)}</ul></details>}</>}</dd></div>
    </dl>
    <div className={e.slotEnd}>
      <div className={e.buttons}>{open ? <ActionLink size="xs" href={`${here}/${open.id}`}>{open.state === 'scheduled' ? '예약 확인' : '이어서 쓰기'}</ActionLink>
        : newest ? begin(newest.id, '새 버전 만들기', true) : <>{begin('built-in', '사이트 글로 시작', true)}{begin('blank', '빈 글로 시작')}</>}</div>
      {shown && <p className={e.links}><a href={`${here}/${shown.id}/preview`} target="_blank" rel="noopener">미리보기</a>{locale === 'ko' ? slot.rows.length > 1 && <Link href={`${here}/compare/${slug}?with=ko`}>버전 비교</Link> : <Link href={`${here}/compare/${slug}?with=${locale}`}>한국어와 비교</Link>}</p>}
      {slot.rows.length > 0 && <details><summary className={s.meta}>버전 {slot.rows.length}개</summary><ul className={s.plainList}>{slot.rows.map((row) => <VersionLine key={row.id} row={row} base={base} now={now} />)}</ul></details>}
    </div>
  </div>;
}
function VersionLine({ row, base, now }: { row: PolicyRow; base: string; now: Date }) {
  return <li><Link href={`${base}/settings/policies/${row.id}`}>{row.version ? `버전 ${row.version}` : `${exactKst(row.created_at)} 작성`}</Link> <Pill status={policyStatus(row, now)} />
    <span className={s.meta}> {[row.effective_on && `${row.effective_on} 시행`, row.change_note, row.updated_name].filter(Boolean).join(' · ')}</span></li>;
}

const issues: Record<Exclude<ClausePair['issue'], null>, string> = { missing_other: '번역에 없음', missing_ko: '한국어에 없음', shape: '문단·목록·표 구성이 다름', order: '순서가 다름' };
const edits = { added: '추가됨', removed: '삭제됨', changed: '수정됨' } as const;
type Side = { text: PolicyText; label: string } | null;
/** Two texts beside each other: Korean and one translation (missing and differently built clauses; the meaning is for a person to check), or two versions in one language. */
export function PolicyCompare({ slug, ko, other, locale, base, back = { href: `${base}/settings/policies`, label: '정책 목록으로' }, same = null, head, review, korean }: { slug: string; back?: { href: string; label: string }; locale: PolicyLocale; /** The left side. */ ko: Side; other: Side; base: string;
  /** Both sides are in this language. */ same?: PolicyLocale | null; /** Choosing the two versions. */ head?: React.ReactNode; /** How far the translation was compared. */ review?: React.ReactNode;
  /** What changed in the Korean text since the translation was compared with it. */ korean?: { added: readonly Clause[]; changed: readonly Clause[]; removed: readonly Clause[]; heading: boolean } | null }) {
  const left = policyLanguage[same ?? 'ko'], right = policyLanguage[same ?? locale];
  if (!ko || !other) return <div className={s.studioBody}>{head}<p className={s.note}>{ko ? right : left} 문서가 아직 없어 비교할 수 없습니다.</p></div>;
  const pairs = same ? versionPairs(ko.text, other.text).map(({ id, before, after, issue }) => ({ id, left: before, right: after, issue: issue && edits[issue], key: issue }))
    : compareClauses(ko.text, other.text).map(({ id, ko: one, other: two, issue }) => ({ id, left: one, right: two, issue: issue && issues[issue], key: issue }));
  const found = pairs.filter(({ issue }) => issue), lines = (clause: Clause | null) => new Set(clause?.body.flatMap(blockTexts) ?? []);
  const moved = (id: string) => (korean?.added.some((clause) => clause.id === id) ? '한국어에 추가된 조항' : korean?.changed.some((clause) => clause.id === id) ? '한국어가 수정된 조항' : null);
  const heading = same ? contentChanges(ko.text, other.text).heading : korean?.heading;
  const intro = (text: PolicyText) => <><h3>{text.title}</h3><p>{text.description}</p><ul>{text.summary.map((line, n) => <li key={n}>{line}</li>)}</ul></>;
  /** In one language, the lines the other side does not have are marked. */
  const line = (text: string, against: Set<string> | null) => (same && against && !against.has(text) ? <mark className={e.mark}>{text}</mark> : text);
  const side = (clause: Clause | null, name: string, lang: PolicyLocale, against: Clause | null) => { const other = against && lines(against);
    return <div lang={lang}><span className={s.meta} lang="ko">{name}</span>{clause ? <><h3>{clause.title}</h3>{clause.body.map((block, n) => { const texts = blockTexts(block); return texts.length > 1 ? <ul key={n}>{texts.map((text, i) => <li key={i}>{line(text, other)}</li>)}</ul> : <p key={n}>{texts.length ? line(texts[0], other) : <span lang="ko">(사업자 정보)</span>}</p>; })}</> : <p className={s.missingValue} lang="ko">이 글에는 없는 조항입니다.</p>}</div>; };
  const names = same ? [ko.label, other.label] : [`${left} · ${ko.label}`, `${right} · ${other.label}`];
  return <div className={s.studioBody} data-policy-compare={slug} data-compare-mode={same ? 'versions' : 'languages'}>
    {head}
    <p data-compare-found={found.length}>{found.length ? <strong>{same ? '바뀐' : '확인할'} 조항 {found.length}개</strong> : same ? '두 버전의 조항이 같습니다.' : '조항의 수, 순서와 구성이 같습니다.'} <span className={s.meta}>{names[0]} {ko.text.clauses.length}개 · {names[1]} {other.text.clauses.length}개</span></p>
    {found.length > 0 && <p className={e.links}>{found.map(({ id, left: one, right: two, issue }) => <a key={id} href={`#pair-${id}`}>{(two ?? one)!.title} ({issue})</a>)}</p>}
    {review}
    {korean && korean.removed.length > 0 && <p className={s.note}>대조한 뒤 한국어에서 삭제된 조항: {korean.removed.map(({ title }) => title).join(', ')}</p>}
    {!same && <p className={s.meta}>이 화면은 빠진 조항과 구성 차이만 찾습니다. 번역의 뜻이 맞는지는 직접 읽고 확인해 주세요.</p>}
    <section className={s.card} data-pair-intro>{heading && <p><Tone tone="warn">{same ? edits.changed : '한국어가 수정됨'}</Tone></p>}<div className={e.pair}><div lang={same ?? 'ko'}>{intro(ko.text)}</div><div lang={same ?? locale}>{intro(other.text)}</div></div></section>
    {pairs.map(({ id, left: one, right: two, issue, key }) => <section key={id} id={`pair-${id}`} className={`${s.card} ${e.clause}`} data-pair={id} data-issue={key ?? undefined} data-korean-changed={!!moved(id) || undefined}>
      {(issue || moved(id)) && <p>{issue && <Tone tone="warn">{issue}</Tone>} {moved(id) && <Tone tone="info">{moved(id)}</Tone>}</p>}
      <div className={e.pair}>{side(one, names[0], same ?? 'ko', two)}{side(two, names[1], same ?? locale, one)}</div></section>)}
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
