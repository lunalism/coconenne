// The texts the site was built with, in the shape of the editable fields. Pure module: pages and Studio start from the same place.
import { freeWorkbook, issues, issueSummary, seriesTitle } from '../catalog.ts';
import { diaryIntro } from '../diary-intros.ts';
import { diaryPreviewGroups } from '../diary-previews.ts';
import { diaryCopy } from '../i18n/catalog/diary-copy.ts';
import { diaryWordsFor } from '../i18n/catalog/diary-words.ts';
import { bimojiCopy } from '../i18n/catalog/bimoji-copy.ts';
import { koreanFreeEntry, koreanJaEntries, koreanJaFreeEntry, koreanSeriesEntries, koreanSeriesText } from '../i18n/catalog/korean-series.ts';
import { catalogMessages } from '../i18n/messages/catalog.ts';
import { messages } from '../i18n/messages/index.ts';
import { showcase } from '../i18n/products.ts';
import { github, portfolio } from '../portfolio/copy.ts';
import { issueUsage } from '../previews.ts';
import type { Locale } from '../i18n/config.ts';
import { blankContent, isGoodsKind, type Content, type ContentKind, type Fields } from './content.ts';
import { homeSections } from './fields.ts';

const perLocale = (shared: Fields, of: (locale: Locale) => Fields): Content => ({ shared, ko: of('ko'), en: of('en'), ja: of('ja') });

const home = perLocale({ hero_more_url: '/apps/mellow', sections: homeSections.map(({ value }) => value) }, (locale) => {
  const t = portfolio[locale];
  return { statement: t.statement, hero_label: t.hero.label, hero_line: t.hero.line, hero_text: t.hero.text, hero_more: t.hero.more, hero_store_url: t.hero.store,
    projects_title: t.projects.title, projects_text: t.projects.text, projects_all: t.projects.all, list_title: t.projects.titleAll,
    shelf_title: t.shelf.title, shelf_text: t.shelf.text, shelf_all: t.shelf.all, shelf_order: t.shelf.order,
    monthly_name: t.shelf.monthly.name, monthly_meta: t.shelf.monthly.meta, bimoji_free_name: t.shelf.bimojiFree.name, bimoji_free_meta: t.shelf.bimojiFree.meta,
    korean_free_name: t.shelf.koreanFree.name, korean_free_meta: t.shelf.koreanFree.meta,
    diary_name: t.shelf.diary.name, diary_text: t.shelf.diary.text, diary_link: t.shelf.diary.link,
    about_title: t.about.title, about_text: t.about.text, about_more: t.about.more,
    meta_title: t.meta.home[0], meta_description: t.meta.home[1], list_meta_title: t.meta.projects[0], list_meta_description: t.meta.projects[1] };
});
const site = perLocale({ notice_on: false, social_names: ['GitHub'], social_url: [github] }, (locale) => ({ footer_line: messages[locale].shell.footer.line }));

export type BuiltInProject = 'mellow' | 'otf' | 'fumiune' | 'eohang' | 'uinela';
/** Projects that came with the site, in its own order. Each has its interactive tile in components/portfolio/works.tsx. */
export const builtInProjects: Readonly<Record<BuiltInProject, { slug: string; page: string | null; status: string; category: string; onHome: boolean }>> = {
  mellow: { slug: 'mellow', page: '/apps/mellow', status: 'released', category: 'app', onHome: false },
  otf: { slug: 'on-the-frame', page: null, status: 'dev', category: 'app', onHome: true },
  fumiune: { slug: 'fumiune', page: '/fonts/fumiune', status: 'dev', category: 'type', onHome: true },
  eohang: { slug: 'eohang', page: null, status: 'planning', category: 'app', onHome: true },
  uinela: { slug: 'uinela', page: null, status: 'planning', category: 'tool', onHome: true },
};
export const isBuiltInProject = (key: string): key is BuiltInProject => Object.hasOwn(builtInProjects, key);
/** Addresses a new project may not take. */
export const takenSlugs = new Set([...Object.keys(builtInProjects), ...Object.values(builtInProjects).map(({ slug }) => slug)]);
const project = (key: BuiltInProject) => perLocale({ status: builtInProjects[key].status, page_on: false, category: builtInProjects[key].category }, (locale) => {
  const item = portfolio[locale].projects.items[key];
  return { name: item.name, platform: item.platform, text: item.text, ...('local' in item ? { local: item.local } : {}) };
});

/** Workbooks with their own built-in pages. Diaries and other products come from the database (productBase). */
const books: Record<string, Content> = {};
for (const issue of issues) books[issue.slug] = { shared: { pages: issue.pages }, ko: { title: issue.title, summary: issueSummary, usage: issueUsage },
  en: { title: bimojiCopy.en.issueTitle(issue), summary: bimojiCopy.en.summary, usage: bimojiCopy.en.usage }, ja: { title: bimojiCopy.ja.issueTitle(issue), summary: bimojiCopy.ja.summary, usage: bimojiCopy.ja.usage } };
for (const entry of [...koreanSeriesEntries, ...koreanJaEntries]) books[entry.slug!] = perLocale({ pages: entry.pages }, (locale) => { const text = koreanSeriesText(locale, entry); return { title: text.title, summary: text.description }; });
export const freeKeys = { bimoji: 'free-japanese-handwriting', korean: 'free-korean-handwriting', koreanJa: 'free-korean-handwriting-ja' } as const;
books[freeKeys.bimoji] = { shared: { pages: freeWorkbook.pages }, ko: { title: freeWorkbook.title, subtitle: freeWorkbook.label },
  en: { title: bimojiCopy.en.free.title, subtitle: bimojiCopy.en.free.label }, ja: { title: bimojiCopy.ja.free.title, subtitle: bimojiCopy.ja.free.label } };
