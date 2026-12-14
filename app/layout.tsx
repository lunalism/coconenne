import '@mantine/core/styles.css';
import './base.css';
import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';
import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { FooterAuth } from '@/components/footer-auth';
import { FooterStatus } from '@/components/footer-status';
import { SellerFooter } from '@/components/seller-footer';
import { HeaderAuth } from '@/components/header-auth';
import { MobileCta } from '@/components/mobile-cta';
import { NavigationProgress } from '@/components/navigation-progress';
import { VisitorTracker } from '@/components/visitor-tracker';
import { trackingConfig } from '@/lib/analytics/server';
import { MainNav } from '@/components/site-nav-server';
import { siteOrigin } from '@/lib/supabase/config';
import { theme } from '@/components/theme';
import { pretendard } from '@/lib/typography';
import s from './site.module.css';

// Canonical URLs (alternates.canonical on catalog and product pages) resolve against the configured origin.
const origin = (() => { try { return siteOrigin(); } catch { return null; } })();

export const metadata: Metadata = {
  ...(origin ? { metadataBase: new URL(origin) } : {}),
  title: { default: 'coconenne · 손으로 쓰는 시간', template: '%s · coconenne' },
  description: '계절의 문장을 따라 쓰는 일본어 손글씨 교재와 FUMIUNE 개발 이야기.',
  robots: { index: false, follow: false },
};

// viewport-fit=cover lets env(safe-area-inset-*) work; base.css and the footer, notice and mobile CTA pad for it.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function Layout({ children }: { children: React.ReactNode }) {
  const analytics = trackingConfig();
  return <html lang="ko" className={pretendard.variable} {...mantineHtmlProps}>
    <head><ColorSchemeScript forceColorScheme="light" /></head>
    <body>
      <MantineProvider theme={theme} forceColorScheme="light">
        {/* useSearchParams inside: its own Suspense boundary so static rendering is unaffected. */}
        <Suspense fallback={null}><NavigationProgress /></Suspense>
        {/* Visitor analytics (Umami): off unless COCONENNE_ANALYTICS_TRACKING=1 and its settings are valid (DEC-050). */}
        {analytics && <VisitorTracker config={analytics} />}
        <a className={s.skip} href="#main">본문 바로가기</a>
        <header className={s.header}>
          <div className={s.headerInner}>
            <Link className={s.brand} href="/">coconenne<span className={s.brandDot}>.</span></Link>
            <div className={s.headerEnd}>
              <MainNav />
              <HeaderAuth />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={s.shell}>{children}</main>
        {/* data-cta-clear-bottom: the phone homepage CTA bar steps aside while footer content is in its strip. */}
        <footer className={s.footer} data-cta-clear-bottom>
          <div>
            <Link className={s.brand} href="/">coconenne<span className={s.brandDot}>.</span></Link>
            <p className={s.homeOnly}>쓰는 즐거움, 글자가 되는 이야기.</p>
          </div>
          <FooterStatus className={s.innerFooterNote} />
          <div>
            <div className={s.homeOnly}><Link href="/#about">브랜드 소개</Link> · <Link href="/books">교재 안내</Link></div>
            <FooterStatus className={s.homeOnly} />
            <FooterAuth />
          </div>
          {/* Seller and support details saved in Studio (migration 9); absent when unavailable. */}
          <SellerFooter />
        </footer>
        <div className={s.placeholderFooter}>‘글씨 옆의 작은 이야기’는 콘텐츠 구성 예시이며, FUMIUNE 문구는 시스템 글꼴로 표시한 배치 예시입니다.</div>
        <MobileCta />
      </MantineProvider>
    </body>
  </html>;
}
