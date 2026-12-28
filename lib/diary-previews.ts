// Diary interior previews (DEC-075). Pure data + functions; relative imports so node --test and the render script can
// load it. Every image is one whole page of the owner's diary PDF named in `sources` (SHA-256 recorded here and in the
// owner's 상품표지/manifest.csv), rendered by scripts/diary-previews.mjs with Apple PDFKit. The script refuses to
// render when a source hash, a page count or a page's expected text differs from this file. PDFs never enter Git or
// public assets; only the selected pages do (owner authorization, session 51).
//
// Inspection (session 51, docs/VALIDATION.md “Diary interior previews”): the 11 editions have different page
// headers (e.g. “SIX MONTHS / UNDATED”, “2027-2029 / THREE YEARS”), so no page is shared between editions. Inside an
// edition the five colours have identical text on every page after the cover (text hash per file), and differ in the
// page tint and accent colour only. So each edition shows its pages from one sample colour, labelled as such, plus
// the first daily page in every colour, so the selected colour is always shown on at least one real page.
import type { Preview } from './previews.ts';
import { colourLabel } from './commerce/diary.ts';

export const diaryPreviewSize = { width: 1200, height: 1600 } as const; // 600×800 pt pages at 2×, whole page
export const diaryPreviewColours = ['sage', 'oatmeal', 'dusty_blue', 'rose_beige', 'aqua_2027'] as const;
export type DiaryPreviewColour = (typeof diaryPreviewColours)[number];

