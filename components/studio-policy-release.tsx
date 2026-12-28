import { Checkbox, TextInput } from '@mantine/core';
import Link from 'next/link';
import { PendingButton } from '@/components/pending-button';
import { exactKst } from '@/lib/admin/list';
import { releaseReady, type LegalCandidate, type ReleaseCheck, type ReleaseState } from '@/lib/admin/policy-release';
import { sellerFields, type SellerKey } from '@/lib/commerce/seller';
import { blockTexts, policyNames } from '@/lib/policies/content';
import { policyLanguage, type PolicyText } from '@/lib/policies/types';
import s from '@/app/site.module.css';

type Action = (form: FormData) => Promise<void>;
const done: Record<string, string> = {
  approved: '지금 내용 그대로 승인했습니다. 아직 공개하지 않았습니다.', withdrawn: '승인을 취소했습니다. 공개된 내용은 바뀌지 않았습니다.',
  published: '정책 12종을 함께 공개했습니다. 로그인하지 않은 창에서 12개 주소를 확인해 주세요.', restored: '이전 공개본의 내용을 새 버전으로 공개했습니다. 로그인하지 않은 창에서 확인해 주세요.',
};
const field = (key: SellerKey) => sellerFields[key].label.replace(' (선택)', '');

function Reading({ text }: { text: PolicyText }) {
  return <><p>{text.description}</p><ul>{text.summary.map((line) => <li key={line}>{line}</li>)}</ul>
    {text.clauses.map((clause) => <section key={clause.id}><h4>{clause.title}</h4>{clause.body.map((block, n) => {
      if (typeof block === 'object' && 'seller' in block) return <p key={n} className={s.meta}>(저장된 사업자 정보가 들어가는 자리)</p>;
      const lines = blockTexts(block);
      return lines.length > 1 ? <ul key={n}>{lines.map((line, i) => <li key={i}>{line}</li>)}</ul> : <p key={n}>{lines[0]}</p>;
    })}</section>)}</>;
}

