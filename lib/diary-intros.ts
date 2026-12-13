// Editorial introductions for the 11 diary editions (DEC-077). Owner-directed tone: warm, intimate and restrained;
// no guilt about missed days, no urgency, no testimonials, no promises beyond what the pages hold.
//
// Bound only through lib/diary-previews.ts: a product gets an introduction only when diaryPreviewGroup() matches it
// exactly (series member + duration + format + whole record period). That match uses catalog metadata, the same as the
// previews; it does not verify the uploaded PDF. If a source PDF is replaced, review this copy together with its
// previews (DEC-075). The database description and SKU titles are never changed; unmatched products keep their
// description.
//
// Feature blocks and the summary are derived from the inspected manifest (page counts, slot parts, leap-day page),
// not written per edition, so they cannot drift from the verified pages.

import type { DiaryPreviewGroup } from './diary-previews.ts';

export type DiaryIntroCopy = { headline: readonly string[]; body: readonly string[]; closing: string };
export type DiaryIntro = DiaryIntroCopy & { key: string; features: { title: string; text: string }[]; summary: string[] };

/** Reviewed copy per edition key (diaryPreviewGroups[].key). Headline lines may break; body lines flow with the layout. */
export const diaryIntroCopy: Readonly<Record<string, DiaryIntroCopy>> = {
  '6month-undated': {
    headline: ['거창한 다짐 대신,', '여섯 달만 곁에 두어도 괜찮아요.'],
    body: [
      '매일 무언가를 이뤄야 하는 건 아니에요. 오늘 본 하늘, 오래 머문 생각 하나면 한 장을 채우기에 충분해요.',
      '시작하는 달은 직접 정하고, 날짜도 그날그날 적으면 돼요. 쉬어 간 날의 페이지는 그대로 비워 두어도 괜찮아요.',
    ],
    closing: '여섯 달 뒤, 마지막 페이지에서 지나온 나에게 한마디를 건네 보세요.',
  },
  '1year-dated-2027': {
    headline: ['2027년,', '나만 아는 작은 순간들로 채우는 한 해.'],
    body: [
      '1월 1일 금요일부터 12월 31일까지, 날짜와 요일이 미리 적힌 페이지가 하루씩 기다리고 있어요.',
      '사진 한 장을 놓고, 그날을 기억할 한마디를 적어 보세요. 특별할 것 없던 화요일도 한 해가 끝날 무렵엔 나를 닮은 이야기가 되어 있을 거예요.',
    ],
    closing: '모든 날을 채우지 않아도 괜찮아요. 남겨 둔 날들이 모여 당신의 2027년이 되니까요.',
  },
  '1year-undated': {
    headline: ['준비가 된 날,', '그날이 첫 페이지예요.'],
    body: [
      '새해까지 기다리지 않아도 괜찮아요. 시작하고 싶은 달을 적고, 첫 장에 오늘의 날짜를 적으며 써 내려가면 돼요.',
      '하루 한 장에 사진 한 장과 몇 줄의 이야기, 그날을 기억할 한마디를 남겨 보세요. 열두 달이 지나면 나만의 한 해가 한 권에 모여요.',
    ],
    closing: '천천히 시작해도 괜찮아요. 다시 펼친 날부터 이어 쓰면 되니까요.',
  },
  '2year-dated-2027-2028': {
    headline: ['올해의 오늘 아래,', '내년의 오늘이 놓여요.'],
    body: [
      '2027년 어느 날의 기록 바로 아래 칸에 2028년의 같은 날을 적게 돼요. 한 페이지에서 두 해의 같은 날짜가 나란히 만나요.',
      '그때의 내가 무엇에 마음을 썼는지, 일 년 사이 무엇이 달라졌는지. 사진 한 장과 짧은 기록이면 작은 변화도 놓치지 않을 수 있어요.',
    ],
    closing: '두 해 뒤에 펼쳐 보면, 같은 날짜가 조금 다른 얼굴로 남아 있을 거예요.',
  },
  '3year-dated-2027-2029': {
    headline: ['같은 날짜를 세 번 지나며,', '조금씩 달라지는 나를 만나요.'],
    body: [
      '한 페이지에 2027년부터 2029년까지의 같은 날이 위에서부터 차례로 있어요. 쓰는 날마다 지난해의 오늘이 바로 위에서 말을 걸어요.',
      '사진 한 장, 몇 줄의 기록, 그날을 기억할 한마디. 거창하지 않아도 세 해가 쌓이면 계절처럼 돌아오는 내 마음의 결이 보여요.',
    ],
    closing: '빈칸이 있어도 괜찮아요. 남겨 둔 날들만으로도 충분히 반가울 테니까요.',
  },
  '4year-dated-2027-2030': {
    headline: ['네 번의 같은 날,', '그 사이 자라난 나의 이야기.'],
    body: [
      '2027년부터 2030년까지, 같은 날짜의 기록이 한 페이지에 네 칸으로 모여요. 오늘을 쓰는 동안 지난 해들의 오늘이 함께 펼쳐져 있어요.',
      '해마다 사진 한 장과 사진에 붙이는 한마디, 그리고 짧은 기록을 남겨 보세요. 같은 날짜 위로 쌓인 네 해가 조용히 나의 변화를 보여 줄 거예요.',
    ],
    closing: '매일 다 쓰지 않아도 괜찮아요. 돌아보고 싶은 날, 펼치면 그 자리에 있을 테니까요.',
  },
  '5year-dated-2027-2031': {
    headline: ['오늘은 평범했지만,', '다섯 해 뒤에는 그리운 날일 테니까.'],
    body: [
      '무엇을 먹었는지, 누구와 웃었는지. 별일 없었다고 생각한 하루에도 다시는 똑같이 돌아오지 않을 순간이 있어요.',
      '한 장의 사진과 몇 줄의 이야기로 오늘을 남겨보세요. 내년의 같은 날, 그다음 해의 같은 날이 나란히 쌓이면 잊고 지낸 나의 표정과 마음을 다시 만나게 될 거예요.',
    ],
    closing: '매일 근사한 이야기를 쓸 필요는 없어요. 그날의 당신이 남아 있으면 충분하니까요.',
  },
  '2year-undated': {
    headline: ['언제 시작해도,', '일 년 뒤 같은 날의 내가 기다려요.'],
    body: [
      '시작하는 달을 정하고 날짜를 직접 적어요. 한 페이지에 1년 차와 2년 차 칸이 있어서, 일 년 뒤 같은 날짜로 돌아와 그 아래에 이어 쓰게 돼요.',
      '사진 한 장과 몇 줄의 기록, 그날을 기억할 한마디면 충분해요. 두 해의 같은 날이 한 장에 모이면, 그동안의 나를 가만히 견주어 볼 수 있어요.',
    ],
    closing: '서두르지 않아도 괜찮아요. 당신이 시작한 날부터가 이 다이어리의 1년 차예요.',
  },
  '3year-undated': {
    headline: ['내 속도로 세 해,', '같은 날로 다시 돌아오는 기록.'],
    body: [
      '원하는 달에 시작해 날짜와 연도를 직접 적어요. 한 페이지의 1년 차, 2년 차, 3년 차 칸에 같은 날짜의 기록이 차례로 쌓여요.',
      '해마다 그날로 돌아와 지난 기록을 읽고, 바로 아래에 새 이야기를 더해 보세요. 사진 한 장과 한마디가 세 해의 시간을 이어 줄 거예요.',
    ],
    closing: '다시 펼친 날, 지난 나의 문장이 반갑게 맞아 줄 거예요.',
  },
  '4year-undated': {
    headline: ['네 해 동안,', '같은 날마다 나에게 돌아오는 자리.'],
    body: [
      '시작하는 달과 날짜, 연도를 직접 적는 만년형이에요. 한 페이지에 1년 차부터 4년 차까지 네 칸이 있어 같은 날짜의 기록이 차례로 모여요.',
      '해마다 사진 한 장과 사진 한마디, 짧은 기록을 남겨 보세요. 네 번째 칸을 채울 즈음엔 첫 칸의 내가 조금 낯설고도 다정하게 느껴질 거예요.',
    ],
    closing: '빈 날이 있어도 괜찮아요. 돌아올 때까지 그 자리는 그대로 남아 있을 테니까요.',
  },
  '5year-undated': {
    headline: ['다섯 해의 같은 날을,', '내가 정한 날부터.'],
    body: [
      '새해가 아니어도 괜찮아요. 시작하고 싶은 달에 날짜와 연도를 적고, 한 페이지의 1년 차부터 5년 차 칸에 같은 날짜를 차례로 이어 써요.',
      '작은 사진 한 장과 몇 줄의 기록이면 충분해요. 다섯 해가 지나 한 장을 펼치면, 같은 날짜 위에 쌓인 나의 시간이 한눈에 보일 거예요.',
    ],
    closing: '띄엄띄엄 써도 괜찮아요. 남아 있는 날들이 모여 당신만의 다섯 해가 되니까요.',
  },
};

