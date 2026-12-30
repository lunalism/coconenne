// What a visitor reads for one document of an app: the version kept in the database (migration 35), or on a computer without
// one the text this deployment was built with. Pure module: relative imports only.
import { parseContent } from '../policies/content.ts';
import type { PolicyLocale } from '../policies/types.ts';
import { filled } from './content.ts';
import type { AppInfo, AppKind, AppText, BuiltInApp } from './types.ts';

export type AppView = {
  app: string; kind: AppKind; info: AppInfo; content: AppText;
  version: string; status: 'draft' | 'published' | 'upcoming' | 'earlier';
  effective: string | null;
  /** Where this version was first published, when that was not here. */
  origin: string | null;
  /** The day the first version of all applied, when it is not this one's. */
  first: string | null;
  history: { version: string; effective: string | null; change: string }[];
  upcoming: { version: string; effective: string } | null;
};
export type AppState = { state: 'shown'; view: AppView } | { state: 'none' } | { state: 'unavailable' };

type Stored = { version: number; effective_on: string; origin_url: string | null; content: unknown };
export type StoredApp = { info: AppInfo; current: Stored | null; upcoming: Stored | null; chosen: Stored | null; versions: { version: number; effective_on: string; change_note: string; origin_url: string | null }[] };

/** null: the app is not shown, or this version does not exist. */
export function storedApp(app: string, kind: AppKind, page: StoredApp | null, version: string | undefined): AppView | null {
  if (!page) return null;
  const shown = version ? page.chosen : page.current ?? page.upcoming, content = shown && parseContent(shown.content);
  if (!shown || !content) return null;
  const status = page.current?.version === shown.version ? 'published' : shown.origin_url || (page.current && shown.version < page.current.version) ? 'earlier' : 'upcoming';
  const first = page.versions.at(-1);
  return { app, kind, info: page.info, content: filled(content, page.info), version: String(shown.version), status, effective: shown.effective_on, origin: shown.origin_url,
    first: first && first.version !== shown.version && first.effective_on !== shown.effective_on ? first.effective_on : null,
    history: page.versions.map((row) => ({ version: String(row.version), effective: row.effective_on, change: row.change_note })),
    upcoming: page.upcoming && page.upcoming.version !== shown.version ? { version: String(page.upcoming.version), effective: page.upcoming.effective_on } : null };
}

/** For review on a computer: the first drafts, and the text that applied elsewhere before as version 1. */
export function builtInView(app: BuiltInApp, kind: AppKind, locale: PolicyLocale, version: string | undefined): AppView | null {
  const origin = app.origins[kind], old = origin && { version: '1', effective: origin.effective, change: origin.change[locale] };
  if (version && !(version === '1' && origin)) return null;
  const earlier = !!version;
  return { app: app.slug, kind, info: app.info, content: filled(earlier ? origin!.text[locale] : app.documents[kind][locale], app.info), version: earlier ? '1' : 'draft', status: earlier ? 'earlier' : 'draft',
    effective: earlier ? origin!.effective : null, origin: earlier ? origin!.url : null, first: !earlier && origin ? origin.effective : null, history: old ? [old] : [], upcoming: null };
}

/** One stored version in Studio (any state) as the visitor page would print it. */
export function documentView(doc: { app: string; kind: AppKind; version: number | null; effective_on: string | null; origin_url: string | null; content: AppText; info: AppInfo }, status: string): AppView {
  return { app: doc.app, kind: doc.kind, info: doc.info, content: filled(doc.content, doc.info), version: doc.version ? String(doc.version) : '–', effective: doc.effective_on, origin: doc.origin_url, first: null, history: [], upcoming: null,
    status: doc.origin_url ? 'earlier' : status === 'live' ? 'published' : status === 'earlier' ? 'earlier' : status === 'waiting' || status === 'scheduled' ? 'upcoming' : 'draft' };
}
