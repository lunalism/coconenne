import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import { studioItems } from '@/lib/admin/content-server';
import { itemStatus, type StudioItem } from '@/lib/admin/content';
import { studioRegisterOpen, studioPath, studioTextPath } from '@/lib/admin/paths';
import type { OffersData } from '@/lib/admin/offers';
import { issues } from '@/lib/catalog';
import { saleControls } from '@/lib/commerce/controls-server';
import { isFree, offerPrice, platforms, type OfferView } from '@/lib/commerce/offers';
import { workbookSlugs } from '@/lib/commerce/outside';
import { coverUrl } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { str } from '@/lib/content/content';
import { mediaPath } from '@/lib/content/media-path';
import { isDiaryEdition, pdfRef } from '@/lib/goods/keys';
import { diaryNames, goodsDesk, latestOf, nameOf } from '@/lib/goods/studio';
import { koreanJaEntries, koreanSeriesEntries } from '@/lib/i18n/catalog/korean-series';
import { supabaseConfig } from '@/lib/supabase/config';
import { keptLink, pausedRow, type CatalogRow, type CatalogSale, type CatalogState } from './catalog';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
type ProductRow = { slug: string; title: string; status: string; cover_path: string | null; updated_at: string; duration_months: number | null; series: string | null };
export type Catalog = { rows: CatalogRow[]; /** Places that could not be read: the list says so instead of looking complete. */ failed: string[]; /** The editions registered in Studio, as they are stored. */ pdfs: StudioItem[];
  /** What a product says of itself: whether it is free, and the one language it is explained in. */ about: Map<string, { free: boolean; explanation: string }> };

/**
 * All products, read from the three places that keep them. Nothing is written. `selling: false` for a server action, which cannot ask
 * what a page offers (the language of a page is not known there): every line then says that nothing is known about its sale.
 */
