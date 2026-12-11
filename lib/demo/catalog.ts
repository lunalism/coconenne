/**
 * SYNTHETIC catalog for the local /demo only (COCONENNE_DEMO=1, loopback).
 * Titles, page counts and prices are invented fixtures and never appear on
 * the public storefront, which uses the real catalog in lib/catalog.ts.
 */
export const demoBooks = [
  { slug: 'spring', title: '봄을 쓰는 시간', japanese: '春を書く', season: '봄', color: 'rose', pages: 24, price: 8000, description: '꽃과 바람을 이야기하는 짧은 일본어 문장을 따라 씁니다.' },
  { slug: 'summer', title: '여름을 쓰는 시간', japanese: '夏を書く', season: '여름', color: 'mint', pages: 24, price: 8000, description: '한낮의 빛과 저녁의 공기를 일본어 문장으로 옮겨 씁니다.' },
  { slug: 'autumn', title: '가을을 쓰는 시간', japanese: '秋を書く', season: '가을', color: 'sand', pages: 28, price: 9000, description: '낙엽과 차 한 잔을 떠올리며 글자의 간격과 리듬을 연습합니다.' },
] as const;

export type DemoBook = (typeof demoBooks)[number];
export const findDemoBook = (slug: string) => demoBooks.find((book) => book.slug === slug);
