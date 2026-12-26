import Link from 'next/link';
import { localePath, type Locale } from '@/lib/i18n/config';
import { freeWorkbookPath } from '@/lib/i18n/free-links';
import { messages } from '@/lib/i18n/messages';
import { portfolio } from '@/lib/portfolio/copy';
import s from '@/app/site.module.css';

/** Workbooks, diaries and the free workbook share one menu entry; these tabs move between them at their own addresses. */
export async function StoreTabs({ locale, now }: { locale: Locale; now: 'books' | 'diaries' | 'free' }) {
  const [books, diaries, free] = portfolio[locale].tabs;
  const tabs = [{ key: 'books', href: '/books', label: books }, { key: 'diaries', href: '/diaries', label: diaries }, { key: 'free', href: await freeWorkbookPath(locale), label: free }];
  return <nav className={s.tabs} aria-label={messages[locale].shell.nav.books}>{tabs.map((tab) =>
    <Link key={tab.key} href={localePath(locale, tab.href)} aria-current={tab.key === now ? 'page' : undefined}>{tab.label}</Link>)}</nav>;
}
