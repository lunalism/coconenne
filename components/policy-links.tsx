import Link from 'next/link';
import { localePath, type Locale } from '@/lib/i18n/config';
import { policyPath, type PolicySlug } from '@/lib/policies';
import { policyLinks } from '@/lib/policies/server';
import s from '@/app/site.module.css';

/** A short sentence with links to the policies that matter at this point. Nothing while those pages are not shown. */
export async function PolicyLinks({ locale, show, children }: { locale: Locale; show: readonly PolicySlug[]; children?: React.ReactNode }) {
  const titles = await policyLinks(locale);
  const slugs = show.filter((slug) => titles[slug]);
  if (slugs.length === 0) return null;
  return <div className={s.policyLinks} data-policy-links>
    {children && <p>{children}</p>}
    <ul>{slugs.map((slug) => <li key={slug}><Link href={localePath(locale, policyPath(slug))}>{titles[slug]}</Link></li>)}</ul>
  </div>;
}