/** Source PDF SHA-256 by file stem (= the owner's file name without .pdf). Matches 상품표지/manifest.csv (55/55). */
export const diarySourceSha256: Readonly<Record<string, string>> = {
  coconenne_1year_dated_2027_photo_aqua_2027: '347bce2775d90825bbbc976a028f372d11e63c3cf3c51eaac2bf917903f07ce5',
  coconenne_1year_dated_2027_photo_dusty_blue: '0f73e2119e4a16dc238a2e70527b7ce81beebaaa739b201aea9fad1b5b9aa341',
  coconenne_1year_dated_2027_photo_oatmeal: '183bc13bcf7b0bc9bccdef0b8e84e39816ad1758737d12c37a726aab2b3e2196',
  coconenne_1year_dated_2027_photo_rose_beige: 'a4f28770e915bc9a09aaf7d674bc8081d33f11aa5df71a2be50c404e899c6ffc',
  coconenne_1year_dated_2027_photo_sage: 'c33c004005c368b254f1ab6ba99b75d3070c86a9415d2052dbd4b6e8191939f7',
  coconenne_1year_undated_photo_aqua_2027: '3203c7bcec0097e3f09f402cd3ece100aaa6a0ce714581cbb2bf27a9b1e2d38a',
  coconenne_1year_undated_photo_dusty_blue: '346fd090560b72fd5b3266bd5938fd7597394f8910afe47a8b6f8bf29bdd83e5',
  coconenne_1year_undated_photo_oatmeal: '0eb55cc9c3bdc5da0557f7fa8619f3e0c4a37430f618b20d57c3b7d170ca83ff',
  coconenne_1year_undated_photo_rose_beige: 'c7b7cfea7a58a4118a7b58ba033c201d341ad44e7c136e25c3fba8e58c645f21',
  coconenne_1year_undated_photo_sage: 'b30effc7c848fdf84d78e881babded080b7a59e4b9294ab401ae8882e3a4b840',
  coconenne_2year_dated_2027_2028_photo_aqua_2027: '0d9de34cb3d4032a658a81f43cd43c38c29694457142034d16774586a7fd00b4',
  coconenne_2year_dated_2027_2028_photo_dusty_blue: '6bc07c3c33964ba5c611b8e7c9081eee96fcc22e2098b6e86b8cd6bed88f419d',
  coconenne_2year_dated_2027_2028_photo_oatmeal: 'eea299e1bff9003b6615496d788cec914461b6f03932926e718e9cab338552f9',
  coconenne_2year_dated_2027_2028_photo_rose_beige: 'e6a24eee2d86d4f27257c3b6b5e659ce3e0f0d33a2ba3fe49009f0deaeeef63f',
  coconenne_2year_dated_2027_2028_photo_sage: 'bd58ecd431c95826f699b6e183b091a9046ce620f8efc99df4cdabe6a19f0e53',
  coconenne_2year_undated_photo_aqua_2027: '85394f33abfd7a0b56d881e7d69eb0a2d9113e8aa4738523cf2ad35615cc89f7',
  coconenne_2year_undated_photo_dusty_blue: '781a030bd4f62907bd4c7993aa0a55220773d7348bc46c759e0a103624e0d64b',
  coconenne_2year_undated_photo_oatmeal: 'ec4dca3ed628c575fdec553ff2f129913812aabd9342f1c38a5e442313569578',
  coconenne_2year_undated_photo_rose_beige: '65299dbdc43a50d83a278af5ab759b4219052655a62676b43799bfbd9cb7900a',
  coconenne_2year_undated_photo_sage: '0cc74a5cbfa4bafd79aef3d28ec9ea06707add565496baff4ccca5e2bca63195',
  coconenne_3year_dated_2027_2029_photo_aqua_2027: '6454062275d030c3c4c958d9126dc1659e17319c7d3dffcf7c8179f2b96bfebe',
  coconenne_3year_dated_2027_2029_photo_dusty_blue: '5120c348722422d66f7bec23043c8712751dd4a90338af8bf804a47306b23a9c',
  coconenne_3year_dated_2027_2029_photo_oatmeal: '21fc57b07b5e10d0c0432890efdd0f5d70ca51e9d1524bc8a26360990c32a90e',
  coconenne_3year_dated_2027_2029_photo_rose_beige: 'e07e82c73f4384209b8fa1d7224e78b456638708efcdfadd3fe1b08bcf5c536d',
  coconenne_3year_dated_2027_2029_photo_sage: '502093fec04a285892f0bb528c708a44c2eb6f0321cb3c1da0df1c53d2b52701',
  coconenne_3year_undated_photo_aqua_2027: '7a0a5654e55753b309f9bfa9c0dee923a4b8f0e8284a28573c41c0cb73374451',
  coconenne_3year_undated_photo_dusty_blue: '5a6b162f2d1216d5d471f97f033ee0a25e0f490d91c98d9ecd173df0326a9e89',
  coconenne_3year_undated_photo_oatmeal: '88562633da11d2c10571d202a3bcfcc3667e8f48c89596724d0dae100b84a262',
  coconenne_3year_undated_photo_rose_beige: 'afef2b1dbecad5cc4ec6a1f83e2f9dc5ab45271385c7c6225f9bf2b9bbd6bc00',
  coconenne_3year_undated_photo_sage: '881a7950b958c4237893a7a8590755f95c95fc899f6236a2fd59e8723253d0e0',
  coconenne_4year_dated_2027_2030_photo_aqua_2027: '59130f61baf6825aa0b76d7e29b21e6efa64f7e20cc8a81a4cc60123f21efdb0',
  coconenne_4year_dated_2027_2030_photo_dusty_blue: '2572595041aaeebe43dd893549bafde91f8f3ae75111085137d1d483730d205a',
  coconenne_4year_dated_2027_2030_photo_oatmeal: '476d13896e1433173013c594134135e31de7f9ff7b4418066c0029bd3b21746b',
  coconenne_4year_dated_2027_2030_photo_rose_beige: '4c89823901988a023af577c55f77ed04667ac921f036bc221f435db94da7bf9a',
  coconenne_4year_dated_2027_2030_photo_sage: 'ba0b199b90506d804dee22d3afe3c38cb65352ad9c31a6da23676da2277745e7',
  coconenne_4year_undated_photo_aqua_2027: '660f1fd3381404e9924e4cd2d73c9d857e3d76392ed081afb0bb0a1648fee026',
  coconenne_4year_undated_photo_dusty_blue: '200a5d38dfb90bdbfe8ff8b0f50209190ab0dd76378be754d699b53ab7d8306b',
  coconenne_4year_undated_photo_oatmeal: '509c86a61664dd813fd811ab2af64fe6a997a80c1582b567d096992fde30f1f2',
  coconenne_4year_undated_photo_rose_beige: 'ab6fcbc298cd45c1524b0947255aa8d4ffa8caeed6601c02b4291168d4315536',
  coconenne_4year_undated_photo_sage: 'e005dd0c02342bb9da7dfedb15f2fc9c64f7f43098c0621d0dc6acb42e5e22d8',
  coconenne_5year_dated_2027_2031_photo_aqua_2027: '811b3e7f1810a54a129811f582f0a6cf1e4dbe18e6fe702a9a673d47ae76dbf6',
  coconenne_5year_dated_2027_2031_photo_dusty_blue: 'e69da5a128cd62d8fc621450ae7aeab03c247ca71b22766fc04ba0dc6448d6ed',
  coconenne_5year_dated_2027_2031_photo_oatmeal: 'a93245f5fa38401981c6abaecca499c6294b37409c62b2e0e33a23e8147f9dd2',
  coconenne_5year_dated_2027_2031_photo_rose_beige: 'dfa8e494045ca0f28280908f315f8f9096147d59031526522afcc495a7b04105',
  coconenne_5year_dated_2027_2031_photo_sage: 'a9383de885bf9ac847979a163bd5b581eb9a47af7b5013ec4a22cb40e3880bd1',
  coconenne_5year_undated_photo_aqua_2027: '42bc8aed4b713d546a7a7723416fd0ed59b1bbfa905e3805d3cfbc07767f382c',
  coconenne_5year_undated_photo_dusty_blue: 'e58fa54f526974c45ee85df6ecd1a48b01f4445c76b1b4c6970a82982bc31b76',
  coconenne_5year_undated_photo_oatmeal: '0bc0693d296bb172933e434e131f83ca0b0355ed20be1b26a9fe5d880406d44f',
  coconenne_5year_undated_photo_rose_beige: '32bf86f3200ef8512a969b54523f9aea7c6933ea69fefe852e1519f7196f637a',
  coconenne_5year_undated_photo_sage: '71e57e1504052382babed17ba82b8483b8bf42b05543443e6aa2efd49ba8c1c7',
  coconenne_6month_undated_photo_aqua_2027: '24658f220fc130f135458ce3ef1ebbcd4dc867ec988a9bf62e7c9712372ad85e',
  coconenne_6month_undated_photo_dusty_blue: 'fc6cd3059549be3edd5b1755e49f83c33795bcfd36add7f6a29dc3fbb41a89d5',
  coconenne_6month_undated_photo_oatmeal: 'fc76cbf922ade295222974710783c6f701b85ba8093ffaf346dfb4dee89e01ed',
  coconenne_6month_undated_photo_rose_beige: '0a1ffaa9591424121288aee1ce3a5bb9ae560136244bfb2678e4bf1e45f057d9',
  coconenne_6month_undated_photo_sage: 'aa7426ddb82544a68cd21977f1bc1a3fe62ca5ebe8ec35adc064a3bfe53f05ea',
};

