import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import type { StudioMedia } from '@/lib/admin/content';
import { closedProducts } from '@/lib/content/video-open';
import { kindsInUse, withVisible, type Visible } from '@/lib/admin/media';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
/** The uses of every file with what visitors see of them now. The same functions answer visitors; nothing kept is used. */
export async function seenMedia(supabase: Client, files: readonly StudioMedia[]): Promise<StudioMedia[]> {
  const kinds = kindsInUse(files), ids = files.filter((file) => file.used.some((use) => use.state === 'public')).map((file) => file.id);
  if (!kinds.length) return [...files];
  const parts = Array.from({ length: Math.ceil(ids.length / 100) }, (_, n) => ids.slice(n * 100, (n + 1) * 100).join(','));
  const [lists, pictures] = await Promise.all([Promise.all(kinds.map((kind) => supabase.rpc('content_public', { p_kind: kind }))), Promise.all(parts.map((part) => supabase.rpc('media_public', { p_ids: part })))]);
  const visible: Visible = [...lists, ...pictures].some(({ error }) => error) ? null : {
    entries: new Set(lists.flatMap(({ data }, at) => (data as { key: string; shown: boolean }[] ?? []).filter((one) => one.shown).map((one) => `${kinds[at]}/${one.key}`))), files: new Set(pictures.flatMap(({ data }) => (data as { id: string }[] ?? []).map((one) => one.id))) };
  // A product row that is not published has no page, whatever its texts say.
  const shut = visible ? await closedProducts(files.flatMap((file) => file.used.filter((use) => use.kind === 'product' && use.state === 'public').map((use) => use.key))).catch(() => null) : null;
  return withVisible(files, visible && shut ? { ...visible, entries: new Set([...visible.entries].filter((name) => !(name.startsWith('product/') && shut.has(name.slice(8))))) } : null);
}
