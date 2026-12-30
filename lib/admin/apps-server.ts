import 'server-only';
import type { AppDocumentRow, StudioApp } from '@/lib/admin/apps';
import type { requireAdmin } from '@/lib/auth/session';
import type { AppText } from '@/lib/apps';
import { parseContent } from '@/lib/policies/content';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];

/** Null: the database has no place for apps yet, or cannot be read. */
export async function studioApps(supabase: Client): Promise<{ apps: StudioApp[] | null; code?: string }> {
  const { data, error } = await supabase.rpc('studio_apps');
  return error ? { apps: null, code: error.code } : { apps: data as StudioApp[] };
}
export async function studioAppText(supabase: Client, id: string | undefined): Promise<AppText | null> {
  return id ? parseContent(((await supabase.rpc('studio_app_document', { p_id: id })).data as AppDocumentRow | null)?.content) : null;
}
