import Link from 'next/link';
import type { ReactNode } from 'react';
import { PolicyToc } from '@/components/policy-toc';
import { type SellerKey, type SellerValues } from '@/lib/commerce/seller';
import { localePath } from '@/lib/i18n/config';
import { inline, policySeller, policyTokens, tokenValue, unsettled, type PolicyToken, type TokenContext } from '@/lib/policies/content';
import type { Block, DocumentSlug, PolicyLocale, PolicySlug, SellerPart } from '@/lib/policies/types';
import { policyUi } from '@/lib/policies/ui';
import type { PolicyView } from '@/lib/policies/view';
import p from '@/app/policy.module.css';

type Props = { slug: DocumentSlug; locale: PolicyLocale; view: PolicyView; seller: SellerValues | null;
  /** Empty details the owner chose to announce as coming soon. */
  pending?: readonly string[]; others?: readonly { slug: PolicySlug; title: string }[] };
export type Context = TokenContext & { pending: readonly string[] };

/** One policy as visitors read it: summary, contents, numbered clauses with their own addresses, history. Also Studio's preview. */
export function PolicyArticle({ slug, locale, view, seller: saved, pending = [], others = [] }: Props) {
  const ui = policyUi[locale], text = view.content, path = `/${slug}`;
  const effective = view.effective && ui.date(view.effective);
  const context: Context = { locale, seller: policySeller(saved, view.identity), effective, version: view.version, pending };
  const items = text.clauses.map(({ id, title }) => ({ id, title }));
  return <article className={p.page} data-policy={slug} data-policy-version={view.version} data-policy-status={view.status} data-policy-source={view.source}>
    {view.status === 'draft' && <p className={p.draft} role="note"><strong>{ui.draftTitle}</strong> {ui.draftText}</p>}
    {view.status === 'earlier' && <p className={p.draft} role="note">{ui.oldText} <Link href={localePath(locale, path)}>{ui.oldLink}</Link></p>}
    {view.status === 'upcoming' && <p className={p.draft} role="note">{ui.upcomingNow}</p>}
    {view.upcoming && <p className={p.draft} role="note">{ui.upcoming(ui.date(view.upcoming.effective))} <Link href={localePath(locale, `${path}?version=${view.upcoming.version}`)}>{ui.upcomingLink}</Link></p>}
    <header className={p.head}>
      <h1>{text.title}</h1>
      <p><MarkedText text={text.description} context={context} /></p>
      <dl className={p.dates}>
        <div><dt>{ui.effective}</dt><dd>{view.effective ? <time dateTime={view.effective}>{effective}</time> : ui.noDate}</dd></div>
        <div><dt>{ui.modified}</dt><dd><time dateTime={view.modified}>{ui.date(view.modified)}</time></dd></div>
      </dl>
    </header>
    <section className={p.summary} aria-labelledby="policy-summary">
      <h2 id="policy-summary">{ui.summary}</h2>
      <ul>{text.summary.map((line, n) => <li key={n}><MarkedText text={line} context={context} /></li>)}</ul>
    </section>
    <div className={p.columns}>
      <PolicyToc items={items} label={ui.contents} />
      <div className={p.body}>
        {text.clauses.map((clause, index) => <section key={clause.id} id={clause.id} aria-labelledby={`${clause.id}-title`}>
          <h2 id={`${clause.id}-title`}><a href={`#${clause.id}`}><span className={p.number}>{ui.number(index + 1)}</span> {clause.title}</a></h2>
          {clause.body.map((block, n) => <PolicyBlock key={n} block={block} context={context} />)}
        </section>)}
        {view.history.length > 0 && <section id="history" aria-labelledby="history-title" className={p.history}>
          <h2 id="history-title">{ui.history}</h2>
          <ul>{view.history.map((row) => <li key={row.version}>
            {row.version === view.version ? <span>{row.version}</span> : <Link href={localePath(locale, `${path}?version=${row.version}`)}>{row.version}</Link>}
            {' · '}{row.effective ? ui.date(row.effective) : ui.noDate}{' · '}{row.change}</li>)}</ul>
        </section>}
        {others.length > 0 && <nav className={p.others} aria-label={ui.others}><ul>{others.map((other) =>
          <li key={other.slug}><Link href={localePath(locale, `/${other.slug}`)}>{other.title}</Link></li>)}</ul></nav>}
      </div>
    </div>
  </article>;
}

