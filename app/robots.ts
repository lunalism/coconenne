import type { MetadataRoute } from 'next';
import { indexingMode } from '@/lib/seo/indexing';
import { robotsFile } from '@/lib/seo/robots';
import { closedSettings, type SearchSettings } from '@/lib/seo/settings';
import { searchSettingsKept } from '@/lib/seo/settings-server';

// Read at request time: Studio changes it without a new deployment. The settings come from the kept answer that the pages
// use too, so a visit does not mean a database query.
export const dynamic = 'force-dynamic';

/**
 * robots.txt (SEO Phase 2, DEC-087): see lib/seo/robots.ts. It never fails: Naver reads a robots.txt 5xx as “disallow
 * everything”. When the settings cannot be read it is the careful version, without a sitemap and with training refused.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  let settings: SearchSettings = closedSettings;
  try { settings = await searchSettingsKept(); } catch (error) { console.error('robots.txt: search settings could not be read', error instanceof Error ? error.message : error); }
  return robotsFile(indexingMode(settings), settings);
}
