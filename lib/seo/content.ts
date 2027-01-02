import 'server-only';
import { beforeMigration, publicFetch } from '@/lib/cache/read';
import { ages, contentTag, tags } from '@/lib/cache/tags';
import { goodsFrom, searchLocales } from '@/lib/goods/goods';
import { resolve, str, type ContentKind, type PublicRow } from '@/lib/content/content';
import { builtInProjects, defaultContent, isBuiltInProject } from '@/lib/content/defaults';
import { fieldsOf } from '@/lib/content/fields';
import { locales } from '@/lib/i18n/config';

/** For the sitemap: projects with a page of their own, with the languages they are written in, and hidden products. Throws on failure, as the catalog read does. */
export async function publishedContent() {
  const read = async (kind: ContentKind) => {
    const answer = await publicFetch('content_public', { p_kind: kind }, { next: { revalidate: ages.list, tags: [tags.all, contentTag(kind)] } });
    if (answer?.error && !beforeMigration(answer.error)) throw new Error('content_public could not be read');
    return Array.isArray(answer?.data) ? answer.data as PublicRow[] : [];
  };
  const [projects, products, category, collection, item, pdf] = await Promise.all([read('project'), read('product'), read('category'), read('collection'), read('item'), read('pdf')]);
  return {
    // By the same rule as the shelves: only where a product stands, and only in languages it has a text for.
    goods: goodsFrom({ category, collection, item, pdf }, 'ko').items.map((entry) => { const content = item.find((row) => row.key === entry.key)?.content; return { slug: entry.key, locales: searchLocales(entry, locales.filter((code) => str(content?.[code]?.title))) }; }).filter((entry) => entry.locales.length > 0),
    hidden: new Set(products.filter((row) => !row.shown).map((row) => row.key)),
    projects: projects.filter((row) => row.shown && row.content?.shared.page_on === true && !(isBuiltInProject(row.key) && builtInProjects[row.key].page)).map((row) => ({
      slug: isBuiltInProject(row.key) ? builtInProjects[row.key].slug : row.key,
      locales: locales.filter((locale) => { const v = resolve(fieldsOf('project'), defaultContent('project', row.key), row.content, locale); return !!str(v.name) && !!str(v.text); }),
    })),
  };
}
