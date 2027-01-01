// Which built-in product pictures may be shown, and where (DEC-174). This list and the place the site runs in decide it, never the files
// a build happens to have; a picture that no line names is not shown and not sent. Changing it is the owner's decision. Pure module (relative imports).
import { databaseRefusal } from '../site/database-guard.ts';
import { siteEnvironment, type Env } from '../site/environment.ts';

/** `public` everywhere; `test` on test deployments with a database of their own, and on somebody's own computer; `never` in a local review alone (COCONENNE_PENDING_PREVIEWS). */
type Approval = 'public' | 'test' | 'never';
export type Place = 'public' | 'test' | 'review';
/** `site`: the original JPEG is part of this public repository as well, so it can stand in when the storage does not answer. */
const list: readonly { path: string; approved: Approval; site: boolean }[] = [
  { path: '/covers/', approved: 'public', site: true },
  { path: '/previews/bimoji-', approved: 'public', site: true },
  { path: '/previews/diary/', approved: 'public', site: true },
  { path: '/previews/korean-handwriting/', approved: 'public', site: true },
  { path: '/previews/diary-en/', approved: 'public', site: false },
  { path: 'products/', approved: 'public', site: false }, // covers in the bucket product-covers
  { path: '/previews/diary-en-covers/', approved: 'test', site: false },
  { path: '/previews/workbook-en/', approved: 'test', site: false },
  { path: '/previews/workbook-ko/', approved: 'test', site: false },
  { path: '/previews/workbook-ja/', approved: 'never', site: false }, // until its files are known to be the ones on sale (DEC-163)
];
const lineOf = (key: string) => (key.includes('..') ? undefined : list.find(({ path }) => key.startsWith(path)));
export const approvedFor = (key: string, place: Place): boolean => { const found = lineOf(key); return !!found && (found.approved === 'public' || (found.approved === 'test' ? place !== 'public' : place === 'review')); };
/** The original is a file of this site. */
export const onSite = (key: string) => lineOf(key)?.site === true;

/** Anything that is not recognised as a confirmed test deployment or somebody's own computer is the public. */
export function placeOf(env: Env = process.env): Place {
  const { stage, host, service } = siteEnvironment(env);
  if (service) return 'public';
  if (stage === 'local') return process.env.PENDING_PREVIEWS === '1' ? 'review' : 'test'; // written into the bundle (next.config.ts)
  const url = env.SUPABASE_URL?.trim();
  try { return host === 'vercel' && env.VERCEL_ENV === 'preview' && url && databaseRefusal(url, env) === null ? 'test' : 'public'; } catch { return 'public'; }
}
