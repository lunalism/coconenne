import 'server-only';
import { cache } from 'react';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { koreanEditions, koreanMonthName, koreanSeriesText, type KoreanSeriesEntry } from '@/lib/i18n/catalog/korean-series';
import { issues as builtInIssues, seriesTitle, type Issue } from '@/lib/catalog';
import { setOffers, workbookRef } from '@/lib/commerce/listings';
import { moneyText, offerCopy, type Offer, type OfferView } from '@/lib/commerce/offers';
import { sellsIn } from '@/lib/commerce/controls';
import { saleControls } from '@/lib/commerce/controls-server';
import { saleState } from '@/lib/commerce/sale';
import { str } from '@/lib/content/content';
import { bookOrder, seriesText } from '@/lib/content/server';
import { goodsView } from '@/lib/goods/server';
import { setSaving, setWhole, type GoodsItem, type GoodsSeries } from '@/lib/goods/goods';
import { localePath, type Locale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';
import { showcase } from '@/lib/i18n/products';
import { shopCopy } from './copy';
import type { Picture } from '@/lib/goods/server';

// One shape for every series, built in or registered in Studio, so that lists and pages are written once.
export type Card = { key: string; href: string; cover: Picture | null; name: string; theme: string; themeLang?: string; pages: number; volume: number | null; free: boolean; view: OfferView };
export type SetRow = { key: string; name: string; offer: Offer; note: string };
export type Line = { key: string; title: string; learners: string; goal: string; note: string; steps: readonly (readonly [string, string])[]; volumes: number; months: boolean; cards: Card[]; sets: SetRow[] };

const pageCover = (src: string): Picture => ({ src, width: 900, height: 1273 });
const offerOf = (view: OfferView) => (view.state === 'on_sale' ? view.offers[0] : null);
/** “15.99 for six”, beside what the six cost one by one now: nothing is said about a saving that the prices do not show. */
export function setRow(locale: Locale, key: string, name: string, set: { count: number; from: number; offer: Offer }, cards: readonly Card[]): SetRow {
  const t = shopCopy[locale], saving = setSaving(set, cards.map((card) => ({ volume: card.volume, offer: offerOf(card.view) }))), money = (minor: number) => moneyText(minor, set.offer.currency!, locale);
  return { key, name, offer: set.offer, note: saving ? `${t.setSum(money(saving.sum))} · ${t.save(money(saving.saved))} (${Math.floor((saving.saved * 100) / saving.sum)}%)` : '' };
}

/** The monthly workbooks explained in this language: the only built-in ones its storefront lists. */
export const monthlyLine = cache(async (locale: Locale): Promise<Line | null> => {
  const t = shopCopy[locale], { outside, listings } = await saleState(), id = locale === 'ko' ? 'bimoji-ko' : `korean-handwriting-${locale}` as const, own = await seriesText(id, locale);
  const view = (slug: string): OfferView => outside.get(slug)?.view ?? { state: 'preparing' };
  let cards: Card[];
  if (locale === 'ko') cards = (await bookOrder(builtInIssues, locale)).map((issue) => ({ key: issue.slug, href: `/books/${issue.slug}`, cover: pageCover(issue.cover), name: issue.shortTitle, theme: issue.theme, pages: issue.pages, volume: issue.month, free: false, view: view(issue.slug) }));
  else {
    if (!editionServed(id, (await currentAvailability()).served)) return null;
    cards = (await bookOrder(koreanEditions[id as keyof typeof koreanEditions].entries, locale)).map((entry) => ({ key: entry.slug!, href: localePath(locale, `/books/${entry.slug}`), cover: pageCover(entry.cover), name: koreanMonthName(locale, entry.issue!.month),
      theme: showcase[locale].place[entry.issue!.place], pages: entry.pages, volume: entry.issue!.month, free: false, view: view(entry.slug!) }));
  }
  if (!cards.length) return null;
  const c = offerCopy(locale), sets = setOffers(listings, cards[0].key).map(({ key, offer }) => setRow(locale, key, c[key], { count: key === 'half' ? 6 : 12, from: 1, offer }, cards));
  return { key: id, title: str(own.title) || (locale === 'ko' ? seriesTitle : showcase[locale].seriesTitle), learners: t.seriesFor, goal: str(own.lede) || t.seriesGoal, note: str(own.note) || t.seriesPick, steps: t.steps as [string, string][], volumes: cards.length, months: true, cards, sets };
});

/** A series registered in Studio, with the volumes that are on this shelf now. */
export async function goodsLine(locale: Locale, series: GoodsSeries, items: readonly GoodsItem[], covers: ReadonlyMap<string, Picture | null>): Promise<Line> {
  const t = shopCopy[locale], [sells, ...cards] = await Promise.all([saleControls().then((controls) => sellsIn(controls, locale)), ...items.map((item) => goodsCard(locale, item, covers))]);
  return { key: series.key, title: series.title, learners: series.learners, goal: series.goal, note: series.note, steps: series.steps.map(({ title, text }) => [title, text] as const), volumes: cards.length, months: false, cards,
    // A set is offered only while every volume in it is on sale here: nobody buys a volume that does not exist. A volume that is free does not open it while the sale is held back.
    sets: series.sets.filter((set) => sells && setWhole(set, cards.map((card) => ({ volume: card.volume, offer: offerOf(card.view) })))).map((set, index) => setRow(locale, `set-${index}`, t.setName(set.from, set.from + set.count - 1), set, cards)) };
}
export async function goodsCard(locale: Locale, item: GoodsItem, covers: ReadonlyMap<string, Picture | null>): Promise<Card> {
  return { key: item.key, href: localePath(locale, `/products/${item.key}`), cover: covers.get(item.cover) ?? null, name: item.series && item.volume ? shopCopy[locale].volume(item.volume) : item.title, theme: item.series && item.volume ? item.subtitle || item.title : item.subtitle,
    pages: item.pdfs[0]?.pages ?? 0, volume: item.volume, free: item.free, view: await goodsView(item, locale) };
}

/** The first workbook a new learner opens in this language, free of charge. */
export async function freeCard(locale: Locale): Promise<{ href: string; title: string; cover: string; pages: number } | null> {
  if (locale === 'ko') { const { freeWorkbook } = await import('@/lib/catalog'); return { href: '/free-workbook', title: freeWorkbook.title, cover: freeWorkbook.cover, pages: freeWorkbook.pages }; }
  const id = `korean-handwriting-${locale}` as const, edition = koreanEditions[id];
  if (!editionServed(id, (await currentAvailability()).served)) return null;
  return { href: localePath(locale, edition.freePath), title: koreanSeriesText(locale, edition.free).title, cover: edition.free.cover, pages: edition.free.pages };
}

export type Workbook = { slug: string; locale: Locale; explanation: Locale; learning: 'ko' | 'ja'; name: string; theme: string; month: number; pages: number; days: number; topics: readonly string[]; printed: string };
/** A built-in monthly workbook as its page describes it, in any page language. */
export function issueFacts(locale: Locale, issue: Issue): Workbook {
  const words = locale === 'ko' ? null : bimojiCopy[locale];
  return { slug: issue.slug, locale, explanation: 'ko', learning: 'ja', name: words ? words.issueTitle(issue) : issue.title, theme: words ? words.theme(issue).text : issue.theme, month: issue.month, pages: issue.pages, days: issue.days, topics: [], printed: `365日の美文字習慣 ${issue.month}月号` };
}
export function koreanFacts(locale: Locale, entry: KoreanSeriesEntry): Workbook {
  const text = koreanSeriesText(locale, entry);
  return { slug: entry.slug!, locale, explanation: koreanEditions[entry.edition].language, learning: 'ko', name: text.title, theme: locale === 'ko' ? entry.issue!.place : showcase[locale].place[entry.issue!.place], month: entry.issue!.month, pages: entry.pages, days: entry.days, topics: entry.topics, printed: '' };
}
export const refOf = workbookRef;
