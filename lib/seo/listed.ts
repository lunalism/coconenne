// Which products search engines are told about, from the same facts as the buttons on the pages. Pure module (node --test).
import { defaultMember, editionKey, seriesMembers } from '../commerce/diary-series.ts';
import type { OfferView } from '../commerce/offers.ts';
import type { SaleItem } from '../commerce/readiness.ts';
import type { Locale } from '../i18n/config.ts';
import { workbookRef } from '../commerce/listings.ts';

/**
 * A monthly workbook belongs in search while it is sold, and while its sale is only paused: a page that leaves the index and
 * comes back loses its place, and the page says that it is paused. Not when it was never on sale, or no longer is.
 * The drafts of the site's own earlier shop have no part in this.
 */
export const workbookListed = (view: OfferView | undefined): boolean => view?.state === 'on_sale' || view?.state === 'stopped';

const explainedIn = { 'bimoji-ko': 'ko', 'korean-handwriting-en': 'en', 'korean-handwriting-ja': 'ja' } as const satisfies Record<string, Locale>;
/** The language a workbook is explained in: the only storefront language whose searchers it is for. */
export const workbookReaders = (slug: string): Locale | null => { const ref = workbookRef(slug); return ref ? explainedIn[ref.id] : null; };

/**
 * For every colour of a diary, the colour whose page stands for all of them: the one its card in the catalogue opens
 * (defaultMember), so the site's own links and its canonical name the same page. Whether a colour can be bought at this moment
 * is left out on purpose: a pause must not move a canonical.
 */
export function representatives(items: Iterable<SaleItem>): Map<string, string> {
  const all = [...items], editions = new Map<string, { choice: Parameters<typeof defaultMember>[0]; members: SaleItem[] }>();
  for (const series of new Set(all.map((item) => item.series))) for (const { item, choice } of seriesMembers(all, series)) {
    const key = editionKey(series!, choice), entry = editions.get(key) ?? { choice, members: [] };
    entry.members.push({ ...item, orderable: false });
    editions.set(key, entry);
  }
  return new Map([...editions.values()].flatMap(({ choice, members }) => { const { slug } = defaultMember(choice, members); return members.map((item) => [item.slug, slug] as const); }));
}
