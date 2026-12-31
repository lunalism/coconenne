import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicFetch, publicRead, type ReadAnswer } from '@/lib/cache/read';
import { ages, tags } from '@/lib/cache/tags';
import { closedSettings, searchSettingsFrom, type SearchSettings } from '@/lib/seo/settings';

function settingsOf(answer: ReadAnswer | null): SearchSettings {
  if (!answer || beforeMigration(answer.error)) return closedSettings;
  const settings = answer.error ? null : searchSettingsFrom(answer.data);
  if (!settings) console.error(`Search settings could not be read: ${answer.error?.code ?? 'malformed'}`);
  return settings ?? closedSettings;
}

/** For a page. Stored pages share one kept answer; when it cannot be renewed the page as it was stays (lib/cache/read.ts). */
export const searchSettings = cache(async (): Promise<SearchSettings> => settingsOf(await publicRead('search_settings', { tag: tags.search })));

/** For robots.txt and the sitemaps, which are no pages: the same kept answer. Throws when it cannot be read. */
export const searchSettingsKept = async (): Promise<SearchSettings> => settingsOf(await publicFetch('search_settings', {}, { next: { revalidate: ages.site, tags: [tags.all, tags.search] } }));
