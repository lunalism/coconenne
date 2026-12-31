import Link from 'next/link';
import { FooterAuth } from '@/components/footer-auth';
import { FooterStatus } from '@/components/footer-status';
import { SellerFooter } from '@/components/seller-footer';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { freeWorkbookPath } from '@/lib/i18n/free-links';
import { messages } from '@/lib/i18n/messages';
import { journalVisible } from '@/lib/journal';
import { policyPath, policySlugs } from '@/lib/policies';
import { japanLegalTitle } from '@/lib/policies/japan';
import { legalStatus } from '@/lib/policies/legal-server';
import { policyLinks } from '@/lib/policies/server';
import { ContentMark } from '@/components/content-mark';
import { siteCopy } from '@/lib/content/server';
import { faqCopy } from '@/lib/i18n/catalog/faq';
import { searchSettings } from '@/lib/seo/settings-server';
import { switchesFrom } from '@/lib/site/switches';
import s from '@/app/site.module.css';

/** Site footer on every page: the menu again, the store, information, and the saved seller details. */
/** Its links are not read ahead: they are on every page, and each would be a request of every visit. */
export async function SiteFooter({ locale }: { locale: Locale }) {
  const { nav, footer: t } = messages[locale].shell;
  const on = switchesFrom();
  const to = (href: string) => localePath(locale, href);
  // A policy is linked once it can be read in this language (lib/policies/server.ts); until then it is named as not ready.
  const [shown, site, legal, search] = await Promise.all([policyLinks(locale), siteCopy(locale), locale === 'ja' ? legalStatus() : null, searchSettings()]);
  const policyLabels = { terms: t.terms, privacy: t.privacy, refund: t.refund, license: t.license };
  return <footer className={s.footer}>
    <div className={s.footerTop}>
      <div>
        <Link className={s.brand} href={to('/')} prefetch={false}>coconenne<span className={s.brandDot}>.</span></Link>
        <p>{site.footerLine}</p>
        {/* The availability line describes the Korean storefront's products; other languages leave it out. */}
        {locale === defaultLocale && <FooterStatus />}
        <FooterAuth locale={locale} />
      </div>
      <div><h2>{t.explore}</h2><ul>
        <li><Link href={to('/apps/mellow')} prefetch={false} lang="en">{nav.mellow}</Link></li><li><Link href={to('/projects')} prefetch={false}>{nav.projects}</Link></li>
        {journalVisible() && <li><Link href={to('/journal')} prefetch={false} lang="en">{nav.journal}</Link></li>}
        <li><Link href={to('/about')} prefetch={false}>{nav.about}</Link></li>
      </ul></div>
      <div><h2>{t.store}</h2><ul>
        <li><Link href={to('/books')} prefetch={false}>{t.books}</Link></li><li><Link href={to('/diaries')} prefetch={false}>{t.diaries}</Link></li>
        <li><Link href={to(await freeWorkbookPath(locale))} prefetch={false}>{t.free}</Link></li>{on.visitor_login && <li><Link href={to('/library')} prefetch={false}>{nav.library}</Link></li>}
      </ul></div>
      <div><h2>{t.info}</h2><ul>
        {policySlugs.map((slug) => <li key={slug}>{shown[slug] ? <Link href={to(policyPath(slug))} prefetch={false}>{policyLabels[slug]}</Link>
          : <>{policyLabels[slug]} <span>({t.pending})</span></>}</li>)}
        {legal?.footer && <li><Link href={to('/legal')} prefetch={false} data-legal-link>{japanLegalTitle}</Link></li>}
        {search.faq && <li><Link href={to('/faq')} prefetch={false} data-faq-link>{faqCopy[locale].title}</Link></li>}
        <li><a href={site.contactUrl.startsWith('/') ? to(site.contactUrl) : site.contactUrl || '#seller'}>{t.contact}</a></li>
        {/* The one way in for people who bought here before the site moved to outside sales. */}
        {!on.visitor_login && on.library && on.member_login && <li><Link href={to('/library')} prefetch={false} data-earlier-orders>{t.earlier}</Link></li>}
      </ul></div>
      {site.social.length > 0 && <div><h2>{t.elsewhere}</h2><ul>{site.social.map((item) => <li key={item.url}><a href={item.url} target="_blank" rel="noopener">{item.name}</a></li>)}</ul></div>}
    </div>
    {/* Seller and support details saved in Studio (migrations 9 and 18); absent when unavailable. English and
        Japanese pages use their own labels and the English values that are saved. */}
    <ContentMark kinds={['site']} />
    <div id="seller" className={s.sellerBox} lang={locale}><SellerFooter locale={locale} /></div>
  </footer>;
}
