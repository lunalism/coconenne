'use server';

import { revalidatePath } from 'next/cache';
import { refreshPublic } from '@/lib/cache/refresh';
import { redirect } from 'next/navigation';
import { savedLater, type MoveResult, type PolicyDocument, type PolicyMeta, type SaveResult } from '@/lib/admin/policies';
import { noteWords, textWords } from '@/lib/admin/policy-words';
import { isService } from '@/lib/site/environment';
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
  // Compared with a Korean draft: only if that draft is still the one this window read.
  if (uuid(meta?.source_id) && meta.source_seen) { const { data: source } = await gate.supabase.rpc('studio_policy', { p_id: meta.source_id }); if ((source as PolicyDocument | null)?.updated_at !== meta.source_seen) return fail('CN_POLICY_SOURCE_CHANGED'); }
  const { data, error } = await gate.supabase.rpc('studio_policy_save', { p_id: id, p_revision: revision, p_content: content, p_change_note: String(meta?.change_note ?? ''),
    p_notice: String(meta?.notice ?? 'none'), p_effective_on: day(meta?.effective_on), p_source: uuid(meta?.source_id) });
  if (error) return fail(errorCode(error));
  const saved = data as { revision: number; updated_at: string };
  return { ok: true, revision: saved.revision, updated_at: saved.updated_at };
}

/** The operator read a translation draft beside a Korean text and says they mean the same. Changes no word of either. */
export async function reviewPolicy(form: FormData) {
  const { supabase } = await requireAdmin(studioPoliciesPath);
  const id = uuid(form.get('id')), source = uuid(form.get('source')), revision = Number(form.get('revision')), read = id ? (await supabase.rpc('studio_policy', { p_id: id })).data as PolicyDocument | null : null;
  const slug = policySlugs.find((item) => item === read?.slug), asked = String(form.get('back') ?? ''), back = `${studioPoliciesPath}${slug ? `/compare/${slug}?${/^with=(en|ja)&a=[0-9a-f-]{36}&b=[0-9a-f-]{36}$/.test(asked) ? asked : ''}&` : '?'}`;
  if (!read || !source || form.get('read') !== 'on') redirect(`${back}error=CN_POLICY_INVALID`);
  const { data: ko } = await supabase.rpc('studio_policy', { p_id: source });
  if ((ko as PolicyDocument | null)?.updated_at !== form.get('seen')) redirect(`${back}error=CN_POLICY_SOURCE_CHANGED`);
  const { error } = await supabase.rpc('studio_policy_save', { p_id: id, p_revision: revision, p_content: read.content, p_change_note: read.change_note ?? '', p_notice: read.notice, p_effective_on: read.effective_on, p_source: source });
  if (error) redirect(`${back}error=${errorCode(error)}`);
  revalidatePath(studioBase, 'layout');
  redirect(`${back}saved=review`);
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
  const read = await gate.supabase.rpc('studio_policy', { p_id: id }), doc = read.data as PolicyDocument | null, content = parseContent(doc?.content);
  if (read.error || !doc || !content) return fail(read.error ? errorCode(read.error) : 'CN_POLICY_INVALID');
  if (unwritten(content)) return fail('CN_POLICY_UNWRITTEN');
  const words = [...textWords(content).problems, ...noteWords(doc.change_note, doc.locale, isService()).problems];
  if (words.length) return { ok: false, code: 'CN_POLICY_WORDS', message: `공개하지 않았습니다. ${words.slice(0, 3).join(' / ')}${words.length > 3 ? ` 외 ${words.length - 3}개` : ''}` };
  if (doc.source_id) { const { data: source } = await gate.supabase.rpc('studio_policy', { p_id: doc.source_id }); if (!source || savedLater(source as PolicyDocument, doc)) return fail('CN_POLICY_SOURCE_CHANGED'); }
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
