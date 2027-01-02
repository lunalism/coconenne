import 'server-only';
import type { Metadata } from 'next';
import { localeSettings, type Locale } from '@/lib/i18n/config';
import { currentAvailability, currentLocale } from '@/lib/i18n/server';
import { cardByName, cardPath, cardSize } from '@/lib/seo/cards';
import { publicImage } from '@/lib/seo/image';
import { indexingMode } from '@/lib/seo/indexing';
import { absoluteUrl, decide, type SeoPage } from '@/lib/seo/policy';
import { verificationNames, verifications } from '@/lib/seo/settings';
import { searchSettings } from '@/lib/seo/settings-server';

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
  /** The product's own picture instead of a card: any address the page shows it from (lib/seo/image.ts). Without a usable one the card stands. */
  picture?: { url: string; width: number; height: number; alt: string };
  ogType?: 'website' | 'article';
  /** Sharing text when it should differ from the search title and description (short titles for messenger previews). */
  social?: { title: string; description: string };
};

/**
 * Metadata of a public page from the central policy (lib/seo/policy.ts): absolute self-canonical, hreflang among
 * published equivalents only, robots from the fail-closed indexing switch, Open Graph and X card with absolute
 * production URLs. Uses the same publication answer as the page body (currentAvailability, once per render).
 */
export async function pageMetadata({ page, title, absoluteTitle, description, card, picture, ogType = 'website', social }: PageSeo): Promise<Metadata> {
  const [locale, availability, settings] = await Promise.all([currentLocale(), currentAvailability(), searchSettings()]);
  const decision = decide(page, locale, { mode: indexingMode(settings), publicLocales: availability.public });
  const text = oneLine(description);
  const fullTitle = social ? social.title : absoluteTitle ? title : `${title} · coconenne`;
  const shareText = social ? oneLine(social.description) : text;
  const image = card ? cardByName.get(card) : undefined;
  const shown = publicImage(picture?.url), images = picture && shown ? [{ ...picture, url: shown }] : image ? [{ url: absoluteUrl(cardPath(image.name)), width: cardSize.width, height: cardSize.height, alt: image.altIn?.[locale] ?? image.alt }] : undefined;
  const alternateLocale = decision.languages ? Object.keys(decision.languages).filter((code) => code !== 'x-default' && code !== localeSettings[locale].htmlLang)
    .map((code) => ogLocale[code as Locale]).filter(Boolean) : undefined;
  // The services look for their code on the first page of the site, whether or not search is open.
  const codes = page.kind === 'home' ? Object.fromEntries(verificationNames.flatMap((name) => (settings[name] ? [[verifications[name].meta, settings[name]]] : []))) : {};
  return {
    ...(Object.keys(codes).length ? { verification: { other: codes } } : {}),
    title: absoluteTitle ? { absolute: title } : title,
    description: text,
    alternates: { canonical: decision.canonical, ...(decision.languages ? { languages: decision.languages } : {}) },
    robots: { index: decision.robots.index, follow: decision.robots.follow },
    openGraph: {
      type: ogType, siteName: 'coconenne', url: decision.self, title: fullTitle, description: shareText,
      locale: ogLocale[locale], ...(alternateLocale?.length ? { alternateLocale } : {}), ...(images ? { images } : {}),
    },
    twitter: { card: images ? 'summary_large_image' : 'summary', title: fullTitle, description: shareText, ...(images ? { images } : {}) },
  };
}
