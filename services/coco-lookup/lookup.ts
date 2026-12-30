// The lookups alone (docs/MCP.md, DEC-145): the same server as app/api/mcp/coco, without the website, Studio, sign-in or any file for sale.
// TEST ONLY host: it may use the test database and nothing else. It holds no secret: the publishable key opens what visitors can read,
// and public.mcp_open() lets in only a key that the operator made in Studio.
import { isRealDatabase } from '../../lib/site/database-guard.ts';
import { handleMcp, mcpPath, type Open } from '../../lib/mcp/server.ts';
import type { Opened, Site } from '../../lib/mcp/tools.ts';

export type Env = (name: 'SUPABASE_URL' | 'SUPABASE_PUBLISHABLE_KEY' | 'COCONENNE_ISOLATED_DATABASE') => string | undefined;

/** Null, and so no lookup at all, unless this is a database that somebody has declared to be the test one. The real one is refused by its address. */
export function databaseFrom(env: Env): { url: string; key: string } | null {
  try {
    const url = new URL(env('SUPABASE_URL') ?? ''), key = env('SUPABASE_PUBLISHABLE_KEY')?.trim() ?? '';
    // Only a publishable key: a secret one would get past the rules of the database.
    if (url.protocol !== 'https:' || isRealDatabase(url.href) || env('COCONENNE_ISOLATED_DATABASE')?.trim() !== 'confirmed' || !key.startsWith('sb_publishable_')) return null;
    return { url: url.origin, key };
  } catch { return null; }
}
/** Addresses in the answers are the website's, never this server's. The two free workbooks are the ones the website hands out itself. */
export const site: Site = { origin: 'https://coconenne.net', linksOn: true, freeHere: ['bimoji-free-ko', 'korean-free-en'] };
export function lookup(env: Env, call: typeof fetch = fetch): (request: Request) => Promise<Response> {
  const open: Open = async (keyHash, tool, slug, locale) => {
    const database = databaseFrom(env);
    if (!database) throw new Error('no database');
    const response = await call(`${database.url}/rest/v1/rpc/mcp_open`, { method: 'POST', signal: AbortSignal.timeout(2500),
      headers: { apikey: database.key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ p_key: keyHash, p_tool: tool, p_slug: slug, p_locale: locale }) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json() as Opened;
  };
  return async (request) => new URL(request.url).pathname === mcpPath ? handleMcp(request, { open, site }) : new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
}
