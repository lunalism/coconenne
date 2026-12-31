import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { isStoredRender } from '@/lib/cache/render';
import { beforeMigration, publicRead } from '@/lib/cache/read';
import { draftCookie } from '@/lib/cache/routes';
import { ages, contentTag, tags } from '@/lib/cache/tags';
import { operatorPreview } from '@/lib/auth/session';
import type { DiaryWords } from '@/lib/commerce/diary';
import { DIARY_SERIES } from '@/lib/commerce/diary-series';
import type { DiaryIntro } from '@/lib/diary-intros';
import type { DiaryContentItem } from '@/lib/diary-previews';
import { diaryWordsFor } from '@/lib/i18n/catalog/diary-words';
import type { Locale } from '@/lib/i18n/config';
import { portfolio } from '@/lib/portfolio/copy';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { changedOnly, list, mark, pair, resolve, str, type Content, type ContentKind, type Fields, type PublicRow } from './content';
import { builtInProjects, colourKeys, defaultContent, isBuiltInProject, type SeriesKey } from './defaults';
import { fieldsOf } from './fields';

type StudioRow = Omit<PublicRow, 'shown'> & { shown: string; open_content?: Content | null };

/** The operator is looking at drafts: this browser asked for it, and the database says it is the operator. Never on a stored page. */
export const showingDrafts = cache(async (): Promise<boolean> => !(await isStoredRender()) && (await cookies()).has(draftCookie) && (await operatorPreview()));

/** What visitors may read of one kind (public.content_public), or the drafts over it for the operator. Before migration 25: nothing. */
const rowsOf = cache(async (kind: ContentKind): Promise<PublicRow[]> => {
  if (await showingDrafts()) {
    const { data, error } = await (await createSupabaseServerClient())!.rpc('studio_content', { p_kind: kind });
    if (error) throw new Error(`Drafts could not be read: ${error.code ?? 'unknown'}`);
    return (data as StudioRow[]).filter((row) => row.shown === 'shown' || row.open_content).map((row) => ({ ...row, shown: true, content: row.open_content ?? row.content ?? null }));
  }
  const answer = await publicRead('content_public', { args: { p_kind: kind }, tag: contentTag(kind), age: ages.list });
  if (answer?.error) {
    if (!beforeMigration(answer.error)) console.error(`Published texts (${kind}) could not be read: ${answer.error.code ?? 'unknown'}`);
    return [];
  }
  return Array.isArray(answer?.data) ? answer.data as PublicRow[] : [];
});
/** The rows of one kind, for lib/goods/server.ts. */
export const contentRows = (kind: ContentKind) => rowsOf(kind);
const rowOf = async (kind: ContentKind, key: string) => (await rowsOf(kind)).find((row) => row.key === key);

/** Which published state a page was made from. Studio compares it after a change (lib/content/verify.ts); it says nothing else. */
export const contentMark = cache(async (kind: ContentKind) => `${kind}-${mark(await rowsOf(kind))}`);

/** When something planned is due next. Only a time; null when nothing is planned or it cannot be told. */
export const nextDue = cache(async (): Promise<string | null> => {
  const answer = await publicRead('content_schedule', { tag: tags.schedule, age: ages.list }); // a stored page that cannot tell is not kept
  return (answer?.data as { next?: string | null } | null)?.next ?? null;
});

const resolved = cache(async (kind: ContentKind, key: string, locale: Locale) => resolve(fieldsOf(kind), defaultContent(kind, key), (await rowOf(kind, key))?.content, locale));
/** Only what was changed in Studio; pages keep their own text for everything else. */
export const ownText = cache(async (kind: ContentKind, key: string, locale: Locale): Promise<Fields> => changedOnly((await rowOf(kind, key))?.content, locale));

/** The home page, the project list and the shelf: the approved copy with the published changes. */
export const homeCopy = cache(async (locale: Locale) => {
  const v = await resolved('home', 'main', locale), t = portfolio[locale], shelf = t.shelf;
  const item = <T extends object>(built: T, name: string) => ({ ...built, name: str(v[`${name}_name`]), meta: str(v[`${name}_meta`]) });
  return { sections: list(v.sections), moreUrl: str(v.hero_more_url), listTitle: str(v.list_title), t: { ...t,
    meta: { ...t.meta, home: [str(v.meta_title), str(v.meta_description)], projects: [str(v.list_meta_title), str(v.list_meta_description)] },
    statement: str(v.statement), hero: { ...t.hero, label: str(v.hero_label), line: str(v.hero_line), text: str(v.hero_text), more: str(v.hero_more), store: str(v.hero_store_url) },
    projects: { ...t.projects, title: str(v.projects_title), text: str(v.projects_text), all: str(v.projects_all) },
    shelf: { ...shelf, title: str(v.shelf_title), text: str(v.shelf_text), all: str(v.shelf_all), order: list(v.shelf_order) as readonly ('bimojiFree' | 'koreanFree' | 'monthly')[],
      monthly: item(shelf.monthly, 'monthly'), bimojiFree: item(shelf.bimojiFree, 'bimoji_free'), koreanFree: item(shelf.koreanFree, 'korean_free'),
      diary: { ...shelf.diary, name: str(v.diary_name), text: str(v.diary_text), link: str(v.diary_link) } },
    about: { title: list(v.about_title), text: list(v.about_text), more: str(v.about_more) } } };
});

