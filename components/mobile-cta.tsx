'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { defaultLocale, localePath, type Locale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/** Space kept clear above the bar, matching the scroll padding in app/base.css. */
const GAP_PX = 12;

/**
 * Phone homepage CTA bar “손글씨 교재 둘러보기” (shown by CSS on the F homepage at ≤ 650 px only).
 * It stays sticky at the bottom of the screen, but steps aside so it never covers the page's cards and buttons:
 * - `data-cta-clear`: hidden while that section is anywhere on screen (the hero with the free-workbook and
 *   featured-issue cards, the books and the diaries);
 * - `data-cta-clear-bottom`: hidden only while that element reaches into the strip the bar occupies (bar height
 *   + 12 px): the FUMIUNE “개발 이야기” button and the site footer, so the bar still ends the page below the notice.
 * Past them it returns as the way back to the books. Hidden means `visibility: hidden` (out of the tab order and
 * the accessibility tree) while keeping its place in the layout. It starts hidden: the page opens on the hero.
 */
export function MobileCta({ locale = defaultLocale }: { locale?: Locale }) {
  const pathname = usePathname();
  const bar = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    // Only the F homepage shows the bar (CSS); elsewhere there is nothing to watch.
    if (!document.querySelector('[data-concept="f"]')) return;
    const sections = [...document.querySelectorAll('[data-cta-clear]')];
    const controls = [...document.querySelectorAll('[data-cta-clear-bottom]')];
    if ((!sections.length && !controls.length) || typeof IntersectionObserver === 'undefined') { setHidden(false); return; }
    const onScreen = new Set<Element>();
    let inStrip = false;
    const update = () => setHidden(onScreen.size > 0 || inStrip);
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) onScreen.add(entry.target); else onScreen.delete(entry.target);
      }
      update();
    });
    for (const section of sections) observer.observe(section);
    // The strip is measured from the bar itself (its box stays in the layout while hidden), so it follows the bar's
    // real height, safe-area inset included.
    let frame = 0;
    const measure = () => {
      frame = 0;
      const strip = innerHeight - (bar.current?.getBoundingClientRect().height ?? 0) - GAP_PX;
      const next = controls.some((control) => {
        const box = control.getBoundingClientRect();
        return box.height > 0 && box.bottom > strip && box.top < innerHeight;
      });
      if (next !== inStrip) { inStrip = next; update(); }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(measure); };
    if (controls.length) {
      measure();
      addEventListener('scroll', schedule, { passive: true });
      addEventListener('resize', schedule);
    }
    return () => {
      observer.disconnect();
      removeEventListener('scroll', schedule);
      removeEventListener('resize', schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);
  return <div ref={bar} className={s.mobileBar} data-hidden={hidden || undefined}><Link href={localePath(locale, '/#books')}>{messages[locale].shell.mobileCta}</Link></div>;
}
