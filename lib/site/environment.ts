// Where this server runs, and whether it is the real COCONENNE service. Pure module (relative imports, node --test).
//
// Two different questions, never mixed:
//   stage    what kind of deployment this is (local, development, preview, production);
//   service  whether it is the real site at coconenne.net. A host's “production deploy” of a test project is not.
//
// Vercel sets VERCEL and VERCEL_ENV everywhere. Since P4.13 its production deployment, like that of any other host, is the real
// site only when it says so: two hosts may have a production deployment of this code at the same time (DEC-169).
// Netlify gives a running function only URL, SITE_NAME and SITE_ID, so next.config.ts writes the build's own context into
// the bundle. Everywhere the real site must also say so itself: COCONENNE_SERVICE=production.
// Whatever cannot be recognised counts as a public preview: nothing unfinished is shown and nothing dangerous runs.
export type Env = Record<string, string | undefined>;
export type Stage = 'local' | 'development' | 'preview' | 'production';
export type Host = 'vercel' | 'netlify' | 'other' | 'local';
export type SiteEnvironment = { host: Host; stage: Stage; service: boolean };

/** Written into the bundle at build time (next.config.ts). Empty in tests and in builds made on an ordinary computer. */
const built = { host: process.env.COCONENNE_BUILD_HOST ?? '', context: process.env.COCONENNE_BUILD_CONTEXT ?? '' };

/** Variables other hosts set on their own servers. One of them is enough to know this is not somebody's computer. */
const hosted = ['AWS_LAMBDA_FUNCTION_NAME', 'AWS_EXECUTION_ENV', 'CF_PAGES', 'RENDER', 'RAILWAY_ENVIRONMENT', 'FLY_APP_NAME', 'K_SERVICE', 'DENO_DEPLOYMENT_ID', 'HEROKU_APP_NAME', 'DYNO', 'KUBERNETES_SERVICE_HOST'] as const;

/** An https site address on a public name: this is a server for visitors even if its host is not recognised. */
function publicOrigin(env: Env) {
  try {
    const { protocol, hostname } = new URL(env.COCONENNE_SITE_URL ?? '');
    return protocol === 'https:' && hostname !== 'localhost' && !/^127\.|^\[::1\]$|\.(test|localhost|example|invalid)$/.test(hostname);
  } catch { return false; }
}

export function siteEnvironment(env: Env = process.env, build = built): SiteEnvironment {
  const declared = env.COCONENNE_SERVICE?.trim() === 'production';
  if (env.VERCEL || env.VERCEL_ENV) {
    if (env.VERCEL_ENV === 'development') return { host: 'vercel', stage: 'development', service: false };
    const service = env.VERCEL_ENV === 'production' && declared;
    return { host: 'vercel', stage: service ? 'production' : 'preview', service };
  }
  if (env.NETLIFY || env.SITE_ID || build.host === 'netlify') {
    const context = env.CONTEXT || build.context;
    if (context === 'dev') return { host: 'netlify', stage: 'development', service: false };
    const service = context === 'production' && declared;
    return { host: 'netlify', stage: service ? 'production' : 'preview', service };
  }
  if (hosted.some((name) => env[name]) || publicOrigin(env)) return { host: 'other', stage: declared ? 'production' : 'preview', service: declared };
  return { host: 'local', stage: 'local', service: false };
}

/** The real site. Notifications, indexing and irreversible work ask this. */
export const isService = (env: Env = process.env) => siteEnvironment(env).service;
/** Somebody's own computer: demos, stand-ins for outside services, files outside the project. */
export const isLocal = (env: Env = process.env) => siteEnvironment(env).stage === 'local';
/** Any test deployment. It never gets the real database (database-guard.ts), and only reads until its own is confirmed (lib/preview-settings.ts). */
export const isTestDeployment = (env: Env = process.env) => { const { stage, service } = siteEnvironment(env); return !service && stage !== 'local'; };
/**
 * Unpublished texts and languages: on a computer, and on Vercel's previews, which ask for a login. A Netlify deploy, and a
 * production deployment on Vercel that is not the real site, are open to anyone who has the address: published things only.
 */
export const draftsShown = (env: Env = process.env) => { const { host, stage, service } = siteEnvironment(env); return !service && (stage === 'local' || (host === 'vercel' && env.VERCEL_ENV !== 'production')); };

/**
 * Netlify adds the query of the request to a redirect whose target has none. A page that only tidies its own address must
 * therefore not redirect there: the answer would come back unchanged, for ever. Elsewhere the redirect is sent as before.
 */
export const redirectSettles = (path: string, target: string, env: Env = process.env, build = built) => siteEnvironment(env, build).host !== 'netlify' || target.includes('?') || target !== path;
/** For an answer to an address with a one-time code: a query of its own, so that Netlify does not copy the code to it. */
export const ownQuery = (target: string, env: Env = process.env, build = built) => (siteEnvironment(env, build).host === 'netlify' && !target.includes('?') ? `${target}?signed=in` : target);

/** Legal names of the hosts this site knows, for the seller details. A name saved in Studio wins. */
export const hostNames: Partial<Record<Host, string>> = { vercel: 'Vercel Inc.', netlify: 'Netlify, Inc.' };

/** For next.config.ts: what to write into the bundle. */
export const buildMarks = (env: Env) => ({
  COCONENNE_BUILD_HOST: env.VERCEL ? 'vercel' : env.NETLIFY ? 'netlify' : '',
  COCONENNE_BUILD_CONTEXT: env.NETLIFY ? env.CONTEXT ?? '' : '',
});

/**
 * Netlify's public deploys on the free plan get a comment written into <head>, with a line break before it. React does not
 * expect that text, gives up on the server's page and draws all of it again (error 418), which also removes Netlify's
 * badge. This removes the blank text only, before React starts; the comment and the badge stay as Netlify writes them.
 */
export const headWhitespaceFix = "Array.from(document.head.childNodes).forEach(function(n){n.nodeType===3&&!n.data.trim()&&n.remove()})";
