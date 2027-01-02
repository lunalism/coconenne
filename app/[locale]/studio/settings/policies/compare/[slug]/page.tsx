import { notFound } from 'next/navigation';
import { PendingButton } from '@/components/pending-button';
import { PolicyCompare } from '@/components/studio-policies';
import { PolicyPicker } from '@/components/studio-policy-picker';
import { StudioShell } from '@/components/studio-shell';
import { comparePairs, compareSides, comparePresets } from '@/lib/admin/policy-compare';
import { exactKst } from '@/lib/admin/list';
import { studioBase, studioPoliciesPath } from '@/lib/admin/paths';
import { policyStatus, policyStatusLabel, reviewLabel, translationReview, type PolicyRow } from '@/lib/admin/policies';
import { comparedSlots, policyText } from '@/lib/admin/policy-desk-server';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { policySlugs } from '@/lib/policies';
import { policyLanguage } from '@/lib/policies/types';
import { contentChanges, policyNames } from '@/lib/policies/content';
import { reviewPolicy } from '../../actions';
import Link from 'next/link';
import s from '@/app/site.module.css';
import e from '@/app/policy-editor.module.css';

export const metadata = { title: '관리자 · 정책 비교' };

/** Two versions of one policy: Korean and a translation, or two versions in one language. Without a choice, what applies in both. */
export default async function StudioPolicyCompare({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { slug } = await params, query = await searchParams, found = policySlugs.find((item) => item === slug);
  if (!found) notFound();
  const pair = comparePairs.find((item) => item.key === query.with) ?? comparePairs[0];
  const { supabase, access } = await requireAdmin(studioPoliciesPath);
  const { data, error } = await supabase.rpc('studio_policies');
  if (error) throw new Error(`Policy query failed: ${error.code ?? 'unknown'}`);
  const now = new Date(), rows = (data as PolicyRow[]).filter((row) => row.slug === found), { slots } = await comparedSlots(supabase, rows, now);
  const sides = compareSides(rows, slots, pair, { a: query.a, b: query.b }), { left, right } = sides, here = `${studioPoliciesPath}/compare/${found}`;
  const label = (row: PolicyRow) => `${row.version ? `버전 ${row.version}` : `${exactKst(row.updated_at)} 저장`} · ${policyStatusLabel[policyStatus(row, now)]}${row.effective_on ? ` · ${row.effective_on} 시행` : ''}`;
  const [one, two] = await Promise.all([left, right].map((row) => (row ? policyText(supabase, row.id) : null))), languages = !pair.same;
  const review = languages && left && right ? translationReview(right, left, rows) : null, source = review && ['behind'].includes(review.state) ? review.source : null, before = source && await policyText(supabase, source.id);
  const korean = before && one ? contentChanges(before, one) : null, unchanged = !!korean && !korean.heading && korean.added.length + korean.removed.length + korean.changed.length === 0;
  const href = (ids: { a: string; b: string }) => `${here}?with=${pair.key}&a=${ids.a}&b=${ids.b}`, writable = right?.state === 'draft' || right?.state === 'review';
  const head = <>
    <p className={e.links} role="group" aria-label="비교할 언어">{comparePairs.map((item) => <Link key={item.key} href={`${here}?with=${item.key}`} aria-current={item.key === pair.key ? 'page' : undefined}>{item.label}</Link>)}</p>
    {left && right && <PolicyPicker path={here} pair={pair.key} groups={[{ name: 'a', label: policyLanguage[pair.left], value: left.id, options: sides.lefts.map((row) => ({ id: row.id, label: label(row) })) }, { name: 'b', label: policyLanguage[pair.right], value: right.id, options: sides.rights.map((row) => ({ id: row.id, label: label(row) })) }]} />}
    <p className={e.links} role="group" aria-label="자주 쓰는 비교">{comparePresets(slots, pair).map(({ key, label: name, ids }) => (ids ? <Link key={key} href={href(ids)} scroll={false} data-preset={key} aria-current={ids.a === left?.id && ids.b === right?.id ? 'true' : undefined}>{name}</Link> : <span key={key} className={s.meta} data-preset={key}>{name} (없음)</span>))}</p></>;
  return <StudioShell title={`${policyNames[found]} · ${pair.label} 비교`} path={`${studioPoliciesPath}/compare`} access={access} problem={errorMessage(typeof query.error === 'string' ? query.error : undefined)}>
    <PolicyCompare slug={found} locale={pair.right} same={pair.same ? pair.right : null} base={studioBase} head={head} korean={korean} ko={left && one ? { text: one, label: label(left) } : null} other={right && two ? { text: two, label: label(right) } : null}
      review={review && review.state !== 'none' && <div className={s.note} data-compare-review={unchanged ? 'ok' : review.state}>
        <p><strong>{unchanged || review.state === 'ok' ? '이 한국어 글과 대조한 번역입니다.' : `번역 검토 필요: ${reviewLabel[review.state]}`}</strong>{source && !unchanged && ` 마지막으로 대조한 한국어는 ${label(source)}입니다. 그 뒤 바뀐 조항을 아래에 표시했습니다.`}</p>
        {query.saved === 'review' && <p role="status">대조 기록을 저장했습니다.</p>}
        {!(unchanged || review.state === 'ok') && (writable ? <form action={reviewPolicy} className={e.buttons}><input type="hidden" name="id" value={right!.id} /><input type="hidden" name="revision" value={right!.revision} /><input type="hidden" name="source" value={left!.id} /><input type="hidden" name="seen" value={left!.updated_at} /><input type="hidden" name="back" value={`with=${pair.key}&a=${left!.id}&b=${right!.id}`} />
          <label><input type="checkbox" name="read" required /> 두 글을 모두 읽었고 뜻이 같습니다</label><PendingButton size="xs">대조 완료로 표시</PendingButton></form>
          : <p className={s.meta}>공개한 버전은 바꿀 수 없어 대조 표시도 남길 수 없습니다. 새 버전의 초안에서 표시해 주세요.</p>)}</div>} />
  </StudioShell>;
}
