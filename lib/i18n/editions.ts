// Workbook editions and their languages (i18n Phase 1). Pure module; relative imports only, for node --test.
//
// Five independent ideas (architecture report §H):
//   storefront locale   the language of the page the visitor reads (lib/i18n/config.ts)
//   learning language   what the workbook teaches (ja = Japanese handwriting, ko = Korean handwriting)
//   explanation language the language of the instructions inside the PDF
//   PDF languages        every language printed in the file
//   currency             how it would be sold (KRW only today; prices come only from Supabase products rows)
// A storefront locale never changes which edition a link, order or download refers to. Each edition is its own
// product identity (slug); editions of the same series in other explanation languages are separate products.
import type { Locale } from './config.ts';

export type Language = 'ko' | 'en' | 'ja';

/**
 * - sale: a real storefront product (the existing Korean-explained Japanese workbooks; price and availability
 *   still come only from the published Supabase row).
 * - preview: the owner's files exist and the covers are approved for preview, but the edition is not registered,
 *   priced, downloadable or purchasable. Shown with a "not yet available" label only.
 * - planned: no files exist. Never shown as a product; at most mentioned as coming later.
 */
export type EditionStatus = 'sale' | 'preview' | 'planned';

export type Edition = {
  /** Stable edition id. For sale editions this is the product slug prefix used by the existing pages. */
  id: string;
  series: 'bimoji' | 'korean-handwriting';
  learning: Language;
  explanation: Language;
  pdfLanguages: readonly Language[];
  currency: 'KRW';
  status: EditionStatus;
};

export const editions = {
  /** 365일 일본어 바른 글씨 습관 + the free workbook: Japanese handwriting, explained in Korean (DEC-037). */
  'bimoji-ko': { id: 'bimoji-ko', series: 'bimoji', learning: 'ja', explanation: 'ko', pdfLanguages: ['ja', 'ko'], currency: 'KRW', status: 'sale' },
  /**
   * Beautiful Korean Handwriting + 365 Days of Beautiful Korean Handwriting: Korean handwriting, explained in
   * English. 13 PDFs in the owner's folder (Base Lang = ENG: the free workbook v1.1, the 12 monthly issues v1.0). Not registered as products; no price.
   */
  'korean-handwriting-en': { id: 'korean-handwriting-en', series: 'korean-handwriting', learning: 'ko', explanation: 'en', pdfLanguages: ['ko', 'en'], currency: 'KRW', status: 'preview' },
  /**
   * 365日、韓国語の手書き練習 + はじめての30日間: the same series explained in Japanese. 13 PDFs in the owner's folder
   * (Base Lang = JPN), sold on the outside store. January and the free workbook have Japanese covers; the files of the
   * other months carry the English edition's cover.
   */
  'korean-handwriting-ja': { id: 'korean-handwriting-ja', series: 'korean-handwriting', learning: 'ko', explanation: 'ja', pdfLanguages: ['ko', 'ja'], currency: 'KRW', status: 'preview' },
} as const satisfies Record<string, Edition>;

export type EditionId = keyof typeof editions;

/**
 * The workbook line each storefront features on its homepage. Future non-Korean locales default to the Korean
 * series explained in their own language. This is a presentation choice: every edition stays reachable from any
 * locale, and nothing here makes an edition available.
 */
export const featuredEdition: Record<Locale, EditionId> = {
  ko: 'bimoji-ko',
  en: 'korean-handwriting-en',
  ja: 'korean-handwriting-ja',
};

/**
 * Covers a storefront may show for a featured edition, and whether each is that edition's own cover.
 * A planned edition has no covers of its own; it may show another edition's cover only with a visible label
 * naming that other edition (sampleOf), never as its own.
 */
export function editionCovers(id: EditionId): { from: EditionId; own: boolean } | null {
  const edition: Edition = editions[id];
  if (edition.status !== 'planned') return { from: id, own: true };
  const sibling = (Object.values(editions) as Edition[]).find((other) => other.series === edition.series && other.status !== 'planned');
  return sibling ? { from: sibling.id as EditionId, own: false } : null;
}

/**
 * Storefront languages a preview edition is shown for (i18n Phase 2). Its preview pages exist only while one of these
 * languages is served to the request (public or previewed, lib/i18n/availability.ts); otherwise they are 404 in every
 * language, Korean included, so a Korean-only deployment shows nothing of it.
 */
export const editionAudience: Partial<Record<EditionId, readonly Locale[]>> = {
  'korean-handwriting-en': ['en', 'ja'],
  'korean-handwriting-ja': ['ja'],
};

/** Whether an edition's pages may be served: sale editions always; preview editions only for their audience. */
export function editionServed(id: EditionId, served: readonly Locale[]): boolean {
  const edition: Edition = editions[id];
  if (edition.status === 'sale') return true;
  if (edition.status === 'planned') return false;
  return (editionAudience[id] ?? []).some((code) => served.includes(code));
}

/** Only sale editions may link to a product page, price, checkout or download. */
export const canSell = (id: EditionId) => editions[id].status === 'sale';

/**
 * Korean Handwriting monthly issues, from the owner's v1.0 English-edition catalog (product_catalog.json in the
 * Website Assets zip; page counts and SHA-256 recorded in docs/VALIDATION.md). Place names are those printed on
 * each cover. Display data only: no price, no file, no download.
 */
const places = ['Seoul', 'Jeonju', 'Jeju', 'Jinhae', 'Boseong', 'Suncheon', 'Gangneung', 'Busan', 'Gyeongju', 'Sokcho', 'Suwon', 'Pyeongchang'] as const;
const koreanPages = [95, 86, 95, 92, 95, 92, 95, 95, 92, 95, 92, 95] as const;

export type KoreanIssue = { month: number; place: (typeof places)[number]; pages: number; cover: string };

export const koreanIssues: readonly KoreanIssue[] = places.map((place, index) => ({
  month: index + 1,
  place,
  pages: koreanPages[index],
  cover: `/covers/korean-handwriting-en-${String(index + 1).padStart(2, '0')}.jpg`,
}));

export const koreanFreeWorkbook = { pages: 83, days: 30, cover: '/covers/korean-handwriting-en-free.jpg' } as const;

/** Issues starting with the current month in Asia/Seoul (same rule as the Korean storefront). */
export function koreanIssuesFromThisMonth(now = new Date(), count = 3) {
  const month = Number(new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'Asia/Seoul' }).format(now));
  return Array.from({ length: count }, (_, offset) => koreanIssues[(month - 1 + offset) % koreanIssues.length]);
}
