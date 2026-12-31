'use server';

import type { Failed } from '@/lib/admin/content';
import { adminForAction } from '@/lib/auth/session';
import { refreshPublic } from '@/lib/cache/refresh';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { blankContent, goodsKinds, isGoodsKind, parseContent, problems, sparse, type Content } from '@/lib/content/content';
import { fieldsOf } from '@/lib/content/fields';
import { sharePictures, type Shared } from '@/lib/goods/share';
import { isDiaryEdition, itemKeyOk, pdfRef } from '@/lib/goods/keys';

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

/** Several drafts published together, all or none. */
export async function publishGoods(rows: { id: string; revision: number }[]): Promise<{ ok: true; count: number } | Failed> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  if (!Array.isArray(rows) || rows.length < 1 || rows.length > 200 || rows.some((row) => !isUuid(row?.id) || !Number.isInteger(row.revision))) return fail('CN_CONTENT_INVALID');
  const { data, error } = await gate.supabase.rpc('studio_goods_publish', { p_rows: rows.map(({ id, revision }) => ({ id, revision })), p_expected: rows.length });
  if (error) return fail(errorCode(error));
  refreshPublic(...goodsKinds);
  return { ok: true, count: Number(data) };
}

/** The next pictures into, or out of, the public storage. Called again until none are left. */
export async function shareNext(): Promise<{ ok: true; shared: Shared } | Failed> {
  const gate = await adminForAction();
  return gate.ok ? { ok: true, shared: await sharePictures() } : fail(gate.code);
}
