import { PolicyBlock } from '@/components/policy-article';
import type { SellerValues } from '@/lib/commerce/seller';
import { policySeller } from '@/lib/policies/content';
import type { PolicyView } from '@/lib/policies/view';
import { policyUi } from '@/lib/policies/ui';
import p from '@/app/policy.module.css';

/** 特定商取引法に基づく表記 as a list of items, as Japanese readers expect it. Also Studio's preview. */
export function JapanLegalArticle({ view, seller, pending = [], draft = false }: { view: PolicyView; seller: SellerValues | null; pending?: readonly string[]; draft?: boolean }) {
  const ui = policyUi.ja, effective = view.effective && ui.date(view.effective);
  const context = { locale: 'ja' as const, seller: policySeller(seller, view.identity), effective, version: view.version, pending };
  return <article className={p.page} lang="ja" data-japan-legal={draft ? 'draft' : 'published'}>
    {draft && <p className={p.draft} role="note"><strong>{ui.draftTitle}</strong> まだ公開していません。</p>}
    <header className={p.head}><h1>{view.content.title}</h1><p>{view.content.description}</p></header>
    <dl className={p.seller}>{view.content.clauses.map((clause) => <div key={clause.id} data-legal-row={clause.id}><dt>{clause.title}</dt>
      <dd>{clause.body.map((block, n) => <PolicyBlock key={n} block={block} context={context} />)}</dd></div>)}</dl>
    {effective && <p className={p.missing}>{`${ui.effective}：${effective}`}</p>}
  </article>;
}
