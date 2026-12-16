// Catalog interface dictionaries (i18n Phase 2), kept apart from the shell dictionaries so client components (which
// import lib/i18n/messages) never ship catalog strings: server pages pass a client component only the strings it needs
// (e.g. PreviewGallery `labels`). Korean is the source shape; `satisfies CatalogMessages` in each locale file makes a
// missing or extra key a type error. Pure module (relative imports).
import type { Locale } from '../config.ts';
import type { Widen } from './index.ts';
import { catalogEn } from './catalog-en.ts';
import { catalogJa } from './catalog-ja.ts';
import { catalogKo } from './catalog-ko.ts';

export type CatalogMessages = Widen<typeof catalogKo>;

export const catalogMessages: Record<Locale, CatalogMessages> = { ko: catalogKo, en: catalogEn, ja: catalogJa };
