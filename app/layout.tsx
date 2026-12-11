import '@mantine/core/styles.css';
import './base.css';
import { ColorSchemeScript, MantineProvider, mantineHtmlProps } from '@mantine/core';
import type { Metadata } from 'next';
import Link from 'next/link';
import { theme } from '@/components/theme';
import { demoEnabled } from '@/lib/demo/mode';
import s from './site.module.css';

export const metadata: Metadata = {
  title: { default: 'coconenne · 손으로 쓰는 시간', template: '%s · coconenne' },
  description: '계절의 문장을 따라 쓰는 일본어 손글씨 교재와 FUMIUNE 개발 이야기.',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ko" {...mantineHtmlProps}>
    <head><ColorSchemeScript forceColorScheme="light" /></head>
    <body>
      <MantineProvider theme={theme} forceColorScheme="light">
        <a className={s.skip} href="#main">본문 바로가기</a>
        <header className={s.header}>
          <div className={s.headerInner}>
            <Link className={s.brand} href="/">coconenne<span className={s.brandDot}>.</span></Link>
            <nav className={s.nav} aria-label="주 메뉴">
              <Link href="/books">손글씨 교재</Link>
              <Link className={s.secondaryNav} href="/samples">무료 체험</Link>
              <Link className={`${s.homeOnly} ${s.secondaryNav}`} href="/#journal">글씨 이야기</Link>
              <Link href="/fonts/fumiune">FUMIUNE</Link>
              <Link className={s.libraryLink} href="/library">내 서재 <span aria-hidden>↗</span></Link>
            </nav>
          </div>
        </header>
        <main id="main" tabIndex={-1} className={s.shell}>{children}</main>
        <footer className={s.footer}>
          <div>
            <Link className={s.brand} href="/">coconenne<span className={s.brandDot}>.</span></Link>
            <p className={s.homeOnly}>쓰는 즐거움, 글자가 되는 이야기.</p>
          </div>
          <p className={s.innerFooterNote}>로컬 프로토타입 · 교재, 가격, 거래 및 통계는 모두 합성 예시입니다.</p>
          <div>
            <div className={s.homeOnly}><Link href="/#about">브랜드 소개</Link> · <Link href="/books">교재 안내</Link></div>
            <p className={s.homeOnly}>로컬 데모 · 실제 주문 및 결제는 진행되지 않습니다.</p>
            {demoEnabled() ? <Link href="/demo/login">데모 로그인</Link> : <Link href="/login">로그인</Link>}
          </div>
        </footer>
        <div className={s.demoFooter}>표지와 내지는 디자인 시안용입니다. 실제 교재와 가격은 확정 후 반영합니다.</div>
        <div className={s.mobileBar}><Link href="/#books">손글씨 교재 둘러보기</Link></div>
      </MantineProvider>
    </body>
  </html>;
}
