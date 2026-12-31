// Structured data (JSON-LD, schema.org) for public storefront pages. SEO Phase 3 (DEC-088). Pure module: relative
// imports only, so node --test can load it; the server side (which page, which language, publication) is in
// lib/seo/structured-data.tsx.
//
// Rules (docs/SEO.md “Structured data”):
// - Describe only what the page visibly says, from verified data (catalog, owner files, published catalog_sale rows).
// - Never invent: no author, ISBN, rating, review, award, date, social profile, price or availability. An Offer exists
//   only for a product that can be bought now, at the price, in the currency and at the seller the page shows. Free workbooks say
//   isAccessibleForFree instead of a zero-price Offer.
// - Stable absolute @id values: one Organization and one WebSite for every language; one entity per product or
//   workbook (its identity, not the storefront language), one WebPage per canonical URL.
// - Serialized with every “<”, “>”, “&” and line separator escaped, so text from the database can never end the
//   script element (serializeJsonLd).
import { currencies, type Currency } from '../commerce/offers.ts';
import { pictures, type Picture } from '../portfolio/assets.ts';
import { absoluteUrl, canonicalOrigin } from './policy.ts';

const largest = (picture: Picture) => Object.values(picture.webp).at(-1)!;

export type Node = { [key: string]: Json | undefined };
type Json = string | number | boolean | null | Json[] | { [key: string]: Json | undefined };

export const ids = {
  organization: `${canonicalOrigin}/#organization`,
  website: `${canonicalOrigin}/#website`,
  logo: `${canonicalOrigin}/#logo`,
  chris: `${canonicalOrigin}/about#chris`,
} as const;

/** @id of the WebPage at a canonical URL. */
export const pageId = (canonical: string) => `${canonical}#webpage`;
/**
 * @id of a product or workbook: the path of its own public landing page, the same from every language (Korean
 * products and workbooks: the unprefixed page; the English-explained editions: their /en page).
 */
export const entityId = (path: string, kind: 'workbook' | 'product' | 'typeface' | 'app') => `${absoluteUrl(path)}#${kind}`;
export const faqId = (canonical: string) => `${canonical}#faq`;
export const listId = (canonical: string) => `${canonical}#items`;

const ref = (id: string) => ({ '@id': id });

/** BCP 47 language tags and their English names, for `about` (the language a workbook teaches). */
const languageNames = new Intl.DisplayNames(['en'], { type: 'language' });
export type LanguageCode = string;
const language = (code: LanguageCode) => ({ '@type': 'Language', name: languageNames.of(code) ?? code, alternateName: code });

/** The brand. `legalName` only when the seller details saved in Studio (shown in the footer) provide it. */
export function organization({ legalName }: { legalName: string | null }): Node {
  return {
    '@type': 'Organization', '@id': ids.organization, name: 'coconenne', url: `${canonicalOrigin}/`,
    ...(legalName && legalName !== 'coconenne' ? { legalName } : {}),
    logo: { '@type': 'ImageObject', '@id': ids.logo, url: absoluteUrl('/icon-512.png'), contentUrl: absoluteUrl('/icon-512.png'), width: 512, height: 512, caption: 'coconenne' },
  };
}

/** The site. Emitted on the home pages only (Google: WebSite markup belongs on the home page). */
export function website({ languages }: { languages: readonly string[] }): Node {
  return { '@type': 'WebSite', '@id': ids.website, name: 'coconenne', url: `${canonicalOrigin}/`, inLanguage: [...languages], publisher: ref(ids.organization) };
}

export type PageType = 'WebPage' | 'ItemPage' | 'CollectionPage' | 'ProfilePage';

export function webPage({ type = 'WebPage', canonical, name, description, language: inLanguage, mainEntity, about }: {
  type?: PageType; canonical: string; name: string; description: string; language: string; mainEntity?: string; about?: string;
}): Node {
  return {
    '@type': type, '@id': pageId(canonical), url: canonical, name, description: oneLine(description), inLanguage,
    isPartOf: ref(ids.website), publisher: ref(ids.organization),
    ...(mainEntity ? { mainEntity: ref(mainEntity) } : {}), ...(about ? { about: ref(about) } : {}),
  };
}

