// Shapes of public.studio_content and its companions, and what the Studio pages derive from them. Pure module.
import type { Content, ContentKind, Field, Value } from '../content/content.ts';
import type { Shared } from '../goods/share-state.ts';
import { contentLocales } from '../content/content.ts';

export type VersionState = 'draft' | 'scheduled' | 'published' | 'discarded';
export type VersionRow = { id: string; version: number | null; state: VersionState; note: string | null; publish_at: string | null; based_on: string | null; revision: number; created_at: string; updated_at: string; updated_name: string | null; content?: Content };
export type StudioItem = { kind: ContentKind; key: string; builtin: boolean; shown: 'shown' | 'hidden' | 'archived'; sort: number | null; on_home: boolean; on_list: boolean; revision: number;
  updated_at: string; current: VersionRow | null; content: Content | null; open: VersionRow | null; open_content: Content | null };
export type StudioMedia = { id: string; kind: 'image' | 'video'; name: string; mime: string; bytes: number; width: number; height: number; paths: Record<string, string>; alt: Partial<Record<'ko' | 'en' | 'ja', string>>;
  archived: boolean; created_at: string; used: { kind: ContentKind; key: string; state: 'draft' | 'scheduled' | 'public' }[] };

export type Failed = { ok: false; code: string; message: string };
export type Saved = { ok: true; id: string; revision: number; updated_at: string } | Failed;
/** `mark`: what visitors' pages must carry once they are current; null when nothing changes for visitors now. `pictures`: their public copies, for goods. */
export type Moved = { ok: true; mark: string | null; pictures?: Shared } | Failed;

/** Every field with the text that applies: the stored one, or the one the site was built with. */
export function filled(fields: readonly Field[], base: Content, own: Content | null | undefined): Content {
  const out: Record<string, Record<string, Value>> = { shared: {}, ko: {}, en: {}, ja: {} };
  for (const field of fields) for (const part of field.shared ? (['shared'] as const) : contentLocales) {
    const value = own?.[part]?.[field.key] ?? base[part]?.[field.key];
    if (value !== undefined && value !== null) out[part][field.key] = value;
  }
  return { ...out, checked: own?.checked ?? {} } as Content;
}
export const kindNames: Record<ContentKind, string> = { home: '홈페이지', site: '공지와 푸터', project: '프로젝트', product: '상품', series: '시리즈', edition: '다이어리 구성', colour: '색상', category: '상품 분류', collection: '시리즈', item: '상품', pdf: 'PDF 판본' };
/** A Korean visitor page that shows this kind, for the check after a change. */
export const checkPath: Record<ContentKind, string> = { home: '/', site: '/', project: '/projects', product: '/books', series: '/books', edition: '/diaries', colour: '/diaries', category: '/books', collection: '/books', item: '/books', pdf: '/diaries' };
export function itemStatus(item: StudioItem | null | undefined): { label: string; tone: 'live' | 'draft' | 'off' } {
  if (item?.shown === 'archived') return { label: '보관', tone: 'off' };
  if (item?.shown === 'hidden') return { label: '비공개', tone: 'off' };
  if (item?.open?.state === 'scheduled') return { label: '공개 예약', tone: 'draft' };
  if (item?.open) return { label: item.current || item.builtin ? '공개 중 · 고치는 중' : '초안', tone: 'draft' };
  return item && !item.builtin && !item.current ? { label: '초안', tone: 'draft' } : { label: '공개', tone: 'live' };
}
