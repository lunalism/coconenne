import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import { koreanOrderFallback, LanguageFacts, Prose } from '@/components/catalog-bits';
import { ExternalPurchase } from '@/components/external-purchase';
import { salesMode } from '@/lib/site/switches';
import { ContentMark } from '@/components/content-mark';
import { ProductExtras, Subtitle } from '@/components/product-extras';
import { list, str } from '@/lib/content/content';
import { freeKeys } from '@/lib/content/defaults';
import { ownText } from '@/lib/content/server';
import { PolicyLinks } from '@/components/policy-links';
import { FreePdfLink } from '@/components/free-pdf-link';
import { FreeUseNote } from '@/components/free-use-note';
import { PreviewGallery } from '@/components/preview-gallery';
import { FreeGuideSections } from '@/components/free-guide';
import type { FreeGuide } from '@/lib/i18n/catalog/free-guides';
import { ShopFree } from '@/components/shop-free';
import { koreanShots } from '@/lib/shop/shots';
import { StoreTabs } from '@/components/store-tabs';
import { CoverImage, Intro } from '@/components/storefront';
import { koreanEditions, koreanMonthName, koreanSeriesText, koreanSibling, type KoreanSeriesEntry } from '@/lib/i18n/catalog/korean-series';
import { localePath, type Locale } from '@/lib/i18n/config';
import { editions, editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';
import { OutsideFree } from '@/components/outside-free';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { showcase } from '@/lib/i18n/products';
import type { Preview } from '@/lib/previews';
import s from '@/app/site.module.css';

/**
 * Page of one Korean Handwriting issue, explained in English or in Japanese, or of that edition's free beginner workbook.
 * The edition's status is 'preview': it has no product row, price, file delivery or order here, and the page says so where
 * a price or download would be. Selling on outside platforms, a monthly issue and the free Japanese-explained workbook
 * link to the owner's product page instead (lib/commerce/listings.ts). Served only while one of the
 * edition's storefront languages is served (editionServed); the caller decides that before rendering.
 * Facts come from the owner's verified catalog (lib/i18n/catalog/korean-series-data.ts).
 */
/**
 * `download`: the English free workbook is available for download (local review; lib/delivery/korean-free-workbook.ts
 * decided it on the server). The page then works like the Korean free workbook page: download without sign-in, every
 * page in the viewer, how to use it. Without it, nothing is offered.
 */
export type FreeDownload = { url: string; size: string; pages: Preview[]; inline: readonly number[] };

export async function KoreanSeriesPage({ locale, entry, download, guide }: { locale: Locale; entry: KoreanSeriesEntry; download?: FreeDownload; guide?: FreeGuide | null }) {
  const c = catalogMessages[locale];
  const japanese = entry.edition === 'korean-handwriting-ja', own = await ownText('product', entry.slug ?? (japanese ? freeKeys.koreanJa : freeKeys.korean), locale), built = koreanSeriesText(locale, entry);
  const text = { ...built, title: str(own.title) || built.title, description: str(own.summary) || built.description };
  const edition = editions[entry.edition], series = koreanEditions[entry.edition], other = koreanSibling(entry), otherSeries = koreanEditions[other.edition];
  const otherHref = editionServed(other.edition, (await currentAvailability()).served) ? localePath(locale, other.slug ? `/books/${other.slug}` : otherSeries.freePath) : null;
  const otherLabel = other.edition === 'korean-handwriting-ja' ? c.koreanSeries.otherJa : c.koreanSeries.otherEn;
  const free = entry.issue === null;
  // The lines were written for the English-explained books; the Japanese-explained ones name their own language.
  const usage = japanese ? c.koreanSeries.usage.map((line) => line.replace('解説は英語です', '解説は日本語です').replace('해설은 영어입니다', '해설은 일본어입니다').replace('Use the English explanations', 'Use the Japanese explanations')) : c.koreanSeries.usage;
  // The free workbook on the shelf of its own language has the design of the product pages; a page of another language keeps this one.
  if (free && salesMode() === 'external' && locale === (japanese ? 'ja' : 'en')) return <ShopFree locale={locale} id={japanese ? 'korean-handwriting-ja-free' : 'korean-handwriting-free'} name={text.title} lead={text.description} own={own} shots={koreanShots(locale, entry)}
    learning="ko" pages={typeof own.pages === 'number' ? own.pages : entry.pages} size={download?.size ?? null} days={entry.days} printed={null}
    action={download ? <div data-free-download><FreePdfLink url={download.url} placement="top">{fill(c.koreanSeries.download, { size: download.size })}</FreePdfLink></div>
      : japanese ? <OutsideFree id="korean-free-ja" locale={locale} title={c.koreanSeries.outsideFreeTitle} text={c.koreanSeries.outsideFreeText} button={c.koreanSeries.outsideFreeButton} />
      : <p data-sale-status="preview" role="status"><b>{c.koreanSeries.freeStatusTitle}</b><br />{c.koreanSeries.freeStatusText}</p>}
    usage={download || japanese ? usage : []} guide={guide ? guide.guide.filter((entry) => !entry.detail.includes('{size}')) : []} topics={text.topics} topicsLang={text.topicsLang} faq={guide?.faq ?? []}
    every={download ? { pages: download.pages, browse: fill(c.koreanSeries.browseAll, { pages: entry.pages }) } : null} />;
  const place = entry.issue ? (locale === 'ko' ? entry.issue.place : showcase[locale].place[entry.issue.place]) : null;
  return <Prose locale={locale}>
    <div data-edition={edition.id} data-edition-status={edition.status} data-product-page={entry.slug ?? (japanese ? 'korean-handwriting-ja-free' : 'korean-handwriting-free')}>
      {free && <StoreTabs locale={locale} now="free" />}
      <Intro label={free ? (japanese ? c.koreanSeries.freeEyebrowJa : c.koreanSeries.freeEyebrow) : japanese ? c.koreanSeries.eyebrowJa : c.koreanSeries.eyebrow} title={text.title} titleLang={locale === text.titleLang ? undefined : text.titleLang}>
        <Subtitle own={own} />{text.month ? `${text.month} · ${place}` : download ? c.koreanSeries.availableIntro : japanese ? fill(c.koreanSeries.facts, { pages: entry.pages }) : c.koreanSeries.status}
      </Intro>
      {locale === 'ja' && !japanese && <p className={`${s.note} ${s.languageNote}`} data-other-edition>{c.koreanSeries.plannedNote} {otherHref && <Link href={otherHref}>{otherLabel}</Link>}</p>}
      <div className={s.split}>
        <div className={s.visual}><CoverImage src={entry.cover} alt={fill(c.product.coverAlt, { title: text.title })} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
        <div className={s.stack}>
          <section className={s.card} aria-labelledby="korean-contents"><h2 id="korean-contents">{c.koreanSeries.contents}</h2>
            <p>{text.description}</p>
            <div className={s.facts}>
              <p>{fill(c.koreanSeries.facts, { pages: typeof own.pages === 'number' ? own.pages : entry.pages })}</p>
              <p>{fill(c.koreanSeries.lessons, { days: entry.days })}</p>
            </div>
          </section>
          <LanguageFacts locale={locale} learning={edition.learning} explanation={edition.explanation} pdf={edition.pdfLanguages} />
          {download ? <section className={s.card} aria-labelledby="korean-download" data-free-download>
            <h2 id="korean-download">{c.koreanSeries.downloadTitle}</h2>
            <p className={s.meta}>{fill(c.koreanSeries.downloadText, { pages: entry.pages })}</p>
            <div className={s.inline} style={{ marginTop: 16 }}><FreePdfLink url={download.url} placement="top">{fill(c.koreanSeries.download, { size: download.size })}</FreePdfLink></div>
            <FreeUseNote locale={locale} />
            <PolicyLinks locale={locale} show={['license']} />
          </section> : free && japanese && salesMode() === 'external' ? <OutsideFree id="korean-free-ja" locale={locale} title={c.koreanSeries.outsideFreeTitle} text={c.koreanSeries.outsideFreeText} button={c.koreanSeries.outsideFreeButton} />
          : !free && salesMode() === 'external' ? <Suspense fallback={koreanOrderFallback}><ExternalPurchase slug={entry.slug!} locale={locale} /></Suspense>
          : <section className={s.note} aria-labelledby="korean-status" data-sale-status="preview" role="status">
            <h3 id="korean-status">{free ? c.koreanSeries.freeStatusTitle : c.koreanSeries.statusTitle}</h3>
            <p>{free ? c.koreanSeries.freeStatusText : c.koreanSeries.statusText}</p>
          </section>}
        </div>
      </div>
      {download ? <>
        <section className={s.section} aria-labelledby="korean-pages"><div className={s.sectionHead}><h2 id="korean-pages">{c.koreanSeries.browseTitle}</h2></div>
          <p className={s.lede}>{fill(c.koreanSeries.browseLede, { pages: entry.pages })}</p>
          <PreviewGallery items={download.pages} label={c.koreanSeries.browseTitle} labels={c.gallery}
            whole={{ inline: download.inline, browse: fill(c.koreanSeries.browseAll, { pages: entry.pages }) }} />
        </section>
        <section className={s.section} aria-labelledby="korean-usage"><div className={s.sectionHead}><h2 id="korean-usage">{c.koreanSeries.usageTitle}</h2></div>
          <ol className={s.usage}>{(list(own.usage).length ? list(own.usage) : usage).map((line) => <li key={line}>{line}</li>)}</ol>
          <p className={s.meta}>{c.koreanSeries.licence}</p>
        </section>
      </> : <section className={s.section} aria-labelledby="korean-preview"><div className={s.sectionHead}><h2 id="korean-preview">{c.koreanSeries.preview}</h2></div>
        <figure className={s.singlePreview}>
          <Image src={entry.preview} alt={fill(c.koreanSeries.previewAlt, { title: text.title })} width={900} height={1273} sizes="(max-width: 700px) 92vw, 420px" />
          <figcaption className={s.meta}>{c.koreanSeries.previewCaption}</figcaption>
        </figure>
      </section>}
      <section className={s.section} aria-labelledby="korean-topics"><div className={s.sectionHead}><h2 id="korean-topics">{free ? c.koreanSeries.topicsFree : c.koreanSeries.topics}</h2></div>
        <ol className={s.topicList} lang={text.topicsLang}>{text.topics.map((topic, index) => <li key={`${index}-${topic}`}>{topic}</li>)}</ol>
      </section>
      <section className={s.section} aria-labelledby="korean-series"><div className={s.sectionHead}><h2 id="korean-series">{c.koreanSeries.series}</h2></div>
        <ul className={s.relatedList}>
          {!free && <li><Link href={localePath(locale, series.freePath)} lang={text.titleLang}>{koreanSeriesText(locale, series.free).title}</Link></li>}
          {series.entries.map((item) => <li key={item.slug}>{item.slug === entry.slug
            ? <span aria-current="page">{koreanMonthName(locale, item.issue!.month)}</span>
            : <Link href={localePath(locale, `/books/${item.slug}`)}>{koreanMonthName(locale, item.issue!.month)}</Link>}</li>)}
          {otherHref && (japanese || locale !== 'ja') && <li data-other-edition><Link href={otherHref}>{otherLabel}</Link></li>}
        </ul>
      </section>
      {download && guide && <FreeGuideSections locale={locale} guide={guide} pages={entry.pages} size={download.size} />}
      {download && <section className={s.ctaBand} aria-labelledby="korean-cta"><div><h2 id="korean-cta">{c.koreanSeries.ctaTitle}</h2>
        <p>{fill(c.koreanSeries.ctaText, { pages: entry.pages, size: download.size })}</p></div>
        <FreePdfLink url={download.url} placement="bottom">{fill(c.koreanSeries.download, { size: download.size })}</FreePdfLink>
      </section>}
      <ProductExtras own={own} locale={locale} shown={download ? ['usage', 'pages'] : ['pages']} /><ContentMark kinds={['product']} offers />
    </div>
  </Prose>;
}
