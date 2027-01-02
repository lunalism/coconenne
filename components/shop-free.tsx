import { galleryShots } from '@/lib/shop/pictures';
import type { ReactNode } from 'react';
import { ContentMark } from '@/components/content-mark';
import { FreeUseNote } from '@/components/free-use-note';
import { PolicyLinks } from '@/components/policy-links';
import { PreviewGallery } from '@/components/preview-gallery';
import { ProductExtras, Subtitle } from '@/components/product-extras';
import { Figures, ShopGallery, Stage } from '@/components/shop-gallery';
import { Covers, Facts, galleryLabels, Questions, ShopPage, T, type Question } from '@/components/shop-bits';
import { StoreTabs } from '@/components/store-tabs';
import { offerCopy } from '@/lib/commerce/offers';
import { list, type Fields } from '@/lib/content/content';
import { languageName } from '@/lib/goods/keys';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import type { GuideEntry } from '@/lib/i18n/catalog/free-guides';
import type { Locale } from '@/lib/i18n/config';
import type { Preview } from '@/lib/previews';
import { monthlyLine } from '@/lib/shop/books';
import { shopCopy } from '@/lib/shop/copy';
import type { Shot } from '@/lib/shop/shots';
import Link from 'next/link';
import g from '@/app/shop.module.css';

/**
 * A free workbook on the shelf of its own language, in the design of the product pages (P4.12): the same pictures, facts and order as a
 * book that is bought, with the download where the price would be.
 */
export async function ShopFree({ locale, id, name, lead, own, shots, learning, pages, size, days, printed, action, usage, guide, topics, topicsLang, faq, every }: {
  locale: Locale; id: string; name: string; lead: string; own: Fields; shots: readonly Shot[]; learning: string; pages: number; size: string | null; days: number; printed: string | null; action: ReactNode;
  usage: readonly string[]; guide: readonly GuideEntry[]; topics: readonly string[]; topicsLang?: string; faq: readonly Question[]; /** Every page, where the whole file may be read here. */ every?: { pages: Preview[]; browse: string } | null;
}) {
  const t = shopCopy[locale], c = catalogMessages[locale], line = await monthlyLine(locale), text = (value: string) => <T locale={locale} text={fill(value, { pages, size: size ?? '' })} />, steps = list(own.usage).length ? list(own.usage) : usage;
  return <ShopPage locale={locale} data-shop="free" data-product-page={id}>
    <StoreTabs locale={locale} now="free" />
    <ShopGallery sets={{ one: galleryShots(shots) }} first="one" labels={galleryLabels(locale)} korean={locale === 'ko'}>
      <div className={g.product}><Stage /><div className={g.panel}><h1>{name}</h1><Subtitle own={own} /><p>{text(lead)}</p>
        <p className={g.price}><strong data-free-price>{offerCopy(locale).free}</strong></p>
        {action}<div className={g.small}><FreeUseNote locale={locale} /><PolicyLinks locale={locale} show={['license']} /></div>
        <Facts rows={[[t.learn, languageName(learning, locale)], [t.explain, languageName(locale, locale)], [t.file, `${t.fileText(pages, 'A4')}${size ? ` · ${size}` : ''}`], [t.course, t.freeDays(days)], !!printed && [t.printed, <span key="printed" lang={learning === 'ja' ? 'ja' : undefined}>{printed}</span>]]} /></div></div>
      <section aria-labelledby="inside" data-inside><h2 id="inside">{t.inside}</h2><Figures from={1} wide hint={t.swipe} />
        {every && <PreviewGallery items={every.pages} label={every.browse} labels={c.gallery} whole={{ inline: [], browse: every.browse }} />}</section>
    </ShopGallery>
    {steps.length > 0 && <section aria-labelledby="free-usage"><h2 id="free-usage">{c.common.usage}</h2><ol className={g.steps}>{steps.map((step) => <li key={step}>{text(step)}</li>)}</ol></section>}
    {guide.length > 0 && <section aria-labelledby="free-guide" data-free-guide><h2 id="free-guide">{t.contents}</h2><dl className={g.terms}>{guide.map((entry) => <div key={entry.term}><dt>{entry.term}</dt><dd>{text(entry.detail)}</dd></div>)}</dl></section>}
    {topics.length > 0 && <section className={g.topics} aria-labelledby="topics"><h2 id="topics">{t.topicsFree}</h2><ol lang={topicsLang}>{topics.map((topic, index) => <li key={`${index}-${topic}`}>{topic}</li>)}</ol></section>}
    <ProductExtras own={own} locale={locale} shown={['usage', 'pages']} name={name} cover={galleryShots(shots)[0]?.src} />
    <Questions locale={locale} items={faq} />
    {line && <section aria-labelledby="next-books" data-free-related><div className={g.related}><h2 id="next-books">{line.title}</h2><Link href={locale === 'ko' ? '/books' : `/${locale}/books`} prefetch={false}>{t.allVolumes}</Link></div><Covers locale={locale} cards={line.cards.slice(0, 6)} six /></section>}
    <ContentMark kinds={['product']} />
  </ShopPage>;
}
