import Link from 'next/link';
import { colourLabel, diaryLineup, diarySwatches, durationLabel } from '@/lib/commerce/diary';
import { defaultLocale, type Locale } from '@/lib/i18n/config';
import { diaryWords } from '@/lib/i18n/home';
import { messages } from '@/lib/i18n/messages';
import s from '@/app/site.module.css';

/**
 * How the diary editions differ (DEC-067): durations (6 months undated only), date formats and the five colours.
 * Describes the verified files; it lists no product, price or availability (those come from the catalog).
 * Korean wording comes from lib/commerce/diary.ts; English and Japanese from lib/i18n (i18n Phase 1).
 */
export function DiaryGuide({ className, durationHref, locale = defaultLocale }: { className?: string; durationHref?: (months: number) => string; locale?: Locale }) {
  const t = messages[locale].home.diaryGuide;
  const words = locale === 'en' || locale === 'ja' ? diaryWords[locale] : null;
  const duration = (months: number) => (words ? words.duration(months) : durationLabel(months));
  const colour = (code: string) => (words ? words.colours[code] ?? code : colourLabel(code));
  const formatsText = (entry: (typeof diaryLineup)[number]) => (entry.dated && entry.undated ? `${t.dated}${t.separator}${t.undated}` : entry.dated ? t.dated : t.undated);
  return <div className={`${s.diaryGuide} ${className ?? ''}`}>
    <div>
      <h3 id="diary-durations">{t.durations}</h3>
      <ul className={s.durationList} aria-labelledby="diary-durations">{diaryLineup.map((entry) => <li key={entry.months}>
        {durationHref ? <Link href={durationHref(entry.months)}><b>{duration(entry.months)}</b><span>{formatsText(entry)}</span></Link>
          : <span className={s.durationItem}><b>{duration(entry.months)}</b><span>{formatsText(entry)}</span></span>}
      </li>)}</ul>
    </div>
    <div>
      <h3>{t.formats}</h3>
      <dl className={s.formatList}>
        <div><dt>{t.dated}</dt><dd>{t.datedText}</dd></div>
        <div><dt>{t.undated}</dt><dd>{t.undatedText}</dd></div>
      </dl>
    </div>
    <div>
      <h3 id="diary-colours">{t.colours}</h3>
      <ul className={s.swatchList} aria-labelledby="diary-colours">{Object.keys(diarySwatches).map((code) => <li key={code}>
        <span className={s.swatch} style={{ background: diarySwatches[code] }} aria-hidden="true" />{colour(code)}
      </li>)}</ul>
      <p className={s.meta}>{t.coloursNote}</p>
    </div>
  </div>;
}
