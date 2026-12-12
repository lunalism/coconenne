'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { verifyStoredAsset } from '@/lib/admin/assets';
import { productsReturnUrl, studioCategoriesPath, studioPath } from '@/lib/admin/paths';
import { COVER_MAX_BYTES, COVER_TYPES, detailFields, detailsPayload, draftIssues, parseOrder, parsePrice, PDF_MAX_BYTES, productDetails, type CategoryKind, type ProductDraft } from '@/lib/admin/products';
import { adminForAction, requireAdmin } from '@/lib/auth/session';
import { errorCode, errorMessage } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { validSlug } from '@/lib/commerce/readiness';
import { createServiceClient } from '@/lib/supabase/service';

// Studio product registration (single and bulk). Every call re-runs the operator gate and each database
// function re-checks full Studio authorization. Files never pass through the app: the browser uploads
// to Storage with a short-lived signed upload URL for a path chosen here, inside the product's folder.

export type RowResult = { ok: true; id: string; slug: string; replayed: boolean } | { ok: false; code: string; message: string };
const fail = (code: string): { ok: false; code: string; message: string } => ({ ok: false, code, message: errorMessage(code) ?? code });

export type SeriesResult = { ok: true; changed: number } | { ok: false; code: string; message: string };
const slugList = (value: unknown) => (Array.isArray(value) && value.length <= 500 && value.every((slug) => typeof slug === 'string' && validSlug(slug)) ? value as string[] : null);

/**
 * Diary series membership (DEC-069): adds and removes exactly the reviewed products. Never changes price, status,
 * files, notices or orders. The database refuses other series' products, incomplete details and duplicate choices.
 */
export async function setSeriesMembers(series: unknown, add: unknown, remove: unknown): Promise<SeriesResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const { supabase } = gate;
  const adding = slugList(add);
  const removing = slugList(remove);
  if (typeof series !== 'string' || !adding || !removing) return fail('CN_SERIES_INVALID');
  const { data, error } = await supabase.rpc('studio_set_series', { p_series: series, p_add: adding, p_remove: removing });
  if (error) return fail(errorCode(error));
  revalidatePath('/', 'layout');
  return { ok: true, changed: Number(data) };
}

/**
 * Duration prices for every member of a series, exactly as previewed: `expected` is each member's price on the
 * operator's screen. If anything changed since, nothing is applied (CN_STALE_PREVIEW). Repeating it is safe.
 * Prices apply to new orders only; nothing is published.
 */
export async function applySeriesPrices(series: unknown, prices: unknown, expected: unknown): Promise<SeriesResult> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const { supabase } = gate;
  const plain = (value: unknown) => !!value && typeof value === 'object' && !Array.isArray(value);
  if (typeof series !== 'string' || !plain(prices) || !plain(expected)) return fail('CN_SERIES_INVALID');
  const { data, error } = await supabase.rpc('studio_series_prices', { p_series: series, p_prices: prices, p_expected: expected });
  if (error) return fail(errorCode(error));
  revalidatePath('/', 'layout');
  return { ok: true, changed: Number(data) };
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const draftFrom = (value: Partial<Record<keyof ProductDraft, unknown>>): ProductDraft => ({
  request: text(value.request), category: text(value.category), title: text(value.title), description: text(value.description),
  price: text(value.price), order: text(value.order),
  ...(Object.fromEntries(detailFields.map((field) => [field, text(value[field])])) as Pick<ProductDraft, (typeof detailFields)[number]>),
});
/** Error code for a details problem, matching the database's. */
const detailsCode = (fields: readonly string[]) => (fields.some((field) => field === 'issueYear' || field === 'issueMonth') ? 'CN_ISSUE_FIELDS' : 'CN_DIARY_FIELDS');

/**
 * Creates one draft product; the database allocates its URL (/products/{category}-{sequence}). The same
 * request id always returns the same product (a retried bulk row or a double submit), so a retry never
 * creates a second product or allocates another number. Used by single and bulk registration alike.
 */
