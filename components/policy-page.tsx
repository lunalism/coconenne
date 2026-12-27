import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { PolicyToc } from '@/components/policy-toc';
import { sellerInfo } from '@/lib/commerce/seller-server';
import { internationalPhone, mailtoHref, sellerFor, telHref, type SellerKey, type SellerValues } from '@/lib/commerce/seller';
import { localePath } from '@/lib/i18n/config';
import { currentLocale } from '@/lib/i18n/server';
import { currentPolicy, isPolicyLocale, policies, policyByVersion, policyPath, policyShown, policySlugs, unsettled, type PolicyLocale, type PolicySlug } from '@/lib/policies';
import { policyUi } from '@/lib/policies/ui';
import type { Block, SellerPart } from '@/lib/policies/types';
import { pageMetadata } from '@/lib/seo/metadata';
import p from '@/app/policy.module.css';

type Search = Promise<{ version?: string }>;

async function load(slug: PolicySlug, search: Search) {
  const locale = await currentLocale();
  if (!isPolicyLocale(locale)) return null;
  const current = currentPolicy(slug);
  const { version } = await search;
  const chosen = typeof version === 'string' && version !== current?.version ? policyByVersion(slug, version) : current;
  return chosen ? { locale, entry: chosen, latest: chosen === current } : null;
}

export async function policyMetadata(slug: PolicySlug, search: Search): Promise<Metadata> {
  const found = await load(slug, search);
  if (!found) return {};
  const { title, description } = found.entry.text[found.locale];
  return pageMetadata({ page: { kind: 'policy', slug }, title, description, card: `home-${found.locale}` });
}

/** One policy (terms, privacy, refund, licence): summary, contents, numbered clauses with their own addresses, history. */
export async function PolicyPage({ slug, searchParams }: { slug: PolicySlug; searchParams: Search }) {
  const found = await load(slug, searchParams);
  if (!found) notFound();
  const { locale, entry, latest } = found;
  const ui = policyUi[locale], text = entry.text[locale];
  const seller = await sellerInfo();
  const values = seller.known ? seller.values : null;
  const items = text.clauses.map(({ id, title }) => ({ id, title }));
  const earlier = policies[slug].filter((version) => version !== entry && version.status === 'published');
  return <article className={p.page} data-policy={slug} data-policy-version={entry.version} data-policy-status={entry.status}>
    {entry.status === 'draft' && <p className={p.draft} role="note"><strong>{ui.draftTitle}</strong> {ui.draftText}</p>}
    {!latest && <p className={p.draft} role="note">{ui.oldText} <Link href={localePath(locale, policyPath(slug))}>{ui.oldLink}</Link></p>}
    <header className={p.head}>
      <h1>{text.title}</h1>
      <p>{text.description}</p>
      <dl className={p.dates}>
        <div><dt>{ui.effective}</dt><dd>{entry.effective ? <time dateTime={entry.effective}>{ui.date(entry.effective)}</time> : ui.noDate}</dd></div>
        <div><dt>{ui.modified}</dt><dd><time dateTime={entry.modified}>{ui.date(entry.modified)}</time></dd></div>
      </dl>
    </header>
    <section className={p.summary} aria-labelledby="policy-summary">
      <h2 id="policy-summary">{ui.summary}</h2>
      <ul>{text.summary.map((line) => <li key={line}><Inline text={line} locale={locale} /></li>)}</ul>
    </section>
    <div className={p.columns}>
      <PolicyToc items={items} label={ui.contents} />
      <div className={p.body}>
        {text.clauses.map((clause, index) => <section key={clause.id} id={clause.id} aria-labelledby={`${clause.id}-title`}>
          <h2 id={`${clause.id}-title`}><a href={`#${clause.id}`}><span className={p.number}>{ui.number(index + 1)}</span> {clause.title}</a></h2>
          {clause.body.map((block, n) => <PolicyBlock key={n} block={block} locale={locale} seller={values} />)}
        </section>)}
        <section id="history" aria-labelledby="history-title" className={p.history}>
          <h2 id="history-title">{ui.history}</h2>
          <ul>{[entry, ...earlier].map((version) => <li key={version.version}>
            {version === entry ? <span>{version.version}</span> : <Link href={localePath(locale, `${policyPath(slug)}?version=${version.version}`)}>{version.version}</Link>}
            {' · '}{version.effective ? ui.date(version.effective) : ui.noDate}{' · '}{version.change[locale]}</li>)}</ul>
        </section>
        <nav className={p.others} aria-label={ui.others}><ul>{policySlugs.filter((other) => other !== slug && policyShown(other, locale)).map((other) =>
          <li key={other}><Link href={localePath(locale, policyPath(other))}>{currentPolicy(other)!.text[locale].title}</Link></li>)}</ul></nav>
      </div>
    </div>
  </article>;
}

