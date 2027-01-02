// The public details as public.mcp_open answers them, built from the site's own starting records, and a client that speaks MCP to the server.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { allOpen, type SaleControls } from '../../lib/commerce/controls.ts';
import { builtInListing, storedShape, type ListingId, type ListingValues } from '../../lib/commerce/listings.ts';
import { staticCatalogue } from '../../lib/commerce/static-catalogue.ts';
import { handleMcp, type Open } from '../../lib/mcp/server.ts';
import { answer, argsFor, type Answer, type Opened, type Site, type ToolName } from '../../lib/mcp/tools.ts';

/** TEST ONLY key; it opens nothing. */
export const testKey = `coco_${'T'.repeat(43)}`;
export const site: Site = { origin: 'https://site.example', linksOn: true, freeHere: ['bimoji-free-ko'] };
export const allOn = { enabled: true, products: true, prices: true, sale: true, policies: true, support: true };
export const listingRow = (id: ListingId, change: (values: ListingValues) => ListingValues, link = 'ok') => ({ id, data: storedShape(change(builtInListing(id))), link_state: link });
export type Change = { controls?: Partial<SaleControls>; listings?: unknown[]; held?: unknown[]; offers?: unknown[]; hidden?: string[]; languages?: string[]; check?: unknown; flags?: Partial<typeof allOn>; catalog?: unknown; goods?: unknown };
export const details = (change: Change = {}): Opened => ({ state: 'ok', at: '2027-01-15T03:00:00Z', flags: { ...allOn, ...change.flags }, controls: { ...allOpen, ...change.controls }, offers: change.offers ?? [], listings: { listings: change.listings ?? [], held: change.held ?? [] },
  hidden: change.hidden ?? [], languages: change.languages ?? ['en', 'ja'], catalog: change.catalog ?? staticCatalogue, check: change.check ?? null, ...('goods' in change && { goods: change.goods }) });
export function ask(tool: ToolName, args: Record<string, unknown>, change: Change | Opened = {}): Answer {
  const parsed = argsFor(tool, args);
  if (!parsed) throw new Error('arguments refused');
  return answer(tool, parsed, 'state' in change ? change as Opened : details(change as Change), site, new Date('2027-01-15T03:00:00Z'));
}
export async function connect(open: Open, key = testKey, extra: Record<string, string> = {}) {
  const seen: Response[] = [];
  const transport = new StreamableHTTPClientTransport(new URL('https://site.example/api/mcp/coco'), { requestInit: { headers: { Authorization: `Bearer ${key}`, ...extra } },
    fetch: async (url, init) => { const response = await handleMcp(new Request(url, init as RequestInit), { open, site }); seen.push(response.clone()); return response; } });
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(transport);
  return { client, seen, call: async (name: string, args: Record<string, unknown>) => { const out = await client.callTool({ name, arguments: args }) as CallToolResult; return { ...out, answer: out.structuredContent as Answer }; } };
}
