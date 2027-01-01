'use server';

import type { Failed, StudioItem } from '@/lib/admin/content';
import { adminForAction } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { blankContent, goodsKinds, isGoodsKind, parseContent, problems, sparse, type Content } from '@/lib/content/content';
import { fieldsOf } from '@/lib/content/fields';
import { agreedStill, lineName, type Agreed } from '@/lib/goods/board';
import { sharePictures } from '@/lib/goods/share';
import type { Shared } from '@/lib/goods/share-state';
import { isDiaryEdition, itemKeyOk, pdfRef } from '@/lib/goods/keys';
import { heldOf } from '@/lib/goods/held';
import type { Held } from '@/lib/goods/register';
import { goodsDesk } from '@/lib/goods/studio';

// Goods registered in Studio alone (migration 37). Every call passes the operator gate here and again in SQL. New entries are drafts;
// nothing registered before is ever replaced (CN_GOODS_TAKEN), and what is still missing stops a publication (CN_GOODS_INCOMPLETE).
const fail = (code: string, detail?: string): Failed => ({ ok: false, code, message: (errorMessage(code) ?? `처리하지 못했습니다. (${code})`) + (detail ? ` (${detail})` : '') });
const keyFits = (kind: string, key: string) => (kind === 'pdf' ? !!pdfRef(key) && (isDiaryEdition(pdfRef(key)!.parent) || itemKeyOk(pdfRef(key)!.parent)) : kind === 'item' ? itemKeyOk(key) : /^[a-z0-9]+(-[a-z0-9]+)*$/.test(key) && key.length <= 60);

export type NewGoods = { kind: string; key: string; content: unknown };
/** New drafts, all or none. */
export async function addGoods(rows: NewGoods[]): Promise<{ ok: true } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 10) return fail('CN_CONTENT_INVALID');
  const next: { kind: string; key: string; content: Content }[] = [];
  for (const row of rows) {
    if (!isGoodsKind(row?.kind) || typeof row.key !== 'string' || !keyFits(row.kind, row.key)) return fail('CN_CONTENT_INVALID', '주소 이름');
    const fields = fieldsOf(row.kind), content = parseContent(fields, row.content), wrong = content && problems(fields, content);
    if (!content || !wrong || wrong.length) return fail('CN_CONTENT_INVALID', wrong?.map((item) => `${item.label}: ${item.text}`).join(' / '));
    next.push({ kind: row.kind, key: row.key, content: sparse(fields, blankContent, content) });
  }
  const { error } = await gate.supabase.rpc('studio_goods_add', { p_rows: next });
  return error ? fail(errorCode(error)) : { ok: true };
}

/** What the database holds for files that were to be registered: this very file, another one under that name, or nothing. */
export type Stored = 'saved' | 'other' | 'none';
export async function storedGoods(files: { key: string; sha: string }[]): Promise<{ ok: true; stored: Stored[] } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(files) || files.length < 1 || files.length > 300 || files.some((file) => typeof file?.key !== 'string' || !/^[0-9a-f]{64}$/.test(file.sha))) return fail('CN_CONTENT_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_content', { p_kind: 'pdf' });
  if (error || !Array.isArray(data)) return fail(error ? errorCode(error) : 'CN_UNCERTAIN');
  const held = new Map((data as StudioItem[]).map((row) => [row.key, [row.open_content, row.content].map((content) => content?.shared.source_sha256)]));
  return { ok: true, stored: files.map(({ key, sha }) => { const found = held.get(key); return !found ? 'none' : found.includes(sha) ? 'saved' : 'other'; }) };
}

/**
 * Exactly the drafts the operator saw and agreed to, all or none. The list is worked out again here from the database: another draft in it, one
 * missing, a newer revision or a new dependency stops all of it. The function in the database locks each draft and compares its revision once
 * more, so nothing can change in between; the same request a second time answers that it is done.
 */
export async function publishGoods(agreed: Agreed[]): Promise<{ ok: true; count: number } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(agreed) || agreed.length < 1 || agreed.length > 200 || agreed.some((row) => typeof row?.name !== 'string' || !isUuid(row.id) || !Number.isInteger(row.revision) || typeof row.picked !== 'boolean')) return fail('CN_CONTENT_INVALID');
  const desk = await goodsDesk(gate.supabase);
  if (!desk.ok) return fail(desk.code);
  const lines = desk.groups.flatMap((group) => group.lines), verdict = agreedStill(lines, agreed), named = (names: string[]) => names.slice(0, 5).map((name) => lines.find((line) => lineName(line) === name)?.name ?? name).join(', ') || undefined;
  if (!verdict.ok) return fail(verdict.why === 'changed' ? 'CN_GOODS_CHANGED' : 'CN_GOODS_INCOMPLETE', named(verdict.names));
  if (!verdict.already) {
    const { error } = await gate.supabase.rpc('studio_goods_publish', { p_rows: agreed.map(({ id, revision }) => ({ id, revision })), p_expected: agreed.length });
    if (error) {
      const code = errorCode(error);
      if (code !== 'CN_UNKNOWN') return fail(['CN_CONTENT_STALE', 'CN_CONTENT_STATE', 'CN_CONTENT_NOT_FOUND'].includes(code) ? 'CN_GOODS_CHANGED' : code);
      // Not an answer of the function but a lost connection: it may have been done. The database is read before anything is said.
      const after = await goodsDesk(gate.supabase).catch(() => null);
      if (!after?.ok) return fail('CN_UNCERTAIN');
      const found = agreedStill(after.groups.flatMap((group) => group.lines), agreed);
      if (!found.ok || !found.already) return fail('CN_UNKNOWN');
    }
  }
  refreshPublic(...goodsKinds);
  return { ok: true, count: agreed.length };
}
/** After an answer that never came: whether those drafts are public now. All or none, as they were published together. */
export async function publishedGoods(agreed: Agreed[]): Promise<{ ok: true; done: boolean } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const desk = await goodsDesk(gate.supabase);
  if (!desk.ok || !Array.isArray(agreed)) return fail(desk.ok ? 'CN_CONTENT_INVALID' : desk.code);
  const verdict = agreedStill(desk.groups.flatMap((group) => group.lines), agreed);
  if (verdict.ok && verdict.already) refreshPublic(...goodsKinds);
  return { ok: true, done: verdict.ok && verdict.already };
}

/** Products and files by name (`item/<key>`, `pdf/<key>`) as they are stored now. What is not there is left out. */
export async function readGoods(names: string[]): Promise<{ ok: true; held: Held[] } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(names) || names.length < 1 || names.length > 400 || names.some((name) => typeof name !== 'string' || !/^(item|pdf)\/[a-z0-9-]{1,80}$/.test(name))) return fail('CN_CONTENT_INVALID');
  const wanted = new Set(names), kinds = (['item', 'pdf'] as const).filter((kind) => names.some((name) => name.startsWith(`${kind}/`)));
  const reads = await Promise.all(kinds.map((kind) => gate.supabase.rpc('studio_content', { p_kind: kind })));
  const bad = reads.find(({ data, error }) => error || !Array.isArray(data));
  if (bad) return fail(bad.error ? errorCode(bad.error) : 'CN_UNCERTAIN');
  return { ok: true, held: reads.flatMap(({ data }) => data as StudioItem[]).filter((row) => wanted.has(`${row.kind}/${row.key}`)).map(heldOf) };
}

/** The next pictures into, or out of, the public storage. Called again until none are left. */
export async function shareNext(): Promise<{ ok: true; shared: Shared } | Failed> {
  const gate = await adminForAction();
  return gate.ok ? { ok: true, shared: await sharePictures() } : fail(gate.code);
}
