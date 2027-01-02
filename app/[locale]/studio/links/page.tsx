import { LinksList } from '@/components/studio-links';
import { readLinkFilter } from '@/lib/admin/links';
import { studioLinks } from '@/lib/admin/links-server';
import { OffersView, type OffersResult } from '@/components/studio-offers';
import { BulkOffers } from '@/components/studio-bulk-offers';
import { ContentCheck } from '@/components/content-check';
import { refreshAll } from '@/app/[locale]/studio/content-actions';
import { offersMark } from '@/lib/commerce/sale';
import { StudioShell } from '@/components/studio-shell';
import { ListingsView } from '@/components/studio-listings';
import { SaleControlsView } from '@/components/studio-sale-controls';
import type { ControlRow } from '@/lib/commerce/controls';
import type { ListingRow } from '@/lib/admin/listings';
import { compareLinks, restoreSaleControls, saveSaleControls, checkListing, checkOffer, confirmListing, confirmOffer, resetListing, saveListing, removeOffer, saveEdition, saveOffer } from '@/app/[locale]/studio/offer-actions';
import type { OffersData } from '@/lib/admin/offers';
import { studioBase, studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';

export const metadata = { title: '관리자 · 판매 링크' };

/** Studio → 판매 링크 (migration 24): the outside page each product is bought on. Same gate as every studio page. */
export default async function StudioLinks({ searchParams }: { searchParams: Promise<{ edit?: string; edition?: string; listing?: string; saved?: string; error?: string } & Record<string, string | string[] | undefined>> }) {
  const { supabase, access } = await requireAdmin(studioPath('links'));
  const [query, { data, error }, pages, controls] = await Promise.all([searchParams, supabase.rpc('studio_external_offers'), supabase.rpc('studio_external_listings'), supabase.rpc('studio_sale_controls')]);
  const result: OffersResult = error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, data: data as OffersData };
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  const single = !!(query.edit || query.edition || query.listing), links = single ? null : await studioLinks(supabase, result.ok ? result.data : null, pages.error ? null : (pages.data as ListingRow[] | null) ?? []);
  const list = links && <LinksList data={links} first={readLinkFilter(query)} compare={compareLinks} />;
  return <StudioShell title="판매 링크" path={studioPath('links')} access={access} problem={errorMessage(query.error)} description="유료 상품을 살 수 있는 외부 판매처 주소를 관리합니다. 결제와 파일 전달은 판매처가 맡습니다.">
    {!query.edit && !query.edition && !query.listing && <SaleControlsView rows={controls.error ? null : (controls.data as ControlRow[] | null) ?? []} base={studioBase} saved={query.saved === 'controls'} actions={{ save: saveSaleControls, restore: restoreSaleControls }} />}
    {result.ok && (query.edition || (query.saved && !text(query.saved).startsWith('compared'))) && <ContentCheck mark={await offersMark()} path="/books" refresh={refreshAll} />}
    {!query.listing && <OffersView overview={list ?? true} result={result} base={studioBase} edit={text(query.edit)} edition={text(query.edition)} saved={text(query.saved)}
      actions={{ save: saveOffer, edition: saveEdition, check: checkOffer, confirm: confirmOffer, remove: removeOffer }} />}
    {!query.edit && !query.edition && <ListingsView rows={pages.error ? null : (pages.data as ListingRow[] | null) ?? []} offers={result.ok ? result.data : null} base={studioBase} open={text(query.listing)} saved={text(query.saved)}
      actions={{ save: saveListing, check: checkListing, confirm: confirmListing, reset: resetListing }} />}
    {result.ok && !single && <BulkOffers data={result.data} mark={await offersMark()} />}
  </StudioShell>;
}
