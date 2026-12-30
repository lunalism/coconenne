import Link from 'next/link';
import type { ReactNode } from 'react';
import { MarkedText, PolicyBlock, type Context } from '@/components/policy-article';
import { PolicyToc } from '@/components/policy-toc';
import { appKinds, appPath, productPages, type AppKind } from '@/lib/apps';
import { appUi } from '@/lib/apps/ui';
import type { AppView } from '@/lib/apps/view';
import { localePath } from '@/lib/i18n/config';
import type { Block, Clause, PolicyLocale } from '@/lib/policies/types';
import { policyUi } from '@/lib/policies/ui';
import a from '@/app/app-document.module.css';
import p from '@/app/policy.module.css';

/** Support page, privacy policy or terms of an app, as visitors read it. Also Studio's preview. */
export function AppDocument({ view, locale, links }: { view: AppView; locale: PolicyLocale; links: ReadonlySet<AppKind> }) {
  const ui = appUi[locale], shared = policyUi[locale], { info, content: text, kind } = view, self = appPath(view.app, kind);
  const context: Context = { locale, seller: null, effective: view.effective && shared.date(view.effective), version: view.version, pending: [] };
  const mark = (line: string) => <MarkedText text={line} context={context} />;
  const others = appKinds.filter((other) => other !== kind && links.has(other)), home = productPages.includes(view.app) ? localePath(locale, appPath(view.app)) : null;
  const items = [...text.clauses.map(({ id, title }) => ({ id, title })), ...(view.history.length ? [{ id: 'history', title: shared.history }] : [])];
  return <article className={`${p.page} ${a.page}`} data-policy={`${view.app}-${kind}`} data-app-document={kind} data-policy-version={view.version} data-policy-status={view.status}>
    {view.status === 'draft' && <p className={p.draft} role="note"><strong>{shared.draftTitle}</strong> {ui.draftText}</p>}
    {view.status === 'earlier' && <p className={p.draft} role="note">{ui.oldText} <Link href={localePath(locale, self)}>{shared.oldLink}</Link>{view.origin && <> · <a href={view.origin} rel="noopener">{ui.origin}</a></>}</p>}
    {view.status === 'upcoming' && <p className={p.draft} role="note">{ui.upcomingNow}</p>}
    {view.upcoming && <p className={p.draft} role="note">{ui.upcoming(shared.date(view.upcoming.effective))} <Link href={localePath(locale, `${self}?version=${view.upcoming.version}`)}>{shared.upcomingLink}</Link></p>}
    <header className={`${p.head} ${a.head}`}>
      <p className={a.app}>{info.icon && <img src={info.icon} width={48} height={48} alt="" />}
        {home ? <Link href={home} aria-label={ui.back(info.name)}><span lang="en">{info.name}</span></Link> : <span lang="en">{info.name}</span>}</p>
      <h1>{text.title}</h1>
      <p>{mark(text.description)}</p>
      <dl className={p.dates}>
        <div><dt>{ui.dates[kind]}</dt><dd>{view.effective ? <time dateTime={view.effective}>{shared.date(view.effective)}</time> : ui.noDate}</dd></div>
        {view.first && kind !== 'support' && <div><dt>{ui.first}</dt><dd><time dateTime={view.first}>{shared.date(view.first)}</time></dd></div>}
        <div><dt>{ui.applies}</dt><dd>{ui.appliesTo(info)}</dd></div>
      </dl>
    </header>
    <section className={p.summary} aria-labelledby="summary"><h2 id="summary">{ui.summary[kind]}</h2><ul>{text.summary.map((line, n) => <li key={n}>{mark(line)}</li>)}</ul></section>
    <div className={p.columns}>
      <PolicyToc items={items} label={shared.contents} />
      <div className={p.body}>
        {text.clauses.map((clause) => <section key={clause.id} id={clause.id} aria-labelledby={`${clause.id}-title`} className={clause.id.startsWith('notice') ? a.notice : undefined}>
          <h2 id={`${clause.id}-title`}><a href={`#${clause.id}`}>{clause.title}</a></h2>
          {clause.id === 'faq' ? <Questions clause={clause} context={context} /> : clause.body.map((block, n) => <PolicyBlock key={n} block={block} context={context} />)}
        </section>)}
        {view.history.length > 0 && <section id="history" aria-labelledby="history-title" className={p.history}>
          <h2 id="history-title">{shared.history}</h2>
          <ul>{view.history.map((row) => <li key={row.version}>
            {row.version === view.version ? <span>{row.version}</span> : <Link href={localePath(locale, `${self}?version=${row.version}`)}>{row.version}</Link>}
            {' · '}{row.effective ? shared.date(row.effective) : ui.noDate}{' · '}{row.change}</li>)}</ul></section>}
        <nav className={`${p.others} ${a.others}`} aria-label={ui.related(info.name)}><ul>
          {home && <li><Link href={home}>{ui.back(info.name)}</Link></li>}
          {others.map((other) => <li key={other}><Link href={localePath(locale, appPath(view.app, other))}>{ui.kinds[other]}</Link></li>)}
          {info.store_url && <li><a href={info.store_url} target="_blank" rel="noopener">{ui.store}</a></li>}
          <li><a href={`mailto:${info.email}`}>{ui.email}</a></li></ul></nav>
      </div>
    </div>
  </article>;
}

/** The clause “faq”: each heading is a question, what follows it is the answer. */
function Questions({ clause, context }: { clause: Clause; context: Context }): ReactNode {
  const list: { q: string; a: Block[] }[] = [];
  for (const block of clause.body) { if (typeof block === 'object' && 'heading' in block) list.push({ q: block.heading, a: [] }); else (list.at(-1) ?? (list.push({ q: '', a: [] }), list[0])).a.push(block); }
  return <div className={a.faq}>{list.map(({ q, a: answer }, n) => q ? <details key={n}><summary><MarkedText text={q} context={context} /></summary><div>{answer.map((block, i) => <PolicyBlock key={i} block={block} context={context} />)}</div></details>
    : answer.map((block, i) => <PolicyBlock key={`${n}-${i}`} block={block} context={context} />))}</div>;
}
