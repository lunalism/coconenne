import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { ages, tags } from '@/lib/cache/tags';
import { aiContact, publicAiSupport, type AiContact } from '@/lib/commerce/ai-support';
import type { Locale } from '@/lib/i18n/config';

const read = cache(async () => {
  const answer = await publicRead('ai_support', { tag: tags.seller, age: ages.site });
  if (answer?.error && !beforeMigration(answer.error)) console.error(`AI support could not be read: ${answer.error.code ?? 'unknown'}`);
  return !answer || answer.error ? null : publicAiSupport(answer.data);
});
/** The telephone assistant as pages in this language show it. Null while it is switched off, before migration 32, and when it cannot be read. */
export const aiSupport = async (locale: Locale): Promise<AiContact | null> => aiContact(await read(), locale);
