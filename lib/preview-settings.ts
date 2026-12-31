// Which settings a Vercel Preview deployment lacks, and what then looks different from the real site. Names only, never
// values. Without them the store fails closed: Korean only, nothing on sale, no free download. That is correct, but on a
// preview it reads like a product state, so components/preview-notice.tsx says it. Pure module (node --test).
import { supabaseConfigFrom } from './auth/policy.ts';
import { isTestDeployment, siteEnvironment } from './site/environment.ts';
import { freeWorkbookUrlFrom } from './delivery/free-workbook.ts';

type Env = Record<string, string | undefined>;
export type PreviewGap = { names: readonly string[]; affects: string };

const usable = (read: () => unknown) => { try { return !!read(); } catch { return false; } };

/** `koreanFree`: whether the English-explained free workbook can be downloaded (lib/delivery/korean-free-workbook.ts). */
export function previewGaps(env: Env, koreanFree: boolean): PreviewGap[] {
  if (siteEnvironment(env).host !== 'vercel' || !isTestDeployment(env)) return [];
  return [
    { ok: usable(() => supabaseConfigFrom(env)), names: ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY'], affects: '언어 선택, 다이어리와 유료 교재의 판매 상태, 사업자 정보' },
    { ok: usable(() => freeWorkbookUrlFrom(env)), names: ['COCONENNE_FREE_WORKBOOK_URL'], affects: '일본어 손글씨 무료 교재' },
    { ok: koreanFree, names: ['COCONENNE_KOREAN_FREE_URL', 'COCONENNE_KOREAN_FREE_PAGES_URL'], affects: '한국어 손글씨 무료 교재' },
  ].filter((gap) => !gap.ok).map(({ names, affects }) => ({ names, affects }));
}

/**
 * A test deployment (Vercel Preview, any deploy that is not the declared service, an unknown host) never gets the real store's
 * database (lib/site/database-guard.ts). Until the owner states that the one it was given is a separate
 * one (COCONENNE_ISOLATED_DATABASE=confirmed), the server refuses every request that could change something: orders,
 * refunds, closures, Studio saves, policies, payment messages (proxy.ts). Production and local servers are unaffected.
 */
export const previewReadOnly = (env: Env) => isTestDeployment(env) && env.COCONENNE_ISOLATED_DATABASE?.trim() !== 'confirmed';
export const refusedOnPreview = (method: string, env: Env) => previewReadOnly(env) && !['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase());
