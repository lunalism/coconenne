import 'server-only';
import { cache } from 'react';
import type { Locale } from '@/lib/i18n/config';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { currentPolicy, isPolicyLocale, policySlugs, type PolicySlug } from '.';
import { builtInView, storedView, type PolicyState, type StoredPage } from './view';

/** The function does not exist: a database before migration 22. Anything else is a real failure. */
const beforeMigration = (error: { code?: string }) => error.code === 'PGRST202' || error.code === '42883';

/** Which policies can be read in a language, with their titles, for links. Read per request, so publishing needs no redeployment. */
export const policyLinks = cache(async (locale: Locale): Promise<Partial<Record<PolicySlug, string>>> => {
  if (!isPolicyLocale(locale)) return {};
  const out: Partial<Record<PolicySlug, string>> = {};
  for (const slug of policySlugs) { const entry = currentPolicy(slug); if (entry) out[slug] = entry.text[locale].title; }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return out;
  const { data, error } = await supabase.rpc('policy_index');
  if (error) {
    if (!beforeMigration(error)) console.error(`Policy index query failed: ${error.code ?? 'unknown'}`);
    return out;
  }
  for (const row of (data ?? []) as { slug: string; locale: string; title: string }[]) {
    const slug = policySlugs.find((item) => item === row.slug);
    if (slug && row.locale === locale) out[slug] = row.title;
  }
  return out;
});

/** One policy for a visitor. A failed read is reported as such; it never falls back to a text that may be out of date. */
export const policyState = cache(async (slug: PolicySlug, locale: Locale, version?: string): Promise<PolicyState> => {
  if (!isPolicyLocale(locale)) return { state: 'none' };
  const builtIn = (): PolicyState => { const view = builtInView(slug, locale, version); return view ? { state: 'shown', view } : { state: 'none' }; };
  const supabase = await createSupabaseServerClient();
  if (!supabase) return builtIn();
  const wanted = version && /^[1-9]\d{0,5}$/.test(version) ? Number(version) : null;
  const { data, error } = await supabase.rpc('policy_page', { p_slug: slug, p_locale: locale, p_version: wanted });
  if (error) {
    if (beforeMigration(error)) return builtIn();
    console.error(`Policy query failed: ${error.code ?? 'unknown'}`);
    return { state: 'unavailable' };
  }
  const view = storedView(data as StoredPage, version);
  return view === null ? builtIn() : view === 'not-found' ? { state: 'none' } : { state: 'shown', view };
});
