// Who may still sign in when the site has no visitor accounts. Pure module (node --test).
import type { Switches } from '../site/switches.ts';

export const isStudioPath = (path: string) => path === '/studio' || /^\/studio[/?]/.test(path);
/** Operators and customers have separate switches; where the person is going says which one applies. */
export const signInOpen = (next: string, on: Pick<Switches, 'admin_login' | 'member_login'>) => (isStudioPath(next) ? on.admin_login : on.member_login);
/** Where a sign-in leads when nothing else was asked for. Without a member login only Studio is left. */
export const signInHome = (on: Pick<Switches, 'member_login'>) => (on.member_login ? '/library' : '/studio');
/** With the member login closed the sign-in page opens only for Studio, so a message shown there has to name it. */
export const studioNext = (on: Pick<Switches, 'member_login'>, next = '/studio') => (on.member_login ? '' : `&next=${encodeURIComponent(isStudioPath(next) ? next : '/studio')}`);
/** A first sign-in: the account was made moments ago, by this very sign-in. Used only where the database cannot say. */
export const justCreated = (createdAt: string | undefined, now = Date.now()) => !createdAt || !(now - Date.parse(createdAt) > 10 * 60_000);
