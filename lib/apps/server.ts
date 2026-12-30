import 'server-only';
import { cache } from 'react';
import { beforeMigration, publicFetch, publicRead } from '@/lib/cache/read';
import { ages, tags } from '@/lib/cache/tags';
import type { Locale } from '@/lib/i18n/config';
import { isPolicyLocale } from '@/lib/policies';
import { draftsShown } from '@/lib/site/environment';
import { appKinds, builtInApp, isAppKind, isAppSlug, type AppInfo, type AppKind } from '.';
import { builtInView, storedApp, type AppState, type StoredApp } from './view';

type Row = { app: string; kind: string; locale: string; title: string; info: AppInfo };

const indexRows = cache(async (): Promise<Row[] | 'built-in' | null> => {
  const answer = await publicRead('app_index', { tag: tags.apps, age: ages.site });
  if (!answer || beforeMigration(answer.error)) return 'built-in';
  if (answer.error) { console.error(`App index query failed: ${answer.error.code ?? 'unknown'}`); return null; }
  return (answer.data ?? []) as Row[];
});

/** Which documents of an app can be read in a language. Nothing is linked that is not published, except where drafts are shown. */
export const appDocuments = cache(async (app: string, locale: Locale): Promise<ReadonlySet<AppKind>> => {
  if (!isPolicyLocale(locale)) return new Set();
  const rows = await indexRows();
  if (rows === 'built-in') return new Set(draftsShown() && builtInApp(app) ? appKinds : []);
  return new Set((rows ?? []).filter((row) => row.app === app && row.locale === locale).map((row) => row.kind).filter(isAppKind));
});

/** The app's facts as saved in Studio, while it is shown; otherwise the built-in ones. */
export const appInfo = cache(async (app: string): Promise<AppInfo | null> => {
  const rows = await indexRows();
  return (Array.isArray(rows) && rows.find((row) => row.app === app)?.info) || (builtInApp(app)?.info ?? null);
});

/** One document for a visitor. A failed read is reported as such; it never falls back to a text that may be out of date. */
export const appState = cache(async (app: string, kind: AppKind, locale: Locale, version?: string): Promise<AppState> => {
  if (!isPolicyLocale(locale) || !isAppSlug(app)) return { state: 'none' };
  const builtIn = (): AppState => { const own = draftsShown() ? builtInApp(app) : null, view = own && builtInView(own, kind, locale, version); return view ? { state: 'shown', view } : { state: 'none' }; };
  if (version !== undefined && !/^[1-9]\d{0,5}$/.test(version)) return { state: 'none' };
  const answer = await publicRead('app_page', { args: { p_app: app, p_kind: kind, p_locale: locale, p_version: version ? Number(version) : null }, tag: tags.apps });
  if (!answer) return builtIn();
  if (answer.error) {
    if (beforeMigration(answer.error)) return builtIn();
    console.error(`App document query failed: ${answer.error.code ?? 'unknown'}`);
    return { state: 'unavailable' };
  }
  const view = storedApp(app, kind, answer.data as StoredApp | null, version);
  // Where the database answers, it decides: a hidden app has no page, whatever this site was built with.
  return view ? { state: 'shown', view } : { state: 'none' };
});

/** For the sitemap: every published document with its languages. Throws on failure, as the catalog read does. */
export async function publishedApps(): Promise<{ app: string; document: AppKind; locales: Locale[] }[]> {
  const answer = await publicFetch('app_index', {}, { next: { revalidate: ages.list, tags: [tags.all, tags.apps] } });
  if (answer?.error && !beforeMigration(answer.error)) throw new Error('app_index could not be read');
  const out = new Map<string, { app: string; document: AppKind; locales: Locale[] }>();
  for (const row of (answer?.data ?? []) as Row[]) {
    if (!isAppKind(row.kind) || !isPolicyLocale(row.locale as Locale)) continue;
    const key = `${row.app}/${row.kind}`, entry = out.get(key) ?? { app: row.app, document: row.kind, locales: [] };
    entry.locales.push(row.locale as Locale); out.set(key, entry);
  }
  return [...out.values()];
}
