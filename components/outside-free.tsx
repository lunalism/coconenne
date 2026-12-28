import { Ko } from '@/components/ko-text';
import { FreshSale } from '@/components/fresh-sale';
import { OfferButton } from '@/components/offer-button';
import { sampleOffers, freeOffer, type ListingId } from '@/lib/commerce/listings';
import { offerCopy, platforms } from '@/lib/commerce/offers';
import { saleState } from '@/lib/commerce/sale';
import type { Locale } from '@/lib/i18n/config';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import s from '@/app/site.module.css';

/** The free January of the diary, on the store: in the page's own language first, the other one beside it. Nothing while neither is offered. */
export async function DiarySample({ locale }: { locale: Locale }) {
  const offers = sampleOffers((await saleState()).listings, locale), t = offerCopy(locale);
  if (!offers.length) return null;
  const note = t.sampleNote(platforms[offers[0].platform].name);
  // The Japanese page has no edition of its own: both buttons name their language.
  const label = (index: number) => { const language = t.languages[offers[index].language!]; return locale === 'ja' ? `${t.sample}（${language}）` : offers[index].language === locale ? t.sample : `${t.sample} (${language})`; };
  return <section className={s.section} aria-labelledby="diary-sample" data-diary-sample><FreshSale />
    <div className={s.sectionHead}><h2 id="diary-sample">{catalogMessages[locale].diaries.sampleTitle}</h2></div>
    <p>{locale === 'ko' ? <Ko text={note} /> : note}</p>
    <div className={s.inline} style={{ marginTop: 16 }}>{offers.map((offer, index) => <OfferButton key={offer.url} href={offer.url!} label={label(index)} tab={t.tab} primary={index === 0} />)}</div>
  </section>;
}

/** A free file that is handed out on the store, not from this site. */
export async function OutsideFree({ id, locale, title, text, button }: { id: ListingId; locale: Locale; title: string; text: string; button: string }) {
  const offer = freeOffer((await saleState()).listings, id), t = offerCopy(locale), c = catalogMessages[locale].koreanSeries;
  if (!offer) return <section className={s.note} aria-labelledby={`free-${id}`} data-outside-free={id} data-state="none"><h3 id={`free-${id}`}>{c.freeStatusTitle}</h3><p>{c.freeStatusText}</p></section>;
  return <section className={s.card} aria-labelledby={`free-${id}`} data-outside-free={id}><FreshSale />
    <h2 id={`free-${id}`}>{title}</h2><p>{locale === 'ko' ? <Ko text={text} /> : text}</p>
    <div className={s.inline} style={{ marginTop: 16 }}><OfferButton href={offer.url!} label={button} tab={t.tab} /></div>
  </section>;
}