/** One selected page: `expect` must all appear in the page's text layer, or the render script stops. */
export type DiaryPreviewPage = { page: number; title: string; caption: string; alt: string; expect: readonly string[]; everyColour?: boolean };
/**
 * One customer-facing diary product (edition): duration, date format and for dated editions the exact record period
 * (January–December of yearFrom..yearTo). `sample` is the colour the shared pages come from (the edition's default
 * card colour, DEC-074); pages marked `everyColour` exist in all five colours.
 */
/** One “안에 담긴 구성” item. `id` is a stable identifier (order and tests use it, never the wording). Every item is
 *  one ordinary grid cell (DEC-080); the reading order is pages, daily, start, end, navigation, then leap (2월 29일,
 *  dated multi-year editions only), so on desktop 페이지 이동 | 2월 29일 share the last row. */
export type DiaryContentItem = {
  id: 'pages' | 'daily' | 'start' | 'end' | 'navigation' | 'leap';
  label: string;
  text: string;
};

/** The item as one line of text (“label: text”), e.g. for claim checks. */
export const contentLine = (item: DiaryContentItem) => `${item.label}: ${item.text}`;

/** Builds an item from its reviewed “label: text” wording (unchanged since DEC-079). */
function item(id: DiaryContentItem['id'], line: string): DiaryContentItem {
  const at = line.indexOf(': ');
  if (at < 1) throw new Error(`diary contents item ${id} has no label: ${line}`);
  return { id, label: line.slice(0, at), text: line.slice(at + 2) };
}

export type DiaryPreviewGroup = {
  key: string; name: string; months: number; dated: boolean; yearFrom: number | null; yearTo: number | null;
  /** Owner's folder (relative to the diary source directory) and file stem without the colour. */
  folder: string; stem: string; total: number; sample: DiaryPreviewColour;
  /** Factual contents for “안에 담긴 구성”, from the inspected pages, in reading order. */
  contents: readonly DiaryContentItem[];
  pages: readonly DiaryPreviewPage[];
};

const yearsWord = ['', '한', '두', '세', '네', '다섯'] as const;
const nativeCount = ['', '한', '두', '세', '네', '다섯'] as const;
const headerOf = (years: number, dated: boolean) => {
  const en = ['', 'ONE YEAR', 'TWO YEARS', 'THREE YEARS', 'FOUR YEARS', 'FIVE YEARS'][years];
  return dated ? (years === 1 ? '2027 / DATED JOURNAL' : `2027-${2026 + years} / ${en}`) : `${en} / UNDATED`;
};
/** Daily-page parts per duration, as printed: 1–3 years “이날을 기억할 한마디”, 4 years “사진 한마디”, 5 years photo + record only. */
const slotParts = (years: number) => (years <= 3 ? '사진 한 장 칸, ‘오늘의 기록’ 줄, ‘이날을 기억할 한마디’ 줄'
  : years === 4 ? '사진 한 장 칸, ‘오늘의 기록’ 줄, 사진 아래 ‘사진 한마디’ 줄' : '작은 사진 한 장 칸과 ‘오늘의 기록’ 줄');
const navigation = '페이지 이동: 목차, 달별 날짜 목차, 오른쪽 월 탭과 아래쪽 목차·이달·이전·다음 링크로 페이지를 오갈 수 있습니다. 링크가 열리는 방식은 PDF를 여는 앱에 따라 다를 수 있습니다.';
const photoNote = '사진은 필기 앱의 이미지 삽입 기능으로 직접 넣습니다.';

