'use server';

import { pdfRef } from '@/lib/goods/keys';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Failed, Moved, Saved, StudioItem, VersionRow } from '@/lib/admin/content';
import { studioPath, studioPreviewPath, studioProjectPath } from '@/lib/admin/paths';
import { adminForAction, requireAdmin } from '@/lib/auth/session';
import { publicFetch } from '@/lib/cache/read';
import { refreshPublic } from '@/lib/cache/refresh';
import { draftCookie } from '@/lib/cache/routes';
import { siteOrigin } from '@/lib/supabase/config';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { blankContent, isContentKind, isGoodsKind, mark, parseContent, problems, sparse, type Content, type ContentKind } from '@/lib/content/content';
import { bookKeys, defaultContent, isBuiltIn, productBase, takenSlugs } from '@/lib/content/defaults';
import { fieldsOf } from '@/lib/content/fields';
import { sharePictures } from '@/lib/goods/share';
import type { Shared } from '@/lib/goods/share-state';

// Every call passes the operator gate here and again in SQL (private.require_admin). Saving answers instead of redirecting,
// so an ended session never throws away what is being written. Visitors see nothing until a version is published.
type Db = Extract<Awaited<ReturnType<typeof adminForAction>>, { ok: true }>['supabase'];
const fail = (code: string): Failed => ({ ok: false, code, message: errorMessage(code) ?? `처리하지 못했습니다. (${code})` });
const keyOk = (key: unknown): key is string => typeof key === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(key);

/** The text the site was built with. A product's comes from its row, so an unknown product has none. */
async function baseOf(supabase: Db, kind: ContentKind, key: string): Promise<Content | null> {
  if (isGoodsKind(kind)) return blankContent;
  if (kind !== 'product' || bookKeys.includes(key)) return kind === 'project' || isBuiltIn(kind, key) ? defaultContent(kind, key) : null;
  const { data } = await supabase.from('products').select('title,description').eq('slug', key).maybeSingle();
  return data ? productBase(data as { title: string; description: string | null }) : null;
}
const builtinOf = (kind: ContentKind, key: string) => kind === 'product' || isBuiltIn(kind, key);
/** What visitors' pages carry when they are current (components/content-mark.tsx). Asked as a visitor, past every stored answer. */
async function currentMark(kind: ContentKind): Promise<string | null> {
  const answer = await publicFetch('content_public', { p_kind: kind }, { cache: 'no-store' }).catch(() => null);
  return Array.isArray(answer?.data) ? `${kind}-${mark(answer.data)}` : null;
}
async function changedFor(kind: ContentKind, pictures?: Shared): Promise<Moved> {
  refreshPublic(kind);
  (await cookies()).delete(draftCookie); // the check that follows must see what visitors see
  return { ok: true, mark: await currentMark(kind), pictures };
}
/** After a lost connection to the database: whether the change is there. Null when that cannot be read either. */
async function landed(supabase: Db, kind: ContentKind, done: (item: StudioItem) => boolean): Promise<boolean | null> {
  const { data, error } = await supabase.rpc('studio_content', { p_kind: kind });
  return error || !Array.isArray(data) ? null : (data as StudioItem[]).some(done);
}
/** Null: it was done after all, so the rest of the work follows as usual. */
async function failedOr(supabase: Db, kind: ContentKind, error: unknown, done: (item: StudioItem) => boolean): Promise<Failed | null> {
  const code = errorCode(error), found = code === 'CN_UNKNOWN' ? await landed(supabase, kind, done).catch(() => null) : false;
  return found ? null : fail(found === null ? 'CN_UNCERTAIN' : code);
}
async function checked(supabase: Db, kind: ContentKind, key: string, raw: unknown): Promise<Content | null> {
  const fields = fieldsOf(kind), content = parseContent(fields, raw), base = await baseOf(supabase, kind, key);
  return content && base && !problems(fields, content).length ? sparse(fields, base, content) : null;
}

/** Saves the open draft; without one, makes it. Nothing public changes. */
export async function saveContent(kind: unknown, key: unknown, draft: { id: string; revision: number } | null, raw: unknown, note: string): Promise<Saved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isContentKind(kind) || !keyOk(key)) return fail('CN_CONTENT_INVALID');
  const content = await checked(gate.supabase, kind, key, raw);
  if (!content || (draft && (!isUuid(draft.id) || !Number.isInteger(draft.revision)))) return fail('CN_CONTENT_INVALID');
  const { data, error } = draft
    ? await gate.supabase.rpc('studio_content_save', { p_id: draft.id, p_revision: draft.revision, p_content: content, p_note: String(note ?? '') })
    : await gate.supabase.rpc('studio_content_start', { p_kind: kind, p_key: key, p_builtin: builtinOf(kind, key), p_content: content, p_from: null });
  if (error) return fail(errorCode(error));
  const row = data as VersionRow;
  return { ok: true, id: draft?.id ?? row.id, revision: row.revision, updated_at: row.updated_at };
}

