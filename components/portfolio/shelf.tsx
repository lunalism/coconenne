import Image from 'next/image';
import Link from 'next/link';
import { CoverImage } from '@/components/storefront';
import { freeWorkbook, issues, issuesFromThisMonth } from '@/lib/catalog';
import { diaryCovers } from '@/lib/commerce/diary';
import { extraProducts } from '@/lib/commerce/readiness';
import { freeWorkbookUrl, saleState } from '@/lib/commerce/sale';
import { koreanFreeAvailable } from '@/lib/delivery/korean-free-workbook';
import { localePath, type Locale } from '@/lib/i18n/config';
import { editionServed, koreanIssuesFromThisMonth } from '@/lib/i18n/editions';
import { showcase } from '@/lib/i18n/products';
import { currentAvailability } from '@/lib/i18n/server';
import { homeCopy } from '@/lib/content/server';
import { supabaseConfig } from '@/lib/supabase/config';
import { koreanEditions } from '@/lib/i18n/catalog/korean-series';
import { freeOffer } from '@/lib/commerce/listings';
import { salesMode } from '@/lib/site/switches';
import s from '@/app/portfolio.module.css';

/**
 * Workbooks and diaries on the homepage. The status under each one is read when the page is: the configured free
 * downloads and the catalog's orderable products, never a fixed sentence. When the catalog cannot be read it says so
 * instead of calling a product unfinished. English and Japanese pages show the Korean-handwriting edition explained in
 * their own language.
 */
export async function Shelf({ locale }: { locale: Locale }) {
  const t = (await homeCopy(locale)).t.shelf, { status } = t;
  const [sale, availability, koreanFree, free] = await Promise.all([saleState(), currentAvailability(), koreanFreeAvailable(), freeWorkbookUrl()]);
  const japanese = locale === 'ja', edition = koreanEditions[japanese ? 'korean-handwriting-ja' : 'korean-handwriting-en'];
  const months = locale === 'ko' ? issuesFromThisMonth() : koreanIssuesFromThisMonth().map(({ month }) => ({ month, cover: edition.entries[month - 1].cover }));
  // The series this page shows.
  const monthly = locale === 'ko' ? issues.map((issue) => issue.slug) : edition.entries.map((entry) => entry.slug!);
  const monthName = (month: number) => (locale === 'ko' ? `${month}월호` : showcase[locale].monthName(month));
  const served = editionServed(japanese ? 'korean-handwriting-ja' : 'korean-handwriting-en', availability.served);
  const outside = salesMode() === 'external';
  const known = sale.known && (outside || supabaseConfig() !== null);
  const selling = (on: boolean) => (!known ? status.unknown : on ? status.onSale : status.soon);
  const diaries = selling(extraProducts(sale.items, 'diary').some((item) => item.orderable));
  // The current month in front, the next two behind it.
  const [now, next, after] = months, fan = [next, now, after];
  const items = {
    bimojiFree: { href: localePath(locale, '/free-workbook'), tone: s.warm, state: free ? status.free : status.freeSoon, art: <Cover src={freeWorkbook.cover} alt={t.bimojiFree.alt} /> },
    // The Korean page opens the English page, where the download is. The Japanese-explained one is handed out on the store.
    koreanFree: !served ? null : { href: `/${edition.language}${edition.freePath}`, tone: s.cool, state: japanese ? (freeOffer(sale.listings, 'korean-free-ja') ? status.freeOutside : status.freeSoon) : koreanFree ? status.free : status.freeSoon, art: <Cover src={edition.free.cover} alt={t.koreanFree.alt} /> },
    monthly: { href: localePath(locale, '/books'), tone: '', state: locale === 'ko' || outside ? selling(monthly.some((slug) => (outside ? sale.outside.get(slug)?.view.state === 'on_sale' : sale.items.get(slug)?.orderable))) : status.soon,
      art: <div className={`${s.artIn} ${s.fan}`} role="img" aria-label={fan.map((issue) => monthName(issue.month)).join(', ')}>{fan.map((issue) => <CoverImage key={issue.month} className={s.cover} src={issue.cover} alt="" sizes="220px" />)}</div> },
  };
  return <><div className={s.shelf}>{t.order.map((key) => {
    const item = items[key], text = t[key];
    if (!item) return null;
    const body = <><div className={`${s.tile} ${item.tone}`}>{item.art}</div>
      <h3 lang={'nameLang' in text ? text.nameLang : undefined}>{text.name}</h3><p className={s.facts}>{text.meta}</p><p className={s.facts}><b>{item.state}</b></p></>;
    // Another language is another document: a plain link, as in the language switcher.
    return locale === 'ko' && item.href.startsWith('/en/') ? <a key={key} className={s.item} href={item.href} hrefLang="en" data-shelf={key}>{body}</a>
      : <Link key={key} className={s.item} href={item.href} data-shelf={key}>{body}</Link>;
  })}</div>
  <div className={s.diary}><div className={s.diaryText}><h3>{t.diary.name}</h3><p>{t.diary.text}</p>{(outside || diaries !== status.soon) && <p className={s.facts} data-shelf="diaries"><b>{diaries}</b></p>}<Link className={s.link} href={localePath(locale, '/diaries')}>{t.diary.link}</Link></div>
    <div className={s.covers5}>{diaryCovers.map((cover, i) => <Image key={cover.src} src={cover.src} alt={t.diary.alts[i]} width={900} height={1200} sizes="(max-width: 860px) 26vw, 200px" />)}</div></div></>;
}

const Cover = ({ src, alt }: { src: string; alt: string }) => <div className={`${s.artIn} ${s.single}`}><CoverImage className={s.cover} src={src} alt={alt} sizes="220px" /></div>;
