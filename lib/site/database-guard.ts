// Which database a deployment may use at all. Pure module (relative imports, node --test).
//
// The real store's database answers only the real site, somebody's own computer and Vercel's previews, which ask for a
// login and only read (lib/preview-settings.ts). A test deploy on any other host must be given its own database and say so
// (COCONENNE_ISOLATED_DATABASE=confirmed); even then the real one is refused, by its address, so a value copied by
// mistake connects to nothing. A refused deploy works like one without a database: built-in texts, no sign-in.
import { createHash } from 'node:crypto';
import { isTestDeployment, siteEnvironment, type Env } from './environment.ts';

/** SHA-256 of the real database's host name (the name itself is public: free workbooks are downloaded from it). */
const realDatabase = '6254ab2921740d8cd929a72545a28b98af0428b461ede9554427710d772fe0ad';
export const isRealDatabase = (url: string) => createHash('sha256').update(new URL(url).hostname.toLowerCase()).digest('hex') === realDatabase;

export type DatabaseRefusal = 'real_database' | 'not_confirmed';
export function databaseRefusal(url: string, env: Env = process.env, build?: Parameters<typeof siteEnvironment>[1]): DatabaseRefusal | null {
  const { host, service, stage } = siteEnvironment(env, build);
  if (service || stage === 'local' || host === 'vercel' || (!build && !isTestDeployment(env))) return null;
  if (isRealDatabase(url)) return 'real_database';
  return env.COCONENNE_ISOLATED_DATABASE?.trim() === 'confirmed' ? null : 'not_confirmed';
}