books[freeKeys.korean] = perLocale({ pages: koreanFreeEntry.pages }, (locale) => { const text = koreanSeriesText(locale, koreanFreeEntry); return { title: text.title, summary: text.description }; });
books[freeKeys.koreanJa] = perLocale({ pages: koreanJaFreeEntry.pages }, (locale) => { const text = koreanSeriesText(locale, koreanJaFreeEntry); return { title: text.title, summary: text.description }; });
export const bookKeys = Object.keys(books);
/** A product that only the database knows: its Korean title and description there are what a page shows without a change here. */
export const productBase = (row?: { title: string; description: string | null } | null): Content => (row ? { ...blankContent, ko: { title: row.title, ...(row.description ? { summary: row.description } : {}) } } : blankContent);

export const seriesKeys = ['bimoji-ko', 'korean-handwriting-en', 'korean-handwriting-ja', 'coconenne-diary'] as const;
export type SeriesKey = (typeof seriesKeys)[number];
export const seriesLabels: Record<SeriesKey, string> = { 'bimoji-ko': '일본어 손글씨 월간 교재', 'korean-handwriting-en': '한국어 손글씨 월간 교재 (영어 해설)', 'korean-handwriting-ja': '한국어 손글씨 월간 교재 (일본어 해설)', 'coconenne-diary': '다이어리' };
const c = catalogMessages, plain = (text: string) => text.replace('{series}', seriesTitle);
const series: Record<SeriesKey, Content> = {
  'bimoji-ko': { shared: {}, ko: { title: seriesTitle, lede: c.ko.books.ledeOutside, meta_title: plain(c.ko.books.metaTitle), meta_description: plain(c.ko.books.metaDescription) },
    en: { title: bimojiCopy.en.seriesTitle, lede: c.en.books.otherAudienceNote }, ja: { title: bimojiCopy.ja.seriesTitle, lede: c.ja.books.otherAudienceNote } },
  'korean-handwriting-en': { shared: {}, ko: { title: showcase.en.seriesTitle }, en: { title: showcase.en.seriesTitle, lede: c.en.books.ledeOutside, note: c.en.books.koreanSeriesNoteOutside, meta_title: plain(c.en.books.metaTitle), meta_description: plain(c.en.books.metaDescription) },
    ja: { title: showcase.en.seriesTitle } },
  'korean-handwriting-ja': { shared: {}, ko: { title: showcase.ja.seriesTitle }, en: { title: showcase.ja.seriesTitle },
    ja: { title: showcase.ja.seriesTitle, lede: c.ja.books.ledeOutside, note: c.ja.books.koreanSeriesNoteOutside, meta_title: plain(c.ja.books.metaTitle), meta_description: plain(c.ja.books.metaDescription) } },
  'coconenne-diary': perLocale({}, (locale) => ({ title: diaryWordsFor[locale].series['coconenne-diary'], lede: c[locale].diaries.lede, note: c[locale].diaries.seriesNote, meta_title: c[locale].diaries.metaTitle, meta_description: c[locale].diaries.metaDescription })),
};

const editions: Record<string, Content> = {};
for (const group of diaryPreviewGroups) {
  const lines = (locale: Locale): Fields => {
    const intro = locale === 'ko' ? diaryIntro(group) : diaryCopy[locale].intro(group), contents = locale === 'ko' ? group.contents : diaryCopy[locale].contents(group);
    return intro ? { headline: intro.headline, body: intro.body, closing: intro.closing, features: intro.features.map(({ title, text }) => `${title} | ${text}`), summary: intro.summary, contents: contents.map(({ label, text }) => `${label} | ${text}`) } : {};
  };
  editions[group.key] = perLocale({}, lines);
}
export const editionKeys = Object.keys(editions);
export const colourKeys = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'] as const;
const colours = Object.fromEntries(colourKeys.map((key) => [key, perLocale({}, (locale) => ({ name: diaryWordsFor[locale].colour(key) }))]));

/** The built-in texts of one entry; blank for something that exists only in the database. */
export function defaultContent(kind: ContentKind, key: string): Content {
  switch (kind) {
    case 'home': return home;
    case 'site': return site;
    case 'project': return isBuiltInProject(key) ? project(key) : blankContent;
    case 'product': return books[key] ?? blankContent;
    case 'series': return series[key as SeriesKey] ?? blankContent;
    case 'edition': return editions[key] ?? blankContent;
    case 'colour': return colours[key] ?? blankContent;
    // Registered in Studio alone: the code knows nothing of them.
    case 'category': case 'collection': case 'item': case 'pdf': return blankContent;
  }
}
/** Whether an entry came with the site: hiding it must reach the built-in page, and its name is no secret. */
export function isBuiltIn(kind: ContentKind, key: string): boolean {
  if (kind === 'home' || kind === 'site') return key === 'main';
  if (isGoodsKind(kind)) return false;
  if (kind === 'product') return Object.hasOwn(books, key) || /^diary-\d{6}$/.test(key);
  return kind === 'project' ? isBuiltInProject(key) : kind === 'series' ? Object.hasOwn(series, key) : kind === 'edition' ? Object.hasOwn(editions, key) : Object.hasOwn(colours, key);
}
