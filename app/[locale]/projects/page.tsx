import { inProgress, Works } from '@/components/portfolio/works';
import { currentLocale } from '@/lib/i18n/server';
import { portfolio } from '@/lib/portfolio/copy';
import { webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { StructuredData } from '@/lib/seo/structured-data';
import s from '@/app/portfolio.module.css';

export async function generateMetadata() {
  const locale = await currentLocale(), [title, description] = portfolio[locale].meta.projects;
  return pageMetadata({ page: { kind: 'projects' }, title, description, card: `home-${locale}` });
}

export default async function Projects() {
  const locale = await currentLocale(), t = portfolio[locale], [name, description] = t.meta.projects;
  return <div className={s.root} data-portfolio>
    <StructuredData page={{ kind: 'projects' }} nodes={({ canonical, language }) => [webPage({ type: 'CollectionPage', canonical, name, description, language })]} />
    <div className={`${s.wrap} ${s.page}`}><div className={s.sectionHead}><h1>{t.projects.titleAll}</h1></div><Works locale={locale} show={['mellow', ...inProgress]} all /></div>
  </div>;
}
