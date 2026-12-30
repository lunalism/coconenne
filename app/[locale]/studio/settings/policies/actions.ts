'use server';

import { revalidatePath } from 'next/cache';
import { refreshPublic } from '@/lib/cache/refresh';
import { redirect } from 'next/navigation';
import type { MoveResult, PolicyMeta, SaveResult } from '@/lib/admin/policies';
import { studioBase, studioPoliciesPath, studioPolicyPath, studioSellerPath } from '@/lib/admin/paths';
import { adminForAction, requireAdmin } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { pendingKeys } from '@/lib/commerce/seller';
import type { Locale } from '@/lib/i18n/config';
import { isPolicyLocale, builtInPolicy, policyLocales, policySlugs, type PolicyLocale } from '@/lib/policies';
import { blankPolicy, contentProblems, parseContent, policyNames, unwritten } from '@/lib/policies/content';

// Every call passes the operator gate here and again in SQL (private.require_admin). Saving answers instead of
// redirecting, so an ended session never throws away what is being written. Visitors see nothing until a version is published.
const fail = (code: string) => ({ ok: false as const, code, message: errorMessage(code) ?? `처리하지 못했습니다. (${code})` });
const uuid = (value: unknown) => (typeof value === 'string' && isUuid(value) ? value : null);
const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null);

/** A new draft from a stored version, the text the site was built with, or a blank page. */
export async function startPolicy(form: FormData) {
  const { supabase } = await requireAdmin(studioPoliciesPath);
  const slug = policySlugs.find((item) => item === form.get('slug')), locale = form.get('locale'), from = form.get('from');
  if (!slug || typeof locale !== 'string' || !isPolicyLocale(locale as Locale)) redirect(`${studioPoliciesPath}?error=CN_POLICY_INVALID`);
  if (!uuid(from) && from !== 'built-in' && from !== 'blank') redirect(`${studioPoliciesPath}?error=CN_POLICY_INVALID`); // never a blank page by mistake
  const stored = uuid(from), language = locale as PolicyLocale, builtIn = builtInPolicy(slug).text[language];
  const content = stored ? null : from === 'built-in' && builtIn ? builtIn : blankPolicy(language, language === 'ko' ? policyNames[slug] : builtIn?.title ?? builtInPolicy(slug).text.en.title);
  const { data, error } = await supabase.rpc('studio_policy_start', { p_slug: slug, p_locale: locale, p_from: stored, p_content: content });
  if (error || typeof data !== 'string') redirect(`${studioPoliciesPath}?error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(studioPolicyPath(data));
}

/** Every text the site was built with, as drafts. A policy that already has a version or a draft is left alone. */
export async function importPolicies() {
  const { supabase } = await requireAdmin(studioPoliciesPath);
  const { data, error } = await supabase.rpc('studio_policies');
  if (error) redirect(`${studioPoliciesPath}?error=${errorCode(error)}`);
  const taken = new Set((data as { slug: string; locale: string; state: string }[]).filter((row) => row.state !== 'archived').map((row) => `${row.slug}:${row.locale}`));
  for (const slug of policySlugs) for (const locale of policyLocales) {
    const content = builtInPolicy(slug).text[locale];
    if (!content || taken.has(`${slug}:${locale}`)) continue;
    const { error: failed } = await supabase.rpc('studio_policy_start', { p_slug: slug, p_locale: locale, p_from: null, p_content: content });
    if (failed) redirect(`${studioPoliciesPath}?error=${errorCode(failed)}`);
  }
  revalidatePath(studioBase, 'layout');
  redirect(`${studioPoliciesPath}?saved=imported`);
}

export async function savePolicy(id: string, revision: number, raw: unknown, meta: PolicyMeta): Promise<SaveResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const content = parseContent(raw);
  if (!isUuid(id) || !Number.isInteger(revision) || !content || contentProblems(content).length) return fail('CN_POLICY_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_policy_save', { p_id: id, p_revision: revision, p_content: content, p_change_note: String(meta?.change_note ?? ''),
    p_notice: String(meta?.notice ?? 'none'), p_effective_on: day(meta?.effective_on), p_source: uuid(meta?.source_id) });
  if (error) return fail(errorCode(error));
  const saved = data as { revision: number; updated_at: string };
  return { ok: true, revision: saved.revision, updated_at: saved.updated_at };
}

export async function movePolicy(id: string, revision: number, to: 'review' | 'draft' | 'archived'): Promise<MoveResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(id) || !Number.isInteger(revision)) return fail('CN_POLICY_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_policy_move', { p_id: id, p_revision: revision, p_to: to });
  if (error) return fail(errorCode(error));
  refreshPublic('policies');
  return { ok: true, state: String(data) };
}

/** publishAt null: at once. Needs the operator's explicit confirmation; the version can never be changed afterwards. */
export async function publishPolicy(id: string, revision: number, publishAt: string | null, confirmed: boolean): Promise<MoveResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isUuid(id) || !Number.isInteger(revision) || (publishAt !== null && Number.isNaN(Date.parse(publishAt)))) return fail('CN_POLICY_INVALID');
  const read = await gate.supabase.rpc('studio_policy', { p_id: id }), content = parseContent((read.data as { content?: unknown } | null)?.content);
  if (read.error || !content) return fail(read.error ? errorCode(read.error) : 'CN_POLICY_INVALID');
  if (unwritten(content)) return fail('CN_POLICY_UNWRITTEN');
  const { data, error } = await gate.supabase.rpc('studio_policy_publish', { p_id: id, p_revision: revision, p_publish_at: publishAt, p_confirmed: confirmed === true });
  if (error) return fail(errorCode(error));
  refreshPublic('policies');
  return { ok: true, state: (data as { state: string }).state };
}

/** Which empty details customers see as “(준비중)” instead of nothing. */
export async function savePending(form: FormData) {
  const { supabase } = await requireAdmin(studioSellerPath);
  const { error } = await supabase.rpc('studio_pending_save', { p_keys: pendingKeys.filter((key) => form.get(key) === 'on') });
  if (error) redirect(`${studioSellerPath}?error=${errorCode(error)}`);
  refreshPublic('policies');
  redirect(`${studioSellerPath}?saved=pending`);
}
