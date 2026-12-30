'use server';

import { redirect } from 'next/navigation';
import { infoFrom, storeDifferences, type StudioApp } from '@/lib/admin/apps';
import { studioAppPath, studioPath } from '@/lib/admin/paths';
import type { MoveResult, PolicyMeta, SaveResult } from '@/lib/admin/policies';
import { appKinds, builtInApp, isAppKind, isAppSlug, type AppKind } from '@/lib/apps';
import { appProblems } from '@/lib/apps/content';
import { adminForAction, requireAdmin } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { blankPolicy, parseContent, unwritten } from '@/lib/policies/content';
import { policyLocales, type PolicyLocale } from '@/lib/policies/types';
import { appUi } from '@/lib/apps/ui';

// Every call passes the operator gate here and again in SQL (private.require_admin). Visitors see nothing of an app until its
// documents are published and it is shown.
const fail = (code: string) => ({ ok: false as const, code, message: errorMessage(code) ?? `처리하지 못했습니다. (${code})` });
const uuid = (value: unknown) => (typeof value === 'string' && isUuid(value) ? value : null);
const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null);
const list = studioPath('apps');

/** Why one of these texts may not be published yet: it cannot be read, or lines of the blank page are still in it. */
async function unready(supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase'], ids: string[]): Promise<string | null> {
  const read = await Promise.all(ids.map((id) => supabase.rpc('studio_app_document', { p_id: id })));
  for (const { data, error } of read) {
    const content = parseContent((data as { content?: unknown } | null)?.content);
    if (error || !content) return error ? errorCode(error) : 'CN_POLICY_INVALID';
    if (unwritten(content)) return 'CN_POLICY_UNWRITTEN';
  }
  return null;
}

/** A new app, or changed facts. The version and the address for questions change on every document at once. */
export async function saveApp(slug: string, revision: number, form: FormData) {
  const app = revision === 0 ? String(form.get('slug') ?? '').trim() : slug, page = revision === 0 ? list : studioAppPath(slug);
  const { supabase } = await requireAdmin(page);
  const info = infoFrom((key) => String(form.get(key) ?? ''), form.getAll('languages').map(String));
  if (!isAppSlug(app) || !info) redirect(`${page}?error=CN_APP_INVALID`);
  const { error } = await supabase.rpc('studio_app_save', { p_slug: app, p_revision: revision, p_info: info });
  if (error) redirect(`${page}?error=${errorCode(error)}`);
  refreshPublic('apps');
  redirect(`${studioAppPath(app)}?saved=info`);
}

/** The app and the texts this site was built with, as drafts. What is already there stays as it is; nothing becomes public. */
export async function importApp(slug: string) {
  const { supabase } = await requireAdmin(list), own = builtInApp(slug);
  if (!own) redirect(`${list}?error=CN_APP_NOT_FOUND`);
  const stop = (error: Parameters<typeof errorCode>[0]) => redirect(`${list}?error=${errorCode(error)}`);
  const { data, error } = await supabase.rpc('studio_apps');
  if (error) stop(error);
  const now = (data as StudioApp[]).find((app) => app.slug === slug);
  if (!now) { const { error: failed } = await supabase.rpc('studio_app_save', { p_slug: slug, p_revision: 0, p_info: own.info }); if (failed) stop(failed); }
  const rows = (now?.documents ?? []).filter((row) => row.state !== 'archived');
  // Side by side where nothing waits for the other: only a translation needs the id of its Korean text.
  const bring = async (kind: AppKind, locale: PolicyLocale, korean: string | null) => {
    const mine = rows.filter((row) => row.kind === kind && row.locale === locale), origin = own.origins[kind], there = mine.find((row) => !row.origin_url);
    if (origin && !mine.some((row) => row.version)) {
      const { error: failed } = await supabase.rpc('studio_app_document_origin', { p_app: slug, p_kind: kind, p_locale: locale, p_content: origin.text[locale], p_effective_on: origin.effective, p_origin_url: origin.url, p_change_note: origin.change[locale] });
      if (failed) throw failed;
    }
    if (there) return there.id;
    const { data: id, error: failed } = await supabase.rpc('studio_app_document_start', { p_app: slug, p_kind: kind, p_locale: locale, p_from: null, p_content: own.documents[kind][locale] });
    if (failed) throw failed;
    const { error: unsaved } = await supabase.rpc('studio_app_document_save', { p_id: id, p_revision: 1, p_content: own.documents[kind][locale], p_change_note: own.notes[kind][locale], p_notice: 'none', p_effective_on: null, p_source: korean });
    if (unsaved) throw unsaved;
    return String(id);
  };
  const done = await Promise.allSettled(appKinds.map(async (kind) => { const korean = await bring(kind, 'ko', null); await Promise.all(policyLocales.filter((locale) => locale !== 'ko').map((locale) => bring(kind, locale, korean))); }));
  const failed = done.find((result) => result.status === 'rejected');
  if (failed) stop(failed.reason);
  refreshPublic('apps');
  redirect(`${studioAppPath(slug)}?saved=imported`);
}

