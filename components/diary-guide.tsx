import Link from 'next/link';
import { colourLabel, diaryLineup, diarySwatches, durationLabel } from '@/lib/commerce/diary';
import s from '@/app/site.module.css';

const formatsText = (entry: (typeof diaryLineup)[number]) => (entry.dated && entry.undated ? '날짜형 · 만년형' : entry.dated ? '날짜형' : '만년형');

/**
 * How the diary editions differ (DEC-067): durations (6 months undated only), date formats and the five colours.
 * Describes the verified files; it lists no product, price or availability (those come from the catalog).
 */
export function DiaryGuide({ className, durationHref }: { className?: string; durationHref?: (months: number) => string }) {
  return <div className={`${s.diaryGuide} ${className ?? ''}`}>
    <div>
      <h3 id="diary-durations">기간</h3>
      <ul className={s.durationList} aria-labelledby="diary-durations">{diaryLineup.map((entry) => <li key={entry.months}>
        {durationHref ? <Link href={durationHref(entry.months)}><b>{durationLabel(entry.months)}</b><span>{formatsText(entry)}</span></Link>
          : <span className={s.durationItem}><b>{durationLabel(entry.months)}</b><span>{formatsText(entry)}</span></span>}
      </li>)}</ul>
    </div>
    <div>
      <h3>날짜 형식</h3>
      <dl className={s.formatList}>
        <div><dt>날짜형</dt><dd>날짜가 들어 있는 판으로 2027년에 시작합니다. 1년~5년 판이 있습니다.</dd></div>
        <div><dt>만년형</dt><dd>날짜를 직접 적어 원하는 때에 시작합니다. 6개월~5년 판이 있습니다.</dd></div>
      </dl>
    </div>
    <div>
      <h3 id="diary-colours">색상</h3>
      <ul className={s.swatchList} aria-labelledby="diary-colours">{Object.keys(diarySwatches).map((code) => <li key={code}>
        <span className={s.swatch} style={{ background: diarySwatches[code] }} aria-hidden="true" />{colourLabel(code)}
      </li>)}</ul>
      <p className={s.meta}>기간과 날짜 형식마다 다섯 가지 색상이 있고, 색상은 각 상품 안에서 고릅니다.</p>
    </div>
  </div>;
}
