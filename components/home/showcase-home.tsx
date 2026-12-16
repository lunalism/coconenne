import Image from 'next/image';
import Link from 'next/link';
import { koreanFreePath, koreanIssueSlug } from '@/lib/i18n/catalog/korean-series';
import { DiaryGuide } from '@/components/diary-guide';
import { CoverImage } from '@/components/storefront';
import { CoverButton } from '@/components/home/cover-button';
import { HomeDual, HomeFlow, HomeFontStrip, HomeFrame, HomeHero, HomeJournal, HomeLibraryCall, HomePanel, LabelledCover, SectionHead } from '@/components/home/sections';
import { diaryCovers } from '@/lib/commerce/diary';
import { localePath } from '@/lib/i18n/config';
import { koreanIssuesFromThisMonth } from '@/lib/i18n/editions';
import { diaryWords, stories } from '@/lib/i18n/home';
import { messages } from '@/lib/i18n/messages';
import { showcase, showcaseCovers, type ShowcaseLocale } from '@/lib/i18n/products';
import f from '@/app/concept-f.module.css';

/**
 * English and Japanese storefront homepage (i18n Phase 1 preview): the same concept F blocks as the Korean page,
 * with its own headline, featured line and order. It features the Korean Handwriting series explained in the
 * visitor's language (lib/i18n/editions.ts). Those editions are not on sale: no product link, price, download or
 * checkout appears; covers open in a dialog only, and the Japanese page labels every cover as a sample of the
 * English edition. The diaries are shared products whose pages and checkout stay Korean, said so plainly.
 */
/** freeAvailable: the English free workbook can be downloaded here (decided on the server, local review only). */
export function ShowcaseHome({ locale, freeAvailable = false }: { locale: ShowcaseLocale; freeAvailable?: boolean }) {
  const t = messages[locale].home;
  const copy = showcase[locale];
  const covers = showcaseCovers(locale);
  const label = covers?.label ?? null;
  const issues = koreanIssuesFromThisMonth();
  const featured = issues[0];
  const caption = (alt: string) => (label ? `${alt} · ${label}` : alt);
  const freeAlt = copy.coverAlt(null);
  const featuredAlt = copy.coverAlt(featured);
  const cover = (src: string, alt: string, className: string, priority = false) => covers
    ? <LabelledCover label={label}><CoverImage className={className} src={src} alt={alt} sizes="200px" priority={priority} /></LabelledCover>
    : null;

  return <HomeFrame korean={false}>
    <HomeHero title={t.heroTitle} lead={t.heroLead} />
    <HomeDual>
      {/* English: the panel opens this storefront's own free workbook page. Japanese: the planned edition has no page. */}
      <HomePanel tone="sample" eyebrow={copy.panelFree.eyebrow} title={copy.panelFree.title}
        text={freeAvailable && copy.panelFree.availableText ? copy.panelFree.availableText : copy.panelFree.text} textId="home-free-status"
        art={cover(covers?.freeCover ?? '', freeAlt, f.panelCover, true)}
        action={covers?.own && copy.panelFree.open
          ? <Link className={f.button} href={localePath(locale, koreanFreePath)} data-free-workbook-link>{copy.panelFree.open}</Link>
          : covers && <CoverButton src={covers.freeCover} alt={freeAlt} caption={caption(freeAlt)} label={t.viewCover} closeLabel={t.closeCover} describedBy="home-free-status" />} />
      <HomePanel tone="workbook" eyebrow={copy.panelIssue.eyebrow(featured.month)} title={copy.panelIssue.title(featured)} text={copy.panelIssue.text(featured)} textId="home-issue-status"
        art={cover(featured.cover, featuredAlt, f.panelCover, true)}
        action={covers && <CoverButton src={featured.cover} alt={featuredAlt} caption={caption(featuredAlt)} label={t.viewCover} closeLabel={t.closeCover} light describedBy="home-issue-status" />} />
    </HomeDual>
    <HomeFlow items={t.flow} />
    <section className={f.wrap} id="books" data-cta-clear>
      <SectionHead eyebrow={copy.books.eyebrow} title={copy.books.title}
        aside={<span className={f.small}>{copy.status} · <Link className={f.textLink} href={localePath(locale, '/books')}>{t.booksLink}</Link></span>} />
      <p className={f.sectionNote}>{copy.books.note}</p>
      <div className={f.products}>{issues.map((issue) => {
        const alt = copy.coverAlt(issue);
        const metaId = `home-issue-${issue.month}`;
        return <article className={f.product} key={issue.month}>
          <div className={f.productArt}>{cover(issue.cover, '', f.productCover)}</div>
          {/* English: this edition's own preview page. Japanese: the planned edition has no page, so no link (never the
              English edition's page in its place). */}
          <h3>{covers?.own ? <Link href={localePath(locale, `/books/${koreanIssueSlug(issue.month)}`)}>{copy.monthName(issue.month)}</Link> : copy.monthName(issue.month)}</h3>
          <p>{copy.topics[issue.month - 1]}</p>
          <div className={f.buyRow}>
            <span className={f.small} id={metaId}>{copy.cardMeta(issue)}</span>
            {covers && <CoverButton src={issue.cover} alt={alt} caption={caption(alt)} label={t.viewCover} closeLabel={t.closeCover} describedBy={metaId} />}
          </div>
        </article>;
      })}</div>
    </section>
    <section className={`${f.wrap} ${f.diarySection}`} id="diaries" aria-labelledby="home-diaries" data-cta-clear>
      <SectionHead eyebrow={t.diaries.eyebrow} title={t.diaries.title} titleId="home-diaries"
        aside={<Link className={f.textLink} href={localePath(locale, '/diaries')}>{t.diaries.link}</Link>} />
      <div className={f.diaryIntro}>
        <div className={f.diaryCovers} role="group" aria-label={t.diaries.coversLabel}>{diaryCovers.map((item, index) =>
          <Image key={item.src} className={f.diaryCover} src={item.src} alt={diaryWords[locale].coverAlts[index]} width={900} height={1200} sizes="(max-width: 650px) 30vw, 160px" />)}</div>
        <div>
          <p className={f.diaryLead}>{t.diaries.lead}</p>
          <DiaryGuide className={f.diaryGuide} locale={locale} />
        </div>
      </div>
      <p className={f.preparing} data-file-language="ko">{t.diaries.koreanOnlyBefore}<Link href={localePath(locale, '/diaries')}>{t.diaries.koreanOnlyLink}</Link>{t.diaries.koreanOnlyAfter}</p>
    </section>
    <HomeLibraryCall title={t.library.title} text={t.library.text}
      action={<Link className={`${f.button} ${f.light}`} href={localePath(locale, '/library')}>{t.library.button}</Link>} />
    <HomeJournal title={t.journal.title} note={t.journal.note} stories={stories[locale]} />
    <HomeFontStrip eyebrow={t.font.eyebrow} text={t.font.text}
      action={<Link className={`${f.button} ${f.light}`} href={localePath(locale, '/fonts/fumiune')} data-cta-clear-bottom>{t.font.button}</Link>}
      specimen={<><span lang="ko">글자에 머무는 시간.</span><br /><span lang="ja">言葉に、余韻を。</span><br />
        <small>{t.font.specimenNote}</small></>} />
  </HomeFrame>;
}