export function PolicyBlock({ block, context }: { block: Block; context: Context }) {
  if (typeof block === 'string') return <p><MarkedText text={block} context={context} /></p>;
  if ('list' in block) return <ul>{block.list.map((line, n) => <li key={n}><MarkedText text={line} context={context} /></li>)}</ul>;
  if ('steps' in block) return <ol>{block.steps.map((line, n) => <li key={n}><MarkedText text={line} context={context} /></li>)}</ol>;
  if ('heading' in block) return <h3 className={p.sub}>{block.heading}</h3>;
  if ('note' in block) return <p className={p.info} role="note"><MarkedText text={block.note} context={context} /></p>;
  if ('seller' in block) return <Seller part={block.seller} context={context} />;
  // On phones each row becomes a small card; data-label carries the column name (app/policy.module.css).
  return <div className={p.tableWrap}><table className={p.table} role="table" aria-label={block.label}>
    <thead role="rowgroup"><tr role="row">{block.head.map((cell, n) => <th key={n} scope="col" role="columnheader">{cell}</th>)}</tr></thead>
    <tbody role="rowgroup">{block.rows.map((row, r) => <tr key={r} role="row">{row.map((cell, c) => c === 0
      ? <th key={c} scope="row" role="rowheader"><MarkedText text={cell} context={context} /></th>
      : <td key={c} role="cell" data-label={block.head[c]}><MarkedText text={cell} context={context} /></td>)}</tr>)}</tbody>
  </table></div>;
}

/** Marked-up text, for the documents of apps too (components/app-document.tsx). Site paths get the page's language; a fact still to be settled is marked. Always React text, never HTML. */
export function MarkedText({ text, context }: { text: string; context: Context }) {
  const out: ReactNode[] = inline(text).map((part, n) => part.type === 'text' ? part.text : part.type === 'bold' ? <strong key={n}>{part.text}</strong>
    : part.type === 'token' ? <Token key={n} token={part.token} context={context} />
    : part.href.startsWith('/') ? <Link key={n} href={localePath(context.locale, part.href)}>{part.text}</Link>
    : <a key={n} href={part.href} {...(part.href.startsWith('https://') ? { rel: 'noopener' } : {})}>{part.text}</a>);
  return unsettled.test(text) ? <span className={p.unsettled} data-unsettled>{out}</span> : <>{out}</>;
}
function Token({ token, context }: { token: PolicyToken; context: Context }) {
  const value = tokenValue(token, context), ui = policyUi[context.locale];
  if (value.state === 'pending') return <span className={p.missing} data-pending={policyTokens[token].key ?? token}>{ui.pending}</span>;
  if (value.state === 'unavailable') return <span className={p.missing} data-unavailable>—</span>;
  return value.href ? <a href={value.href}>{value.text}</a> : <>{value.text}</>;
}

const parties: Record<SellerPart, readonly SellerKey[]> = {
  identity: ['business_name', 'representative', 'business_number', 'mail_order_number', 'registration_authority', 'address'],
  contact: ['support_email', 'support_phone', 'support_hours', 'closed_days'],
  privacy: ['privacy_officer', 'privacy_email', 'privacy_phone'],
};
const tokenOf = Object.fromEntries(Object.entries(policyTokens).flatMap(([token, { key }]) => (key ? [[key, token]] : []))) as Partial<Record<SellerKey, PolicyToken>>;

/** The details saved in Studio. An empty one is left out, or announced as coming soon where the owner chose that; nothing is made up. */
function Seller({ part, context }: { part: SellerPart; context: Context }) {
  const { locale, seller, pending } = context, ui = policyUi[locale];
  const rows = seller ? parties[part].filter((key) => seller[key] || pending.includes(key)) : [];
  if (!seller || !rows.length) return <p className={p.missing} data-policy-seller="missing">{part === 'identity' ? ui.noIdentity : part === 'contact' ? ui.noContact : ui.noPrivacy}</p>;
  return <dl className={p.seller} data-policy-seller={part}>{rows.map((key) => {
    const korean = locale !== 'ko' && /[가-힣]/.test(seller[key] ?? '') && !(seller as Record<string, string | null>)[`${key}_en`];
    return <div key={key}><dt>{ui.seller[key]}</dt><dd lang={korean ? 'ko' : undefined}>{tokenOf[key] ? <Token token={tokenOf[key]} context={context} />
      : seller[key] ?? <span className={p.missing} data-pending={key}>{ui.pending}</span>}</dd></div>;
  })}</dl>;
}