/** Footer line, links and the notice of every page. */
export const siteCopy = cache(async (locale: Locale) => {
  const v = await resolved('site', 'main', locale), names = list(v.social_names), urls = list(v.social_url);
  return { footerLine: str(v.footer_line), social: names.flatMap((name, i) => (urls[i] ? [{ name, url: urls[i] }] : [])), contactUrl: str(v.contact_url),
    notice: v.notice_on === true && str(v.notice_text) ? { text: str(v.notice_text), url: str(v.notice_url) } : null };
});

const states: Record<Locale, Record<string, string>> = {
  ko: { testing: '테스트 중', soon: '출시 예정', updating: '업데이트 중', paused: '일시 중단', archived: '보관' },
  en: { testing: 'In testing', soon: 'Coming soon', updating: 'Being updated', paused: 'Paused', archived: 'Archived' },
  ja: { testing: 'テスト中', soon: '公開予定', updating: '更新中', paused: '休止中', archived: 'アーカイブ' },
};
export type ProjectView = { key: string; slug: string; name: string; local: string; platform: string; text: string; state: string; href: string | null; onHome: boolean; onList: boolean; fields: Record<string, ReturnType<typeof str> | unknown> };

/**
 * Projects a visitor may see, in order. An entry whose place was never set keeps the place the site was built with. One
 * without its name and introduction in this language is left out of this language, rather than shown in another.
 */
export const projectViews = cache(async (locale: Locale): Promise<ProjectView[]> => {
  const rows = await rowsOf('project'), byKey = new Map(rows.map((row) => [row.key, row])), t = portfolio[locale].projects;
  const keys = [...new Set([...Object.keys(builtInProjects), ...rows.map((row) => row.key)])];
  return keys.map((key, place) => ({ key, place, row: byKey.get(key) })).filter(({ key, row }) => (row ? row.shown : isBuiltInProject(key)))
    .sort((a, b) => (a.row?.sort ?? 100000 + a.place) - (b.row?.sort ?? 100000 + b.place))
    .flatMap(({ key, row }) => {
      const v = resolve(fieldsOf('project'), defaultContent('project', key), row?.content, locale), own = isBuiltInProject(key) ? builtInProjects[key] : null, placed = typeof row?.sort === 'number';
      if (!str(v.name) || !str(v.text)) return [];
      const slug = own?.slug ?? key, status = str(v.status), built = { released: t.released, dev: t.dev, planning: t.planning } as Record<string, string>;
      return [{ key, slug, name: str(v.name), local: str(v.local), platform: str(v.platform), text: str(v.text), state: built[status] ?? states[locale][status] ?? '', fields: v,
        href: own?.page ?? (v.page_on === true ? `/projects/${slug}` : null), onHome: own && !placed ? own.onHome : row?.on_home === true, onList: own && !placed ? true : row?.on_list !== false }];
    });
});

/** Products hidden in Studio: in no list, and their own page is a 404. */
export const hiddenProducts = cache(async (): Promise<ReadonlySet<string>> => new Set((await rowsOf('product')).filter((row) => !row.shown).map((row) => row.key)));
export const productTexts = cache(async (locale: Locale): Promise<ReadonlyMap<string, Fields>> => new Map((await rowsOf('product')).map((row) => [row.key, changedOnly(row.content, locale)])));

/** Built-in workbooks without those hidden in Studio, in the order set there (their own order otherwise). */
export async function bookOrder<T extends { slug: string | null }>(books: readonly T[], locale: Locale): Promise<T[]> {
  const [hidden, texts] = await Promise.all([hiddenProducts(), productTexts(locale)]);
  const at = (book: T, index: number) => { const sort = texts.get(book.slug ?? '')?.sort; return typeof sort === 'number' ? sort : (index + 1) * 10; };
  return books.map((book, index) => ({ book, at: at(book, index) })).filter(({ book }) => !hidden.has(book.slug ?? '')).sort((a, b) => a.at - b.at).map(({ book }) => book);
}
/** Diary wording with the names set in Studio: colours and the series. */
export const diaryWordsNow = cache(async (locale: Locale): Promise<DiaryWords> => {
  const base = diaryWordsFor[locale], [colours, series] = await Promise.all([rowsOf('colour'), ownText('series', DIARY_SERIES, locale)]);
  const names = new Map(colours.flatMap((row) => { const name = str(changedOnly(row.content, locale).name); return name && (colourKeys as readonly string[]).includes(row.key) ? [[row.key, name] as const] : []; }));
  return { ...base, colour: (code) => names.get(code.trim().toLowerCase()) ?? base.colour(code), series: str(series.title) ? { ...base.series, [DIARY_SERIES]: str(series.title) } : base.series };
});
export const seriesText = (key: SeriesKey, locale: Locale) => ownText('series', key, locale);

/** The introduction of a diary edition with its published changes. */
export async function introNow(key: string, locale: Locale, intro: DiaryIntro | null): Promise<DiaryIntro | null> {
  if (!intro) return null;
  const own = await ownText('edition', key, locale), lines = (name: string, built: readonly string[]) => (list(own[name]).length ? [...list(own[name])] : [...built]);
  return { ...intro, headline: lines('headline', intro.headline), body: lines('body', intro.body), closing: str(own.closing) || intro.closing, summary: lines('summary', intro.summary),
    features: list(own.features).length ? list(own.features).map((line) => { const [title, text] = pair(line); return { title, text }; }) : intro.features };
}
export async function contentsNow(key: string, locale: Locale, items: readonly DiaryContentItem[]): Promise<readonly { id: string; label: string; text: string }[]> {
  const own = list((await ownText('edition', key, locale)).contents);
  return own.length ? own.map((line, n) => { const [label, text] = pair(line); return { id: items[n]?.id ?? `own-${n}`, label, text }; }) : items;
}
