import 'server-only';
import { siteOriginFrom } from '@/lib/auth/policy';
import { freeWorkbookUrlFrom } from '@/lib/delivery/free-workbook';
import { koreanFreeAccess } from '@/lib/delivery/korean-free-workbook';
import type { ListingId } from '@/lib/commerce/listings';
import { readGoods } from '@/lib/mcp/goods';
import type { Open } from '@/lib/mcp/server';
import { productTools, type Opened, type Site } from '@/lib/mcp/tools';
import { salesMode, switchedOn } from '@/lib/site/switches';
import { supabaseConfig } from '@/lib/supabase/config';

/** What this deployment adds to the database's answer. */
export function mcpSite(): Site {
  const freeHere: ListingId[] = [];
  if (switchedOn('free_downloads') && freeWorkbookUrlFrom(process.env)) freeHere.push('bimoji-free-ko');
  if (koreanFreeAccess().state === 'public') freeHere.push('korean-free-en');
  return { origin: siteOriginFrom(process.env) ?? 'https://coconenne.net', linksOn: salesMode() === 'external' && switchedOn('external_links'), freeHere };
}

/** Never kept anywhere, and given up after 2.5 seconds in all: a caller is waiting on the line. What was registered in Studio is read only once the key was let in. */
export const openDetails: Open = async (keyHash, tool, slug, locale) => {
  const settings = supabaseConfig(), signal = AbortSignal.timeout(2500);
  if (!settings) throw new Error('no database');
  const read = async (name: string, args: object) => {
    const response = await fetch(`${settings.url}/rest/v1/rpc/${name}`, { method: 'POST', cache: 'no-store', signal, headers: { apikey: settings.publishableKey, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(args) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json() as Promise<unknown>;
  };
  const opened = await read('mcp_open', { p_key: keyHash, p_tool: tool, p_slug: slug, p_locale: locale }) as Opened;
  return opened?.state === 'ok' && salesMode() === 'external' && (productTools as readonly string[]).includes(tool) ? { ...opened, goods: await readGoods((kind) => read('content_public', { p_kind: kind })) } : opened;
};
