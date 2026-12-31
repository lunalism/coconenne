import 'server-only';
import { cache } from 'react';
import { contentRows, showingDrafts } from '@/lib/content/server';
import { mediaFiles } from '@/lib/content/media';
import { mediaPath, type Media } from '@/lib/content/media-path';
import { str, type Content } from '@/lib/content/content';
import { saleControls } from '@/lib/commerce/controls-server';
import { controlledView } from '@/lib/commerce/controls';
import type { OfferView } from '@/lib/commerce/offers';
import { locales, type Locale } from '@/lib/i18n/config';
import { salesMode, switchedOn } from '@/lib/site/switches';
import { shopCopy } from '@/lib/shop/copy';
import { pictureMode, storageBase } from '@/lib/shop/pictures';
import type { Shot } from '@/lib/shop/shots';
import { goodsFrom, itemView, noGoods, noRows, type Goods, type GoodsItem, type GoodsPdf } from './goods';

/** Goods registered in Studio, as one language's pages show them. They are sold on outside platforms only: this site's own shop knows none. */
export const goodsNow = cache(async (locale: Locale): Promise<Goods> => {
  if (salesMode() !== 'external') return noGoods;
  const [category, collection, item, pdf, drafts] = await Promise.all([contentRows('category'), contentRows('collection'), contentRows('item'), contentRows('pdf'), showingDrafts()]);
  return category.length + collection.length + item.length + pdf.length ? goodsFrom({ category, collection, item, pdf }, locale, !drafts) : noRowsGoods(locale);
});
const noRowsGoods = (locale: Locale) => goodsFrom(noRows, locale);

/** Languages a product has a title in. */
export const itemTexts = cache(async (key: string): Promise<Locale[]> => {
  const content: Content | null | undefined = (await contentRows('item')).find((row) => row.key === key)?.content;
  return locales.filter((code) => str(content?.[code]?.title));
});

/** Whether any diary has a published Japanese PDF. */
export const japaneseDiary = (goods: Goods) => [...goods.diaries.values()].some((list) => list.some((pdf) => pdf.language === 'ja'));

/** What the button says, after the switches and the pauses that Studio holds over every sale. */
export async function goodsView(item: GoodsItem, locale: Locale): Promise<OfferView> {
  return switchedOn('external_links') ? controlledView(itemView(item), await saleControls(), locale) : { state: 'preparing' };
}
export async function pdfView(pdf: GoodsPdf, locale: Locale): Promise<OfferView> {
  if (!switchedOn('external_links') || !pdf.offer) return { state: 'preparing' };
  return controlledView(pdf.offer.state === 'on_sale' ? { state: 'on_sale', offers: [pdf.offer] } : { state: pdf.offer.state }, await saleControls(), locale);
}

export const filesOf = (ids: readonly (string | null)[]) => mediaFiles([...new Set(ids.filter((id): id is string => !!id))].sort().join(','));
export type Picture = Pick<Shot, 'src' | 'width' | 'height' | 'srcSet' | 'avif' | 'unoptimized'>;
export function pictureOf(file: Media | undefined): Picture | null {
  if (!file) return null;
  // Straight from the public bucket once Studio has put it there (lib/goods/share.ts); until then through this site.
  const base = file.shared && ['storage', 'hybrid'].includes(pictureMode()) ? storageBase() : null, ending = file.mime === 'image/webp' ? 'webp' : file.mime === 'image/png' ? 'png' : 'jpg';
  const at = (size: number | 'original') => (base ? `${base}/media/${file.id}/${size}.${ending}` : mediaPath(file.id, size));
  return { src: at(file.sizes.at(-1) ?? 'original'), srcSet: file.sizes.map((size) => `${at(size)} ${size}w`).join(', '), width: file.width, height: file.height };
}

/** The cover and the chosen pages of one edition. A page whose picture is missing is left out, never shown empty. */
export async function pdfShots(locale: Locale, name: string, cover: string | null, pdf: GoodsPdf): Promise<Shot[]> {
  const t = shopCopy[locale], files = await filesOf([cover, ...pdf.shows.map((page) => page.media)]), front = cover ? pictureOf(files.get(cover)) : null;
  const pages = pdf.shows.flatMap((page): Shot[] => { const picture = pictureOf(files.get(page.media)); return picture ? [{ ...picture, where: t.page(page.page, pdf.pages), title: page.title || t.page(page.page, pdf.pages), caption: page.caption, alt: `${name} · ${page.title || t.page(page.page, pdf.pages)}` }] : []; });
  return front && pdf.shows[0]?.page !== 1 ? [{ ...front, where: t.page(1, pdf.pages), title: t.cover, caption: '', alt: `${name} · ${t.cover}` }, ...pages] : pages;
}