/** An earlier version as a new draft. The version itself stays as it is. */
export async function restoreContent(kind: unknown, key: unknown, from: unknown): Promise<Saved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isContentKind(kind) || !keyOk(key) || typeof from !== 'string' || !isUuid(from)) return fail('CN_CONTENT_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_content_start', { p_kind: kind, p_key: key, p_builtin: builtinOf(kind, key), p_content: null, p_from: from });
  if (error) return fail(errorCode(error));
  const row = data as VersionRow;
  return { ok: true, id: row.id, revision: row.revision, updated_at: row.updated_at };
}

/** `to`: “draft” takes back a planned publication, “discarded” puts the draft away (it stays in the history). */
export async function moveContent(kind: unknown, id: unknown, revision: unknown, to: 'draft' | 'discarded'): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isContentKind(kind) || typeof id !== 'string' || !isUuid(id) || !Number.isInteger(revision) || !['draft', 'discarded'].includes(to)) return fail('CN_CONTENT_INVALID');
  const { error } = await gate.supabase.rpc('studio_content_move', { p_id: id, p_revision: revision, p_to: to });
  if (error) return fail(errorCode(error));
  refreshPublic(kind);
  return { ok: true, mark: null };
}

/** `at` null: now. */
export async function publishContent(kind: unknown, id: unknown, revision: unknown, at: string | null): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isContentKind(kind) || typeof id !== 'string' || !isUuid(id) || !Number.isInteger(revision)) return fail('CN_CONTENT_INVALID');
  if (at !== null && Number.isNaN(Date.parse(at))) return fail('CN_CONTENT_TIME');
  const { error } = await gate.supabase.rpc('studio_content_publish', { p_id: id, p_revision: revision, p_at: at });
  if (error) { const failed = await failedOr(gate.supabase, kind, error, (item) => (at === null ? item.current : item.open)?.id === id && (at === null || item.open?.state === 'scheduled')); if (failed) return failed; }
  if (at === null) return changedFor(kind, isGoodsKind(kind) ? await sharePictures() : undefined);
  refreshPublic(kind);
  return { ok: true, mark: null };
}

/** Null when it is done, also when only the answer got lost. */
async function setShown(supabase: Db, kind: ContentKind, key: string, revision: number, shown: 'shown' | 'hidden' | 'archived') {
  const { error } = await supabase.rpc('studio_content_show', { p_kind: kind, p_key: key, p_builtin: builtinOf(kind, key), p_revision: revision, p_shown: shown });
  return error ? failedOr(supabase, kind, error, (item) => item.key === key && item.shown === shown) : null;
}
export async function showContent(kind: unknown, key: unknown, revision: unknown, shown: 'shown' | 'hidden' | 'archived'): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!isContentKind(kind) || (kind !== 'project' && kind !== 'product' && !isGoodsKind(kind)) || !keyOk(key) || !Number.isInteger(revision) || !(await baseOf(gate.supabase, kind, key))) return fail('CN_CONTENT_INVALID');
  const failed = await setShown(gate.supabase, kind, key, revision as number, shown);
  if (failed) return failed;
  return changedFor(kind, isGoodsKind(kind) ? await sharePictures() : undefined);
}

/**
 * A product and its public editions taken back together. The product goes first: with it visitors lose sight of all of them at once, so a
 * step that fails later shows nobody anything, and the operator is told which edition is left.
 */
export async function hideProduct(key: unknown, revision: unknown, pdfs: { key: string; revision: number }[]): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!keyOk(key) || !Array.isArray(pdfs) || pdfs.length < 1 || pdfs.length > 20 || pdfs.some((one) => !keyOk(one?.key) || pdfRef(one.key)?.parent !== key || !Number.isInteger(one.revision)) || !Number.isInteger(revision)) return fail('CN_CONTENT_INVALID');
  const failed = await setShown(gate.supabase, 'item', key, revision as number, 'hidden');
  if (failed) return failed;
  const left: string[] = [];
  for (const one of pdfs) if (await setShown(gate.supabase, 'pdf', one.key, one.revision, 'hidden').catch(() => true)) left.push(one.key);
  refreshPublic('pdf');
  const done = await changedFor('item', await sharePictures());
  return done.ok && left.length ? { ...done, left: `상품은 비공개로 바꿨고 방문자에게 보이지 않습니다. 다만 PDF 판본 ${left.length}개(${left.join(', ')})는 비공개로 바꾸지 못했습니다. 아래 ‘PDF 판본’에서 열어 다시 시도해 주세요.` } : done;
}