function sixMonths(): DiaryPreviewGroup {
  return {
    key: '6month-undated', name: '6개월 만년형', months: 6, dated: false, yearFrom: null, yearTo: null,
    folder: '6개월', stem: 'coconenne_6month_undated_photo_', total: 197, sample: 'sage',
    contents: [
      item('pages', '기록 페이지 186장: 여섯 달 동안 달마다 31장씩 준비되어 있고, 날짜는 직접 적습니다. 짧은 달이나 쉬어 간 날의 페이지는 비워 둡니다.'),
      item('daily', `하루 한 장: 날짜(년·월·일) 칸, ‘오늘의 기록’ 줄, ‘오늘의 한 장’ 사진 칸, ‘이날을 기억할 한마디’ 줄. ${photoNote}`),
      item('start', '시작할 때: 사용 안내, 여섯 달의 시작 연도·월을 적는 목차와 ‘시작할 때의 마음’ 칸. 달마다 첫 장에 ‘이달에 남기고 싶은 것’ 칸.'),
      item('end', '마지막에: ‘여섯 달을 지나온 나에게’ 회고 페이지와 이용 안내.'),
      item('navigation', navigation),
    ],
    pages: [
      { page: 2, title: '사용 안내', expect: ['SIX MONTHS / UNDATED', '총 186장'],
        caption: '시작하는 달을 직접 적고, 여섯 달 동안 달마다 31장씩 모두 186장을 쓰는 방법을 안내합니다. 각 달의 숫자는 날짜가 아닌 기록 페이지 번호입니다.',
        alt: '6개월 만년형 사용 안내 페이지: 시작 달 적기, 글과 사진, 달마다 31장, 탭 이동, 링크 사용 다섯 항목' },
      { page: 3, title: '여섯 달의 기록 · 목차', expect: ['여섯 달의 기록', '여섯 번째 달'],
        caption: '첫 번째부터 여섯 번째 달까지 시작 연도와 월을 적는 목차입니다. 달을 누르면 그 달로 이동하고, 아래에 ‘시작할 때의 마음’ 칸이 있습니다.',
        alt: '6개월 만년형 목차 페이지: 첫 번째~여섯 번째 달 칸과 20__년 __월 기입란, 시작할 때의 마음 줄' },
      { page: 4, title: '첫 번째 달 · 기록 번호 목차', expect: ['첫 번째 달', '번호를 누르면'],
        caption: '01~31 기록 번호를 누르면 해당 기록 페이지가 열립니다. 오른쪽 01~06 탭으로 다른 달로 갑니다.',
        alt: '6개월 만년형 첫 번째 달 목차: 연도와 월 기입란, 01~31 번호 버튼, 오른쪽 01~06 탭, 이달에 남기고 싶은 것 줄' },
      { page: 5, title: '오늘의 기록', expect: ['오늘의 기록 01 / 01', '이날을 기억할 한마디'], everyColour: true,
        caption: '날짜를 직접 적고 글을 쓰는 줄, 사진 한 장을 놓는 ‘오늘의 한 장’ 칸, ‘이날을 기억할 한마디’ 줄이 있는 하루 한 장입니다.',
        alt: '6개월 만년형 오늘의 기록 페이지: 날짜 기입란, 글쓰기 줄, 사진 칸, 이날을 기억할 한마디 줄' },
      { page: 196, title: '여섯 달을 지나온 나에게', expect: ['여섯 달을 지나온 나에게'],
        caption: '마지막에 다시 읽고 싶은 순간과 지금의 마음을 적는 회고 페이지입니다.',
        alt: '6개월 만년형 마지막 회고 페이지: 여섯 달을 지나온 나에게 제목과 글쓰기 줄' },
    ],
  };
}

