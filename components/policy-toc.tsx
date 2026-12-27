import p from '@/app/policy.module.css';

/** Contents of a policy: beside the text on wide screens, folded above it on narrow ones. Plain #links, no script. */
export function PolicyToc({ items, label }: { items: readonly { id: string; title: string }[]; label: string }) {
  const list = <ol>{items.map((item) => <li key={item.id}><a href={`#${item.id}`}>{item.title}</a></li>)}</ol>;
  return <div className={p.toc} data-policy-toc>
    <nav className={p.tocWide} aria-label={label}><p>{label}</p>{list}</nav>
    <details className={p.tocNarrow}><summary>{label}</summary><nav aria-label={label}>{list}</nav></details>
  </div>;
}
