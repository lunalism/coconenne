import 'server-only';
import type { DiaryWords } from '@/lib/commerce/diary';
import { DIARY_SERIES, choiceOf, defaultMember, seriesMembers } from '@/lib/commerce/diary-series';
import type { OfferView } from '@/lib/commerce/offers';
import { coverUrl, productPath, type SaleItem } from '@/lib/commerce/readiness';
import { diaryPreviewGroup, diaryPreviewGroups, diaryPreviewSet, previewSrc, type DiaryPreviewColour, type DiaryPreviewGroup } from '@/lib/diary-previews';
import { englishEditionTitle, englishPreviewSrc, forEnglishEdition } from '@/lib/diary-previews-en';
import { languageName } from '@/lib/goods/keys';
import { diaryCopy } from '@/lib/i18n/catalog/diary-copy';
import { localePath, type Locale } from '@/lib/i18n/config';
import { supabaseConfig } from '@/lib/supabase/config';
import { shopCopy } from './copy';
import { pagesShown, siteCover } from './pictures';
import type { Shot } from './shots';

/** The English edition is shown with its own pictures: covers and inside pages are approved here (lib/shop/approved.ts). */
export const englishPages = () => pagesShown('diary-en') && pagesShown('diary-en-covers');
/** The edition whose pages a language's lists show: its own where there is one. */
export const shownEdition = (locale: Locale): 'ko' | 'en' => (locale !== 'en' || !englishPages() ? 'ko' : 'en');
const englishCover = (group: DiaryPreviewGroup, colour: string) => `/previews/diary-en-covers/${group.key}-${colour.replace('_', '-')}-p001.jpg`;
export const dayPicture = (group: DiaryPreviewGroup, colour: DiaryPreviewColour, edition: 'ko' | 'en') => { const src = previewSrc(group, colour, 5); return { src: edition === 'en' && englishPages() ? englishPreviewSrc(src) : src, width: 1200, height: 1600 }; };
export function coverPicture(group: DiaryPreviewGroup, item: SaleItem, edition: 'ko' | 'en') {
  const src = edition === 'en' && englishPages() ? englishCover(group, choiceOf(item)!.colour) : coverUrl(item.coverPath, supabaseConfig()?.url);
  return src ? { src, width: 900, height: 1200, unoptimized: /^https?:/.test(src) || undefined, original: siteCover(src, item.slug) } : null;
}

export type Diary = { group: DiaryPreviewGroup; members: SaleItem[]; /** The colour its card opens. */ shown: SaleItem; view: OfferView };
/** The diaries on sale now, by length, dated before undated: one entry for all colours of each. */
export function diariesOf(items: Iterable<SaleItem>): Diary[] {
  const found = new Map<string, Diary>();
  for (const { item, choice } of seriesMembers(items, DIARY_SERIES)) {
    const group = diaryPreviewGroup(item.diary);
    if (!group) continue;
    const entry = found.get(group.key);
    if (entry) entry.members.push(item); else found.set(group.key, { group, members: [item], shown: item, view: { state: 'preparing' } });
    const now = found.get(group.key)!;
    now.shown = defaultMember(choice, now.members); now.view = now.shown.outside?.view ?? { state: 'preparing' };
  }
  return diaryPreviewGroups.flatMap((group) => found.get(group.key) ?? []).sort((a, b) => a.group.months - b.group.months || Number(b.group.dated) - Number(a.group.dated));
}
/** The same colour of another diary, so that a choice of length does not change the colour on the page. */
export const inColour = (diary: Diary, colour: string) => diary.members.find((item) => choiceOf(item)?.colour === colour) ?? diary.shown;
export const diaryHref = (locale: Locale, item: SaleItem) => localePath(locale, productPath(item.slug));
export const yearsOf = (group: DiaryPreviewGroup) => Math.max(1, group.months / 12);
export const periodOf = (locale: Locale, group: DiaryPreviewGroup) => (group.dated ? shopCopy[locale].from(group.yearFrom!, group.yearTo!) : shopCopy[locale].anyDay);

/** Cover, a day, then the other pages of one edition. What is on the picture is always said: its page, and its colour or edition when that is not the one chosen. */
export function diaryShots(locale: Locale, group: DiaryPreviewGroup, item: SaleItem, edition: 'ko' | 'en', words: DiaryWords, name: string): Shot[] {
  const t = shopCopy[locale], colour = choiceOf(item)?.colour ?? group.sample, own = edition === 'ko' || englishPages(), other = own ? '' : t.editionPages(languageName('ko', locale));
  const texts = locale === 'ko' ? null : new Map(diaryCopy[locale].pages(group).map((page) => [page.page, page])), english = edition === 'en' && own, set = diaryPreviewSet(group, colour);
  const pages = set.items.map((shot, at): Shot => {
    const words_ = texts?.get(shot.page) ?? { title: shot.title, caption: shot.caption, alt: group.pages[at].alt }, say = (text: string) => (english ? forEnglishEdition(text, locale) : text);
    const shown = shot.exactColour ? colour : group.sample;
    return { src: english ? englishPreviewSrc(shot.src) : shot.src, width: shot.width, height: shot.height, where: t.page(shot.page, group.total), title: english ? englishEditionTitle(group.pages[at], words_.title, locale) : words_.title, caption: say(words_.caption),
      alt: `${say(words_.alt)} (${words.colour(shown)})`, note: [other, shot.exactColour ? '' : t.shownIn(words.colour(shown))].filter(Boolean).join(' · ') || undefined };
  });
  const day = pages.findIndex((_, at) => set.items[at].page === 5), cover = coverPicture(group, item, own ? edition : 'ko');
  return [...(cover ? [{ ...cover, where: t.page(1, group.total), title: t.cover, caption: `${name} · ${words.colour(colour)}`, alt: `${name} · ${t.cover} (${words.colour(colour)})`, note: other || undefined }] : []),
    ...(day >= 0 ? [pages[day]] : []), ...pages.filter((_, at) => at !== day)];
}