export function PolicyReleaseView({ base, state, code, checks, saved, legal = null, approve, withdraw, publish, restore }: {
  base: string; state: ReleaseState | null; code?: string; checks: ReleaseCheck[]; saved?: string; /** 特定商取引法に基づく表記, when a draft waits (migration 30). */ legal?: LegalCandidate | null; approve: Action; withdraw: Action; publish: Action; restore: Action;
}) {
  if (!state) return <div className={s.studioBody}><p className={s.loadError} role="alert">불러오지 못했습니다 (오류 코드 <code>{code ?? 'unknown'}</code>). 마이그레이션 29가 적용되었는지 확인해 주세요. 공개된 정책은 그대로입니다.</p></div>;
  const { approved, missing, today, history, candidates } = state, ready = releaseReady(checks), changed = approved?.documents.filter((doc) => doc.changed) ?? [];
  const lacking = missing.acceptable.length > 0 && <fieldset className={s.stack}><legend>비어 있는 정보</legend>
    <p className={s.meta}>비워 둔 채 공개하려면 하나씩 표시해 주세요. 표시한 항목은 기록에 남습니다. 표시한다고 법에서 정한 의무가 없어지지는 않습니다.</p>
    {missing.acceptable.map((key) => <Checkbox key={key} name="accepted" value={key} required label={`${field(key)} 없이 공개`} />)}</fieldset>;
  return <div className={s.studioBody} data-policy-release={approved ? 'approved' : ready ? 'ready' : 'blocked'}>
    {saved && done[saved] && <p className={s.note} role="status">{done[saved]}</p>}
    <section className={s.studioSection} aria-labelledby="release-check"><h2 id="release-check" className={s.sectionTitle}>1. 읽고 확인</h2>
      {missing.required.length > 0 && <p className={s.loadError} role="alert">꼭 필요한 사업자 정보가 비어 있습니다: {missing.required.map(field).join(', ')}. <Link href={`${base}/settings/seller`}>판매자·고객지원에서 저장</Link></p>}
      <p className={s.meta}>자동 검사는 빠진 글, 임시 문구, 끊어진 내부 링크와 조항 구성을 찾습니다. 번역의 뜻과 법적으로 충분한지는 판단하지 않습니다.</p>
      {checks.map(({ slug, locale, text, problems }) => <details key={`${slug}:${locale}`} className={s.card} data-release-text={`${slug}-${locale}`} data-problems={problems.length}>
        <summary><strong>{policyNames[slug]} · {policyLanguage[locale]}</strong> <span className={s.pill} data-tone={problems.length ? 'warn' : 'ok'}>{problems.length ? `확인할 것 ${problems.length}개` : '검사 통과'}</span></summary>
        {problems.length > 0 && <ul>{problems.map((line) => <li key={line}>{line}</li>)}</ul>}
        {text && <div lang={locale}><h3>{text.title}</h3><Reading text={text} /></div>}
      </details>)}
    </section>
    <section className={s.studioSection} aria-labelledby="release-approve"><h2 id="release-approve" className={s.sectionTitle}>2. 이 내용으로 승인</h2>
      {approved ? <>
        <p>{exactKst(approved.approved_at)}에 {approved.approved_name ?? '운영자'} 승인. {changed.length ? '' : '승인한 뒤 바뀐 내용이 없습니다.'}</p>
        {changed.length > 0 && <p className={s.loadError} role="alert" data-release-changed>승인한 뒤 내용이 바뀌어 공개할 수 없습니다: {changed.map((doc) => `${policyNames[doc.slug]} ${policyLanguage[doc.locale]}`).join(', ')}. 다시 읽고 승인해 주세요.</p>}
        <form action={withdraw}><input type="hidden" name="release" value={approved.id} /><PendingButton size="xs" variant="default">승인 취소</PendingButton></form></>
        : <p className={s.meta}>승인하면 지금 글자 그대로 고정해 두고, 한 글자라도 바뀌면 공개를 막습니다. 승인만으로는 공개되지 않습니다.</p>}
      {(!approved || changed.length > 0) && <form action={approve}>{candidates.map((row) => row.document && <input key={row.document} type="hidden" name="text" value={`${row.document}:${row.sha256}`} />)}
        <PendingButton disabled={!ready}>12개 모두 읽었고 이 내용으로 승인합니다</PendingButton></form>}
    </section>
    <section className={s.studioSection} aria-labelledby="release-publish"><h2 id="release-publish" className={s.sectionTitle}>3. 함께 공개</h2>
      {approved && !changed.length ? <form action={publish} className={s.stack} data-release-publish>
        <input type="hidden" name="release" value={approved.id} />
        <TextInput type="date" name="effective_on" label="공통 시행일 (한국 시간)" defaultValue={today} min={today} required maw={260} />
        {lacking}
        {legal && <div className={s.card} data-release-legal={legal.problems.length}>
          <Checkbox name="legal" value={`${legal.document}:${legal.sha256}`} disabled={legal.problems.length > 0} label="일본 특정상거래법 표시도 같은 순간에 공개하고, 일본어 화면 하단에 링크를 보입니다." />
          {legal.problems.length > 0 && <ul>{legal.problems.map((line) => <li key={line}>{line}</li>)}</ul>}
          <details><summary>공개할 내용 읽기</summary><div lang="ja"><h3>{legal.text.title}</h3><Reading text={legal.text} /></div></details></div>}
        <Checkbox name="confirmed" required label="12개를 지금 공개합니다. 공개한 버전은 고치거나 지울 수 없습니다." />
        <div><PendingButton disabled={missing.required.length > 0} pendingLabel="공개하는 중…">정책 12종 함께 공개</PendingButton></div>
      </form> : <p className={s.meta}>먼저 12개를 승인해 주세요.</p>}
    </section>
    {history.length > 0 && <section className={s.studioSection} aria-labelledby="release-history"><h2 id="release-history" className={s.sectionTitle}>함께 공개한 기록</h2>
      {history.map((release, n) => <div key={release.id} className={s.card} data-release={release.id}>
        <p><strong>{release.effective_on} 시행</strong> <span className={s.meta}>{release.closed_at && exactKst(release.closed_at)} 공개{release.restored_from ? ' · 이전 공개본으로 복원' : ''}{release.accepted_missing.length ? ` · 비워 둔 정보: ${release.accepted_missing.map(field).join(', ')}` : ''}</span></p>
        {n > 0 && <details><summary>이 공개본으로 되돌리기</summary><form action={restore} className={s.stack}>
          <input type="hidden" name="release" value={release.id} />
          <p className={s.meta}>이 공개본의 글을 새 버전으로 오늘부터 시행합니다. 공개한 기록은 지워지지 않습니다. 작성 중인 새 초안이 있으면 먼저 보관해야 합니다. 이용자에게 불리한 변경은 미리 알려야 할 수 있습니다.</p>
          <TextInput name="note" label="되돌리는 이유 (방문자에게 보입니다)" required maxLength={300} />
          {lacking}
          <Checkbox name="confirmed" required label="12개를 이 공개본의 내용으로 되돌립니다." />
          <div><PendingButton color="red" variant="light">이전 내용으로 되돌리기</PendingButton></div>
        </form></details>}
      </div>)}</section>}
  </div>;
}
