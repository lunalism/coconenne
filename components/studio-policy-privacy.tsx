import Link from 'next/link';
import { exactKst } from '@/lib/admin/list';
import type { PrivacyPart, SellerNotice } from '@/lib/admin/seller-notices';
import { policyLanguage, policyLocales, type PolicyLocale } from '@/lib/policies/types';
import s from '@/app/site.module.css';
import e from '@/app/policy-editor.module.css';

/** undefined: it could not be read. null: there is no such text. */
type Part = PrivacyPart | null | undefined;
export type PrivacyDesk = { /** The assistant's number is public. Null: it could not be read. */ ai: boolean | null; hosting: string | null; notices: readonly SellerNotice[];
  languages: Record<PolicyLocale, { live: Part; draft: Part; /** The open draft. */ document: string | null; saved: string | null }> };
const hosts = (part: Part, none: string) => (part === undefined ? '읽지 못함' : part === null ? none : part.hosts.join(', ') || '적혀 있지 않음');
const clause = (part: Part, none: string) => (part === undefined ? '읽지 못함' : part === null ? none : part.clause === 'none' ? '없음' : part.clause === 'open' ? `확정 전 · 미확정 ${part.unsettled}개` : '확정된 글 있음');

/** What the privacy policy says about the host and the telephone assistant, beside what visitors are shown. It tells; it switches nothing off. */
export function PrivacyReadiness({ desk, base, from }: { desk: PrivacyDesk; base: string; /** The screen it stands on, which needs no link to itself. */ from: 'policies' | 'assistant' }) {
  const shown = desk.notices.filter(({ key }) => key === 'ai-policy' || key === 'unread' || (key === 'hosting' && from === 'policies'));
  return <section id="privacy-ready" className={s.studioSection} aria-labelledby="privacy-ready-title" data-privacy-ready={shown.length}>
    <h2 id="privacy-ready-title" className={s.sectionTitle}>개인정보 처리방침 준비 상태</h2>
    <p className={e.links}><span>AI 상담 번호 <strong data-ai-public={desk.ai === null ? 'unread' : desk.ai ? 'on' : 'off'}>{desk.ai === null ? '읽지 못함' : desk.ai ? '공개 중' : '비공개'}</strong></span> <span>홈페이지 하단의 호스팅 업체 <strong>{desk.hosting ?? '표시 안 함'}</strong></span>
      <Link href={`${base}/settings/seller#ai-support`}>AI 상담 번호 설정</Link>{from === 'policies' ? <Link href={`${base}/settings/assistant`}>AI 고객상담</Link> : <Link href={`${base}/settings/policies`}>정책 및 약관</Link>}</p>
    {shown.length > 0 && <div className={s.note} role="note"><ul className={s.plainList}>{shown.map((notice) => <li key={notice.key} data-privacy-notice={notice.key}>{notice.text}</li>)}</ul>
      <p className={s.meta}>알림만 합니다. 전화 서비스나 번호 공개 설정을 자동으로 끄지 않습니다.</p></div>}
    <div className={e.trio} style={{ '--rows': from === 'policies' ? 6 : 4 } as React.CSSProperties}>{policyLocales.map((locale) => { const { live, draft, document, saved } = desk.languages[locale];
      return <div key={locale} className={e.slot} data-privacy-language={locale}>
        <h3>{policyLanguage[locale]}</h3>
        <dl className={e.facts}>
          {from === 'policies' && <><div><dt>호스팅 (시행 중)</dt><dd>{hosts(live, '시행 중인 글 없음')}</dd></div><div><dt>호스팅 (초안)</dt><dd>{hosts(draft, '초안 없음')}</dd></div></>}
          <div data-ai-clause={live?.clause ?? 'none'}><dt>AI 안내 (시행 중)</dt><dd>{clause(live, '시행 중인 글 없음')}</dd></div>
          <div data-ai-draft={draft?.clause ?? 'none'}><dt>AI 안내 (초안)</dt><dd>{clause(draft, '초안 없음')}{saved && <span className={s.meta}> · {exactKst(saved)} 저장</span>}</dd></div></dl>
        <p className={e.links}>{document ? <Link href={`${base}/settings/policies/${document}`}>초안 편집</Link> : <Link href={`${base}/settings/policies#slot-privacy-${locale}`}>정책에서 새 버전 만들기</Link>}</p>
      </div>; })}</div>
    <p className={s.meta}>업체 이름과 ‘확인 중’ 표시가 있는지만 찾습니다. 적힌 내용이 실제 계약과 맞는지는 판단하지 않습니다.</p>
  </section>;
}