export type WorkbookFacts = {
  path: string;
  name: string;
  /** Another visible title of the same work (the title printed on the cover). */
  alternateName?: string;
  description: string;
  /** Landing page of the workbook (absolute). */
  url: string;
  cover: string | null;
  /** Language the workbook teaches. */
  teachesLanguage: LanguageCode;
  /** Every language printed in the PDF (learning and explanation languages). */
  pdfLanguages: readonly LanguageCode[];
  pages: number;
  topics: readonly string[];
  educationalLevel?: string;
  free: boolean;
  /** A public, approved download (never a signed or private URL). */
  download?: { url: string; size: string; name: string } | null;
  copyrightNotice?: string;
  offers?: readonly OfferFacts[];
};

/** What the page's button says: an exact price in minor units (cents, or won), its currency, where it leads and who sells there. */
export type OfferFacts = { priceMinor: number; currency: Currency; url: string; /** Outside store; null when this site sells it itself. */ store: { name: string; url: string } | null; /** Which edition it buys, when the page offers more than one. */ name?: string };

/**
 * A workbook: schema.org Book (a printed-page PDF with a page count) and LearningResource (what it teaches).
 * Free workbooks: isAccessibleForFree, no Offer. Paid: an Offer only when it can be ordered now (offer given).
 * No timeRequired: schema.org defines it as the typical time it takes to work through the content, and the workbooks
 * state only a suggested study schedule (30 days, 2–3 pages a day), not a measured working time. The schedule stays in
 * the visible text and in `description` (DEC-088, session 60).
 */
export function workbook(facts: WorkbookFacts): Node {
  const types = facts.offers?.length ? ['Book', 'LearningResource', 'Product'] : ['Book', 'LearningResource'];
  return {
    '@type': types, '@id': entityId(facts.path, 'workbook'), name: facts.name,
    ...(facts.alternateName ? { alternateName: facts.alternateName } : {}),
    description: oneLine(facts.description), url: facts.url, ...(facts.cover ? { image: absoluteUrl(facts.cover) } : {}),
    inLanguage: [...facts.pdfLanguages], about: language(facts.teachesLanguage),
    learningResourceType: 'Workbook', teaches: [...facts.topics],
    ...(facts.educationalLevel ? { educationalLevel: facts.educationalLevel } : {}),
    bookFormat: 'https://schema.org/EBook', numberOfPages: facts.pages,
    ...(facts.free ? { isAccessibleForFree: true } : {}),
    publisher: ref(ids.organization),
    ...(facts.copyrightNotice ? { copyrightHolder: ref(ids.organization), copyrightNotice: facts.copyrightNotice } : {}),
    ...(facts.download ? { encoding: { '@type': 'MediaObject', name: facts.download.name, contentUrl: facts.download.url, encodingFormat: 'application/pdf', contentSize: facts.download.size } } : {}),
    ...offersOf(facts.offers),
  };
}

/** An offer that exists now, exactly as the page's button shows it. Digital: no shipping. No sale price, stock count or end date is known, so none is said. */
export function offer({ priceMinor, currency, url, store, name }: OfferFacts): Node {
  if (!Number.isInteger(priceMinor) || priceMinor <= 0) throw new Error('jsonld: an Offer needs a positive price');
  return { '@type': 'Offer', ...(name ? { name } : {}), price: priceMinor / 10 ** currencies[currency], priceCurrency: currency, availability: 'https://schema.org/InStock', url,
    seller: store ? { '@type': 'Organization', name: store.name, url: store.url } : ref(ids.organization) };
}
const offersOf = (offers: readonly OfferFacts[] | undefined) => (offers?.length ? { offers: offers.length === 1 ? offer(offers[0]) : offers.map(offer) } : {});

export type ProductFacts = {
  path: string; name: string; description: string; url: string; image: string | null; sku: string;
  category?: string; color?: string | null; offers?: readonly OfferFacts[];
};

