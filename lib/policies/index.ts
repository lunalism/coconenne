// The policy pages and their versions. Pure module: relative imports only (node --test).
//
// To publish: after the owner approves the text, settle every “확인 중 / to be confirmed” item, then set
// `status: 'published'` and `effective` to the day the release goes live. To change a published policy, add a new
// version in front of the old one and keep the old one: it stays readable at ?version=<id>.
import type { Locale } from '../i18n/config.ts';
import { license } from './license.ts';
import { privacy } from './privacy.ts';
import { refund } from './refund.ts';
import { terms } from './terms.ts';
import { policyLocales, policySlugs, type PolicyLocale, type PolicySlug, type PolicyVersion } from './types.ts';

export { policyLocales, policySlugs, type PolicyLocale, type PolicySlug, type PolicyVersion };

/** Newest first. */
export const policies: Record<PolicySlug, readonly PolicyVersion[]> = { terms, privacy, refund, license };

/** Marks a fact that is not settled yet. A published version must not contain it (tests/policies.test.ts). */
export const unsettled = /확인 중|to be confirmed/i;

export const isPolicyLocale = (locale: Locale): locale is PolicyLocale => (policyLocales as readonly string[]).includes(locale);

/**
 * The version a visitor sees. Fail-closed: the production deployment shows published versions only, so a draft that
 * reaches main stays a 404 and the footer keeps saying the page is not ready. Previews and local servers show drafts.
 */
export function currentPolicy(slug: PolicySlug, env: Record<string, string | undefined> = process.env, versions = policies[slug]): PolicyVersion | null {
  const drafts = env.VERCEL_ENV !== 'production';
  return versions.find((entry) => entry.status === 'published' ? entry.effective !== null : drafts) ?? null;
}

/** An earlier published version by id, for its ?version= address. */
export const policyByVersion = (slug: PolicySlug, version: string, versions = policies[slug]): PolicyVersion | null =>
  versions.find((entry) => entry.version === version && entry.status === 'published') ?? null;

export const policyPath = (slug: PolicySlug) => `/${slug}`;
export const policyShown = (slug: PolicySlug, locale: Locale) => isPolicyLocale(locale) && currentPolicy(slug) !== null;
