import Link from 'next/link';
import { FooterAuth } from '@/components/footer-auth';
import { FooterStatus } from '@/components/footer-status';
import { SellerFooter } from '@/components/seller-footer';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { freeWorkbookPath } from '@/lib/i18n/free-links';
import { messages } from '@/lib/i18n/messages';
import { journalVisible } from '@/lib/journal';
import { policyPath, policySlugs } from '@/lib/policies';
import { policyLinks } from '@/lib/policies/server';
import { github } from '@/lib/portfolio/copy';
import { switchesFrom } from '@/lib/site/switches';
import s from '@/app/site.module.css';

/** Site footer on every page: the menu again, the store, information, and the saved seller details. */
export async function SiteFooter({ locale }: { locale: Locale }) {
  const { nav, footer: t } = messages[locale].shell;
  const on = switchesFrom();
  const to = (href: string) => localePath(locale, href);
  // A policy is linked once it can be read in this language (lib/policies/server.ts); until then it is named as not ready.
  const shown = await policyLinks(locale);
  const policyLabels = { terms: t.terms, privacy: t.privacy, refund: t.refund, license: t.license };
  return <footer className={s.footer}>
    <div className={s.footerTop}>
      <div>
        <Link className={s.brand} href={to('/')}>coconenne<span className={s.brandDot}>.</span></Link>
        <p>{t.line}</p>
        {/* The availability line describes the Korean storefront's products; other languages leave it out. */}
        {locale === defaultLocale && <FooterStatus />}
        <FooterAuth locale={locale} />
      </div>
      <div><h2>{t.explore}</h2><ul>
        <li><Link href={to('/apps/mellow')} lang="en">{nav.mellow}</Link></li><li><Link href={to('/projects')}>{nav.projects}</Link></li>
        {journalVisible() && <li><Link href={to('/journal')} lang="en">{nav.journal}</Link></li>}
        <li><Link href={to('/about')}>{nav.about}</Link></li>
      </ul></div>
      <div><h2>{t.store}</h2><ul>
        <li><Link href={to('/books')}>{t.books}</Link></li><li><Link href={to('/diaries')}>{t.diaries}</Link></li>
        <li><Link href={to(await freeWorkbookPath(locale))}>{t.free}</Link></li>{on.visitor_login && <li><Link href={to('/library')}>{nav.library}</Link></li>}
      </ul></div>
      <div><h2>{t.info}</h2><ul>
        {policySlugs.map((slug) => <li key={slug}>{shown[slug] ? <Link href={to(policyPath(slug))}>{policyLabels[slug]}</Link>
          : <>{policyLabels[slug]} <span>({t.pending})</span></>}</li>)}
        <li><a href="#seller">{t.contact}</a></li>
        {/* The one way in for people who bought here before the site moved to outside sales. */}
        {!on.visitor_login && on.library && on.member_login && <li><Link href={to('/library')} data-earlier-orders>{t.earlier}</Link></li>}
      </ul></div>
      <div><h2>{t.elsewhere}</h2><ul><li><a href={github} target="_blank" rel="noopener">GitHub</a></li></ul></div>
    </div>
    {/* Seller and support details saved in Studio (migrations 9 and 18); absent when unavailable. English pages use English
        labels and the English values that are saved; Japanese keeps the Korean block until it has a reviewed translation. */}
    <div id="seller" className={s.sellerBox} lang={locale === 'en' ? 'en' : 'ko'}><SellerFooter locale={locale} /></div>
  </footer>;
}