/** The order of all projects, and which are on the home page and the list. */
export async function arrangeProjects(rows: { key: string; revision: number; on_home: boolean; on_list: boolean }[]): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(rows) || rows.some((row) => !keyOk(row?.key) || !Number.isInteger(row.revision))) return fail('CN_CONTENT_INVALID');
  const { error } = await gate.supabase.rpc('studio_content_arrange', { p_kind: 'project', p_rows: rows.map((row) => ({ key: row.key, revision: row.revision, on_home: row.on_home === true, on_list: row.on_list === true, builtin: isBuiltIn('project', row.key) })) });
  return error ? fail(errorCode(error)) : changedFor('project');
}

/** A new project: a draft only the operator sees, until its first publication. */
export async function newProject(form: FormData) {
  const { supabase } = await requireAdmin(studioPath('projects'));
  const slug = String(form.get('slug') ?? '').trim().toLowerCase(), name = String(form.get('name') ?? '').trim(), back = studioPath('projects');
  if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(slug) || !name || name.length > 60) redirect(`${back}?error=CN_CONTENT_INVALID`);
  if (takenSlugs.has(slug)) redirect(`${back}?error=CN_CONTENT_OPEN`);
  const { data: known } = await supabase.rpc('studio_content', { p_kind: 'project' });
  if ((known as { key: string }[] | null)?.some((row) => row.key === slug)) redirect(`${back}?error=CN_CONTENT_OPEN`);
  const { error } = await supabase.rpc('studio_content_start', { p_kind: 'project', p_key: slug, p_builtin: false, p_from: null, p_content: { ...blankContent, shared: { status: 'planning', page_on: true }, ko: { name } } });
  redirect(error ? `${back}?error=${errorCode(error)}` : studioProjectPath(slug));
}

export type BulkRow = { key: string; base: number };
/**
 * One text for several entries at once, published together or not at all. `base` is the version the operator saw in the list of
 * targets; an entry that changed since, or has a draft, stops the whole change.
 */
export async function bulkContent(kind: unknown, rows: BulkRow[], part: 'shared' | 'ko' | 'en' | 'ja', values: Record<string, unknown>, note: string): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if ((kind !== 'product' && kind !== 'edition' && kind !== 'colour') || !Array.isArray(rows) || rows.length < 1 || rows.length > 100 || rows.some((row) => !keyOk(row?.key)) || !['shared', 'ko', 'en', 'ja'].includes(part) || typeof values !== 'object' || !values) return fail('CN_CONTENT_INVALID');
  const { data: items, error: unread } = await gate.supabase.rpc('studio_content', { p_kind: kind });
  if (unread) return fail(errorCode(unread));
  const stored = new Map((items as { key: string; content: Content | null }[]).map((row) => [row.key, row.content])), next = [];
  for (const row of rows) {
    const own = stored.get(row.key) ?? blankContent;
    const content = await checked(gate.supabase, kind, row.key, { ...own, [part]: { ...own[part], ...values } });
    if (!content) return fail('CN_CONTENT_INVALID');
    next.push({ key: row.key, base: row.base, builtin: true, content });
  }
  const { error } = await gate.supabase.rpc('studio_content_bulk', { p_kind: kind, p_rows: next, p_note: String(note ?? ''), p_expected: rows.length });
  return error ? fail(errorCode(error)) : changedFor(kind);
}

/**
 * The same pages once more, a few seconds after a change (components/content-check.tsx). A page that was being made at the very
 * moment of the change can be stored afterwards with the old text; this puts it away as well.
 */
export async function settleChange(change: string): Promise<void> {
  if (!(await adminForAction()).ok) return;
  if (isContentKind(change)) refreshPublic(change); else if (change === 'offers') refreshPublic('offers', 'products');
}

/** “캐시 새로고침”: every stored page is made again at its next visit. Returns the mark to look for. */
export async function refreshAll(kind: unknown = 'home'): Promise<Moved> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  refreshPublic('everything');
  return { ok: true, mark: isContentKind(kind) ? await currentMark(kind) : null };
}

/** This browser shows drafts for an hour, to the operator only (lib/content/server.ts asks the database). */
export async function startPreview(path: string): Promise<void> {
  await requireAdmin(studioPreviewPath);
  (await cookies()).set(draftCookie, '1', { httpOnly: true, secure: siteOrigin()?.startsWith('https://') ?? process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 3600 });
  redirect(`${studioPreviewPath}?path=${encodeURIComponent(/^\/[a-z0-9/_-]*$/i.test(path) ? path : '/')}`);
}
export async function endPreview() {
  (await cookies()).delete(draftCookie);
  redirect('/');
}