/** A new draft from a stored version, or a blank page. */
export async function startAppDocument(form: FormData) {
  const app = String(form.get('app') ?? ''), kind = form.get('kind'), locale = form.get('locale'), from = uuid(form.get('from'));
  if (!isAppSlug(app)) redirect(`${list}?error=CN_APP_NOT_FOUND`);
  const page = studioAppPath(app), { supabase } = await requireAdmin(page);
  if (!isAppKind(kind) || !(policyLocales as readonly unknown[]).includes(locale)) redirect(`${page}?error=CN_POLICY_INVALID`);
  if (!from && form.get('from') !== 'blank') redirect(`${page}?error=CN_POLICY_INVALID`); // never a blank page by mistake
  const language = locale as PolicyLocale;
  const { data, error } = await supabase.rpc('studio_app_document_start', { p_app: app, p_kind: kind, p_locale: language, p_from: from, p_content: from ? null : blankPolicy(language, appUi[language].kinds[kind]) });
  if (error || typeof data !== 'string') redirect(`${page}?error=${errorCode(error)}`);
  refreshPublic('apps');
  redirect(studioAppPath(app, data));
}

export async function saveAppDocument(id: string, revision: number, raw: unknown, meta: PolicyMeta): Promise<SaveResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const content = parseContent(raw);
  if (!isUuid(id) || !Number.isInteger(revision) || !content || appProblems(content).length) return fail('CN_POLICY_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_app_document_save', { p_id: id, p_revision: revision, p_content: content, p_change_note: String(meta?.change_note ?? ''), p_notice: String(meta?.notice ?? 'none'), p_effective_on: day(meta?.effective_on), p_source: uuid(meta?.source_id) });
  if (error) return fail(errorCode(error));
  const saved = data as { revision: number; updated_at: string };
  return { ok: true, revision: saved.revision, updated_at: saved.updated_at };
}

export async function moveAppDocument(id: string, revision: number, to: 'review' | 'draft' | 'archived'): Promise<MoveResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(id) || !Number.isInteger(revision)) return fail('CN_POLICY_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_app_document_move', { p_id: id, p_revision: revision, p_to: to });
  if (error) return fail(errorCode(error));
  refreshPublic('apps');
  return { ok: true, state: String(data) };
}

export async function publishAppDocument(id: string, revision: number, publishAt: string | null, confirmed: boolean): Promise<MoveResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(id) || !Number.isInteger(revision) || (publishAt !== null && Number.isNaN(Date.parse(publishAt)))) return fail('CN_POLICY_INVALID');
  const stop = await unready(gate.supabase, [id]);
  if (stop) return fail(stop);
  const { data, error } = await gate.supabase.rpc('studio_app_document_publish', { p_id: id, p_revision: revision, p_publish_at: publishAt, p_confirmed: confirmed === true });
  if (error) return fail(errorCode(error));
  refreshPublic('apps');
  return { ok: true, state: (data as { state: string }).state };
}

/** The chosen documents in all three languages at once, exactly as they were read. */
export async function publishTogether(app: string, form: FormData) {
  if (!isAppSlug(app)) redirect(`${list}?error=CN_APP_NOT_FOUND`);
  const page = studioAppPath(app), { supabase } = await requireAdmin(page), kinds = form.getAll('kind').filter(isAppKind);
  const documents = kinds.flatMap((kind) => form.getAll(`text-${kind}`).map(String).map((value) => { const [document, sha256] = value.split(':'); return { document, sha256 }; })).filter((item) => isUuid(item.document) && /^[0-9a-f]{64}$/.test(item.sha256));
  if (!documents.length || documents.length !== kinds.length * 3) redirect(`${page}?error=CN_APP_SET_INCOMPLETE`);
  const stop = await unready(supabase, documents.map((item) => item.document));
  if (stop) redirect(`${page}?error=${stop}`);
  const { error } = await supabase.rpc('studio_app_publish_together', { p_app: app, p_documents: documents, p_effective_on: day(form.get('effective_on')), p_publish_at: null, p_confirmed: form.get('confirmed') === 'on' });
  if (error) redirect(`${page}?error=${errorCode(error)}`);
  refreshPublic('apps');
  redirect(`${page}?saved=together`);
}

export async function showApp(app: string, shown: boolean, form: FormData) {
  if (!isAppSlug(app)) redirect(`${list}?error=CN_APP_NOT_FOUND`);
  const page = studioAppPath(app), { supabase } = await requireAdmin(page);
  const { error } = await supabase.rpc('studio_app_show', { p_slug: app, p_shown: shown, p_confirmed: form.get('confirmed') === 'on' });
  if (error) redirect(`${page}?error=${errorCode(error)}`);
  refreshPublic('apps');
  redirect(`${page}?saved=${shown ? 'shown' : 'hidden'}`);
}

export type StoreCheck = { state: 'idle' } | { state: 'same' } | { state: 'different'; lines: string[] } | { state: 'failed' };
/** Asks Apple's public lookup for the saved app ID. Only that number is sent, and nothing is saved. */
export async function checkStore(app: string, _: StoreCheck): Promise<StoreCheck> {
  const gate = await adminForAction();
  if (!gate.ok || !isAppSlug(app)) return { state: 'failed' };
  const { data } = await gate.supabase.rpc('studio_apps'), info = ((data ?? []) as StudioApp[]).find((item) => item.slug === app)?.info;
  if (!info || !/^\d{6,12}$/.test(info.app_id)) return { state: 'failed' };
  try {
    const response = await fetch(`https://itunes.apple.com/lookup?id=${info.app_id}&country=kr`, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!response.ok) return { state: 'failed' };
    const lines = storeDifferences(info, ((await response.json()) as { results?: Parameters<typeof storeDifferences>[1][] }).results?.[0] ?? null);
    return lines.length ? { state: 'different', lines } : { state: 'same' };
  } catch { return { state: 'failed' }; }
}