function oneYearDated(): DiaryPreviewGroup {
  return {
    key: '1year-dated-2027', name: '1년 · 2027 날짜형', months: 12, dated: true, yearFrom: 2027, yearTo: 2027,
    folder: '1년/coconenne_1year_2027_dated_5colors', stem: 'coconenne_1year_dated_2027_photo_', total: 382, sample: 'oatmeal',
    contents: [
      item('pages', '기록 페이지 365장: 2027년 1월 1일부터 12월 31일까지 하루 한 장, 날짜와 요일이 미리 적혀 있습니다.'),
      item('daily', `하루 한 장: ‘오늘의 기록’ 줄, ‘오늘의 한 장’ 사진 칸, ‘이날을 기억할 한마디’ 줄. ${photoNote}`),
      item('start', '시작할 때: 사용 안내, 1월~12월 목차(달마다 일수 표시)와 ‘시작할 때의 마음’ 칸. 달마다 첫 장에 날짜 목차와 ‘이달에 남기고 싶은 것’ 칸.'),
      item('end', '마지막에: ‘일 년을 지나온 나에게’ 회고 페이지와 이용 안내.'),
      item('navigation', navigation),
    ],
    pages: [
      { page: 2, title: '사용 안내', expect: ['2027 / DATED JOURNAL', '총 365장'],
        caption: '2027년 1월 1일부터 12월 31일까지 날짜와 요일이 적힌 365장의 쓰는 법, 사진 넣기와 탭 이동을 안내합니다.',
        alt: '1년 2027 날짜형 사용 안내 페이지: 날짜를 따라 기록, 글과 사진, 하루 한 장 365장, 탭 이동, 링크 사용 다섯 항목' },
      { page: 3, title: '2027년의 기록 · 목차', expect: ['2027년의 기록', '2027 / 28 DAYS'],
        caption: '1월~12월 목차입니다. 달마다 일수(2월은 28일)가 표시되고, 누르면 그 달로 이동합니다.',
        alt: '1년 2027 날짜형 목차 페이지: 1월~12월 칸과 각 달의 일수, 시작할 때의 마음 줄' },
      { page: 4, title: '1월 · 날짜 목차', expect: ['2027년 / 31일의 기록'],
        caption: '1~31일 날짜를 누르면 그날의 기록 페이지가 열립니다. 오른쪽 01~12 탭으로 다른 달로 갑니다.',
        alt: '1년 2027 날짜형 1월 목차: 01~31 날짜 버튼, 오른쪽 01~12 월 탭, 이달에 남기고 싶은 것 줄' },
      { page: 5, title: '2027년 1월 1일 금요일', expect: ['2027년 1월 1일 금요일', '이날을 기억할 한마디'], everyColour: true,
        caption: '날짜와 요일이 미리 적힌 하루 한 장입니다. 글을 쓰는 줄, 사진 한 장 칸, ‘이날을 기억할 한마디’ 줄이 있습니다.',
        alt: '1년 2027 날짜형 1월 1일 페이지: 2027년 1월 1일 금요일, 글쓰기 줄, 사진 칸, 이날을 기억할 한마디 줄' },
      { page: 381, title: '일 년을 지나온 나에게', expect: ['일 년을 지나온 나에게'],
        caption: '12월 31일 다음에 다시 읽고 싶은 순간과 지금의 마음을 적는 회고 페이지입니다.',
        alt: '1년 2027 날짜형 마지막 회고 페이지: 일 년을 지나온 나에게 제목과 글쓰기 줄' },
    ],
  };
}

function oneYearUndated(): DiaryPreviewGroup {
  return {
    key: '1year-undated', name: '1년 · 만년형', months: 12, dated: false, yearFrom: null, yearTo: null,
    folder: '1년/coconenne_1year_undated_5colors', stem: 'coconenne_1year_undated_photo_', total: 389, sample: 'dusty_blue',
    contents: [
      item('pages', '기록 페이지 372장: 열두 달 동안 달마다 31장씩 준비되어 있고, 날짜는 직접 적습니다. 원하는 달에 시작하고, 남는 페이지는 비워 둡니다.'),
      item('daily', `하루 한 장: 날짜(년·월·일) 칸, ‘오늘의 기록’ 줄, ‘오늘의 한 장’ 사진 칸, ‘이날을 기억할 한마디’ 줄. ${photoNote}`),
      item('start', '시작할 때: 사용 안내, 열두 달의 시작 연도·월을 적는 목차와 ‘시작할 때의 마음’ 칸. 달마다 첫 장에 ‘이달에 남기고 싶은 것’ 칸.'),
      item('end', '마지막에: ‘일 년을 지나온 나에게’ 회고 페이지와 이용 안내.'),
      item('navigation', navigation),
    ],
    pages: [
      { page: 2, title: '사용 안내', expect: ['ONE YEAR / UNDATED', '총 372장'],
        caption: '시작하는 달을 직접 적고, 열두 달 동안 달마다 31장씩 모두 372장을 쓰는 방법을 안내합니다. 각 달의 숫자는 날짜가 아닌 기록 페이지 번호입니다.',
        alt: '1년 만년형 사용 안내 페이지: 시작 달 적기, 글과 사진, 달마다 31장, 탭 이동, 링크 사용 다섯 항목' },
      { page: 3, title: '열두 달의 기록 · 목차', expect: ['열두 달의 기록', '열두 번째 달'],
        caption: '첫 번째부터 열두 번째 달까지 시작 연도와 월을 적는 목차입니다. 달을 누르면 그 달로 이동합니다.',
        alt: '1년 만년형 목차 페이지: 첫 번째~열두 번째 달 칸과 20__년 __월 기입란, 시작할 때의 마음 줄' },
      { page: 4, title: '첫 번째 달 · 기록 번호 목차', expect: ['첫 번째 달', '번호를 누르면'],
        caption: '01~31 기록 번호를 누르면 해당 기록 페이지가 열립니다. 오른쪽 01~12 탭으로 다른 달로 갑니다.',
        alt: '1년 만년형 첫 번째 달 목차: 연도와 월 기입란, 01~31 번호 버튼, 오른쪽 01~12 탭, 이달에 남기고 싶은 것 줄' },
      { page: 5, title: '오늘의 기록', expect: ['오늘의 기록 01 / 01', '이날을 기억할 한마디'], everyColour: true,
        caption: '날짜를 직접 적고 글을 쓰는 줄, 사진 한 장 칸, ‘이날을 기억할 한마디’ 줄이 있는 하루 한 장입니다.',
        alt: '1년 만년형 오늘의 기록 페이지: 날짜 기입란, 글쓰기 줄, 사진 칸, 이날을 기억할 한마디 줄' },
      { page: 388, title: '일 년을 지나온 나에게', expect: ['일 년을 지나온 나에게'],
        caption: '마지막에 다시 읽고 싶은 순간과 지금의 마음을 적는 회고 페이지입니다.',
        alt: '1년 만년형 마지막 회고 페이지: 일 년을 지나온 나에게 제목과 글쓰기 줄' },
    ],
  };
}

