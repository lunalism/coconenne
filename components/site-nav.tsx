'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useNavSection } from '@/components/nav-section';
import { defaultLocale, localePath, stripLocale, type Locale } from '@/lib/i18n/config';
import { messages, type Messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

type NavLabels = Messages['shell']['nav'];

const links = (labels: NavLabels, freeHref: string) => [
  { href: freeHref, label: labels.freeWorkbook },
  { href: '/books', label: labels.books },
  { href: '/diaries', label: labels.diaries },
  { href: '/fonts/fumiune', label: labels.fonts },
  { href: '/library', label: labels.library, library: true },
] as const;

/**
 * Main navigation. Wide screens show the links inline; narrow screens show a
 * “메뉴” disclosure button (aria-expanded) that opens the same list as a
 * panel. Escape or an outside click closes it and focus returns to the button.
 * 내 서재 always points at /library, which sends signed-out visitors to
 * /login?next=%2Flibrary on the server. An operator link (스튜디오) follows 내 서재 only when the
 * server passes one (MainNav, active grant). Nothing is passed otherwise, so other visitors' pages carry
 * no trace of it; the destination still authorizes and requires MFA on its own.
 */
/** freeHref: the free workbook this storefront features (locale-independent path; default the Korean free workbook). */
export function SiteNav({ operator, locale = defaultLocale, freeHref = '/free-workbook' }: { operator?: { href: string; label: string }; locale?: Locale; freeHref?: string }) {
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

  // Current route from the path only (never from a query such as /login?next=/library): the page itself
  // is aria-current="page"; a page inside a section (an issue under /books) marks the section "true".
  // A database product page (/products/<slug>) names its catalog with <NavSection>.
  const current = (href: string) => pathname === href ? 'page' : pathname.startsWith(`${href}/`) || section === href ? 'true' : undefined;
  return <nav ref={root} className={s.nav} aria-label={shell.navLabel}>
    <button ref={toggle} type="button" className={s.menuToggle} aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)}>
      {/* English and Japanese wrap the label so the narrowest phones can show the icon alone (label still read out). */}
      <span aria-hidden className={s.menuIcon} />{locale === defaultLocale ? shell.menu : <span className={s.menuLabel}>{shell.menu}</span>}
    </button>
    <ul id={listId} className={s.navList} data-open={open || undefined}>
      {[...links(shell.nav, freeHref), ...(operator ? [operator] : [])].map((link) => <li key={link.href}>
        <Link href={localePath(locale, link.href)} className={'library' in link ? s.libraryLink : undefined} aria-current={current(link.href)}
          onClick={() => setOpen(false)}>
          {link.label}{'library' in link && <span aria-hidden>↗</span>}
        </Link>
      </li>)}
    </ul>
  </nav>;
}
