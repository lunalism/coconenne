// Why a product is a candidate for search or not, in words. Pure module: the facts come from the sitemap's own reading and the product list.
import type { CatalogRow } from './catalog.ts';

export type SearchReason = { key: string; name: string; edit: string; languages: ('ko' | 'en' | 'ja')[]; why: string };
const names = { ko: '한국어', en: '영어', ja: '일본어' } as const;

/** One line for each product. `listed`: paths in the sitemaps; `stands`: for a diary colour, the colour whose page stands for all. */
export function searchReasons(rows: readonly CatalogRow[], listed: ReadonlySet<string>, stands: ReadonlyMap<string, string>): SearchReason[] {
  const seen = new Map<string, SearchReason>();
  for (const row of rows) {
    const key = row.id.startsWith('goods/') ? row.key.replace(/--[a-z]{2}$/, '') : row.key;
    if (row.id.startsWith('goods/') && row.type === 'diary') continue; // a PDF of a diary that has its own line
    const languages = (['ko', 'en', 'ja'] as const).filter((code) => ['books', 'products'].some((shelf) => listed.has(`${code === 'ko' ? '' : `/${code}`}/${shelf}/${key}`))), other = stands.get(key), before = seen.get(key);
    if (before && (before.languages.length || row.state !== 'live')) continue;
    const why = languages.length ? `포함 · ${languages.map((code) => names[code]).join(', ')}` : row.state === 'hidden' ? '제외 · 비공개' : row.state === 'archived' ? '제외 · 보관' : row.state === 'draft' ? '제외 · 초안'
      : other && other !== key ? `제외 · 대표 색상 ${other} 페이지가 대신합니다` : row.sale === 'ended' ? '제외 · 판매 종료' : row.sale === 'none' || row.sale === 'check' ? '제외 · 판매 준비 중' : '제외 · 검색 대상 언어나 문구가 없습니다';
    seen.set(key, { key, name: row.name, edit: row.edit, languages: [...languages], why });
  }
  return [...seen.values()];
}