/** 2–5 years dated: one page per calendar date (366 incl. 29 February) with one slot per year, 2027..2026+years. */
function multiDated(years: 2 | 3 | 4 | 5, sample: DiaryPreviewColour): DiaryPreviewGroup {
  const to = 2026 + years;
  const span = `2027~${to}년`;
  const count = nativeCount[years];
  const noLeap = Array.from({ length: years }, (_, i) => 2027 + i).filter((y) => y !== 2028);
  const daily = years <= 3 ? '이날을 기억할 한마디' : years === 4 ? '사진 한마디' : '오늘의 기록';
  return {
    key: `${years}year-dated-2027-${to}`, name: `${years}년 · 2027–${to} 날짜형`, months: years * 12, dated: true, yearFrom: 2027, yearTo: to,
    folder: `${years}년/coconenne_${years}year_2027_${to}_dated_5colors`, stem: `coconenne_${years}year_dated_2027_${to}_photo_`, total: 383, sample,
    contents: [
      item('pages', `기록 페이지 366장: 1월 1일부터 12월 31일까지 날짜마다 한 장이고, 한 장에 ${span}의 같은 날짜가 위에서부터 차례로 ${count} 칸 있습니다. 칸마다 실제 날짜와 요일이 적혀 있습니다.`),
      item('daily', `해마다 한 칸: ${slotParts(years)}. ${photoNote}`),
      item('start', `시작할 때: 사용 안내, ${span} 1월~12월 목차와 ‘시작할 때의 마음’ 칸. 달마다 첫 장에 날짜 목차와 ‘이달에 남기고 싶은 것’ 칸.`),
      item('end', `마지막에: ‘${yearsWord[years]} 해를 지나온 나에게’ 회고 페이지와 이용 안내.`),
      item('navigation', navigation),
      item('leap', `2월 29일: 이 페이지는 2028년 칸에만 기록 공간이 있고, ${noLeap.join('·')}년 칸에는 그해에 2월 29일이 없다는 안내만 있습니다.`),
    ],
    pages: [
      { page: 2, title: '사용 안내', expect: [headerOf(years, true), '같은 날짜를 한 페이지에', '윤년도 빠짐없이'],
        caption: `한 페이지에 ${span}의 같은 날짜를 모아 쓰는 방법, 해마다 글과 사진 한 장씩 남기는 방법, 윤년 처리와 탭 이동을 안내합니다.`,
        alt: `${years}년 날짜형 사용 안내 페이지: 같은 날짜를 한 페이지에, 해마다 사진 한 장씩, 윤년도 빠짐없이, 탭 이동, 링크 사용 다섯 항목` },
      { page: 3, title: `${span}의 기록 · 목차`, expect: [`2027~${to}년의 기록`, `2027-${to} / 29 DATES`],
        caption: `1월~12월 목차입니다. 달마다 날짜 수가 표시되고(2월은 29일까지), 누르면 그 달로 이동합니다.`,
        alt: `${years}년 날짜형 목차 페이지: 1월~12월 칸과 각 달의 날짜 수, 시작할 때의 마음 줄` },
      { page: 4, title: '1월 · 날짜 목차', expect: [`2027~${to}년 / 31개의 날짜`],
        caption: `1~31일 날짜를 누르면 ${count} 해의 기록이 함께 있는 그날의 페이지가 열립니다. 오른쪽 01~12 탭으로 다른 달로 갑니다.`,
        alt: `${years}년 날짜형 1월 목차: 01~31 날짜 버튼, 오른쪽 01~12 월 탭, 이달에 남기고 싶은 것 줄` },
      { page: 5, title: '1월 1일 · 같은 날의 기록', expect: ['2027년 1월 1일 금요일', `${to}년 1월 1일`, daily], everyColour: true,
        caption: `${span}의 1월 1일이 요일과 함께 위에서부터 차례로 있습니다. 해마다 ${slotParts(years)}이 있습니다.`,
        alt: `${years}년 날짜형 1월 1일 페이지: 2027년부터 ${to}년까지 1월 1일 칸 ${years}개, 칸마다 사진 칸과 기록 줄` },
      { page: 65, title: '2월 29일 · 윤년', expect: ['2월 29일', '2028년 2월 29일 화요일', '2027년에는 2월 29일이 없어요'],
        caption: `2028년 칸에만 기록 공간이 있고, ${noLeap.join('·')}년 칸에는 ‘이 날짜가 있는 해의 칸에 기록해주세요’라는 안내만 있습니다.`,
        alt: `${years}년 날짜형 2월 29일 페이지: 2028년 2월 29일 화요일 기록 칸과 ${noLeap.join(', ')}년의 2월 29일이 없다는 안내` },
      { page: 382, title: `${yearsWord[years]} 해를 지나온 나에게`, expect: [`${yearsWord[years]} 해를 지나온 나에게`],
        caption: '12월 31일 다음에 다시 읽고 싶은 순간과 지금의 마음을 적는 회고 페이지입니다.',
        alt: `${years}년 날짜형 마지막 회고 페이지: ${yearsWord[years]} 해를 지나온 나에게 제목과 글쓰기 줄` },
    ],
  };
}

