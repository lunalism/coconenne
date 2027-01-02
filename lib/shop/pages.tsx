import 'server-only';
import { otherCards, questionsOf, type BookPage } from '@/components/shop-book';
import { coversOf } from '@/components/shop-books';
import { findIssue, type Issue } from '@/lib/catalog';
import { isIssueSlug, productPath } from '@/lib/commerce/readiness';
import { saleState } from '@/lib/commerce/sale';
import { offerCopy } from '@/lib/commerce/offers';
import { list, str } from '@/lib/content/content';
import { ownText } from '@/lib/content/server';
import { languageName } from '@/lib/goods/keys';
import { goodsNow, pdfShots, pdfView } from '@/lib/goods/server';
import { standsIn, type GoodsItem } from '@/lib/goods/goods';
import { bimojiCopy } from '@/lib/i18n/catalog/bimoji-copy';
import { koreanEditions, koreanIssueSlug, type KoreanSeriesEntry } from '@/lib/i18n/catalog/korean-series';
import { localePath, type Locale } from '@/lib/i18n/config';
import { freeCard, goodsCard, goodsLine, issueFacts, koreanFacts, monthlyLine, setRow, type Card } from './books';
import { setOffers } from '@/lib/commerce/listings';
import { shopCopy } from './copy';
import { issueShots, koreanShots } from './shots';

const joined = (locale: Locale, codes: readonly string[]) => [...new Set(codes)].map((code) => languageName(code, locale)).join(locale === 'ja' ? '、' : ', ');

/** A built-in monthly workbook, in any page language. */
export async function workbookPage(locale: Locale, book: Issue | KoreanSeriesEntry, data: (name: string, description: string) => React.ReactNode): Promise<BookPage> {
  const issue = 'shortTitle' in book ? book : null, entry = issue ? null : book as KoreanSeriesEntry, facts = issue ? issueFacts(locale, issue) : koreanFacts(locale, entry!), t = shopCopy[locale], c = offerCopy(locale);
  const [sale, own, line, starter] = await Promise.all([saleState(), ownText('product', facts.slug, locale), monthlyLine(locale), freeCard(locale)]);
  const view = sale.outside.get(facts.slug)?.view ?? { state: 'preparing' as const }, here = line?.cards.some((card) => card.key === facts.slug) ?? false, shots = issue ? issueShots(locale, issue) : koreanShots(locale, entry!);
  // The volumes of its own series, for what a set saves; only their numbers and prices are read.
  const slugOf = (month: number) => (issue ? `bimoji-monthly-${String(month).padStart(2, '0')}` : koreanIssueSlug(month, entry!.edition)), family: Card[] = Array.from({ length: 12 }, (_, at) => ({ key: slugOf(at + 1), href: '', cover: null, name: '', theme: '', pages: 0, volume: at + 1, free: false, view: sale.outside.get(slugOf(at + 1))?.view ?? { state: 'preparing' } }));
  const name = str(own.title) || facts.name, lead = str(own.summary) || t.seriesGoal, pages = typeof own.pages === 'number' ? own.pages : facts.pages;
  // The same month for this page's own readers, only where it teaches the same language: never another subject.
  const same = entry && locale !== 'ko' ? localePath(locale, `/books/${koreanIssueSlug(facts.month, `korean-handwriting-${locale}`)}`) : null;
  return { locale, key: facts.slug, path: `/books/${facts.slug}`, name, theme: facts.theme, lead, shelf: '/books', free: false, learning: facts.learning, explanation: facts.explanation, printed: facts.printed,
    editions: [{ code: 'one', label: '', shots, view, pages, paper: 'A4', inside: joined(locale, [facts.learning, facts.explanation]) }], one: t.one, sets: setOffers(sale.listings, facts.slug).map(({ key, offer }) => setRow(locale, key, c[key], { count: key === 'half' ? 6 : 12, from: 1, offer }, family)),
    course: issue ? [t.days(facts.days), ...(locale === 'ko' ? [`단어 ${issue.words}개 · 일상 표현 ${issue.expressions}개 · 응용 문장 ${issue.sentences}개`] : bimojiCopy[locale].facts(issue).slice(2, 3))].join(' · ') : t.days(facts.days),
    day: shots.length >= 5 ? [2, 5] : null, steps: t.steps as [string, string][], learners: list(own.audience).length ? list(own.audience) : [`${t.seriesFor} ${t.seriesPick}`], goals: [t.goalText],
    features: list(own.features).length ? [] : t.monthlyFeatures[facts.learning].map(([title, text]) => ({ title, text })), contents: [], topics: facts.topics, topicsLang: facts.explanation, faq: here ? questionsOf(locale, 'workbooks') : [],
    others: here && line ? { title: t.others, cards: otherCards(line, facts.slug) } : null, related: [], starter, same, own: { ...own, audience: [] }, known: sale.known, data: data(name, lead) };
}

