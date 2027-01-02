import type { Metadata } from 'next';
import { perRequest } from '@/lib/cache/render';
import { ContentMark } from '@/components/content-mark';
import { ProductExtras } from '@/components/product-extras';
import { list, str } from '@/lib/content/content';
import { freeKeys } from '@/lib/content/defaults';
import { ownText } from '@/lib/content/server';
import { LanguageFacts, Prose } from '@/components/catalog-bits';
import { PolicyLinks } from '@/components/policy-links';
import { FreePdfLink } from '@/components/free-pdf-link';
import { FreeUseNote } from '@/components/free-use-note';
import { Ko } from '@/components/ko-text';
import { PreviewGallery } from '@/components/preview-gallery';
import { ShopFree } from '@/components/shop-free';
import { bimojiFreeShots } from '@/lib/shop/shots';
import { StoreTabs } from '@/components/store-tabs';
import { OutsideFree } from '@/components/outside-free';
import { salesMode } from '@/lib/site/switches';
import { CoverImage, Intro } from '@/components/storefront';
import { freeWorkbook, megabytes } from '@/lib/catalog';
import { freeWorkbookUrl } from '@/lib/commerce/sale';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { isDefaultLocale, type Locale, type OtherLocale } from '@/lib/i18n/config';
import { editions } from '@/lib/i18n/editions';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import { currentLocale } from '@/lib/i18n/server';
import { freePreviews, freeUsage } from '@/lib/previews';
import s from '@/app/site.module.css';
import { pageMetadata } from '@/lib/seo/metadata';
import { FreeGuideSections } from '@/components/free-guide';
import { koreanFreeGuide } from '@/lib/i18n/catalog/free-guides';
import { absoluteUrl } from '@/lib/seo/policy';
import { faqPage, webPage, workbook } from '@/lib/seo/jsonld';
import { StructuredData, VisitMark } from '@/lib/seo/structured-data';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await currentLocale();
  const page = { kind: 'free' as const };
  if (isDefaultLocale(locale)) {
    // SEO Phase 3 (DEC-088): the approved search title and description while the download is offered (they promise
    // a no-sign-in download); before that, the earlier description. Sharing keeps the H1 as a short title.
    await perRequest();
    const guide = koreanFreeGuide;
    if (await freeWorkbookUrl()) return pageMetadata({ page, title: guide.search.title, absoluteTitle: true, description: guide.search.description, card: 'bimoji-free', social: guide.social });
    return pageMetadata({ page, title: freeWorkbook.title, card: 'bimoji-free',
      description: `${freeWorkbook.label} · A4 PDF ${freeWorkbook.pages}쪽. 기본 획부터 히라가나·가타카나, 한자 단어, 문장과 손편지까지 ${freeWorkbook.plan}으로 연습합니다.` });
  }
  const copy = bimojiCopy[locale];
  return pageMetadata({ page, title: copy.free.title, description: `${copy.free.label} · ${copy.free.plan}`, card: 'bimoji-free' });
}

const size = megabytes(freeWorkbook.file.bytes);

function DownloadButton({ url, placement, label }: { url: string; placement: 'top' | 'bottom'; label: string }) {
  return <FreePdfLink url={url} placement={placement}>{label}</FreePdfLink>;
}

/**
 * The free workbook downloads straight from storage (never through a Vercel
 * Function). Until COCONENNE_FREE_WORKBOOK_URL points at the uploaded
 * distribution copy, the page says delivery is being prepared.
 *
 * i18n Phase 2: English and Japanese describe the same free workbook (Japanese handwriting, explained in Korean) and
 * offer the same file, with its languages stated, so nobody mistakes it for a workbook in their own language.
 */
