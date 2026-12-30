// Who may still sign in when the site has no visitor accounts. Pure module (node --test).
import type { Switches } from '../site/switches.ts';

/**
 * Why a sign-in that Google confirmed was still turned away. Each reason is its own `error` value of the sign-in page:
 * members_closed  Supabase Auth does not know this Google account and takes no new ones, or a customer who may not enter
 * no_access       the account is known here but has no operator grant
 * check_failed    the database could not be asked, so nobody was let in; this says nothing about the account
 */
export type Refusal = 'members_closed' | 'no_access' | 'check_failed';

export const isStudioPath = (path: string) => path === '/studio' || /^\/studio[/?]/.test(path);
/** Operators and customers have separate switches; where the person is going says which one applies. */
export const signInOpen = (next: string, on: Pick<Switches, 'admin_login' | 'member_login'>) => (isStudioPath(next) ? on.admin_login : on.member_login);
/** Where a sign-in leads when nothing else was asked for. Without a member login only Studio is left. */
export const signInHome = (on: Pick<Switches, 'member_login'>) => (on.member_login ? '/library' : '/studio');
/** With the member login closed the sign-in page opens only for Studio, so a message shown there has to name it. */
export const studioNext = (on: Pick<Switches, 'member_login'>, next = '/studio') => (on.member_login ? '' : `&next=${encodeURIComponent(isStudioPath(next) ? next : '/studio')}`);
/** A first sign-in: the account was made moments ago, by this very sign-in. Used only where the database cannot say. */
export const justCreated = (createdAt: string | undefined, now = Date.now()) => !createdAt || !(now - Date.parse(createdAt) > 10 * 60_000);
