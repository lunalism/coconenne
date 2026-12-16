// Search indexing switch (SEO Phase 2, DEC-087). Pure module: relative imports only, for node --test and proxy-free use.
//
// Fail-closed. Indexing is on only when BOTH hold:
//   VERCEL_ENV === 'production'                 (the production deployment, never a preview or a local server)
//   COCONENNE_SEARCH_INDEXING === 'enabled'     (proposed future Vercel variable; not created yet, owner approval)
// Anything else (missing, misspelt, 'true', '1', a preview deployment, local development, tests) means disabled.
//
// A local review mode shows what the site would emit once enabled, without ever being on a deployment:
//   COCONENNE_SEO_SIMULATE_INDEXING === '1' and no VERCEL variable at all (Vercel sets VERCEL=1 on every build and
//   function, production and preview alike), so it cannot switch on anywhere but a developer machine.
// Unpublished languages, unpublished products and failed database reads never reach this switch: they only ever
// remove pages (lib/seo/policy.ts), they cannot add any.
export type IndexingMode = 'disabled' | 'enabled' | 'simulated';
export type Env = Record<string, string | undefined>;

/** Proposed production variable (documented in docs/SEO.md; not set anywhere). */
export const indexingVariable = 'COCONENNE_SEARCH_INDEXING';
export const simulateVariable = 'COCONENNE_SEO_SIMULATE_INDEXING';

export function indexingMode(env: Env = process.env): IndexingMode {
  if (env.VERCEL_ENV === 'production' && env[indexingVariable] === 'enabled') return 'enabled';
  if (env[simulateVariable] === '1' && env.VERCEL === undefined && env.VERCEL_ENV === undefined) return 'simulated';
  return 'disabled';
}

/** Whether pages may say `index` and sitemaps may be served (enabled, or the local simulation). */
export const indexingOn = (mode: IndexingMode) => mode !== 'disabled';
