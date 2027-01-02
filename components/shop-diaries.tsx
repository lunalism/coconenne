import { galleryShots } from '@/lib/shop/pictures';
import Link from 'next/link';
import { ContentMark } from '@/components/content-mark';
import { DiaryChoice } from '@/components/diary-options';
import { StoreTabs } from '@/components/store-tabs';
import { NavSection } from '@/components/nav-section';
import { OfferButton } from '@/components/offer-button';
import { ProductExtras, Subtitle } from '@/components/product-extras';
import { ColourPreview, OptionLink } from '@/components/shop-choice';
import { EditionChoice, Figures, ForEdition, ShopGallery, Stage } from '@/components/shop-gallery';
import { BuyNote, Covers, Facts, galleryLabels, Head, Notice, Pic, Questions, questionsOf, SaleState, Sample, ShopPage, T } from '@/components/shop-bits';
import { coversOf } from '@/components/shop-books';
import { diaryColours } from '@/lib/commerce/diary';
import { choiceOf, DIARY_SERIES, knownSeries } from '@/lib/commerce/diary-series';
import { buttonLabel, offerCopy, offerPrice, type OfferView } from '@/lib/commerce/offers';
import { extraProducts, type SaleItem } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { str } from '@/lib/content/content';
import { contentsNow, diaryWordsNow, introNow, ownText, seriesText } from '@/lib/content/server';
import { diaryIntro } from '@/lib/diary-intros';
import { diaryPreviewGroup, type DiaryPreviewColour, type DiaryPreviewGroup } from '@/lib/diary-previews';
import { forEnglishEdition } from '@/lib/diary-previews-en';
import { goodsNow, japaneseDiary, pdfShots } from '@/lib/goods/server';
import { languageName } from '@/lib/goods/keys';
import { shelfSections } from '@/lib/goods/goods';
import { diaryCopy } from '@/lib/i18n/catalog/diary-copy';
import type { Locale } from '@/lib/i18n/config';
import { itemList, webPage } from '@/lib/seo/jsonld';
import { absoluteUrl } from '@/lib/seo/policy';
import { StructuredData } from '@/lib/seo/structured-data';
import { goodsCard } from '@/lib/shop/books';
import { shopCopy } from '@/lib/shop/copy';
import { coverPicture, dayPicture, diariesOf, diaryHref, diaryShots, inColour, periodOf, shownEdition, yearsOf, type Diary } from '@/lib/shop/diaries';
import type { Shot } from '@/lib/shop/shots';
import { catalogMessages } from '@/lib/i18n/messages/catalog';
import g from '@/app/shop.module.css';

const priceOf = (view: OfferView, locale: Locale) => { const c = offerCopy(locale); return view.state === 'on_sale' ? offerPrice(view.offers[0], locale) ?? '' : view.state === 'preparing' ? c.soon : c[view.state]; };
/** Said on a page whose language has no edition of the file: only while that is so. */
const only = (locale: Locale, editions: Iterable<string>) => (![...editions].includes(locale) ? shopCopy[locale].onlyEditions : '');

/** One day in each length, side by side: how much of the page a year gets. */
async function SameDay({ locale, diaries, colour, current }: { locale: Locale; diaries: readonly Diary[]; colour?: string; current?: string }) {
  const t = shopCopy[locale], words = await diaryWordsNow(locale), dated = diaries.filter((diary) => diary.group.dated);
  if (dated.length < 2) return null;
  return <section className={g.same} aria-labelledby="same-day" data-same-day><h2 id="same-day">{t.sameHead}</h2><p><T locale={locale} text={t.sameText} /></p><p className={g.hint} aria-hidden="true">{t.swipe} <span>→</span></p>
    <ol>{dated.map((diary) => { const { group } = diary, name = `${words.duration(group.months)} ${t.dated}`; return <li key={group.key}><Link href={diaryHref(locale, colour ? inColour(diary, colour) : diary.shown)} prefetch={false} aria-current={group.key === current ? 'true' : undefined}>
      <Pic picture={dayPicture(group, 'oatmeal', shownEdition(locale))} alt={name} sizes="(max-width: 900px) 58vw, 210px" /><h3>{words.duration(group.months)}</h3><p><T locale={locale} text={t.slots(yearsOf(group))} /></p></Link></li>; })}</ol></section>;
}

