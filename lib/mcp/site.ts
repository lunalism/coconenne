import 'server-only';
import { siteOriginFrom } from '@/lib/auth/policy';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';
import { koreanFreeAccess } from '@/lib/delivery/korean-free-workbook';
import type { ListingId } from '@/lib/commerce/listings';
import type { Open } from '@/lib/mcp/server';
import type { Opened, Site } from '@/lib/mcp/tools';
import { salesMode, switchedOn } from '@/lib/site/switches';
import { supabaseConfig } from '@/lib/supabase/config';

/** What this deployment adds to the database's answer. */
export function mcpSite(): Site {
  const freeHere: ListingId[] = [];
  if (switchedOn('free_downloads') && freeWorkbookUrlFrom(process.env)) freeHere.push('bimoji-free-ko');
  if (koreanFreeAccess().state === 'public') freeHere.push('korean-free-en');
  return { origin: siteOriginFrom(process.env) ?? 'https://coconenne.net', linksOn: salesMode() === 'external' && switchedOn('external_links'), freeHere };
}

/** One round trip, never kept anywhere, given up after 2.5 seconds: a caller is waiting on the line. */
export const openDetails: Open = async (keyHash, tool, slug, locale) => {
  const settings = supabaseConfig();
  if (!settings) throw new Error('no database');
  const response = await fetch(`${settings.url}/rest/v1/rpc/mcp_open`, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(2500),
    headers: { apikey: settings.publishableKey, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ p_key: keyHash, p_tool: tool, p_slug: slug, p_locale: locale }) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return await response.json() as Opened;
};