/** A product registered in Studio (a published catalog_sale row): diaries and other digital goods. */
export function product(facts: ProductFacts): Node {
  return {
    '@type': 'Product', '@id': entityId(facts.path, 'product'), name: facts.name, description: oneLine(facts.description),
    url: facts.url, sku: facts.sku, category: facts.category, brand: { '@type': 'Brand', name: 'coconenne' },
    ...(facts.image ? { image: facts.image.startsWith('/') ? absoluteUrl(facts.image) : facts.image } : {}),
    ...(facts.color ? { color: facts.color } : {}),
    ...offersOf(facts.offers),
  };
}

/** The typeface in development: a creative work with its stated status, no download, no release date. */
export function typeface({ path, name, description, status }: { path: string; name: string; description: string; status: string }): Node {
  return { '@type': 'CreativeWork', '@id': entityId(path, 'typeface'), name, description: oneLine(description), creativeWorkStatus: status, creator: ref(ids.organization) };
}

/** Chris, the public name of coconenne's maker (never the legal name; that stays in the seller details). */
export function person(): Node {
  return { '@type': 'Person', '@id': ids.chris, name: 'Chris', url: absoluteUrl('/about'), worksFor: ref(ids.organization) };
}

/**
 * Mellow on the App Store. Only facts the page states; no rating or review. `screens`: the app screens shown on the page
 * (Mellow page only, where the price is stated too); elsewhere the node just names the app.
 */
export function mellowApp({ screens, version = '1.0' }: { screens?: readonly Picture[]; version?: string } = {}): Node {
  return {
    '@type': 'MobileApplication', '@id': entityId('/apps/mellow', 'app'), name: 'Mellow', alternateName: 'Mellow: Everyday Vlog', url: absoluteUrl('/apps/mellow'),
    operatingSystem: 'iOS 18.0 or later', applicationCategory: 'MultimediaApplication', creator: ref(ids.chris), publisher: ref(ids.organization),
    ...(screens ? {
      softwareVersion: version, availableOnDevice: 'iPhone', inLanguage: ['ko', 'en', 'ja'], installUrl: 'https://apps.apple.com/app/id6851109478',
      image: absoluteUrl(largest(pictures['mellow-icon'])), screenshot: screens.map((screen) => absoluteUrl(largest(screen))), offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    } : {}),
  };
}

/** The items a catalog page shows, in order. */
export function itemList(canonical: string, items: readonly { url: string; name: string }[]): Node {
  return {
    '@type': 'ItemList', '@id': listId(canonical), numberOfItems: items.length,
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, url: item.url, name: item.name })),
  };
}

/**
 * Questions and answers exactly as shown on the page. Google no longer shows FAQ rich results (removed 2026); the
 * markup only describes the visible section.
 */
export function faqPage(canonical: string, language: string, entries: readonly { q: string; a: string }[]): Node {
  return {
    '@type': 'FAQPage', '@id': faqId(canonical), url: canonical, inLanguage: language, isPartOf: ref(pageId(canonical)),
    mainEntity: entries.map((entry) => ({ '@type': 'Question', name: entry.q, acceptedAnswer: { '@type': 'Answer', text: entry.a } })),
  };
}

export const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Drops undefined values and empty strings or arrays, so a missing fact is absent rather than blank. */
function clean(value: Json | undefined): Json | undefined {
  if (Array.isArray(value)) { const list = value.map(clean).filter((item): item is Json => item !== undefined); return list.length ? list : undefined; }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([key, item]) => [key, clean(item)] as const).filter(([, item]) => item !== undefined);
    return entries.length ? Object.fromEntries(entries) : undefined;
  }
  if (value === '' || value === undefined) return undefined;
  return value;
}

/** One JSON-LD document of a page: its nodes in one @graph. */
export function graph(nodes: readonly Node[]) {
  return { '@context': 'https://schema.org', '@graph': nodes.map((node) => clean(node as Json)).filter(Boolean) };
}

/**
 * JSON for a <script type="application/ld+json"> element. JSON.stringify alone lets “</script>” in a product
 * description close the element; escaping <, > and & (and the two JavaScript line separators) keeps the text inert
 * while JSON parsers read it back unchanged.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
