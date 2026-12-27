// The policy texts this deployment was built with. Pure module: relative imports only (node --test).
//
// Policies are now written and published in Studio → 설정 → 정책 및 약관 (migration 22). These texts are the starting point
// Studio imports, and what a review deployment shows until a version is published there (lib/policies/server.ts).
// Do not publish by editing them.
import type { Locale } from '../i18n/config.ts';
import { draftsShown } from '../site/environment.ts';
import { salesMode } from '../site/switches.ts';
import { unsettled } from './content.ts';
import { license } from './license.ts';
import { privacy } from './privacy.ts';
import { refund } from './refund.ts';
import { terms } from './terms.ts';
import { policyLocales, policySlugs, type PolicyLocale, type PolicyMode, type PolicySlug, type PolicyVersion } from './types.ts';

export { unsettled };
export { policyLocales, policySlugs, type PolicyLocale, type PolicyMode, type PolicySlug, type PolicyVersion };

/** Newest first. */
export const policies: Record<PolicySlug, readonly PolicyVersion[]> = { terms, privacy, refund, license };

export const isPolicyLocale = (locale: Locale): locale is PolicyLocale => (policyLocales as readonly string[]).includes(locale);

/**
 * The version a visitor sees. Fail-closed: the real site shows published versions only, so a draft that reaches main
 * stays a 404 and the footer keeps saying the page is not ready. Previews and local servers show the drafts written for
 * `mode` (how products are sold); a published version is shown whatever its mode.
 */
export function currentPolicy(slug: PolicySlug, env: Record<string, string | undefined> = process.env, versions = policies[slug], mode: PolicyMode = salesMode(env)): PolicyVersion | null {
  const drafts = draftsShown(env);
  return versions.find((entry) => entry.status === 'published' ? entry.effective !== null : drafts && (!entry.mode || entry.mode === mode)) ?? null;
}

/** The newest text for the way this site sells: what Studio imports as a first draft. */
export const builtInPolicy = (slug: PolicySlug, mode: PolicyMode = salesMode()): PolicyVersion => policies[slug].find((entry) => !entry.mode || entry.mode === mode) ?? policies[slug][0];

/** An earlier published version by id, for its ?version= address. */
export const policyByVersion = (slug: PolicySlug, version: string, versions = policies[slug]): PolicyVersion | null =>
  versions.find((entry) => entry.version === version && entry.status === 'published') ?? null;

export const policyPath = (slug: PolicySlug) => `/${slug}`;