const count = ['', '한', '두', '세', '네', '다섯'] as const;
/** What one year's slot holds, as printed (manifest: 1–3 years 한마디, 4 years 사진 한마디, 5 years photo + record). */
const slot = (years: number) => (years <= 3 ? '사진 한 장 칸과 ‘오늘의 기록’ 줄, ‘이날을 기억할 한마디’ 줄이 있어요.'
  : years === 4 ? '사진 한 장 칸과 ‘사진 한마디’ 줄, ‘오늘의 기록’ 줄이 있어요.' : '작은 사진 한 장 칸과 ‘오늘의 기록’ 줄이 있어요.');
const singleDay = '‘오늘의 한 장’ 사진 칸, ‘오늘의 기록’ 줄, ‘이날을 기억할 한마디’ 줄이 있어요.';

/** Up to three feature blocks from the edition's verified structure. */
function features(group: DiaryPreviewGroup): DiaryIntro['features'] {
  const years = group.months / 12;
  const closing = group.pages[group.pages.length - 1].title; // ‘…를 지나온 나에게’
  if (group.months === 6) return [
    { title: '여섯 달, 하루 한 장', text: '달마다 31장씩 186장. 시작하는 달과 날짜는 직접 적어요.' },
    { title: '사진 한 장과 한마디', text: singleDay },
    { title: '돌아보는 마지막 장', text: `‘${closing}’ 회고 페이지로 마무리해요.` },
  ];
  if (years === 1 && group.dated) return [
    { title: `${group.yearFrom}년의 365일`, text: '1월 1일부터 12월 31일까지 날짜와 요일이 적힌 하루 한 장이에요.' },
    { title: '사진 한 장과 한마디', text: singleDay },
    { title: '돌아보는 마지막 장', text: `‘${closing}’ 회고 페이지로 마무리해요.` },
  ];
  if (years === 1) return [
    { title: '원하는 달에 시작', text: '달마다 31장씩 열두 달, 372장. 시작하는 달과 날짜는 직접 적어요.' },
    { title: '사진 한 장과 한마디', text: singleDay },
    { title: '돌아보는 마지막 장', text: `‘${closing}’ 회고 페이지로 마무리해요.` },
  ];
  if (group.dated) return [
    { title: `한 장에 ${count[years]} 해의 같은 날`, text: `날짜마다 한 장, ${group.yearFrom}~${group.yearTo}년 칸마다 날짜와 요일이 적혀 있어요.` },
    { title: '해마다 한 칸', text: slot(years) },
    { title: '2월 29일도 빠짐없이', text: '2028년 칸에만 기록 공간이 있고, 다른 해 칸에는 그날이 없다는 안내가 있어요.' },
  ];
  return [
    { title: `한 장에 같은 날짜를 ${count[years]} 해`, text: `1년 차부터 ${years}년 차까지, 칸마다 연도를 직접 적어 이어 써요.` },
    { title: '원하는 달에 시작', text: '달마다 31장씩 열두 달. 시작하는 달과 날짜는 직접 적어요.' },
    { title: '해마다 한 칸', text: slot(years) },
  ];
}

/** The quiet bottom summary: format and record period, duration, file format. */
function summary(group: DiaryPreviewGroup) {
  const duration = group.months % 12 === 0 ? `${group.months / 12}년` : `${group.months}개월`;
  const period = !group.dated ? '만년형 · 날짜 직접 기입'
    : group.yearFrom === group.yearTo ? `날짜형 · ${group.yearFrom}년 1월–12월` : `날짜형 · ${group.yearFrom}년 1월–${group.yearTo}년 12월`;
  return [period, duration, '디지털 다이어리 PDF'];
}

/** The introduction for an inspected edition, or null when no reviewed copy exists for it. */
export function diaryIntro(group: DiaryPreviewGroup): DiaryIntro | null {
  const copy = diaryIntroCopy[group.key];
  return copy ? { key: group.key, ...copy, features: features(group), summary: summary(group) } : null;
}
