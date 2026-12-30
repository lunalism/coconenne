import { addMcpKey, checkMcpPrices, restoreMcp, revokeMcpKey, saveMcp } from '@/app/[locale]/studio/settings/assistant/actions';
import { McpView, type McpPreview } from '@/components/studio-mcp';
import { StudioShell } from '@/components/studio-shell';
import { studioAssistantPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';
import { catalogueFrom, type CatalogueAnswer } from '@/lib/mcp/products';
import { answerFrom, mcpPath } from '@/lib/mcp/server';
import { mcpSite } from '@/lib/mcp/site';
import type { McpData } from '@/lib/mcp/studio';
import { argsFor, toolNames, tools, type Opened, type ToolName } from '@/lib/mcp/tools';
import { siteEnvironment } from '@/lib/site/environment';

export const metadata = { title: '관리자 · AI 고객상담' };

/**
 * Studio → 설정 → AI 고객상담 (migration 33): what the telephone assistant may look up on this site, its keys, and what it would be
 * told. Same gate as every studio page; every function re-checks it in SQL.
 */
export default async function StudioAssistant({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { supabase, access } = await requireAdmin(studioAssistantPath), raw = await searchParams, site = mcpSite();
  const query = Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  const look = async (tool: string, slug: string | null, locale: string | null) => { const { data, error } = await supabase.rpc('studio_mcp_preview', { p_tool: tool, p_slug: slug, p_locale: locale, p_as_on: true }); return error ? null : data as Opened; };
  const [{ data, error }, opened, preview] = await Promise.all([supabase.rpc('studio_mcp'), look('search_products', null, null), previewOf(query, look, site)]);
  const { service, stage } = siteEnvironment();
  return <StudioShell title="AI 고객상담" path={studioAssistantPath} access={access} problem={errorMessage(query.error)} description="AI 상담원이 통화 중에 조회할 수 있는 공개 정보와 연결을 관리합니다. 전화번호와 안내 문구는 판매자·고객지원에서 바꿉니다.">
    <McpView data={error ? null : data as McpData} catalogue={opened?.state === 'ok' ? catalogueFrom(opened as CatalogueAnswer, 'ko', site.origin, site.linksOn) : null} address={`${site.origin}${mcpPath}`}
      place={service ? '운영 사이트' : stage === 'local' ? '내 컴퓨터 (시험용)' : '비공개 시험 사이트'} saved={query.saved} preview={preview} actions={{ save: saveMcp, restore: restoreMcp, addKey: addMcpKey, revoke: revokeMcpKey, check: checkMcpPrices }} />
  </StudioShell>;
}

async function previewOf(asked: Record<string, string>, look: (tool: string, slug: string | null, locale: string | null) => Promise<Opened | null>, site: ReturnType<typeof mcpSite>): Promise<McpPreview> {
  if (!(toolNames as readonly string[]).includes(asked.tool)) return { asked, answer: null };
  const tool = asked.tool as ToolName, language = asked.siteLanguage, known = tools.find((item) => item.name === tool)!.inputSchema.properties;
  const args = argsFor(tool, Object.fromEntries(Object.entries({ ...asked, language: asked.policy === 'japan_disclosure' ? 'ja' : language }).filter(([name]) => Object.hasOwn(known, name))));
  if (!args) return { asked, answer: '상품을 고르거나 고객이 말한 내용을 120자 안으로 적어 주세요.' };
  const opened = await look(tool, tool === 'get_policy' ? (args.policy === 'japan_disclosure' ? 'legal' : args.policy!) : null, tool === 'get_policy' ? args.language! : null);
  return { asked, answer: JSON.stringify(answerFrom(tool, args, opened ?? { state: 'unknown' }, site, new Date()).structuredContent, null, 2) };
}