export async function ShopDiaries({ locale, title, description, duration }: { locale: Locale; title: string; description: string; /** From an older link: this length first. */ duration: number | null }) {
  const t = shopCopy[locale], c = catalogMessages[locale].diaries, [sale, words, own, goods] = await Promise.all([saleState(), diaryWordsNow(locale), seriesText('coconenne-diary', locale), goodsNow(locale)]);
  const diaries = diariesOf(sale.items.values()), grouped = new Set(diaries.flatMap((diary) => diary.members.map((item) => item.slug))), loose = extraProducts(sale.items, 'diary').filter((item) => !grouped.has(item.slug));
  const shelf = shelfSections(goods, locale, 'diaries'), more = shelf.flatMap((section) => [...section.series.flatMap((entry) => entry.items), ...section.singles]), covers = await coversOf(more.map((item) => item.cover)), cards = await Promise.all(more.map((item) => goodsCard(locale, item, covers)));
  const lengths = [...new Set(diaries.map((diary) => diary.group.months))].sort((a, b) => Number(b === duration) - Number(a === duration) || a - b), edition = shownEdition(locale), languages = editionCodes(goods.diaries.values(), locale);
  const entries = [...diaries.map((diary) => ({ url: absoluteUrl(diaryHref(locale, diary.shown)), name: nameOf(locale, diary.group, words) })), ...cards.map((card) => ({ url: absoluteUrl(card.href), name: card.name }))];
  return <ShopPage locale={locale} data-shop="diaries">
    <StructuredData page={{ kind: 'diaries' }} nodes={({ canonical, language }) => [webPage({ type: 'CollectionPage', canonical, name: title, description, language, ...(entries.length ? { mainEntity: `${canonical}#items` } : {}) }), ...(entries.length ? [itemList(canonical, entries)] : [])]} />
    <StoreTabs locale={locale} now="diaries" />
    <Head locale={locale} title={t.diariesTitle} lead={str(own.lede) || t.diariesLead}><p className={g.strong}><T locale={locale} text={t.colours5} /></p>{only(locale, languages) && <p className={g.strong} data-file-language={languages.join(',')}>{only(locale, languages)}</p>}</Head>
    <Sample locale={locale} />
    {!sale.known ? <p role="status">{c.unknown}</p> : !diaries.length && !cards.length && !loose.length ? <section><h2>{c.preparingTitle}</h2><p>{c.preparingText}</p></section> : null}
    <SameDay locale={locale} diaries={diaries} />
    {diaries.length > 0 && <section aria-labelledby="choose-length" data-diary-lengths><h2 id="choose-length">{t.chooseLength}</h2><p><b>{t.dated}</b> <T locale={locale} text={t.datedText} /> <b>{t.undated}</b> <T locale={locale} text={t.undatedText} /></p>
      <ul className={g.lengths}>{lengths.map((months) => { const both = diaries.filter((diary) => diary.group.months === months), first = both[0], cover = coverPicture(first.group, first.shown, edition), prices = [...new Set(both.map((diary) => priceOf(diary.view, locale)))];
        return <li key={months} data-length={months} data-chosen={months === duration || undefined}><Link className={g.pair} href={diaryHref(locale, first.shown)} prefetch={false} tabIndex={-1} aria-hidden="true">{cover && <Pic picture={cover} alt="" sizes="(max-width: 560px) 160px, (max-width: 900px) 22vw, 180px" />}<Pic picture={dayPicture(first.group, choiceOf(first.shown)!.colour as DiaryPreviewColour, edition)} alt="" sizes="(max-width: 560px) 160px, (max-width: 900px) 22vw, 180px" /></Link>
          <h3>{words.duration(months)}</h3><p>{prices.join(' / ')} · <T locale={locale} text={t.slots(yearsOf(first.group))} /></p>
          <div className={g.segments}>{both.map((diary) => <Link key={diary.group.key} href={diaryHref(locale, diary.shown)} prefetch={false} data-product={diary.shown.slug} aria-label={nameOf(locale, diary.group, words)}>{diary.group.dated ? t.dated : t.undated}</Link>)}</div></li>; })}</ul></section>}
    {diaries.length > 0 && <Compare locale={locale} diaries={diaries} words={words} />}
    {(cards.length > 0 || loose.length > 0) && <section aria-labelledby="more-diaries"><h2 id="more-diaries" className={g.sub}>{t.moreDiaries}</h2>{cards.length > 0 && <Covers locale={locale} cards={cards} />}{loose.length > 0 && <ul className={g.mini}>{loose.map((item) => <li key={item.slug}><Link href={diaryHref(locale, item)}>{item.title}</Link></li>)}</ul>}</section>}
    <ContentMark kinds={['product', 'series', 'colour', 'item', 'pdf']} offers />
  </ShopPage>;
}
type Words = Awaited<ReturnType<typeof diaryWordsNow>>;
const nameOf = (locale: Locale, group: DiaryPreviewGroup, words: Words) => `${words.duration(group.months)} ${group.dated ? shopCopy[locale].dated : shopCopy[locale].undated}`;
function editionCodes(added: Iterable<readonly { language: string }[]>, locale: Locale): string[] {
  const codes = [...new Set(['ko', 'en', ...[...added].flatMap((list) => list.map((pdf) => pdf.language))])], first = codes.includes(locale) ? locale : 'ko';
  return codes.sort((a, b) => Number(b === first) - Number(a === first));
}

