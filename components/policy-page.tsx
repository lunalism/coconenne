import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PolicyArticle } from '@/components/policy-article';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { currentLocale } from '@/lib/i18n/server';
import { isPolicyLocale, policySlugs, type PolicySlug } from '@/lib/policies';
import { policyLinks, policyState } from '@/lib/policies/server';
import { policyUi } from '@/lib/policies/ui';
import { pageMetadata } from '@/lib/seo/metadata';
import p from '@/app/policy.module.css';

type Search = Promise<{ version?: string }>;

async function load(slug: PolicySlug, search: Search) {
  const locale = await currentLocale();
  const { version } = await search;
  return { locale, found: await policyState(slug, locale, typeof version === 'string' ? version : undefined) };
}

export async function policyMetadata(slug: PolicySlug, search: Search): Promise<Metadata> {
  const { locale, found } = await load(slug, search);
  if (found.state !== 'shown') return {};
  const { title, description } = found.view.content;
  return pageMetadata({ page: { kind: 'policy', slug }, title, description, card: `home-${locale}` });
}

/** One policy (terms, privacy, refund, licence), from Studio once a version is published there. */
export async function PolicyPage({ slug, searchParams }: { slug: PolicySlug; searchParams: Search }) {
  const { locale, found } = await load(slug, searchParams);
  if (found.state === 'none' || !isPolicyLocale(locale)) notFound();
  if (found.state === 'unavailable') {
    const ui = policyUi[locale];
    return <article className={p.page} data-policy={slug} data-policy-status="unavailable"><header className={p.head}><h1>{ui.unavailableTitle}</h1><p role="alert">{ui.unavailable}</p></header></article>;
  }
  const [seller, links] = await Promise.all([sellerInfo(), policyLinks(locale)]);
  return <PolicyArticle slug={slug} locale={locale} view={found.view} seller={seller.known ? seller.values : null} pending={seller.known ? seller.pending : []}
    others={policySlugs.flatMap((other) => (other !== slug && links[other] ? [{ slug: other, title: links[other] }] : []))} />;
}
