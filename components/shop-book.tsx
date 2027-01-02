import { galleryShots } from '@/lib/shop/pictures';
import { ContentMark } from '@/components/content-mark';
import { NavSection } from '@/components/nav-section';
import { ProductExtras, Subtitle } from '@/components/product-extras';
import { BuyOptions, type BuyRow } from '@/components/shop-choice';
import { EditionChoice, Figures, ForEdition, ShopGallery, Stage } from '@/components/shop-gallery';
import { BuyNote, Covers, Facts, FreeStrip, galleryLabels, Notice, OtherLanguage, otherCards, Questions, questionsOf, SaleState, ShopPage, T, type Question } from '@/components/shop-bits';
import { buttonLabel, offerCopy, offerPrice, type Offer, type OfferView } from '@/lib/commerce/offers';
import type { Fields } from '@/lib/content/content';
import type { Locale } from '@/lib/i18n/config';
import { languageName } from '@/lib/goods/keys';
import { shopCopy } from '@/lib/shop/copy';
import type { Card, SetRow } from '@/lib/shop/books';
import type { Shot } from '@/lib/shop/shots';
import Link from 'next/link';
import g from '@/app/shop.module.css';

export type BookPage = {
  locale: Locale; key: string; path: string; name: string; lang?: string; theme: string; lead: string; shelf: '/books' | '/diaries';
  editions: readonly { code: string; label: string; shots: readonly Shot[]; view: OfferView; pages: number; paper: string; inside: string }[];
  one: string; sets: readonly SetRow[]; free: boolean; learning: string | null; explanation: Locale | null; printed: string; course: string;
  /** Places in the list of pictures of one day's pages; the others are shown after them. */ day: readonly [number, number] | null; steps: readonly (readonly [string, string])[];
  learners: readonly string[]; goals: readonly string[]; features: readonly { title: string; text: string }[]; contents: readonly { title: string; text: string }[]; topics: readonly string[]; topicsLang?: string;
  faq: readonly Question[]; others: { title: string; cards: readonly Card[] } | null; related: readonly Card[]; starter: { href: string; title: string; cover: string } | null; same: string | null; own?: Fields; known: boolean; data: React.ReactNode;
};
const rowsFor = (page: BookPage, view: OfferView): BuyRow[] => {
  const { locale } = page, t = shopCopy[locale], row = (key: string, name: string, note: string, offer: Offer): BuyRow => ({ key, name, note, price: offerPrice(offer, locale) ?? '', url: offer.url!, label: offer.free ? t.getFree : buttonLabel(offer, locale) });
  return view.state !== 'on_sale' ? [] : [...view.offers.map((offer, index) => row(index ? `one-${index}` : 'one', page.one, offer.option && !offer.direct ? offerCopy(locale).choose(offer.option) : '', offer)), ...page.sets.map((set) => row(set.key, set.name, set.note, set.offer))];
};

