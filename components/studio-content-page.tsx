import { ContentEditor, type Choices, type Linked } from '@/components/studio-content-editor';
import { studioHistory, studioItems, studioMedia, unread } from '@/lib/admin/content-server';
import type { requireAdmin } from '@/lib/auth/session';
import type { Content, ContentKind } from '@/lib/content/content';
import s from '@/app/site.module.css';

/** Reads one entry and shows its editor. The caller has already passed requireAdmin(). */
export async function ContentDesk({ supabase, kind, itemKey, base, previewPath, publicPath, choices, unseen, linked }: { supabase: Awaited<ReturnType<typeof requireAdmin>>['supabase']; kind: ContentKind; itemKey: string; base: Content; previewPath: string; publicPath: string; choices?: Choices; unseen?: string; linked?: Linked[] }) {
  const [items, history, media] = await Promise.all([studioItems(supabase, kind), studioHistory(supabase, kind, itemKey), studioMedia(supabase)]);
  const bad = [items, history, media].find((read) => !read.ok);
  if (!items.ok || !history.ok || !media.ok) return <p className={s.note} role="alert">{unread(bad && !bad.ok ? bad.code : 'unknown')}</p>;
  return <ContentEditor kind={kind} itemKey={itemKey} item={items.data.find((row) => row.key === itemKey) ?? null} base={base} history={history.data} media={media.data} previewPath={previewPath} publicPath={publicPath} choices={choices} unseen={unseen} linked={linked} />;
}
