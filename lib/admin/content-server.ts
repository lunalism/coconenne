import 'server-only';
import type { requireAdmin } from '@/lib/auth/session';
import type { StudioItem, StudioMedia, VersionRow } from '@/lib/admin/content';
import { errorCode } from '@/lib/commerce/errors';
import type { ContentKind } from '@/lib/content/content';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
export type Read<T> = { ok: true; data: T } | { ok: false; code: string };
const answer = <T,>({ data, error }: { data: unknown; error: { code?: string; message?: string } | null }): Read<T> =>
  error ? { ok: false, code: error.code === 'PGRST202' ? 'PGRST202' : errorCode(error) } : { ok: true, data: (data ?? []) as T };
export const studioItems = async (supabase: Client, kind: ContentKind) => answer<StudioItem[]>(await supabase.rpc('studio_content', { p_kind: kind }));
export const studioHistory = async (supabase: Client, kind: ContentKind, key: string) => answer<VersionRow[]>(await supabase.rpc('studio_content_history', { p_kind: kind, p_key: key }));
export const studioMedia = async (supabase: Client) => answer<StudioMedia[]>(await supabase.rpc('studio_media'));
/** What to say instead of a page that could not be read. */
export const unread = (code: string) => (code === 'PGRST202' ? '콘텐츠 관리에 필요한 데이터베이스 준비(마이그레이션 25)가 아직 적용되지 않았습니다. 사이트에는 처음 만든 문구가 그대로 보입니다.' : `내용을 불러오지 못했습니다. 잠시 뒤 새로 고쳐 주세요. (${code})`);
