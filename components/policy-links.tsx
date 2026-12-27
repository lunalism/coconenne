import Link from 'next/link';
import { localePath, type Locale } from '@/lib/i18n/config';
import { currentPolicy, isPolicyLocale, policyPath, policyShown, type PolicySlug } from '@/lib/policies';
import s from '@/app/site.module.css';

/** A short sentence with links to the policies that matter at this point. Nothing while those pages are not shown. */
export function PolicyLinks({ locale, show, children }: { locale: Locale; show: readonly PolicySlug[]; children?: React.ReactNode }) {
  if (!isPolicyLocale(locale)) return null;
  const slugs = show.filter((slug) => policyShown(slug, locale));
  if (slugs.length === 0) return null;
  return <div className={s.policyLinks} data-policy-links>
    {children && <p>{children}</p>}
    <ul>{slugs.map((slug) => <li key={slug}><Link href={localePath(locale, policyPath(slug))}>{currentPolicy(slug)!.text[locale].title}</Link></li>)}</ul>
  </div>;
}