/** 2–5 years undated: 12 months × 31 numbered pages; each page holds the same date for every year, written by hand. */
function multiUndated(years: 2 | 3 | 4 | 5, sample: DiaryPreviewColour): DiaryPreviewGroup {
  const count = nativeCount[years];
  const en = headerOf(years, false);
  const daily = years <= 3 ? '이날을 기억할 한마디' : years === 4 ? '사진 한마디' : '오늘의 기록';
  return {
    key: `${years}year-undated`, name: `${years}년 · 만년형`, months: years * 12, dated: false, yearFrom: null, yearTo: null,
    folder: `${years}년/coconenne_${years}year_undated_5colors`, stem: `coconenne_${years}year_undated_photo_`, total: 389, sample,
    contents: [
      item('pages', `기록 페이지 372장: 열두 달 동안 달마다 31장씩이고, 한 장에 같은 날짜를 1년 차부터 ${years}년 차까지 ${count} 해 이어 씁니다. 날짜와 연도는 직접 적고, 원하는 달에 시작합니다.`),
      item('daily', `해마다 한 칸: 연도 기입란, ${slotParts(years)}. ${photoNote}`),
      item('start', '시작할 때: 사용 안내, 열두 달의 시작 연도·월을 적는 목차와 ‘시작할 때의 마음’ 칸. 달마다 첫 장에 ‘이달에 남기고 싶은 것’ 칸.'),
      item('end', `마지막에: ‘${yearsWord[years]} 해를 지나온 나에게’ 회고 페이지와 이용 안내.`),
      item('navigation', navigation),
    ],
    pages: [
      { page: 2, title: '사용 안내', expect: [en, '같은 날짜를 한 페이지에', '어느 달에 시작해도 괜찮아요'],
        caption: `시작 달을 직접 적고, 한 페이지에 같은 날짜를 ${count} 해 동안 차례로 이어 쓰는 방법을 안내합니다. 달마다 31장이며 남는 페이지는 비워 둡니다.`,
        alt: `${years}년 만년형 사용 안내 페이지: 어느 달에 시작해도 괜찮아요, 같은 날짜를 한 페이지에, 해마다 글과 사진, 탭 이동, 링크 사용 다섯 항목` },
      { page: 3, title: '열두 달 · 목차', expect: [en, '열두 번째 달'],
        caption: '첫 번째부터 열두 번째 달까지 시작 연도와 월을 적는 목차입니다. 달을 누르면 그 달로 이동합니다.',
        alt: `${years}년 만년형 목차 페이지: 첫 번째~열두 번째 달 칸과 20__년 __월 기입란, 시작할 때의 마음 줄` },
      { page: 4, title: '첫 번째 달 · 기록 번호 목차', expect: ['첫 번째 달', '번호를 누르면'],
        caption: '01~31 기록 번호를 누르면 해당 기록 페이지가 열립니다. 오른쪽 01~12 탭으로 다른 달로 갑니다.',
        alt: `${years}년 만년형 첫 번째 달 목차: 연도와 월 기입란, 01~31 번호 버튼, 오른쪽 01~12 탭` },
      { page: 5, title: '같은 날의 기록', expect: [`같은 날, ${count} 번의 이야기`, `${years}년 차`, daily], everyColour: true,
        caption: `날짜(월·일)를 적고, 1년 차부터 ${years}년 차까지 칸마다 연도를 적어 같은 날짜를 이어 씁니다. 칸마다 ${slotParts(years)}이 있습니다.`,
        alt: `${years}년 만년형 기록 페이지: 날짜 기입란과 1년 차~${years}년 차 칸 ${years}개, 칸마다 연도 기입란, 사진 칸과 기록 줄` },
      { page: 388, title: `${yearsWord[years]} 해를 지나온 나에게`, expect: [`${yearsWord[years]} 해를 지나온 나에게`],
        caption: '마지막에 다시 읽고 싶은 순간과 지금의 마음을 적는 회고 페이지입니다.',
        alt: `${years}년 만년형 마지막 회고 페이지: ${yearsWord[years]} 해를 지나온 나에게 제목과 글쓰기 줄` },
    ],
  };
}

