import '@mantine/core/styles.css';
import '../fonts.css';
import '../base.css';
import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FooterAuth } from '@/components/footer-auth';
import { FooterStatus } from '@/components/footer-status';
import { SellerFooter } from '@/components/seller-footer';
import { HeaderAuth } from '@/components/header-auth';
import { LanguageSwitcher } from '@/components/language-switcher';
import { MobileCta } from '@/components/mobile-cta';
import { NavigationProgress } from '@/components/navigation-progress';
import { VisitorTracker } from '@/components/visitor-tracker';
import { trackingConfig } from '@/lib/analytics/server';
import { MainNav } from '@/components/site-nav-server';
import { switcherLocales } from '@/lib/i18n/availability';
import { defaultLocale, localePath, localeSettings } from '@/lib/i18n/config';
import { googleFontsCss, googleFontsFiles, kleeOneStylesheet, pretendardFiles } from '@/lib/i18n/fonts';
import { currentAvailability, currentMessages } from '@/lib/i18n/server';
import { siteOrigin } from '@/lib/supabase/config';
import { theme } from '@/components/theme';
import s from '../site.module.css';

// Canonical URLs (alternates.canonical on catalog and product pages) resolve against the configured origin.
const origin = (() => { try { return siteOrigin(); } catch { return null; } })();

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await currentMessages();
  return {
    ...(origin ? { metadataBase: new URL(origin) } : {}),
    title: { default: t.meta.title, template: '%s · coconenne' },
    description: t.meta.description,
    // Unchanged in i18n Phase 1: nothing is indexed (no SEO indexing changes; English and Japanese are previews).
    robots: { index: false, follow: false },
  };
}

// viewport-fit=cover lets env(safe-area-inset-*) work; base.css and the footer, notice and mobile CTA pad for it.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

/**
 * Root layout for every page, in every storefront language (app/[locale]; Korean is served at the unprefixed
 * URLs through the proxy rewrite). Route handlers (/api, /auth) live outside this tree.
 */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await currentMessages();
  // Public languages (plus local review previews and the previewed page's own language); with Korean alone the
  // language links are not rendered at all.
  const enabled = switcherLocales(await currentAvailability(), locale);
  const switcher = enabled.length > 0;
  const klee = kleeOneStylesheet(locale, switcher);
  const analytics = trackingConfig();
  const home = localePath(locale, '/');
  return <html lang={localeSettings[locale].htmlLang} {...mantineHtmlProps}>
    <head>
      <ColorSchemeScript forceColorScheme="light" />
      {/* Fonts (lib/i18n/fonts.ts, DEC-083): Pretendard from its pinned CDN, Klee One from Google Fonts. */}
      <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
      {[pretendardFiles[400], pretendardFiles[500], pretendardFiles[600]].map((href) =>
        <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />)}
      {klee && <>
        <link rel="preconnect" href={googleFontsCss} />
        <link rel="preconnect" href={googleFontsFiles} crossOrigin="anonymous" />
        <link rel="stylesheet" href={klee} />
      </>}
    </head>
    <body>
      <MantineProvider theme={theme} forceColorScheme="light">
        {/* useSearchParams inside: its own Suspense boundary so static rendering is unaffected. */}
        <Suspense fallback={null}><NavigationProgress locale={locale} /></Suspense>
        {/* Visitor analytics (Umami): off unless COCONENNE_ANALYTICS_TRACKING=1 and its settings are valid (DEC-050). */}
        {analytics && <VisitorTracker config={analytics} />}
        <a className={s.skip} href="#main">{t.shell.skip}</a>
        <header className={s.header}>
          <div className={s.headerInner} data-langs={switcher || undefined}>
            <Link className={s.brand} href={home}>coconenne<span className={s.brandDot}>.</span></Link>
            {switcher && <LanguageSwitcher current={locale} enabled={enabled} label={t.shell.languages} />}
            <div className={s.headerEnd}>
              <MainNav locale={locale} />
              <HeaderAuth locale={locale} />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={s.shell}>{children}</main>
        {/* data-cta-clear-bottom: the phone homepage CTA bar steps aside while footer content is in its strip. */}
        <footer className={s.footer} data-cta-clear-bottom>
          <div>
            <Link className={s.brand} href={home}>coconenne<span className={s.brandDot}>.</span></Link>
            <p className={s.homeOnly}>{t.shell.footerTagline}</p>
          </div>
          {/* The availability line describes the Korean storefront's products; other languages leave it out. */}
          {locale === defaultLocale && <FooterStatus className={s.innerFooterNote} />}
          <div>
            <div className={s.homeOnly}><Link href={localePath(locale, '/#about')}>{t.shell.footerAbout}</Link> · <Link href={localePath(locale, '/books')}>{t.shell.footerBooks}</Link></div>
            {locale === defaultLocale && <FooterStatus className={s.homeOnly} />}
            <FooterAuth locale={locale} />
          </div>
          {/* Seller and support details saved in Studio (migration 9); absent when unavailable. Korean in every
              storefront language until a reviewed translation of the legal identification exists. */}
          {locale === defaultLocale ? <SellerFooter /> : <div lang="ko" className={s.contents}><SellerFooter /></div>}
        </footer>
        <div className={s.placeholderFooter}>{t.shell.placeholderNote}</div>
        <MobileCta locale={locale} />
      </MantineProvider>
    </body>
  </html>;
}
