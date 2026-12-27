// The 55 published diaries, for a deployment without a database (local preview, hosting tests, a database outage at build).
// Taken from the public catalogue on 2026-12-27: product address, duration, record period and colour. No price: a price comes
// only from the database or from an outside offer. With a database configured this list is never used.
import type { SaleRow } from './readiness.ts';

type Edition = [first: number, months: number, period: [number, number, number, number] | null];
const colours = ['aqua_2027', 'dusty_blue', 'oatmeal', 'rose_beige', 'sage'] as const;
const editions: readonly Edition[] = [
  [1, 12, [2027, 1, 2027, 12]],
  [6, 12, null],
  [11, 24, [2027, 1, 2028, 12]],
  [16, 24, null],
  [21, 36, [2027, 1, 2029, 12]],
  [26, 36, null],
  [31, 48, [2027, 1, 2030, 12]],
  [36, 48, null],
  [41, 60, [2027, 1, 2031, 12]],
  [46, 60, null],
  [51, 6, null],
];

const words: Record<string, string> = { sage: '세이지', oatmeal: '오트밀', dusty_blue: '더스티 블루', rose_beige: '로즈 베이지', aqua_2027: '아쿠아 2027' };
export const staticCatalogue: readonly SaleRow[] = editions.flatMap(([first, months, period]) => colours.map((colour, index) => {
  const slug = `diary-${String(first + index).padStart(6, '0')}`;
  const length = months >= 12 ? `${months / 12}년` : `${months}개월`, format = period ? `${period[0]}${period[2] === period[0] ? '' : `–${period[2]}`} 날짜형` : '만년형';
  return { slug, title: `하루를 모으는 다이어리 ${length} · ${format} · ${words[colour]}`, description: null, cover_path: `/covers/${slug}.jpg`, sort_order: first + index, price_krw: null, orderable: false, reason: 'no_price',
    category: 'diary', category_name: '다이어리', series: 'coconenne-diary', duration_months: months, dated: period !== null, colour,
    year_from: period?.[0] ?? null, month_from: period?.[1] ?? null, year_to: period?.[2] ?? null, month_to: period?.[3] ?? null };
}));
