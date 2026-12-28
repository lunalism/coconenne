import 'server-only';
import type { Metadata } from 'next';
import { localeSettings, type Locale } from '@/lib/i18n/config';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';
import { cardByName, cardPath, cardSize } from '@/lib/seo/cards';
import { indexingMode } from '@/lib/seo/indexing';
import { absoluteUrl, decide, type SeoPage } from '@/lib/seo/policy';

/** Open Graph locale per storefront language. */
const ogLocale: Record<Locale, string> = { ko: 'ko_KR', en: 'en_US', ja: 'ja_JP' };

/** One line, no runs of spaces: descriptions come from catalog text that may contain line breaks. */
export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

export type PageSeo = {
  page: SeoPage;
  /** Page title without the site name (the layout template adds “ · coconenne”), unless `absoluteTitle`. */
  title: string;
  absoluteTitle?: boolean;
  description: string;
  /** Social card (lib/seo/cards.ts), chosen by the page; null: no image (a plain summary card). */
  card: string | null;
  ogType?: 'website' | 'article';
  /** Sharing text when it should differ from the search title and description (short titles for messenger previews). */
  social?: { title: string; description: string };
};

/**
 * Metadata of a public page from the central policy (lib/seo/policy.ts): absolute self-canonical, hreflang among
 * published equivalents only, robots from the fail-closed indexing switch, Open Graph and X card with absolute
 * production URLs. Uses the same publication answer as the page body (currentAvailability, once per render).
 */
export async function pageMetadata({ page, title, absoluteTitle, description, card, ogType = 'website', social }: PageSeo): Promise<Metadata> {
  const [locale, availability] = await Promise.all([currentLocale(), currentAvailability()]);
  const decision = decide(page, locale, { mode: indexingMode(), publicLocales: availability.public });
  const text = oneLine(description);
  const fullTitle = social ? social.title : absoluteTitle ? title : `${title} · coconenne`;
  const shareText = social ? oneLine(social.description) : text;
  const image = card ? cardByName.get(card) : undefined;
  const images = image ? [{ url: absoluteUrl(cardPath(image.name)), width: cardSize.width, height: cardSize.height, alt: image.altIn?.[locale] ?? image.alt }] : undefined;
  const alternateLocale = decision.languages ? Object.keys(decision.languages).filter((code) => code !== 'x-default' && code !== localeSettings[locale].htmlLang)
    .map((code) => ogLocale[code as Locale]).filter(Boolean) : undefined;
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description: text,
    alternates: { canonical: decision.canonical, ...(decision.languages ? { languages: decision.languages } : {}) },
    robots: { index: decision.robots.index, follow: decision.robots.follow },
    openGraph: {
      type: ogType, siteName: 'coconenne', url: decision.canonical, title: fullTitle, description: shareText,
      locale: ogLocale[locale], ...(alternateLocale?.length ? { alternateLocale } : {}), ...(images ? { images } : {}),
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title: fullTitle, description: shareText, ...(images ? { images } : {}) },
  };
}
