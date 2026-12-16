'use client';

import { usePathname } from 'next/navigation';
import { localeCookie, localeCookieMaxAge, localeSettings, stripLocale, switchLocaleHref, type Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

/**
 * Header language links (approved header Option B): 한국어 | English | 日本語, always all visible, no dropdown,
 * flags or icon. Each label is written in its own language (lang/hreflang), so it gets its own typeface.
 *
 * Plain links to the same page in the other language: the path, query (product, filters) and fragment are kept.
 * The href rendered on the server carries the path only (identical on server and client); the query and fragment
 * are added from the live address when the pointer or focus reaches a link, before any click, middle-click or
 * copy. Choosing a language also stores it (cn_locale, one year), which is used only to open the bare home page
 * `/` in that language next time; any explicit address wins. Never shown with fewer than two languages.
 */
export function LanguageSwitcher({ current, enabled, label }: { current: Locale; enabled: readonly Locale[]; label: string }) {
  const pathname = stripLocale(usePathname());
  const withLocation = (event: { currentTarget: HTMLAnchorElement }, code: Locale) => {
    event.currentTarget.href = switchLocaleHref(code, pathname, window.location.search, window.location.hash);
  };
  const remember = (code: Locale) => {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${localeCookie}=${code}; Path=/; Max-Age=${localeCookieMaxAge}; SameSite=Lax${secure}`;
  };
  return <nav className={s.langs} aria-label={label}>
    <ul>{enabled.map((code) => {
      const { nativeName, htmlLang } = localeSettings[code];
      return <li key={code}>
        <a href={switchLocaleHref(code, pathname)} lang={htmlLang} hrefLang={htmlLang} aria-current={code === current ? 'true' : undefined}
          onPointerEnter={(event) => withLocation(event, code)} onFocus={(event) => withLocation(event, code)}
          onClick={(event) => { withLocation(event, code); remember(code); }}>
          <span>{nativeName}</span>
        </a>
      </li>;
    })}</ul>
  </nav>;
}
