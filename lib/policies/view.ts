// What a visitor reads for one policy: the version kept in the database (migration 22) or, before anything is published
// there, the text this deployment was built with. Pure module (relative imports only) for node --test.
import type { SellerKey } from '../commerce/seller.ts';
import { parseContent } from './content.ts';
import { currentPolicy, policies, policyByVersion } from './index.ts';
import type { PolicyLocale, PolicySlug, PolicyText } from './types.ts';

export type PolicyView = {
  source: 'database' | 'built-in';
  /** As in ?version=. */
  version: string; status: 'draft' | 'published' | 'upcoming' | 'earlier';
  effective: string | null; modified: string; content: PolicyText;
  identity: Partial<Record<SellerKey, string | null>> | null;
  history: { version: string; effective: string | null; change: string }[];
  upcoming: { version: string; effective: string } | null;
};
export type PolicyState = { state: 'shown'; view: PolicyView } | { state: 'none' } | { state: 'unavailable' };

type Stored = { version: number; effective_on: string; published_at: string; identity: { values?: Partial<Record<SellerKey, string | null>> } | null; content: unknown };
export type StoredPage = { current: Stored | null; upcoming: Stored | null; chosen: Stored | null; versions: { version: number; effective_on: string; change_note: string }[] };

export function builtInView(slug: PolicySlug, locale: PolicyLocale, version: string | undefined, env: Record<string, string | undefined> = process.env): PolicyView | null {
  const current = currentPolicy(slug, env);
  const entry = version && version !== current?.version ? policyByVersion(slug, version) : current;
  const text = entry?.text[locale];
  if (!entry || !text) return null;
  return { source: 'built-in', version: entry.version, status: entry.status === 'draft' ? 'draft' : entry === current ? 'published' : 'earlier', effective: entry.effective, modified: entry.modified,
    content: text, identity: null, upcoming: null,
    history: [entry, ...policies[slug].filter((other) => other !== entry && other.status === 'published' && other.text[locale])].map((other) => ({ version: other.version, effective: other.effective, change: other.change[locale] ?? other.change.en })) };
}

const seoulDay = (at: string) => new Date(Date.parse(at) + 9 * 3600_000).toISOString().slice(0, 10);
/** The stored page as a view. null: nothing is published yet, so the built-in text answers. */
export function storedView(page: StoredPage, version: string | undefined): PolicyView | null | 'not-found' {
  if (!page.versions?.length) return null;
  const shown = version ? page.chosen : page.current ?? page.upcoming;
  const content = shown && parseContent(shown.content);
  if (!shown || !content) return 'not-found';
  const status = page.current?.version === shown.version ? 'published' : page.current && shown.version < page.current.version ? 'earlier' : 'upcoming';
  return { source: 'database', version: String(shown.version), status, effective: shown.effective_on, modified: seoulDay(shown.published_at), content, identity: shown.identity?.values ?? null,
    history: page.versions.map((row) => ({ version: String(row.version), effective: row.effective_on, change: row.change_note })),
    upcoming: page.upcoming && page.upcoming.version !== shown.version ? { version: String(page.upcoming.version), effective: page.upcoming.effective_on } : null };
}

/** One stored version in Studio (any state) as the visitor page would print it. */
export function documentView(doc: { version: number | null; effective_on: string | null; updated_at: string; publish_at: string | null; content: PolicyText;
  identity: { values: Partial<Record<SellerKey, string | null>> } | null }, status: string): PolicyView {
  return { source: 'database', version: doc.version ? String(doc.version) : '–', status: status === 'live' ? 'published' : status === 'earlier' ? 'earlier' : status === 'waiting' || status === 'scheduled' ? 'upcoming' : 'draft',
    effective: doc.effective_on, modified: seoulDay(doc.publish_at ?? doc.updated_at), content: doc.content, identity: doc.identity?.values ?? null, history: [], upcoming: null };
}
