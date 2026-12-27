import { Ko } from '@/components/ko-text';
import { OfferButton } from '@/components/offer-button';
import { buttonLabel, offerCopy, offerPrice, platforms, type OfferView } from '@/lib/commerce/offers';
import type { Locale } from '@/lib/i18n/config';
import s from '@/app/site.module.css';

/** Presentational: also Studio's preview of an unsaved offer. */
export function OfferCard({ view, locale, unknown = false }: { view: OfferView; locale: Locale; unknown?: boolean }) {
  const t = offerCopy(locale), text = (value: string) => (locale === 'ko' ? <Ko text={value} /> : value);
  if (view.state !== 'on_sale') return <section className={s.note} aria-labelledby="offer-title" data-offer-state={unknown ? 'unknown' : view.state}>
    <h3 id="offer-title">{view.state === 'stopped' ? t.stopped : t.soon}</h3><p>{text(view.state === 'stopped' ? t.stoppedText : t.soonText)}</p></section>;
  const [first] = view.offers, price = offerPrice(first, locale), name = platforms[first.platform].name;
  return <section className={`${s.card} ${s.buyCard}`} aria-labelledby="offer-title" data-offer-state="on_sale">
    <h2 id="offer-title">{locale === 'ko' ? '구매' : locale === 'ja' ? '購入' : 'Buy'}</h2>
    <div className={s.buyLine}>
      {price && <p className={s.buyPrice}><strong className={first.priceMinor === null ? undefined : s.amount} data-offer-price={first.priceMode}>{price}</strong></p>}
      {view.offers.map((offer, index) => <OfferButton key={`${offer.platform}|${offer.url}`} href={offer.url!} label={buttonLabel(offer, locale)} tab={t.tab} primary={index === 0} />)}
    </div>
    <p data-offer-note>{text(t.note(name))}</p>
    <p className={s.meta}>{first.priceMinor !== null && <>{text(first.priceMode === 'exact' ? t.exact : t.price)} </>}{first.url!.includes('?variant=') && text(t.option)}</p>
  </section>;
}