export async function createProductRow(input: Partial<Record<keyof ProductDraft, unknown>>): Promise<RowResult> {
  // Reports an ended session instead of redirecting: a bulk run must not navigate away mid-batch.
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const { supabase } = gate;
  const draft = draftFrom(input);
  if (!isUuid(draft.request)) return fail('CN_PRODUCT_FIELDS');
  const { data: category } = await supabase.from('product_categories').select('kind, status').eq('code', draft.category)
    .maybeSingle<{ kind: CategoryKind; status: string }>();
  if (!category) return fail('CN_CATEGORY_NOT_FOUND');
  // Filename suggestions are never trusted: the final values are validated here and again in the database.
  const issues = draftIssues(draft, category.kind);
  if (issues.length) {
    const fields = issues.map((issue) => issue.field);
    return fail(fields.every((field) => (detailFields as readonly string[]).includes(field)) ? detailsCode(fields) : 'CN_PRODUCT_FIELDS');
  }
  const price = parsePrice(draft.price);
  const order = parseOrder(draft.order);
  const details = detailsPayload(productDetails(draft, category.kind).values, category.kind);
  const { data, error } = await supabase.rpc('studio_create_product', {
    p_request: draft.request, p_category: draft.category, p_title: draft.title, p_description: draft.description || null,
    p_price_krw: price === 'invalid' ? null : price, p_sort_order: order === 'invalid' ? null : order,
    p_details: details,
  });
  const row = data as { id?: unknown; slug?: unknown; replayed?: unknown } | null;
  if (error || !row || typeof row.id !== 'string' || typeof row.slug !== 'string') return fail(errorCode(error));
  revalidatePath('/', 'layout');
  return { ok: true, id: row.id, slug: row.slug, replayed: row.replayed === true };
}

type Kind = 'cover' | 'pdf';
const bucketFor = (kind: Kind) => (kind === 'cover' ? 'product-covers' : 'paid-workbooks');
const extension = (kind: Kind, type: string) => (kind === 'pdf' ? 'pdf' : type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg');

/** A signed upload URL for a new object in the product's own folder (path chosen here, never by the client). */
export async function prepareUpload(slug: string, kind: Kind, type: string, size: number): Promise<{ ok: true; url: string; path: string } | { ok: false; code: string; message: string }> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const { supabase } = gate;
  if (kind !== 'cover' && kind !== 'pdf') return fail('CN_INVALID_STATUS');
  if (kind === 'cover' && (!COVER_TYPES.includes(type) || !(size > 0 && size <= COVER_MAX_BYTES))) return fail('CN_COVER_INVALID');
  if (kind === 'pdf' && !(size > 0 && size <= PDF_MAX_BYTES)) return fail('CN_ASSET_INVALID');
  const { data: product, error } = await supabase.from('products').select('id').eq('slug', slug).maybeSingle<{ id: string }>();
  if (error || !product) return fail('CN_PRODUCT_NOT_FOUND');
  const storage = createServiceClient();
  if (!storage) return fail('CN_DELIVERY_UNAVAILABLE');
  const path = `products/${product.id}/${randomUUID()}.${extension(kind, type)}`;
  const { data, error: signError } = await storage.storage.from(bucketFor(kind)).createSignedUploadUrl(path);
  if (signError || !data?.signedUrl) return fail('CN_DELIVERY_UNAVAILABLE');
  return { ok: true, url: data.signedUrl, path };
}

/**
 * After the browser's upload: a cover becomes the product cover; a PDF becomes the new current file
 * version (bytes and SHA-256 computed in the browser) and is then verified on the server against the
 * stored object. A failed verification leaves the product unorderable and unpublishable.
 */