/** A product registered in Studio alone. */
export async function goodsPage(locale: Locale, item: GoodsItem, data: (name: string, description: string) => React.ReactNode): Promise<BookPage> {
  const t = shopCopy[locale], goods = await goodsNow(locale), covers = await coversOf([item.cover, ...goods.items.map((entry) => entry.cover)]), starter = await freeCard(locale);
  const mates = item.series ? goods.items.filter((entry) => entry.series?.key === item.series!.key) : [], line = item.series ? await goodsLine(locale, item.series, mates, covers) : null;
  const editions = await Promise.all(item.pdfs.map(async (pdf) => ({ code: pdf.language, label: t.edition(languageName(pdf.language, locale)), shots: await pdfShots(locale, item.title, item.cover, pdf), view: await pdfView(pdf, locale), pages: pdf.pages, paper: pdf.paper,
    inside: joined(locale, [item.learning, item.explanation, pdf.language].filter((code): code is string => !!code)) })));
  const lead = item.summary || item.goals[0] || item.subtitle, away = !standsIn(item, locale);
  return { locale, key: item.key, path: `/products/${item.key}`, name: item.title, lang: item.textLocale === locale ? undefined : item.textLocale, theme: item.subtitle, lead: item.summary, shelf: item.shelf === 'diaries' ? '/diaries' : '/books', free: item.free, learning: item.learning, explanation: item.explanation, printed: item.coverTitle,
    // Not ready yet: only the operator's preview comes here without an edition.
    editions: editions.length ? editions : [{ code: 'none', label: '', shots: [], view: { state: 'preparing' }, pages: 0, paper: '', inside: '' }], one: item.series && item.volume ? `${t.volume(item.volume)} · ${t.one}` : item.title, sets: away ? [] : line?.sets ?? [], course: '', day: null,
    steps: item.steps.map(({ title, text }) => [title, text] as const), learners: item.learners.length ? item.learners : item.series?.learners ? [item.series.learners] : [], goals: item.goals.length ? item.goals : item.series?.goal ? [item.series.goal] : [], features: item.features, contents: item.contents, topics: [],
    faq: item.faq.map(({ title, text }) => ({ q: title, a: text })), others: line && !away ? { title: t.others, cards: otherCards(line, item.key) } : null, related: away ? [] : await relatedCards(locale, item, covers), starter: item.learning && starter && teaches(locale) === item.learning ? starter : null, same: null, own: item.video, known: true, data: data(item.title, lead) };
}
/** What the free workbook of a language teaches: it is named as a start only beside books for the same learners. */
const teaches = (locale: Locale) => (locale === 'ko' ? 'ja' : 'ko');
/** Products named in Studio, those on this language's shelf only. */
async function relatedCards(locale: Locale, item: GoodsItem, covers: Awaited<ReturnType<typeof coversOf>>): Promise<Card[]> {
  const goods = await goodsNow(locale), monthly = await monthlyLine(locale), out: Card[] = [];
  for (const key of item.related) {
    const found = goods.items.find((entry) => entry.key === key && entry.key !== item.key && standsIn(entry, locale)), built = monthly?.cards.find((card) => card.key === key);
    if (found) out.push(await goodsCard(locale, found, covers)); else if (built) out.push(built);
  }
  return out;
}
export { findIssue, isIssueSlug, productPath, koreanEditions };
