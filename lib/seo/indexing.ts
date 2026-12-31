// Whether search engines may list this site. Pure module: relative imports only, for node --test.
//
// Fail-closed. Pages say `index` only when BOTH hold:
//   isService()          the real site's production deployment (lib/site/environment.ts), never a preview, a test site or a local server
//   settings.indexing    switched on in Studio → 설정 → 검색·AI 노출 (migration 36), so it changes without a new deployment
// Nothing saved, a database before migration 36 and an unreadable answer all mean off. A test deployment stays closed whatever
// its database says. COCONENNE_SEARCH_INDEXING=off keeps the real site out of search whatever Studio says; no value turns it on.
//
// On a developer's computer only, COCONENNE_SEO_SIMULATE_INDEXING shows what the site would say: `1` as if it were on,
// `settings` as the database says. Any trace of a host (lib/site/environment.ts) disables both.
import { isLocal, isService } from '../site/environment.ts';

export type IndexingMode = 'disabled' | 'enabled' | 'simulated';
export type Env = Record<string, string | undefined>;
type Stored = { indexing: boolean };

export const indexingVariable = 'COCONENNE_SEARCH_INDEXING';
export const simulateVariable = 'COCONENNE_SEO_SIMULATE_INDEXING';

export function indexingMode(settings: Stored, env: Env = process.env): IndexingMode {
  if (isService(env)) return settings.indexing && env[indexingVariable]?.trim().toLowerCase() !== 'off' ? 'enabled' : 'disabled';
  if (!isLocal(env)) return 'disabled';
  return env[simulateVariable] === '1' || (env[simulateVariable] === 'settings' && settings.indexing) ? 'simulated' : 'disabled';
}
/** Why this deployment cannot open to search whatever Studio says; null when Studio decides. */
export const indexingLock = (env: Env = process.env): 'not_the_real_site' | 'variable' | null =>
  !isService(env) ? 'not_the_real_site' : env[indexingVariable]?.trim().toLowerCase() === 'off' ? 'variable' : null;

/** Whether pages may say `index` and sitemaps may be served (enabled, or the local simulation). */
export const indexingOn = (mode: IndexingMode) => mode !== 'disabled';
