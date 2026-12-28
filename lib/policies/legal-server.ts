import 'server-only';
import { cache } from 'react';
import { ages, tags } from '@/lib/cache/tags';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { storedView, type PolicyView, type StoredPage } from './view';

export type LegalStatus = { visible: boolean; footer: boolean };
const hidden: LegalStatus = { visible: false, footer: false };

/** Whether visitors can open 特定商取引法に基づく表記 and whether the Japanese footer links to it. A failed read hides both. */
export const legalStatus = cache(async (): Promise<LegalStatus> => {
  const answer = await publicRead('legal_status', { tag: tags.policies, age: ages.site });
  if (!answer) return hidden;
  if (answer.error) { if (!beforeMigration(answer.error)) console.error(`Legal status query failed: ${answer.error.code ?? 'unknown'}`); return hidden; }
  const row = answer.data as Partial<LegalStatus> | null;
  return { visible: row?.visible === true, footer: row?.visible === true && row.footer === true };
});

/** The version in force, or null while the page is not shown. */
export async function legalPage(): Promise<PolicyView | null> {
  if (!(await legalStatus()).visible) return null;
  const answer = await publicRead('policy_page', { args: { p_slug: 'legal', p_locale: 'ja', p_version: null }, tag: tags.policies });
  const view = answer && !answer.error ? storedView(answer.data as StoredPage, undefined) : null;
  return view && view !== 'not-found' && view.status === 'published' ? view : null;
}