export async function studioCatalog(supabase: Client, selling = true): Promise<Catalog> {
  const [products, desk, sale, shown, controls, kept] = await Promise.all([supabase.from('products').select('slug,title,status,cover_path,updated_at,duration_months,series').order('slug').limit(1000).overrideTypes<ProductRow[], { merge: false }>(), goodsDesk(supabase), selling ? saleState() : null, studioItems(supabase, 'product'), selling ? saleControls() : null, selling ? supabase.rpc('studio_external_offers') : null]);
  const hidden = new Set((shown.ok ? shown.data : []).filter((row) => row.shown !== 'shown').map((row) => row.key)), failed: string[] = shown.ok ? [] : ['비공개 여부'], rows: CatalogRow[] = [], base = supabaseConfig()?.url, about: Catalog['about'] = new Map();
  const saved = kept && !kept.error ? (kept.data as OffersData | null)?.offers ?? [] : [];
  const soldAs = (view: OfferView | undefined, slug: string, state: CatalogState): Pick<CatalogRow, 'sale' | 'link' | 'store' | 'price'> => { const offer = view?.state === 'on_sale' ? view.offers[0] : null, quiet = !view || view.state === 'preparing', own = quiet ? keptLink(saved, slug) : null; return { sale: !quiet ? view.state : own?.waits && state === 'live' ? 'check' : 'none', link: offer || own ? true : sale?.known && !kept?.error && quiet ? false : null, store: offer ? platforms[offer.platform].name : '', price: offer ? offerPrice(offer, 'ko') ?? '' : '' }; };
  if (sale && !sale.known) failed.push('판매 상태');
  if (products.error) failed.push('이전 상품');
  for (const row of products.data ?? []) {
    const state: CatalogState = row.status === 'archived' ? 'archived' : row.status !== 'published' ? 'draft' : hidden.has(row.slug) ? 'hidden' : 'live', diary = row.duration_months !== null;
    rows.push({ id: `product/${row.slug}`, key: row.slug, name: row.title ?? row.slug, also: '', series: row.series ?? '', type: diary ? 'diary' : workbookSlugs.includes(row.slug) ? 'book' : 'other', language: '', state, status: state === 'draft' ? '작성 중 (예전 자체 판매용)' : { live: '공개', hidden: '비공개', archived: '보관' }[state], draft: false, ...soldAs(sale?.outside.get(row.slug)?.view, row.slug, state), cover: coverUrl(row.cover_path, base), updated: row.updated_at ?? '', edit: `${studioPath('products')}/${row.slug}`, missing: '' });
  }
  const stored = new Set((products.data ?? []).map((row) => row.slug)), books = [...issues.map((one) => ({ slug: one.slug, name: one.title, cover: one.cover, language: 'ko', series: '365일 일본어 손글씨' })),
    ...[...koreanSeriesEntries, ...koreanJaEntries].flatMap((one) => (one.slug && one.issue ? [{ slug: one.slug, name: `한국어 손글씨 — ${one.issue.month}월호 (${one.edition === 'korean-handwriting-ja' ? '일본어' : '영어'} 해설)`, cover: one.cover, language: one.edition === 'korean-handwriting-ja' ? 'ja' : 'en', series: 'Korean Handwriting 365' }] : []))];
  for (const one of books) if (!stored.has(one.slug)) rows.push({ id: `book/${one.slug}`, key: one.slug, name: one.name, also: one.series, series: one.series, type: 'book', language: one.language, state: hidden.has(one.slug) ? 'hidden' : 'live', status: hidden.has(one.slug) ? '비공개' : '공개', draft: false, ...soldAs(sale?.outside.get(one.slug)?.view, one.slug, hidden.has(one.slug) ? 'hidden' : 'live'), cover: one.cover, updated: '', edit: studioTextPath('product', one.slug), missing: '' });
  if (!desk.ok) failed.push('새로 등록한 상품');
  else {
    const items = new Map(desk.rows.item.map((row) => [row.key, row])), diaries = new Map(diaryNames.map((one) => [one.key, one.name])), series = new Map(desk.rows.collection.map((row) => [row.key, row])), used = new Set<string>();
    const line = (item: StudioItem | undefined, pdf: StudioItem | undefined) => {
      const ref = pdf ? pdfRef(pdf.key)! : null, parent = item?.key ?? ref!.parent, main = pdf ?? item!, mine = itemStatus(main), own = item ? latestOf(item) : null, file = pdf ? latestOf(pdf) : null, diary = isDiaryEdition(parent);
      const shelf = series.get(str(own?.shared.collection)), shut = [pdf, item, shelf].find((row) => row && row.shown !== 'shown'), state: CatalogState = shut ? (shut.shown === 'archived' ? 'archived' : 'hidden') : (!pdf || pdf.current) && (!item || item.current) ? (pdf ? 'live' : 'draft') : 'draft';
      const offer = (pdf?.current ? pdf.content : file)?.shared, url = str(offer?.sale_url), selling = str(offer?.sale_state), sold: CatalogSale = selling === 'stopped' || selling === 'ended' ? selling : selling === 'on_sale' ? (url && offer?.sale_ok === true ? 'on_sale' : 'check') : 'none', price = offer?.price_minor;
      const media = str(own?.shared.cover_media) || (file?.shared.page_media as readonly string[] | undefined)?.[0] || '', missing = [pdf, item].filter((row): row is StudioItem => !!row && !!row.open).map((row) => desk.missingText(row)).filter(Boolean).join(', ');
      rows.push({ id: `goods/${main.key}`, key: main.key, name: item ? nameOf(item) : diaries.get(parent) ?? parent, also: own ? [own.ko.title, own.en?.title, own.ja?.title].map(str).join(' ') : 'diary', series: shelf ? nameOf(shelf) : '', type: diary ? 'diary' : 'book', language: ref?.language ?? '', state, status: shut ? itemStatus(shut).label : pdf ? mine.label : 'PDF 없음', draft: !!pdf?.open || !!item?.open,
        sale: sold, link: !!url, store: url ? 'Gumroad' : '', price: typeof price === 'number' ? (price ? `$${(price / 100).toFixed(2)}` : '무료') : '', cover: media ? mediaPath(media, 320) : null, updated: [main.updated_at ?? '', item?.updated_at ?? ''].sort().at(-1)!, edit: studioRegisterOpen(main.key), missing });
    };
    for (const item of desk.rows.item) { const { shared } = (item.current && item.content) || latestOf(item), shelf = series.get(str(shared.collection)); about.set(item.key, { free: shared.free === true, explanation: str(shared.explanation) || (shelf ? str(((shelf.current && shelf.content) || latestOf(shelf)).shared.explanation) : '') }); }
    for (const pdf of desk.rows.pdf) { const parent = pdfRef(pdf.key)?.parent; if (!parent) continue; used.add(parent); line(items.get(parent), pdf); }
    for (const item of desk.rows.item) if (!used.has(item.key)) line(item, undefined);
  }
  for (const row of rows) if (controls && row.id.startsWith('goods/')) {
    const parent = row.key.split('--')[0], mine = about.get(parent);
    if (pausedRow(row, isFree(mine?.free, row.price === '무료' ? 0 : null) ? { free: true } : {}, mine?.explanation ?? '', controls)) { row.sale = 'stopped'; row.paused = true; }
  }
  return { rows, failed, pdfs: desk.ok ? desk.rows.pdf : [], about };
}
