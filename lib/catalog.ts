export const books = [
  { slug: 'spring', title: '봄을 쓰는 시간', japanese: '春を書く', season: '봄', color: 'rose', pages: 24, price: 8000, description: '꽃과 바람을 이야기하는 짧은 일본어 문장을 따라 씁니다.' },
  { slug: 'summer', title: '여름을 쓰는 시간', japanese: '夏を書く', season: '여름', color: 'mint', pages: 24, price: 8000, description: '한낮의 빛과 저녁의 공기를 일본어 문장으로 옮겨 씁니다.' },
  { slug: 'autumn', title: '가을을 쓰는 시간', japanese: '秋を書く', season: '가을', color: 'sand', pages: 28, price: 9000, description: '낙엽과 차 한 잔을 떠올리며 글자의 간격과 리듬을 연습합니다.' },
] as const;

export type Book = (typeof books)[number];
export const findBook = (slug: string) => books.find((book) => book.slug === slug);
export const won = (amount: number) => new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW' }).format(amount);
export const seoul = (date: string) => new Intl.DateTimeFormat('ko-KR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul',
}).format(new Date(date));

export const refundCopy = '첫 수신 확인 전에는 취소·환불을 요청할 수 있습니다. 전체 파일 수신 확인 후에는 단순 변심에 따른 환불이 제한됩니다. 안내와 다르거나 정상 제공되지 않은 상품에 대한 구제 요청은 계속 접수합니다.';