export default async function FreeWorkbook() {
  await perRequest(); // read the delivery setting per request
  const url = await freeWorkbookUrl();
  const locale = await currentLocale();
  if (!isDefaultLocale(locale)) return <LocalizedFree locale={locale} url={url} />;
  const c = catalogMessages.ko;
  const download = fill(c.free.download, { size });
  const guide = koreanFreeGuide, own = await ownText('product', freeKeys.bimoji, locale);
  return <div className={s.koProse}>
    <StructuredData page={{ kind: 'free' }} nodes={({ canonical, language }) => {
      const item = workbook({
        path: '/free-workbook', name: freeWorkbook.title, alternateName: freeWorkbook.printedTitle,
        description: `${freeWorkbook.label}. A4 PDF ${freeWorkbook.pages}쪽, ${freeWorkbook.plan}. 일본어 손글씨를 한국어 설명으로 연습합니다.`,
        url: absoluteUrl('/free-workbook'), cover: freeWorkbook.cover, teachesLanguage: 'ja', pdfLanguages: ['ja', 'ko'],
        pages: freeWorkbook.pages, topics: freeWorkbook.topics, free: true,
        download: url ? { url, size, name: freeWorkbook.file.name } : null,
      });
      return [
        webPage({ type: 'ItemPage', canonical, name: freeWorkbook.title, description: url ? guide.search.description : freeWorkbook.label, language, mainEntity: item['@id'] as string }),
        item,
        ...(url ? [faqPage(canonical, language, guide.faq)] : []),
      ];
    }} />
    {salesMode() === 'external' ? <><ShopFree locale="ko" id="free-workbook" name={str(own.title) || freeWorkbook.title} lead={str(own.summary) || `${freeWorkbook.label}. ${url ? '로그인 없이 바로 받을 수 있습니다.' : '로그인 없이 무료로 받을 수 있도록 배포를 준비하고 있습니다.'}`} own={own}
      shots={bimojiFreeShots('ko', { src: freeWorkbook.cover, alt: freeWorkbook.coverAlt, pages: freeWorkbook.pages })} learning="ja" pages={freeWorkbook.pages} size={size} days={30} printed={freeWorkbook.printedTitle}
      action={url ? <DownloadButton url={url} placement="top" label={download} /> : <p data-free-preparing><b>배포 준비 중</b><br /><Ko text="준비가 끝나면 이 페이지에서 바로 받을 수 있습니다." /></p>}
      usage={freeUsage} guide={guide.guide.filter((entry) => !entry.detail.includes('{size}'))} topics={freeWorkbook.topics} faq={url ? guide.faq : []} /><ConjugationTables locale="ko" /></> : <>
    <StoreTabs locale="ko" now="free" />
    <Intro label="무료 워크북" title={str(own.title) || freeWorkbook.title}>
      {str(own.subtitle) || freeWorkbook.label}. <Ko text={url ? '로그인 없이 무료로 받을 수 있습니다.' : '로그인 없이 무료로 받을 수 있도록 배포를 준비하고 있습니다.'} />
    </Intro>
    <div className={s.split}><div className={s.visual}><CoverImage src={freeWorkbook.cover} alt={freeWorkbook.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
      <div className={s.stack}>
        <section className={s.card}><h2>워크북 구성</h2>
          <div className={s.facts}>
            <p>A4 PDF · {freeWorkbook.pages}쪽 · {size}</p>
            <p>{freeWorkbook.plan} · 견본 → 따라쓰기 → 혼자 쓰기</p>
            <p className={s.meta}>표지 제목 <span lang="ja">{freeWorkbook.printedTitle}</span></p>
          </div>
          <ul className={s.topics}>{freeWorkbook.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
        </section>
        {url ? <section className={s.card}><h2>무료로 받기</h2>
          <p className={s.meta}><Ko text="로그인 없이 바로 받을 수 있습니다." /></p>
          <div className={s.inline} style={{ marginTop: 16 }}><DownloadButton url={url} placement="top" label={download} /></div>
          <FreeUseNote locale="ko" />
          <PolicyLinks locale="ko" show={['license']} />
        </section> : <section className={s.note} aria-labelledby="free-status"><h3 id="free-status">배포 준비 중</h3>
          <p><Ko text="파일 배포를 준비하고 있습니다. 준비가 끝나면 이 페이지에서 바로 받을 수 있습니다." /></p></section>}
      </div>
    </div>
    <section className={s.section} aria-labelledby="free-preview"><div className={s.sectionHead}><h2 id="free-preview">워크북 미리 보기</h2></div>
      <p className={s.lede}><Ko text={`실제 워크북에서 고른 ${freePreviews.length}쪽입니다. 페이지를 누르면 크게 볼 수 있습니다.`} /></p>
      <PreviewGallery items={freePreviews} label="무료 워크북 미리 보기" koText labels={c.gallery} />
    </section>
    <section className={s.section} aria-labelledby="free-usage"><div className={s.sectionHead}><h2 id="free-usage">이렇게 사용하세요</h2></div>
      <ol className={s.usage}>{(list(own.usage).length ? list(own.usage) : freeUsage).map((line) => <li key={line}><Ko text={line} /></li>)}</ol>
    </section>
    <ProductExtras own={own} locale={locale} shown={['usage']} /><ContentMark kinds={['product']} />
    <ConjugationTables locale="ko" />
    {url && <FreeGuideSections locale="ko" guide={guide} pages={freeWorkbook.pages} size={size} />}
    <section className={s.ctaBand} aria-labelledby="free-cta"><div><h2 id="free-cta">오늘 한 장부터 시작해 보세요</h2>
      <p><Ko text={url ? `A4 PDF ${freeWorkbook.pages}쪽 · ${size} · 로그인 없이 무료` : '배포 준비 중입니다. 준비가 끝나면 여기에서 바로 받을 수 있습니다.'} /></p></div>
      {url && <DownloadButton url={url} placement="bottom" label={download} />}
    </section></>}
  </div>;
}

/** 일본어 활용표 1탄: a free table for Korean speakers learning Japanese, next to the free workbook for the same readers. */
function ConjugationTables({ locale }: { locale: Locale }) {
  const t = catalogMessages[locale].free;
  if (salesMode() !== 'external') return null;
  return <section className={s.section} aria-labelledby="free-tables" data-free-tables><div className={s.sectionHead}><h2 id="free-tables">{t.tableTitle}</h2></div>
    <OutsideFree id="conjugation-ko" locale={locale} title={t.tableName} text={t.tableText} button={t.tableButton} /></section>;
}

async function LocalizedFree({ locale, url }: { locale: OtherLocale; url: string | null }) {
  const copy = bimojiCopy[locale];
  const c = catalogMessages[locale];
  const edition = editions['bimoji-ko'], own = await ownText('product', freeKeys.bimoji, locale);
  const download = fill(c.free.download, { size });
  return <Prose locale={locale}>
    <div data-edition={edition.id} data-edition-status={edition.status} data-product-page="free-workbook">
      <VisitMark page={{ kind: 'free' }} /><StoreTabs locale={locale} now="free" />
      <Intro label={c.free.eyebrow} title={str(own.title) || copy.free.title}>{str(own.subtitle) || copy.free.label}. {url ? c.free.ready : c.free.preparing}</Intro>
      <div className={s.split}><div className={s.visual}><CoverImage src={freeWorkbook.cover} alt={copy.free.coverAlt} sizes="(max-width: 650px) 76vw, 330px" priority /></div>
        <div className={s.stack}>
          <section className={s.card}><h2>{c.free.contents}</h2>
            <div className={s.facts}>
              <p>{fill(c.free.pdfFacts, { pages: freeWorkbook.pages, size })}</p>
              <p>{copy.free.plan} · {copy.free.steps}</p>
              <p className={s.meta}>{c.issue.printedTitle} <span lang="ja">{freeWorkbook.printedTitle}</span></p>
            </div>
            <ul className={s.topics}>{copy.free.topics.map((topic) => <li key={topic}>{topic}</li>)}</ul>
          </section>
          <LanguageFacts locale={locale} learning={edition.learning} explanation={edition.explanation} pdf={edition.pdfLanguages} />
          {url ? <section className={s.card}><h2>{c.free.getTitle}</h2>
            <p className={s.meta}>{c.free.getText}</p>
            <div className={s.inline} style={{ marginTop: 16 }}><DownloadButton url={url} placement="top" label={download} /></div>
            <PolicyLinks locale={locale} show={['license']} />
          </section> : <section className={s.note} aria-labelledby="free-status"><h3 id="free-status">{c.free.statusTitle}</h3><p>{c.free.statusText}</p></section>}
        </div>
      </div>
      <section className={s.section} aria-labelledby="free-preview"><div className={s.sectionHead}><h2 id="free-preview">{c.free.preview}</h2></div>
        <p className={s.lede}>{fill(c.free.previewLede, { count: copy.freePreviews.length })}</p>
        <PreviewGallery items={copy.freePreviews} label={c.free.preview} labels={c.gallery} />
      </section>
      <section className={s.section} aria-labelledby="free-usage"><div className={s.sectionHead}><h2 id="free-usage">{c.common.usage}</h2></div>
        <ol className={s.usage}>{(list(own.usage).length ? list(own.usage) : copy.freeUsage).map((line) => <li key={line}>{line}</li>)}</ol>
      </section>
      <ProductExtras own={own} locale={locale} shown={['usage']} /><ContentMark kinds={['product']} />
      <ConjugationTables locale={locale} />
      <section className={s.ctaBand} aria-labelledby="free-cta"><div><h2 id="free-cta">{c.free.ctaTitle}</h2>
        <p>{url ? fill(c.free.ctaReady, { pages: freeWorkbook.pages, size }) : c.free.ctaPreparing}</p></div>
        {url && <DownloadButton url={url} placement="bottom" label={download} />}
      </section>
    </div>
  </Prose>;
}
