import { isLocal } from '../site/environment.ts';

/**
 * The local commerce demo (SQLite, fixed synthetic identities, operator key file)
 * is opt-in and never part of a production deployment.
 *
 * It runs only when COCONENNE_DEMO=1 is set explicitly, never on a deployment, and
 * lib/demo/session.ts additionally requires a loopback Host header per request.
 * Production routes must not import lib/demo/store.ts.
 */
export function demoEnabled() {
  return process.env.COCONENNE_DEMO === '1' && isLocal();
}
