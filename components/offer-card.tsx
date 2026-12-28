import { Ko } from '@/components/ko-text';
import { OfferButton } from '@/components/offer-button';
import { buttonLabel, offerCopy, offerPrice, platforms, type Offer, type OfferView } from '@/lib/commerce/offers';
import type { Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

/** Presentational: also Studio's preview of an unsaved offer. `sets`: several months at once, from the same product page. */
export function OfferCard({ view, locale, unknown = false, sets = [] }: { view: OfferView; locale: Locale; unknown?: boolean; sets?: readonly { key: 'half' | 'full'; offer: Offer }[] }) {
  const t = offerCopy(locale), text = (value: string) => (locale === 'ko' ? <Ko text={value} /> : value);
  if (view.state !== 'on_sale') return <section className={s.note} aria-labelledby="offer-title" data-offer-state={unknown ? 'unknown' : view.state}>
    <h3 id="offer-title">{view.state === 'preparing' ? t.soon : t[view.state]}</h3><p>{text(view.state === 'preparing' ? t.soonText : view.state === 'ended' ? t.endedText : view.notice ?? t.stoppedText)}</p></section>;
  const [first] = view.offers, name = platforms[first.platform].name, priceOf = (offer: Offer) => offerPrice(offer, locale);
  // The same product in more than one language: each button names its edition, and its price where they differ.
  const languages = [...new Set(view.offers.map((offer) => offer.language))].filter((code) => code !== undefined), named = languages.length > 1;
  const samePrice = view.offers.every((offer) => priceOf(offer) === priceOf(first)), price = samePrice ? priceOf(first) : null;
  const choose = view.offers.filter((offer) => offer.option && !offer.direct), titles = [...new Set(view.offers.flatMap((offer) => (offer.allColours && offer.title ? [offer.title] : [])))];
  return <section className={`${s.card} ${s.buyCard}`} aria-labelledby="offer-title" data-offer-state="on_sale">
    <h2 id="offer-title">{locale === 'ko' ? '구매' : locale === 'ja' ? '購入' : 'Buy'}</h2>
    <div className={s.buyLine}>
      {price && <p className={s.buyPrice}><strong className={first.priceMinor === null ? undefined : s.amount} data-offer-price={first.priceMode}>{price}</strong></p>}
      {view.offers.map((offer, index) => <OfferButton key={`${offer.platform}|${offer.url}`} href={offer.url!} label={`${buttonLabel(offer, locale, named)}${samePrice || !priceOf(offer) ? '' : ` · ${priceOf(offer)}`}`} tab={t.tab} primary={index === 0} />)}
    </div>
    {view.offers.some((offer) => offer.allColours) && <p data-offer-colours><strong>{text(t.colours)}</strong></p>}
    {named && <p data-offer-languages>{text([...languages.map((code) => t.inside[code]), t.noJapanese].filter(Boolean).join(' '))}</p>}
    <p data-offer-note>{text(t.note(name))}</p>
    {choose.map((offer) => <p key={offer.url} data-offer-choose>{text(t.choose(offer.option!))}</p>)}
    <p className={s.meta}>{first.priceMinor !== null && <>{text(first.priceMode === 'exact' ? t.exact : t.price)} </>}{first.url!.includes('?variant=') && text(t.option)}</p>
    <p className={s.meta} data-offer-refund>{text(t.refund)}</p>
    {titles.length > 0 && <p className={s.meta} data-offer-titles>{text(t.called(titles.join(' / ')))}</p>}
    {sets.length > 0 && <div className={s.offerSets} data-offer-sets><h3>{t.sets}</h3><ul>{sets.map(({ key, offer }) => <li key={key}>
      <a href={offer.url!} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-offer={key}>{t[key]}<span aria-hidden>&nbsp;↗</span><span className={s.visuallyHidden}>{` (${t.tab})`}</span></a>
      <strong>{priceOf(offer)}</strong>{offer.option && !offer.direct && <span className={s.meta}>{text(t.choose(offer.option))}</span>}</li>)}</ul></div>}
  </section>;
}