/** The page of a workbook or book: the same thirteen parts for every series. A part without anything in it is left out. */
export function ShopBook({ page }: { page: BookPage }) {
  const { locale, editions } = page, t = shopCopy[locale], c = offerCopy(locale), first = editions[0], away = page.explanation !== null && page.explanation !== locale;
  const [from, to] = page.day ?? [0, 0], rest = first.shots.map((_, index) => index).filter((index) => index > 0 && (index < from || index >= to)), text = (value: string) => <T locale={locale} text={value} />;
  const pairs = (id: string, title: string, items: BookPage['features']) => items.length > 0 && <section aria-labelledby={id}><h2 id={id}>{title}</h2><dl className={g.terms}>{items.map((item) => <div key={item.title}><dt>{item.title}</dt>{item.text && <dd>{text(item.text)}</dd>}</div>)}</dl></section>;
  return <ShopPage locale={locale} data-shop="book" data-product-page={page.key}>{page.data}<NavSection href={page.shelf} />
    {away && <OtherLanguage locale={locale} explanation={page.explanation!} path={page.path} same={page.same} />}
    <ShopGallery sets={Object.fromEntries(editions.map((edition) => [edition.code, galleryShots(edition.shots)]))} first={first.code} labels={galleryLabels(locale)} korean={locale === 'ko'}>
      <div className={g.product}>{first.shots.length > 0 && <Stage />}<div className={g.panel}><h1 lang={page.lang}>{page.name}</h1>{page.own && <Subtitle own={page.own} />}{page.theme && <p className={g.lg}>{text(page.theme)}</p>}{page.lead && <p>{text(page.lead)}</p>}
        {editions.length > 1 && <div className={g.pick}><EditionChoice legend={t.pdfLanguage} names={Object.fromEntries(editions.map((edition) => [edition.code, edition.label]))} note={t.editionsNote} /></div>}
        {editions.map((edition) => { const rows = rowsFor(page, edition.view); return <ForEdition key={edition.code} edition={edition.code}>
          {edition.view.state === 'on_sale' ? <div data-offer-state="on_sale"><BuyOptions rows={rows} legend={t.compareBuy} tab={c.tab} /></div> : <SaleState locale={locale} view={edition.view} unknown={!page.known} />}
          <BuyNote locale={locale} />
          <Facts rows={[!!page.learning && [t.learn, languageName(page.learning, locale)], !!page.explanation && [t.explain, languageName(page.explanation, locale)], [t.pdfInside, edition.inside], [t.file, t.fileText(edition.pages, edition.paper)], !!page.course && [t.course, page.course], !!page.printed && [t.printed, <span key="printed" lang={page.learning === 'ja' ? 'ja' : undefined}>{page.printed}</span>]]} />
        </ForEdition>; })}</div></div>
      {page.day && first.shots.length >= to ? <section aria-labelledby="day" data-day><h2 id="day">{t.dayHead}</h2><p>{text(t.dayText)}</p><Figures from={from} to={to} steps={page.steps} hint={t.swipe} /></section>
        : page.steps.length > 0 && <section aria-labelledby="day"><h2 id="day">{t.method}</h2><dl className={g.terms}>{page.steps.map(([title, body]) => <div key={title}><dt>{title}</dt><dd>{text(body)}</dd></div>)}</dl></section>}
      {(page.learners.length > 0 || page.goals.length > 0) && <section className={g.two}>{([[t.forWho, page.learners], [t.goal, page.goals]] as const).map(([title, lines]) => lines.length > 0 && <div key={title}><h2>{title}</h2>{lines.length === 1 ? <p>{text(lines[0])}</p> : <ul>{lines.map((line) => <li key={line}>{text(line)}</li>)}</ul>}</div>)}</section>}
      {pairs('features', t.features, page.features)}
      {(rest.length > 0 || editions.length > 1) && <section aria-labelledby="inside" data-inside><h2 id="inside">{page.day ? t.insideMore : t.inside}</h2><Figures only={editions.length > 1 ? undefined : rest} from={1} wide hint={t.swipe} /></section>}
    </ShopGallery>
    {pairs('contents', t.contents, page.contents)}
    {page.topics.length > 0 && <section className={g.topics} aria-labelledby="topics"><h2 id="topics">{page.day ? t.topics(page.topics.length) : t.topicsFree}</h2><ol lang={page.topicsLang}>{page.topics.map((topic, index) => <li key={`${index}-${topic}`}>{topic}</li>)}</ol></section>}
    {page.own && <ProductExtras own={page.own} locale={locale} shown={['pages']} name={page.name} cover={galleryShots(first.shots)[0]?.src} />}
    {!away && !page.free && <FreeStrip locale={locale} free={page.starter} />}
    {page.others && page.others.cards.length > 0 && <section aria-labelledby="others"><div className={g.related}><h2 id="others">{page.others.title}</h2><Link href={locale === 'ko' ? page.shelf : `/${locale}${page.shelf}`} prefetch={false}>{t.allVolumes}</Link></div><Covers locale={locale} cards={page.others.cards} six /></section>}
    {page.related.length > 0 && <section aria-labelledby="related"><h2 id="related" className={g.sub}>{t.related}</h2><Covers locale={locale} cards={page.related} six /></section>}
    <Questions locale={locale} items={page.faq} />
    <Notice locale={locale} />
    <ContentMark kinds={['product', 'series', 'category', 'collection', 'item', 'pdf']} offers />
  </ShopPage>;
}
export { otherCards, questionsOf };
