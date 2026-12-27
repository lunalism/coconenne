import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { hostNames, siteEnvironment } from './environment.ts';

/** The hosting company for the seller details: the name saved in Studio (migration 24), else the host this server recognises. */
export const hostingProvider = cache(async (): Promise<string | null> => {
  const known = hostNames[siteEnvironment().host] ?? null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return known;
  const { data, error } = await supabase.rpc('site_public');
  const saved = error ? null : (data as { hosting_provider?: unknown } | null)?.hosting_provider;
  return typeof saved === 'string' && saved ? saved : known;
});
