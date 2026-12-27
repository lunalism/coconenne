// Search indexing switch (SEO Phase 2, DEC-087). Pure module: relative imports only, for node --test and proxy-free use.
//
// Fail-closed. Indexing is on only when BOTH hold:
//   isService()                                 (lib/site/environment.ts: the real site's production deployment, never a preview or a local server)
//   COCONENNE_SEARCH_INDEXING === 'enabled'     (proposed future Vercel variable; not created yet, owner approval)
// Anything else (missing, misspelt, 'true', '1', a preview deployment, local development, tests) means disabled.
//
// A local review mode shows what the site would emit once enabled, without ever being on a deployment:
//   COCONENNE_SEO_SIMULATE_INDEXING === '1' and no trace of a host (lib/site/environment.ts), so it cannot switch on anywhere but a developer machine.
// Unpublished languages, unpublished products and failed database reads never reach this switch: they only ever
// remove pages (lib/seo/policy.ts), they cannot add any.
import { isLocal, isService } from '../site/environment.ts';

export type IndexingMode = 'disabled' | 'enabled' | 'simulated';
export type Env = Record<string, string | undefined>;

/** Proposed production variable (documented in docs/SEO.md; not set anywhere). */
export const indexingVariable = 'COCONENNE_SEARCH_INDEXING';
export const simulateVariable = 'COCONENNE_SEO_SIMULATE_INDEXING';

export function indexingMode(env: Env = process.env): IndexingMode {
  if (isService(env) && env[indexingVariable] === 'enabled') return 'enabled';
  if (env[simulateVariable] === '1' && isLocal(env)) return 'simulated';
  return 'disabled';
}

/** Whether pages may say `index` and sitemaps may be served (enabled, or the local simulation). */
export const indexingOn = (mode: IndexingMode) => mode !== 'disabled';
