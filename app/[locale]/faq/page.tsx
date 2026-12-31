import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ContentMark } from '@/components/content-mark';
import { Ko } from '@/components/ko-text';
import { Intro } from '@/components/storefront';
import { goodsNow, japaneseDiary } from '@/lib/goods/server';
import { faqCopy, faqGroups } from '@/lib/i18n/catalog/faq';
import { localePath } from '@/lib/i18n/config';
import { currentLocale } from '@/lib/i18n/server';
import { faqPage, webPage } from '@/lib/seo/jsonld';
import { pageMetadata } from '@/lib/seo/metadata';
import { searchSettings } from '@/lib/seo/settings-server';
import { StructuredData } from '@/lib/seo/structured-data';
import s from '@/app/site.module.css';

const page = { kind: 'faq' as const };
/** Written and ready, but there is no such page until the operator opens it (Studio → 검색·AI 노출). */
const served = async () => (await searchSettings()).faq;

export async function generateMetadata(): Promise<Metadata> {
  if (!(await served())) return {};
  const locale = await currentLocale(), { title, description } = faqCopy[locale];
  return pageMetadata({ page, title, description, card: `home-${locale}` });
}

export default async function Faq() {
  if (!(await served())) notFound();
  const locale = await currentLocale(), copy = faqCopy[locale], groups = faqGroups(locale, japaneseDiary(await goodsNow(locale))), text = (value: string) => (locale === 'ko' ? <Ko text={value} /> : value);
  return <>
    <StructuredData page={page} nodes={({ canonical, language }) => [webPage({ canonical, name: copy.title, description: copy.description, language }),
      faqPage(canonical, language, groups.flatMap((group) => group.items))]} />
    <Intro label="coconenne" title={copy.title}>{text(copy.intro)}</Intro>
    {groups.map((group) => <section key={group.id} className={s.section} aria-labelledby={`faq-${group.id}`} data-faq={group.id}>
      <div className={s.sectionHead}><h2 id={`faq-${group.id}`}>{group.title}</h2></div>
      <div className={s.faq}>{group.items.map((item) => <details key={item.q}><summary>{text(item.q)}</summary>
        <p>{text(item.a)}{item.link && <>{' '}<Link href={localePath(locale, item.link.href)}>{item.link.label}</Link></>}</p></details>)}</div>
    </section>)}
    <section className={s.section} aria-labelledby="faq-more"><div className={s.sectionHead}><h2 id="faq-more">{copy.more.title}</h2></div>
      <ul className={s.usage}>{copy.more.links.map((item) => <li key={item.href}><Link href={localePath(locale, item.href)}>{item.label}</Link></li>)}</ul></section>
    <ContentMark kinds={['site', 'pdf']} />
  </>;
}