function Compare({ locale, diaries, words }: { locale: Locale; diaries: readonly Diary[]; words: Words }) {
  const t = shopCopy[locale], months = [...new Set(diaries.map((diary) => diary.group.months))].sort((a, b) => a - b);
  return <section aria-labelledby="compare-lengths" data-diary-compare><h2 id="compare-lengths">{t.compareHead}</h2><div className={g.table}><table><thead><tr>{t.columns.map((name) => <th key={name} scope="col">{name}</th>)}</tr></thead>
    <tbody>{months.map((length) => { const at = (dated: boolean) => diaries.find((diary) => diary.group.months === length && diary.group.dated === dated), total = [...new Set([at(true), at(false)].flatMap((diary) => (diary ? [t.pages(diary.group.total)] : [])))];
      return <tr key={length}><th scope="row">{words.duration(length)}</th>{[true, false].map((dated) => { const diary = at(dated); return <td key={String(dated)} data-label={dated ? t.dated : t.undated}>{diary ? <><Link href={diaryHref(locale, diary.shown)} prefetch={false} aria-label={`${nameOf(locale, diary.group, words)} ${priceOf(diary.view, locale)}`}>{priceOf(diary.view, locale)}</Link><small>{periodOf(locale, diary.group)}</small></> : <span>{t.noFormat}</span>}</td>; })}
        <td data-wide>{t.slots(length / 12)}</td><td data-wide>{total.join(' / ')}</td></tr>; })}</tbody></table></div></section>;
}

/** Whether a product is one of the diaries whose files are known page by page: only those have this page. */
export const shopDiary = (item: SaleItem): DiaryPreviewGroup | null => (item.category === 'diary' && item.series === DIARY_SERIES && choiceOf(item) ? diaryPreviewGroup(item.diary) : null);

