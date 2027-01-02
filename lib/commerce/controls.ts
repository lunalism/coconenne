// Studio → 판매 링크 → 전체 판매 설정 (migration 31): outside selling switched on and off as a whole and per language.
// Pure module with relative imports for node --test. It only takes links away; orders, payments and membership of this
// site have their own locks (lib/site/switches.ts, private.feature_switches) and cannot be opened from here.
import type { Locale } from '../i18n/config.ts';
import { builtInListings, type Listings } from './listings.ts';
import type { Offer, OfferView } from './offers.ts';

export const controlLabels = { all: '전체 외부 판매 (유료)', ko: '한국어 화면의 구매 버튼', en: '영어 화면의 구매 버튼', ja: '일본어 화면의 구매 버튼', free: '무료 교재 받기 (이 사이트)', outside_free: '외부 무료 상품 연결 (Gumroad)' } as const;
export type ControlName = keyof typeof controlLabels;
export const controlNames = Object.keys(controlLabels) as ControlName[];
export const noticeNames = { ko: 'notice_ko', en: 'notice_en', ja: 'notice_ja' } as const satisfies Record<Locale, string>;
export type SaleControls = Record<ControlName, boolean> & Record<(typeof noticeNames)[Locale], string | null>;

/** Nothing saved yet: everything is on, as the site worked before migration 31. */
export const allOpen: SaleControls = { all: true, ko: true, en: true, ja: true, free: true, outside_free: true, notice_ko: null, notice_en: null, notice_ja: null };
/** The settings could not be read: no link is offered rather than one the operator may have taken away. */
export const allClosed: SaleControls = { ...allOpen, all: false, free: false, outside_free: false };

export const noticeOk = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 200 && !/[<>\u0000-\u001f\u007f]/.test(value);
/** The stored settings, null when anything in them is not what it should be. `null` as stored means nothing was saved. */
export function saleControlsFrom(data: unknown): SaleControls | null {
  if (data === null || data === undefined) return allOpen;
  const row = data as Record<string, unknown>;
  if (typeof data !== 'object' || controlNames.some((name) => typeof row[name] !== 'boolean') || Object.values(noticeNames).some((name) => row[name] !== null && !noticeOk(row[name]))) return null;
  return Object.fromEntries(Object.keys(allOpen).map((name) => [name, row[name]])) as SaleControls;
}

/**
 * The settings in force after one reading. `missing`: there is no database, or it does not know the question. Away from the real site that
 * is a database before migration 31, and everything is on. On the real site PostgREST says the very same while it loads its list of
 * functions, so there it opens nothing. `known` false: the reading says nothing about what was saved.
 */
export function controlsInForce(answer: { data: unknown; missing: boolean; failed: boolean }, service: boolean): { controls: SaleControls; known: boolean } {
  if (answer.missing) return service ? { controls: allClosed, known: false } : { controls: allOpen, known: true };
  const controls = answer.failed ? null : saleControlsFrom(answer.data);
  return controls ? { controls, known: true } : { controls: allClosed, known: false };
}

/** Whether pages in this language offer paid products. Each language depends on its own switch and the one for all. */
export const sellsIn = (controls: SaleControls, locale: Locale) => controls.all && controls[locale];
/** The one question for every button: what is sold follows the sale and its language, what is given away on an outside page the switch of those. */
export const offeredIn = (offer: Pick<Offer, 'free'>, controls: SaleControls, locale: Locale) => (offer.free ? controls.outside_free : sellsIn(controls, locale));
/**
 * A product as a page in this language shows it, each edition by itself. Only what is on sale changes: a product not for sale keeps
 * saying so. The notice is about the sale, so a page on which only something free is held back does not show it.
 */
export function controlledView(view: OfferView, controls: SaleControls, locale: Locale): OfferView {
  if (view.state !== 'on_sale') return view;
  const offers = view.offers.filter((offer) => offeredIn(offer, controls, locale)), notice = view.offers.some((offer) => !offer.free) ? controls[noticeNames[locale]] : null;
  return offers.length === view.offers.length ? view : offers.length ? { state: 'on_sale', offers } : { state: 'stopped', ...(notice ? { notice } : {}) };
}
const paid = (id: keyof typeof builtInListings) => ['diary', 'workbook'].includes(builtInListings[id].kind);
/** The outside pages a page in this language may link to: sets with the paid ones, samples and free files with theirs. */
export const controlledListings = (listings: Listings, controls: SaleControls, locale: Locale): Listings =>
  new Map([...listings].filter(([id]) => (paid(id) ? sellsIn(controls, locale) : controls.outside_free)));

/** Two ways to shut in a hurry. They only set the switches of the form: nothing is saved before the operator has read what changes. The languages keep their own settings. */
export const stops = { paid: { label: '유료 구매 버튼 전체 중지', off: ['all'] }, every: { label: '유료 및 무료 배포 버튼 전체 중지', off: ['all', 'free', 'outside_free'] } } as const satisfies Record<string, { label: string; off: readonly ControlName[] }>;
export type Stop = keyof typeof stops;
export const stopped = (controls: SaleControls, stop: Stop): SaleControls => ({ ...controls, ...Object.fromEntries(stops[stop].off.map((name) => [name, false])) });
export const isStopped = (controls: SaleControls, stop: Stop) => stops[stop].off.every((name) => !controls[name]);
/** What a visitor finds with these settings, one line for each thing that can be held back by itself. */
export const controlScope = (controls: SaleControls): { name: string; open: boolean; says: string }[] => [
  ...(['ko', 'en', 'ja'] as const).map((code) => ({ name: `유료 구매 버튼 · ${{ ko: '한국어', en: '영어', ja: '일본어' }[code]} 화면`, open: sellsIn(controls, code), says: sellsIn(controls, code) ? '열림' : '닫힘' })),
  { name: '외부 무료 상품 연결 (Gumroad)', open: controls.outside_free, says: controls.outside_free ? '열림' : '닫힘' }, { name: '무료 교재 받기 (이 사이트)', open: controls.free, says: controls.free ? '열림' : '닫힘' }];

export type ControlRow = { id: number; data: unknown; note: string | null; restored_from: number | null; at: string };
/** What differs, in words, for the confirmation and the history. */
export function controlChanges(from: SaleControls, to: SaleControls): string[] {
  const languages = { notice_ko: '한국어', notice_en: '영어', notice_ja: '일본어' } as const;
  return [...controlNames.filter((name) => from[name] !== to[name]).map((name) => `${controlLabels[name]}: ${to[name] ? '켜기' : '끄기'}`),
    ...Object.values(noticeNames).filter((name) => from[name] !== to[name]).map((name) => `판매 중단 안내 (${languages[name]}): ${to[name] ? `“${to[name]}”` : '기본 문구'}`)];
}
/** The form: a switch that is not sent is off, an empty notice is the built-in one. */
export function parseControls(form: { get(name: string): unknown }): SaleControls | null {
  const notice = (name: string) => { const value = form.get(name); return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') || null : null; };
  return saleControlsFrom({ ...Object.fromEntries(controlNames.map((name) => [name, form.get(name) === 'on'])), ...Object.fromEntries(Object.values(noticeNames).map((name) => [name, notice(name)])) });
}
