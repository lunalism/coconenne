import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { tags } from '@/lib/cache/tags';
import { allClosed, allOpen, saleControlsFrom, type SaleControls } from '@/lib/commerce/controls';
import { salesMode } from '@/lib/site/switches';

/** The sale settings in force. The site's own shop does not use them. Before migration 31 and without a database: everything on. */
export const saleControls = cache(async (): Promise<SaleControls> => {
  if (salesMode() !== 'external') return allOpen;
  const answer = await publicRead('sale_controls', { tag: tags.offers });
  if (!answer || beforeMigration(answer.error)) return allOpen;
  const controls = answer.error ? null : saleControlsFrom(answer.data);
  if (!controls) console.error(`Sale settings could not be read: ${answer.error?.code ?? 'malformed'}`);
  return controls ?? allClosed;
});
