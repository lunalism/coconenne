import { AboutPage as Page } from '@/components/portfolio/about-page';
import { currentLocale } from '@/lib/i18n/server';
import { portfolio } from '@/lib/portfolio/copy';
import { ids, person, webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { StructuredData } from '@/lib/seo/structured-data';
import s from '@/app/portfolio.module.css';

export async function generateMetadata() {
  const locale = await currentLocale(), [title, description] = portfolio[locale].meta.about;
  return pageMetadata({ page: { kind: 'about' }, title, description, card: `home-${locale}` });
}

export default async function AboutPage() {
  const locale = await currentLocale(), [name, description] = portfolio[locale].meta.about;
  return <div className={s.root} data-portfolio>
    <StructuredData page={{ kind: 'about' }} nodes={({ canonical, language }) => [webPage({ type: 'ProfilePage', canonical, name, description, language, mainEntity: ids.chris }), person()]} />
    <Page locale={locale} />
  </div>;
}