export async function finishUpload(slug: string, kind: Kind, path: string, bytes: number, sha256: string):
  Promise<{ ok: true; verified?: boolean } | { ok: false; code: string; message: string }> {
  const gate = await adminForAction();
  if (!gate.ok) return fail(gate.code);
  const { supabase, viewer } = gate;
  if (kind === 'cover') {
    const { error } = await supabase.rpc('studio_set_product_cover', { p_slug: slug, p_path: path });
    if (error) return fail(errorCode(error));
    revalidatePath('/', 'layout');
    return { ok: true };
  }
  const { data: asset, error } = await supabase.rpc('studio_register_asset', { p_slug: slug, p_path: path, p_bytes: bytes, p_sha256: sha256, p_label: null });
  if (error || typeof asset !== 'string' || !isUuid(asset)) return fail(errorCode(error));
  const verified = await verifyStoredAsset(supabase, viewer.id, asset);
  revalidatePath('/', 'layout');
  return verified.ok ? { ok: true, verified: true } : fail(verified.code);
}

/** Category, title, description, display order and diary details (Studio → 상품 → 관리). The URL never changes. */
export async function updateProduct(slug: string, form: FormData) {
  const { supabase } = await requireAdmin(studioPath('products'));
  const ret = form.get('return');
  const fail = (code: string): never => redirect(productsReturnUrl(ret, { error: code }));
  const order = parseOrder(String(form.get('order') ?? ''));
  const code = text(form.get('category'));
  const { data: category } = await supabase.from('product_categories').select('kind').eq('code', code).maybeSingle<{ kind: CategoryKind }>();
  if (!category) return fail('CN_CATEGORY_NOT_FOUND');
  const draft = Object.fromEntries(detailFields.map((field) => [field, text(form.get(field))])) as Pick<ProductDraft, (typeof detailFields)[number]>;
  const details = productDetails(draft, category.kind);
  if (details.issues.length) fail(detailsCode(details.issues.map((issue) => issue.field)));
  const { error } = await supabase.rpc('studio_update_product', {
    p_slug: slug, p_category: code, p_title: text(form.get('title')), p_description: text(form.get('description')) || null,
    p_sort_order: order === 'invalid' ? -1 : order, p_details: detailsPayload(details.values, category.kind),
  });
  if (error) fail(errorCode(error));
  revalidatePath('/', 'layout');
  redirect(productsReturnUrl(ret, { saved: 'details' }));
}

// ---------------------------------------------------------------------------------------------
// Categories (Studio → 설정 → 상품 분류). Codes become part of new URLs; the database locks a code once used.

async function categoryCall(name: string, args: Record<string, unknown>, saved: string) {
  const back = studioCategoriesPath;
  const { supabase } = await requireAdmin(back);
  const { error } = await supabase.rpc(name, args);
  if (error) redirect(`${back}?error=${errorCode(error)}`);
  revalidatePath('/', 'layout');
  redirect(`${back}?saved=${saved}`);
}

export async function saveCategory(id: string | null, form: FormData) {
  if (id !== null && !isUuid(id)) redirect(`${studioCategoriesPath}?error=CN_CATEGORY_NOT_FOUND`);
  const kind = text(form.get('kind'));
  await categoryCall('studio_category_save', { p_id: id, p_code: text(form.get('code')).trim().toLowerCase(), p_name: text(form.get('name')), p_kind: kind },
    id ? 'updated' : 'created');
}

export async function setCategoryStatus(id: string, status: 'active' | 'archived') {
  if (!isUuid(id) || (status !== 'active' && status !== 'archived')) redirect(`${studioCategoriesPath}?error=CN_INVALID_STATUS`);
  await categoryCall('studio_category_set_status', { p_id: id, p_status: status }, status);
}

export async function deleteCategory(id: string) {
  if (!isUuid(id)) redirect(`${studioCategoriesPath}?error=CN_CATEGORY_NOT_FOUND`);
  await categoryCall('studio_category_delete', { p_id: id }, 'deleted');
}
