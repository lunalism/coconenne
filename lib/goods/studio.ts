import 'server-only';
import type { StudioItem } from '@/lib/admin/content';
import { studioItems } from '@/lib/admin/content-server';
import type { requireAdmin } from '@/lib/auth/session';
import { str, type Content } from '@/lib/content/content';
import { diaryPreviewGroups } from '@/lib/diary-previews';
import { goodsMissing, missingText, type Around } from './check';
import { builtInCategories } from './keys';

type Client = Awaited<ReturnType<typeof requireAdmin>>['supabase'];
export const latestOf = (item: StudioItem): Content => (item.open_content ?? item.content ?? { shared: {}, ko: {} }) as Content;
export const nameOf = (item: StudioItem) => { const content = latestOf(item); return str(content.ko.title) || str(content.en?.title) || str(content.ja?.title) || item.key; };
export const diaryNames = diaryPreviewGroups.map((group) => ({ key: group.key, name: `${group.months < 12 ? `${group.months}개월` : `${group.months / 12}년`} ${group.dated ? '날짜형' : '만년형'}` }));

export async function goodsDesk(supabase: Client) {
  const [category, collection, item, pdf] = await Promise.all([studioItems(supabase, 'category'), studioItems(supabase, 'collection'), studioItems(supabase, 'item'), studioItems(supabase, 'pdf')]);
  const bad = [category, collection, item, pdf].find((read) => !read.ok);
  if (!category.ok || !collection.ok || !item.ok || !pdf.ok) return { ok: false as const, code: bad && !bad.ok ? bad.code : 'unknown' };
  const rows = { category: category.data, collection: collection.data, item: item.data, pdf: pdf.data };
  // A series or product with a draft counts: it goes public in the same step.
  const around: Around = { series: (key) => { const found = rows.collection.find((row) => row.key === key); return found ? latestOf(found) : null; }, item: (key) => rows.item.some((row) => row.key === key) };
  const missing = (row: StudioItem) => (row.kind === 'category' || row.kind === 'collection' || row.kind === 'item' || row.kind === 'pdf' ? goodsMissing(row.kind, row.key, latestOf(row), around) : []);
  const categories = [...Object.entries(builtInCategories).map(([value, { title }]) => ({ value, label: str(rows.category.find((row) => row.key === value)?.content?.ko.title) || title.ko })), ...rows.category.filter((row) => !(row.key in builtInCategories)).map((row) => ({ value: row.key, label: nameOf(row) }))];
  return { ok: true as const, rows, missing, missingText: (row: StudioItem) => missingText(missing(row)), categories };
}
