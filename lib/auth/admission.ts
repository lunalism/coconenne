// Who may still sign in when the site has no visitor accounts. Pure module (node --test).
import type { Switches } from '../site/switches.ts';

export const isStudioPath = (path: string) => path === '/studio' || /^\/studio[/?]/.test(path);
/** Operators and customers have separate switches; where the person is going says which one applies. */
export const signInOpen = (next: string, on: Pick<Switches, 'admin_login' | 'member_login'>) => (isStudioPath(next) ? on.admin_login : on.member_login);
/** A first sign-in: the account was made moments ago, by this very sign-in. Used only where the database cannot say. */
export const justCreated = (createdAt: string | undefined, now = Date.now()) => !createdAt || !(now - Date.parse(createdAt) > 10 * 60_000);
