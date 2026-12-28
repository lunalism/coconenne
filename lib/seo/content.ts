import 'server-only';
import { beforeMigration, publicFetch } from '@/lib/cache/read';
import { ages, contentTag, tags } from '@/lib/cache/tags';
import { resolve, str, type PublicRow } from '@/lib/content/content';
import { builtInProjects, defaultContent, isBuiltInProject } from '@/lib/content/defaults';
import { fieldsOf } from '@/lib/content/fields';
import { locales } from '@/lib/i18n/config';

/** For the sitemap: projects with a page of their own, with the languages they are written in, and hidden products. Throws on failure, as the catalog read does. */
export async function publishedContent() {
  const read = async (kind: 'project' | 'product') => {
    const answer = await publicFetch('content_public', { p_kind: kind }, { next: { revalidate: ages.list, tags: [tags.all, contentTag(kind)] } });
    if (answer?.error && !beforeMigration(answer.error)) throw new Error('content_public could not be read');
    return Array.isArray(answer?.data) ? answer.data as PublicRow[] : [];
  };
  const [projects, products] = await Promise.all([read('project'), read('product')]);
  return {
    hidden: new Set(products.filter((row) => !row.shown).map((row) => row.key)),
    projects: projects.filter((row) => row.shown && row.content?.shared.page_on === true && !(isBuiltInProject(row.key) && builtInProjects[row.key].page)).map((row) => ({
      slug: isBuiltInProject(row.key) ? builtInProjects[row.key].slug : row.key,
      locales: locales.filter((locale) => { const v = resolve(fieldsOf('project'), defaultContent('project', row.key), row.content, locale); return !!str(v.name) && !!str(v.text); }),
    })),
  };
}
