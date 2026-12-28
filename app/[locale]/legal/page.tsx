import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { operatorPreview } from '@/lib/auth/session';
import { mailtoHref, sellerFor, telHref, internationalPhone } from '@/lib/commerce/seller';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { currentLocale } from '@/lib/i18n/server';
import { japanLegalRows, japanLegalTitle } from '@/lib/policies/japan';
import { draftsShown } from '@/lib/site/environment';
import p from '@/app/policy.module.css';

export const metadata: Metadata = { title: japanLegalTitle, robots: { index: false, follow: false } };

/**
 * 特定商取引法に基づく表記, Japanese only and apart from the twelve policies. A draft for review (P4.10-A): who has to show it when
 * Gumroad resells, and the telephone number, are not settled. Only a signed-in operator, or a review copy that shows drafts,
 * can open it; everybody else gets the ordinary 404, and nothing links to it.
 */
export default async function JapanLegal() {
  if (await currentLocale() !== 'ja' || !(draftsShown() || await operatorPreview())) notFound();
  const info = await sellerInfo(), seller = info.known ? sellerFor('ja', info.values) : null;
  const saved = (key: 'representative' | 'business_name' | 'address' | 'support_phone' | 'support_email') => {
    const value = seller?.[key];
    if (!value) return <span className={p.missing} data-legal-missing={key}>未確定（公開前に確認が必要です）</span>;
    const href = key === 'support_phone' ? telHref(value) : key === 'support_email' ? mailtoHref(value) : null;
    const shown = key === 'support_phone' ? internationalPhone(value) : value;
    return href ? <a href={href}>{shown}</a> : <span lang={/[가-힣]/.test(value) ? 'ko' : undefined}>{shown}</span>;
  };
  return <article className={p.page} data-japan-legal="draft">
    <p className={p.draft} role="note"><strong>確認用の下書きです。</strong> まだ公開していません。表示の義務を負う事業者と電話番号について、専門家の確認が必要です。</p>
    <header className={p.head}><h1>{japanLegalTitle}</h1></header>
    <dl className={p.seller}>{japanLegalRows.map(({ label, seller: key, text, link }) => <div key={label}><dt>{label}</dt>
      <dd>{key && saved(key)}{text?.map((line) => <p key={line}>{line}</p>)}{link && <p><Link href={`/ja${link.href}`}>{link.text}</Link></p>}</dd></div>)}</dl>
  </article>;
}
