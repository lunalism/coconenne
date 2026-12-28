import Link from 'next/link';
import { Ko } from '@/components/ko-text';
import { ActionLink } from '@/components/action-link';
import { PolicyLinks } from '@/components/policy-links';
import { saleState } from '@/lib/commerce/sale';
import { freeWorkbook } from '@/lib/catalog';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { koreanEditions, koreanSeriesText } from '@/lib/i18n/catalog/korean-series';
import { defaultLocale, localePath, type Locale, type OtherLocale } from '@/lib/i18n/config';
import { editionServed } from '@/lib/i18n/editions';
import { currentAvailability } from '@/lib/i18n/server';
import type { Language } from '@/lib/i18n/editions';
import { priceIn } from '@/lib/i18n/format';
import { fill } from '@/lib/i18n/messages';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import s from '@/app/site.module.css';

// Small shared pieces of the localized catalog pages (i18n Phase 2). Korean pages render exactly as before; these
// only add what another storefront language needs.

/**
 * Page text wrapper: Korean keeps its word-boundary wrapping (.koProse, DEC-081); English and Japanese use their
 * own line breaking (.localeProse). Neither changes the layout.
 */
export function Prose({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  return <div className={locale === defaultLocale ? s.koProse : s.localeProse}>{children}</div>;
}

/** Korean prose keeps its wrapping helper; other languages are plain text. */
export const Txt = ({ locale, text }: { locale: Locale; text: string }) => (locale === defaultLocale ? <Ko text={text} /> : <>{text}</>);

/**
 * What a workbook teaches, the language of its explanations and the languages printed in its PDF, stated on the
 * page so the storefront language is never mistaken for the file's language.
 */
export function LanguageFacts({ locale, learning, explanation, pdf, pdfText }: { locale: Locale; learning?: Language; explanation?: Language; pdf: readonly Language[]; /** Instead of a list, when each edition of the file has its own language. */ pdfText?: string }) {
  const t = catalogMessages[locale].language;
  const names = pdf.map((code) => t.names[code]);
  return <section className={`${s.card} ${s.langFacts}`} aria-labelledby="language-facts" data-language-facts={`${learning ?? ''}|${explanation ?? ''}|${pdf.join(',')}`}>
    <h2 id="language-facts">{t.heading}</h2>
    <dl className={s.summary}>
      {learning && <div><dt>{t.learning}</dt><dd>{t.handwriting[learning]}</dd></div>}
      {explanation && <div><dt>{t.explanation}</dt><dd>{t.names[explanation]}</dd></div>}
      <div><dt>{t.pdf}</dt><dd>{pdfText ?? (names.length === 2 ? fill(t.list, { first: names[0], second: names[1] }) : names.join(', '))}</dd></div>
    </dl>
  </section>;
}

/**
 * In place of the order form on English and Japanese pages (Phase 3 localizes ordering): the product's price as
 * stored (KRW, formatted for the language) and a link to the same product's Korean page, where ordering, the purchase
 * notice and the bank transfer details work as before. Nothing is ordered or consented to here.
 */
export async function KoreanOrder({ locale, slug, koreanPath }: { locale: Locale; slug: string; koreanPath: string }) {
  const t = catalogMessages[locale];
  const price = (await saleState()).prices.get(slug);
  return <><section className={s.note} aria-labelledby="order-in-korean" data-order-in-korean>
    <h3 id="order-in-korean">{t.order.title}</h3>
    <p>{t.order.price}: <strong>{price === undefined ? t.common.notOnSale : priceIn(locale, price)}</strong>{price !== undefined && <> · {t.order.currency}</>}</p>
    <p>{t.order.text}</p>
    <p><ActionLink href={koreanPath} light>{t.order.link}</ActionLink></p>
  </section>
  <PolicyLinks locale={locale} show={['refund', 'license']}>Please check the preview and the license before you buy. Once a digital product has been downloaded normally, refunds for a change of mind may be limited.</PolicyLinks></>;
}

/** Same-shape placeholder for KoreanOrder. */
export const koreanOrderFallback = <section className={s.note} aria-hidden="true" data-loading="sale"><h3>…</h3><p>…</p></section>;

/**
 * “Try a free workbook first” on English and Japanese pages: the free workbook that storefront features (the
 * Korean Handwriting beginner workbook explained in its language, where that edition is served), else the Korean-explained
 * Japanese free workbook. Each is named exactly; neither is presented as the other.
 */
export async function FreeFirst({ locale, heading }: { locale: OtherLocale; heading: 'tryFirst' | 'freeFirst' }) {
  const c = catalogMessages[locale];
  const id = locale === 'ja' ? 'korean-handwriting-ja' : 'korean-handwriting-en', edition = koreanEditions[id];
  const korean = editionServed(id, (await currentAvailability()).served);
  const href = localePath(locale, korean ? edition.freePath : '/free-workbook');
  const title = korean ? koreanSeriesText(locale, edition.free).title : bimojiCopy[locale].free.title;
  const label = korean ? (locale === 'ja' ? c.koreanSeries.freeEyebrowJa : c.koreanSeries.freeEyebrow) : bimojiCopy[locale].free.label;
  const pages = korean ? edition.free.pages : freeWorkbook.pages;
  return <section className={s.section} data-free-first={korean ? id : 'bimoji-ko'}>
    <div className={s.sectionHead}><h2>{c.common[heading]}</h2>{heading === 'freeFirst' && <ActionLink href={href} light>{c.common.freeLink}</ActionLink>}</div>
    <p><Link href={href} lang={korean ? edition.language : undefined}>{title}</Link> · {label} · {fill(c.common.pages, { pages })}</p>
  </section>;
}


export { MarkKorean } from './mark-korean';
