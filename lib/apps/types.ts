// The apps made by coconenne and the three documents each can have (Studio → 앱, migration 35). Pure module: relative imports only.
//
// Apart from the site's own policies (lib/policies): other tables, other inserts, other pages. They share only the shape of a text.
import type { PolicyLocale, PolicyText } from '../policies/types.ts';

export const appKinds = ['support', 'privacy', 'terms'] as const;
export type AppKind = (typeof appKinds)[number];
export const isAppKind = (value: unknown): value is AppKind => (appKinds as readonly unknown[]).includes(value);
/** Same shape as a policy; `{{app.version}}` and the other inserts of lib/apps/content.ts take the place of the seller's. */
export type AppText = PolicyText;

/** Facts of one app. Saved in Studio; the version, for example, changes on every page without a new document or a deployment. */
export type AppInfo = {
  name: string; app_id: string; bundle_id: string; version: string; build: string;
  /** YYYY-MM-DD, or empty before the release. */
  released_on: string;
  platform: 'iPhone' | 'iPad' | 'iPhone, iPad' | 'Mac'; min_os: string; languages: readonly PolicyLocale[];
  icon: string; store_url: string; email: string;
};

/** What this deployment was built with: the start of the first drafts, and what a computer without a database shows. */
export type BuiltInApp = {
  slug: string; info: AppInfo;
  documents: Record<AppKind, Record<PolicyLocale, AppText>>;
  /** “What changed” of each first draft. */
  notes: Record<AppKind, Record<PolicyLocale, string>>;
  /** A text that applied elsewhere before this site had it. */
  origins: Partial<Record<AppKind, { url: string; effective: string; text: Record<PolicyLocale, AppText>; change: Record<PolicyLocale, string> }>>;
};

export const isAppSlug = (value: unknown): value is string => typeof value === 'string' && /^[a-z][a-z0-9-]{0,39}$/.test(value);

/** Address of an app's page or document, without the language. */
export const appPath = (app: string, kind?: AppKind) => `/apps/${app}${kind ? `/${kind}` : ''}`;
