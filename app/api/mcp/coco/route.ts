import { mcpSite, openDetails } from '@/lib/mcp/site';
import { handleMcp } from '@/lib/mcp/server';

// The telephone assistant's lookups (docs/MCP.md). Its own key, checked in the database (migration 33); no session, no cookie, no cache.
// Off until the operator switches it on in Studio → 설정 → AI 고객상담.
export const dynamic = 'force-dynamic';
export const maxDuration = 10;

const handle = (request: Request) => handleMcp(request, { open: openDetails, site: mcpSite() });
export { handle as GET, handle as POST, handle as DELETE };
