import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { isStoredRender } from '@/lib/cache/render';
import { tags } from '@/lib/cache/tags';
import { allOpen, controlsInForce, type SaleControls } from '@/lib/commerce/controls';
import { isService } from '@/lib/site/environment';
import { salesMode } from '@/lib/site/switches';

/**
 * The sale settings in force. The site's own shop does not use them. When they cannot be told, a page made for one request offers
 * nothing, and a page that would be kept is not made: the last good one stays, as with every other reading (lib/cache/read.ts).
 */
export const saleControls = cache(async (): Promise<SaleControls> => {
  if (salesMode() !== 'external') return allOpen;
  const answer = await publicRead('sale_controls', { tag: tags.offers }), missing = !answer || beforeMigration(answer.error);
  const { controls, known } = controlsInForce({ data: answer?.data, missing, failed: !!answer?.error }, isService());
  if (!known) {
    const why = `Sale settings could not be read: ${answer?.error?.code ?? (answer ? 'malformed' : 'no database')}`;
    console.error(why);
    if (await isStoredRender()) throw new Error(why);
  }
  return controls;
});