/**
 * The 11 editions. `sample` = the edition's default card colour (preferredColour, DEC-074), so the default listing
 * link opens a product whose previews are all in its own colour.
 */
export const diaryPreviewGroups: readonly DiaryPreviewGroup[] = [
  sixMonths(), oneYearDated(), oneYearUndated(),
  multiDated(2, 'rose_beige'), multiUndated(2, 'sage'),
  multiDated(3, 'oatmeal'), multiUndated(3, 'dusty_blue'),
  multiDated(4, 'rose_beige'), multiUndated(4, 'sage'),
  multiDated(5, 'oatmeal'), multiUndated(5, 'dusty_blue'),
];

export const sourceStem = (group: DiaryPreviewGroup, colour: DiaryPreviewColour) => `${group.stem}${colour}`;
export const previewSrc = (group: DiaryPreviewGroup, colour: DiaryPreviewColour, page: number) =>
  `/previews/diary/diary-${group.key}-${colour.replace('_', '-')}-p${String(page).padStart(3, '0')}.jpg`;

/** Every image the manifest needs: [group, colour, page, src]. */
export function diaryPreviewAssets() {
  return diaryPreviewGroups.flatMap((group) => group.pages.flatMap((page) =>
    (page.everyColour ? diaryPreviewColours : [group.sample]).map((colour) => ({ group, colour, page, src: previewSrc(group, colour, page.page) }))));
}

type DiaryLike = { durationMonths: number | null; dated: boolean | null; yearFrom: number | null; yearTo: number | null; monthFrom?: number | null; monthTo?: number | null };
/**
 * The edition whose inspected PDF matches these catalog details exactly, or null. Dated editions must state the whole
 * record period (2027-01 … yearTo-12); a missing or different period, year or duration gets no previews rather than
 * another edition's pages.
 */
export function diaryPreviewGroup(diary: DiaryLike): DiaryPreviewGroup | null {
  if (!diary.durationMonths || diary.dated === null) return null;
  return diaryPreviewGroups.find((group) => group.months === diary.durationMonths && group.dated === diary.dated
    && (!group.dated || (diary.yearFrom === group.yearFrom && (diary.yearTo ?? diary.yearFrom) === group.yearTo
      && diary.monthFrom === 1 && diary.monthTo === 12))) ?? null;
}

const isPreviewColour = (value: string | null | undefined): value is DiaryPreviewColour =>
  !!value && (diaryPreviewColours as readonly string[]).includes(value);

export type DiaryPreviewItem = Preview & { width: number; height: number; colourNote: string; exactColour: boolean };
export type DiaryPreviewSet = { group: DiaryPreviewGroup; items: DiaryPreviewItem[]; sampleLabel: string; selected: DiaryPreviewColour | null; selectedLabel: string | null; allExact: boolean };

/**
 * The preview set for one SKU: the edition's pages, with the `everyColour` pages from the selected colour's own file
 * and the rest from the sample colour. Each item says which colour it shows; `allExact` is true only when every page
 * is from the selected colour.
 */
export function diaryPreviewSet(group: DiaryPreviewGroup, colour: string | null): DiaryPreviewSet {
  const selected = isPreviewColour(colour?.trim().toLowerCase()) ? colour!.trim().toLowerCase() as DiaryPreviewColour : null;
  const sampleLabel = colourLabel(group.sample);
  const items = group.pages.map((page): DiaryPreviewItem => {
    const shown = page.everyColour && selected ? selected : group.sample;
    const exact = shown === selected;
    return {
      src: previewSrc(group, shown, page.page), page: page.page, total: group.total, title: page.title, caption: page.caption,
      alt: `${page.alt} (${colourLabel(shown)} 색상)`, ...diaryPreviewSize, exactColour: exact,
      colourNote: exact ? `고른 색상 · ${colourLabel(shown)}` : `${colourLabel(shown)} 색상 견본`,
    };
  });
  return { group, items, sampleLabel, selected, selectedLabel: selected ? colourLabel(selected) : null, allExact: items.every((item) => item.exactColour) };
}
