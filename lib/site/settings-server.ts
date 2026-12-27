import 'server-only';
import { cache } from 'react';
import { publicRead } from '@/lib/cache/read';
import { ages, tags } from '@/lib/cache/tags';
import { hostNames, siteEnvironment } from './environment.ts';

/** The hosting company for the seller details: the name saved in Studio (migration 24), else the host this server recognises. */
export const hostingProvider = cache(async (): Promise<string | null> => {
  const known = hostNames[siteEnvironment().host] ?? null;
  const answer = await publicRead('site_public', { tag: tags.hosting, age: ages.site });
  if (!answer) return known;
  const { data, error } = answer;
  const saved = error ? null : (data as { hosting_provider?: unknown } | null)?.hosting_provider;
  return typeof saved === 'string' && saved ? saved : known;
});
