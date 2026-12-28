import { OffersView, type OffersResult } from '@/components/studio-offers';
import { BulkOffers } from '@/components/studio-bulk-offers';
import { ContentCheck } from '@/components/content-check';
import { refreshAll } from '@/app/[locale]/studio/content-actions';
import { offersMark } from '@/lib/commerce/sale';
import { StudioShell } from '@/components/studio-shell';
import { checkOffer, confirmOffer, removeOffer, saveEdition, saveOffer } from '@/app/[locale]/studio/offer-actions';
import type { OffersData } from '@/lib/admin/offers';
import { studioBase, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';

export const metadata = { title: '관리자 · 판매 링크' };

/** Studio → 판매 링크 (migration 24): the outside page each product is bought on. Same gate as every studio page. */
export default async function StudioLinks({ searchParams }: { searchParams: Promise<{ edit?: string; edition?: string; saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioPath('links'));
  const [query, { data, error }] = await Promise.all([searchParams, supabase.rpc('studio_external_offers')]);
  const result: OffersResult = error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, data: data as OffersData };
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return <StudioShell title="판매 링크" path={studioPath('links')} access={access} problem={errorMessage(query.error)} description="유료 상품을 살 수 있는 외부 판매처 주소를 관리합니다. 결제와 파일 전달은 판매처가 맡습니다.">
    {result.ok && !query.edit && !query.edition && <BulkOffers data={result.data} mark={await offersMark()} />}
    {result.ok && (query.saved || query.edition) && <ContentCheck mark={await offersMark()} path="/books" refresh={refreshAll} />}
    <OffersView result={result} base={studioBase} edit={text(query.edit)} edition={text(query.edition)} saved={text(query.saved)}
      actions={{ save: saveOffer, edition: saveEdition, check: checkOffer, confirm: confirmOffer, remove: removeOffer }} />
  </StudioShell>;
}
