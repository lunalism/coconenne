'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useNavSection } from '@/components/nav-section';
import { defaultLocale, localePath, stripLocale, type Locale } from '@/lib/i18n/config';
import { messages } from '@/lib/i18n/messages';
import { navCurrent } from '@/lib/portfolio/nav';
import s from '@/app/site.module.css';

/**
 * Main navigation: independent pages only, no anchors. Wide screens show the links in the middle and the languages, 내
 * 서재 and the operator link at the end; narrower ones show a “메뉴” disclosure button (aria-expanded) that opens all of
 * it as a panel. Escape or an outside click closes it and focus returns to the button.
 * 내 서재 always points at /library, which sends signed-out visitors to
 * /login?next=%2Flibrary on the server. An operator link (스튜디오) follows 내 서재 only when the
 * server passes one (MainNav, active grant). Nothing is passed otherwise, so other visitors' pages carry
 * no trace of it; the destination still authorizes and requires MFA on its own.
 * `journal`: only when an article is published (lib/journal.ts). `children`: the language links.
 */
export function SiteNav({ operator, locale = defaultLocale, journal = false, library = true, children }: { operator?: { href: string; label: string }; locale?: Locale; journal?: boolean; library?: boolean; children?: ReactNode }) {
  const shell = messages[locale].shell;
  // Locale-independent path (/en/books → /books; also the internal /ko prefix a server render may see), so the
  // server and browser agree and the current-page logic is the same in every language.
  const pathname = stripLocale(usePathname());
  const section = useNavSection(pathname);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
    };
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onPointer); };
  }, [open]);

  // Current route from the path only (never from a query such as /login?next=/library). A database product page
  // (/products/<slug>) names its catalog with <NavSection>.
  const item = (href: string, label: string, lang?: string) => <li key={href}>
    <Link href={localePath(locale, href)} prefetch={false} lang={lang} aria-current={navCurrent(href, pathname, section)} onClick={() => setOpen(false)}>{label}</Link>
  </li>;
  const { nav } = shell;
  return <nav ref={root} className={s.nav} aria-label={shell.navLabel}>
    <button ref={toggle} type="button" className={s.menuToggle} aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
      {/* Japanese hides the label on the narrowest phones; it is still read out. */}
      <span aria-hidden className={s.menuIcon} /><span className={s.menuLabel}>{shell.menu}</span>
    </button>
    <div id={listId} className={s.navPanel} data-open={open || undefined}>
      <ul className={s.navList}>
        {item('/apps/mellow', nav.mellow, 'en')}{item('/projects', nav.projects)}{item('/books', nav.books)}
        {journal && item('/journal', nav.journal, 'en')}{item('/about', nav.about)}
      </ul>
      <div className={s.navSide}>{children}{(library || operator) && <ul className={s.navUtility}>{library && item('/library', nav.library)}{operator && item(operator.href, operator.label)}</ul>}</div>
    </div>
  </nav>;
}