function PolicyBlock({ block, locale, seller }: { block: Block; locale: PolicyLocale; seller: SellerValues | null }) {
  if (typeof block === 'string') return <p><Inline text={block} locale={locale} /></p>;
  if ('list' in block) return <ul>{block.list.map((line) => <li key={line}><Inline text={line} locale={locale} /></li>)}</ul>;
  if ('steps' in block) return <ol>{block.steps.map((line) => <li key={line}><Inline text={line} locale={locale} /></li>)}</ol>;
  if ('seller' in block) return <Seller part={block.seller} locale={locale} values={seller} />;
  // On phones each row becomes a small card; data-label carries the column name (app/policy.module.css).
  return <div className={p.tableWrap}><table className={p.table} role="table" aria-label={block.label}>
    <thead role="rowgroup"><tr role="row">{block.head.map((cell) => <th key={cell} scope="col" role="columnheader">{cell}</th>)}</tr></thead>
    <tbody role="rowgroup">{block.rows.map((row, r) => <tr key={r} role="row">{row.map((cell, c) => c === 0
      ? <th key={c} scope="row" role="rowheader"><Inline text={cell} locale={locale} /></th>
      : <td key={c} role="cell" data-label={block.head[c]}><Inline text={cell} locale={locale} /></td>)}</tr>)}</tbody>
  </table></div>;
}

const parts = /\[([^\]]+)\]\(([^)\s]+)\)/g;
/** Text with `[label](target)` links. Site paths get the page's language; a fact still to be settled is marked. */
function Inline({ text, locale }: { text: string; locale: PolicyLocale }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(parts)) {
    const [whole, label, target] = match;
    out.push(text.slice(last, match.index));
    out.push(target.startsWith('/') ? <Link key={match.index} href={localePath(locale, target)}>{label}</Link>
      : <a key={match.index} href={target} {...(target.startsWith('https://') ? { rel: 'noopener' } : {})}>{label}</a>);
    last = match.index + whole.length;
  }
  out.push(text.slice(last));
  return unsettled.test(text) ? <span className={p.unsettled} data-unsettled>{out}</span> : <>{out}</>;
}

const parties: Record<SellerPart, readonly SellerKey[]> = {
  identity: ['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'],
  contact: ['support_email', 'support_phone', 'support_hours', 'closed_days'],
  privacy: ['privacy_officer', 'privacy_email', 'privacy_phone'],
};

/** The details saved in Studio, as saved. Nothing is filled in when they cannot be read. */
function Seller({ part, locale, values: saved }: { part: SellerPart; locale: PolicyLocale; values: SellerValues | null }) {
  const values = saved && sellerFor(locale, saved);
  const ui = policyUi[locale];
  const rows = parties[part].filter((key) => values?.[key]);
  if (!values || rows.length === 0) return <p className={p.missing} data-policy-seller="missing">{part === 'identity' ? ui.noIdentity : part === 'contact' ? ui.noContact : ui.noPrivacy}</p>;
  return <dl className={p.seller} data-policy-seller={part}>{rows.map((key) => {
    const value = values[key]!;
    const href = key === 'support_email' || key === 'privacy_email' ? mailtoHref(value) : key === 'support_phone' || key === 'privacy_phone' ? telHref(value) : null;
    const shown = locale === 'en' && href?.startsWith('tel:') ? internationalPhone(value) : value;
    const korean = locale !== 'ko' && /[가-힣]/.test(value);
    return <div key={key}><dt>{ui.seller[key]}</dt><dd lang={korean ? 'ko' : undefined}>{href ? <a href={href}>{shown}</a> : shown}</dd></div>;
  })}</dl>;
}