export async function ShopDiary({ locale, product, group, data }: { locale: Locale; product: SaleItem; group: DiaryPreviewGroup; data: (name: string, description: string) => React.ReactNode }) {
  const t = shopCopy[locale], c = offerCopy(locale), [sale, words, own, goods] = await Promise.all([saleState(), diaryWordsNow(locale), ownText('product', product.slug, locale), goodsNow(locale)]);
  const colour = choiceOf(product)!.colour, colourText = str((await ownText('colour', colour, locale)).text), diaries = diariesOf(sale.items.values()), here = diaries.find((diary) => diary.group.key === group.key)!;
  const name = str(own.title) || `${words.series[DIARY_SERIES]} ${nameOf(locale, group, words)}`, view: OfferView = product.outside?.view ?? { state: 'preparing' }, added = goods.diaries.get(group.key) ?? [];
  const codes = editionCodes([added], locale), sets: Record<string, Shot[]> = {};
  for (const code of codes) { const pdf = added.find((entry) => entry.language === code), note = pdf?.colour && pdf.colour !== colour ? t.shownIn(words.colour(pdf.colour)) : undefined, shots = pdf ? (await pdfShots(locale, name, null, pdf)).map((shot) => ({ ...shot, note })) : []; sets[code] = shots.length || (code !== 'ko' && code !== 'en') ? shots : diaryShots(locale, group, product, code, words, name); }
  const shown = codes.filter((code) => sets[code].length), names = Object.fromEntries(shown.map((code) => [code, t.edition(languageName(code, locale))])), pagesOf = (code: string) => added.find((pdf) => pdf.language === code)?.pages || group.total;
  const offers = view.state === 'on_sale' ? view.offers : [], intro = await introNow(group.key, locale, locale === 'ko' ? diaryIntro(group) : diaryCopy[locale].intro(group)), contents = await contentsNow(group.key, locale, locale === 'ko' ? group.contents : diaryCopy[locale].contents(group));
  const lengths = [...new Set(diaries.map((diary) => diary.group.months))].sort((a, b) => a - b), pick = (months: number, dated: boolean) => diaries.find((diary) => diary.group.months === months && diary.group.dated === dated);
  const option = (diary: Diary, label: string, mark: string) => { const target = inColour(diary, colour); return <OptionLink key={mark} href={diaryHref(locale, target)} slug={target.slug} current={diary.group.key === group.key} data-option={mark}>{label}</OptionLink>; };
  const description = str(own.summary) || intro?.body.join(' ') || t.diaryOne;
  return <DiaryChoice selected={product.slug} locale={locale}><ShopPage locale={locale} data-shop="diary" data-product-page={product.slug} data-sku={product.slug} data-diary-edition={group.key}>
    {data(name, description)}<NavSection href="/diaries" />
    <ShopGallery sets={Object.fromEntries(shown.map((code) => [code, galleryShots(sets[code])]))} first={shown[0]} labels={galleryLabels(locale)} korean={locale === 'ko'}>
      <div className={g.product}><Stage /><div className={g.panel}><h1>{name}</h1><Subtitle own={own} /><p className={g.lg}><T locale={locale} text={t.diaryOne} /></p>
        <div className={g.pick} aria-label={t.pick} role="group">
          <fieldset data-diary-length><legend>{t.length}</legend><div className={g.segments}>{lengths.map((months) => { const diary = pick(months, group.dated) ?? pick(months, !group.dated)!; return option(diary, words.duration(months), `length-${months}`); })}</div></fieldset>
          <fieldset data-diary-format><legend>{t.format}</legend><div className={g.segments}>{[true, false].map((dated) => { const diary = pick(group.months, dated), label = dated ? t.dated : t.undated; return diary ? option(diary, label, dated ? 'dated' : 'undated') : <span key={label} data-none>{label}: {t.noFormat}</span>; })}</div><small><T locale={locale} text={group.dated ? t.datedText : t.undatedText} /></small></fieldset>
          <EditionChoice legend={t.pdfLanguage} names={names} note={`${only(locale, shown)} ${t.editionsNote}`.trim()} />
          <ColourPreview legend={t.colour} note={t.colourNote} loading={t.colourLoading} colours={[...new Set([...knownSeries[DIARY_SERIES].colours, ...Object.keys(diaryColours)])].map((key) => { const item = here.members.find((entry) => choiceOf(entry)?.colour === key); return { key, label: words.colour(key), slug: item?.slug ?? null, href: item ? diaryHref(locale, item) : '', current: key === colour }; })} />
          {colourText && <p className={g.small} data-colour-text><T locale={locale} text={colourText} /></p>}
        </div>
        {shown.map((code) => { const offer = offers.find((entry) => entry.language === code) ?? (offers.some((entry) => entry.language) ? null : offers[0]), language = languageName(code, locale), price = offer && offerPrice(offer, locale);
          return <ForEdition key={code} edition={code}>{offer ? <div data-offer-state="on_sale"><p className={g.price}><strong data-offer-price={offer.priceMode}>{price}</strong><span data-offer-colours>{offer.allColours !== false && t.colours5}</span></p>
              <div className={g.buy}><OfferButton href={offer.url!} label={offer.buttonLabel ?? (offer.language ? t.buyEdition(language) : t.buy)} tab={c.tab} /></div>{offer.option && !offer.direct && <p className={g.small} data-offer-choose>{c.choose(offer.option)}</p>}</div>
            : <SaleState locale={locale} unknown={!sale.known} view={view.state === 'on_sale' ? { state: 'preparing' } : view} />}
            <Facts rows={[[t.period, periodOf(locale, group)], [t.file, t.fileText(pagesOf(code), '')], [t.pdfInside, language]]} /></ForEdition>; })}
        <BuyNote locale={locale} /></div></div>
      <section aria-labelledby="inside" data-diary-inside><h2 id="inside">{t.inside}</h2><Figures from={1} wide hint={t.swipe} /></section>
    <section className={g.structure} aria-labelledby="structure"><h2 id="structure">{t.structure}</h2>{intro && <div className={g.lead} data-diary-intro={intro.key}><p className={g.strong}><T locale={locale} text={intro.headline.join(' ')} /></p><p><T locale={locale} text={intro.body.join(' ')} /></p></div>}
      {/* Labels are quoted as the chosen edition prints them. */}
      {shown.map((code) => <ForEdition key={code} edition={code}><dl className={g.terms} data-diary-contents={group.key}>{contents.map((item) => { const say = (text: string) => (code === 'en' ? forEnglishEdition(text, locale) : text); return <div key={item.id} data-content={item.id}><dt>{say(item.label)}</dt><dd><T locale={locale} text={say(item.text)} /></dd></div>; })}</dl></ForEdition>)}</section>
    </ShopGallery>
    <SameDay locale={locale} diaries={diaries} colour={colour} current={group.key} />
    <Sample locale={locale} />
    <ProductExtras own={own} locale={locale} name={name} cover={galleryShots(sets[shown[0]] ?? [])[0]?.src} />
    <Questions locale={locale} items={questionsOf(locale, 'diaries', japaneseDiary(goods))} />
    <Notice locale={locale} />
    <ContentMark kinds={['product', 'series', 'edition', 'colour', 'pdf']} offers />
  </ShopPage></DiaryChoice>;
}
