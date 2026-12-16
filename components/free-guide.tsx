import Link from 'next/link';
import { Txt } from '@/components/catalog-bits';
import type { FreeGuide } from '@/lib/i18n/catalog/free-guides';
import { localePath, type Locale } from '@/lib/i18n/config';
import { fill } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/**
 * Guide, questions and related workbooks of a free workbook page (SEO Phase 3, DEC-088). Placed after the preview
 * and usage sections, before the closing download band: the download stays at the top of the page, and nothing new
 * stands between a visitor and the workbook. Questions use native <details> (keyboard and screen-reader operable,
 * readable without JavaScript, and in the server HTML). The FAQ structured data repeats exactly these entries.
 */
export function FreeGuideSections({ locale, guide, pages, size }: { locale: Locale; guide: FreeGuide; pages: number; size: string }) {
  const text = (value: string) => fill(value, { pages, size });
  return <>
    <section className={s.section} aria-labelledby="free-guide" data-free-guide>
      <div className={s.sectionHead}><h2 id="free-guide">{guide.guideTitle}</h2></div>
      <dl className={s.guideList}>{guide.guide.map((entry) => <div key={entry.term}>
        <dt>{entry.term}</dt><dd><Txt locale={locale} text={text(entry.detail)} /></dd></div>)}</dl>
    </section>
    <section className={s.section} aria-labelledby="free-faq" data-free-faq>
      <div className={s.sectionHead}><h2 id="free-faq">{guide.faqTitle}</h2></div>
      <div className={s.faq}>{guide.faq.map((entry) => <details key={entry.q}>
        <summary><span>{entry.q}</span></summary>
        {entry.a.split('\n\n').map((paragraph) => <p key={paragraph}><Txt locale={locale} text={paragraph} /></p>)}</details>)}</div>
    </section>
    <section className={s.section} aria-labelledby="free-related" data-free-related>
      <div className={s.sectionHead}><h2 id="free-related">{guide.relatedTitle}</h2></div>
      <ul className={s.relatedList}>{guide.related.map((item) => <li key={item.href}>
        <Link href={localePath(locale, item.href)} lang={item.lang}>{item.label}</Link><span className={s.meta}>{item.note}</span></li>)}</ul>
    </section>
  </>;
}
