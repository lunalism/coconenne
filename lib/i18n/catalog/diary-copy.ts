// English and Japanese diary copy for the en/ja storefronts. These are translations of the reviewed Korean copy
// (DEC-077 introductions in lib/diary-intros.ts, DEC-079 contents and page descriptions in lib/diary-previews.ts),
// pending owner review. The diary PDFs themselves are printed in Korean: wherever the Korean copy quotes a printed
// label, the Korean label is kept with a gloss so readers know what they will see on the page.
//
// Pure module (relative imports only). Per-edition facts (page counts, years, slot parts, leap-day page, closing
// page title) are derived from the group's structured fields, branch by branch as the Korean functions do, so they
// cannot drift from the verified pages. Unknown content ids or pages fall back to the Korean wording.
import type { DiaryContentItem, DiaryPreviewGroup } from '../../diary-previews.ts';
import { diaryIntroCopy, type DiaryIntro, type DiaryIntroCopy } from '../../diary-intros.ts';

export type DiaryPageCopy = { page: number; title: string; caption: string; alt: string };
export type DiaryLocaleCopy = {
  /** Same key as diaryIntro(group); exactly 3 features and 3 summary parts; null when Korean has no copy for that key. */
  intro: (group: DiaryPreviewGroup) => DiaryIntro | null;
  /** Same ids in the same order as group.contents. */
  contents: (group: DiaryPreviewGroup) => readonly DiaryContentItem[];
  /** Same page numbers in the same order as group.pages. */
  pages: (group: DiaryPreviewGroup) => readonly DiaryPageCopy[];
};

// ---------------------------------------------------------------------------------------------------------------
// Shared structure, mirroring the Korean builders (sixMonths, oneYearDated, oneYearUndated, multiDated, multiUndated)

type Kind = 'six' | 'yearDated' | 'yearUndated' | 'multiDated' | 'multiUndated';
const kindOf = (g: DiaryPreviewGroup): Kind => (g.months === 6 ? 'six'
  : g.months === 12 ? (g.dated ? 'yearDated' : 'yearUndated') : g.dated ? 'multiDated' : 'multiUndated');
const yearsOf = (g: DiaryPreviewGroup) => g.months / 12;
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const yearList = (g: DiaryPreviewGroup) => {
  const from = g.yearFrom ?? 0;
  const to = g.yearTo ?? from;
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
};
const leapYears = (g: DiaryPreviewGroup) => yearList(g).filter(isLeap);
const noLeapYears = (g: DiaryPreviewGroup) => yearList(g).filter((y) => !isLeap(y));
/** Record pages: dated 1 year = days in that year; dated multi-year = 366 dates; undated = 31 per month (6 or 12). */
const recordPages = (g: DiaryPreviewGroup) => (kindOf(g) === 'yearDated' ? (isLeap(g.yearFrom ?? 0) ? 366 : 365)
  : kindOf(g) === 'multiDated' ? 366 : Math.min(g.months, 12) * 31);
const monthsShown = (g: DiaryPreviewGroup) => Math.min(g.months, 12);
const tabs = (g: DiaryPreviewGroup) => `01–${String(monthsShown(g)).padStart(2, '0')}`;
const weekday = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).getUTCDay();
/** The closing page title as printed (Korean), e.g. ‘여섯 달을 지나온 나에게’. */
const closingTitle = (g: DiaryPreviewGroup) => g.pages[g.pages.length - 1]?.title ?? '';
const koWeekday = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** Maps group.contents / group.pages through a locale's builders, keeping ids, page numbers and order. */
function mapContents(g: DiaryPreviewGroup, text: (id: DiaryContentItem['id']) => [string, string] | null): DiaryContentItem[] {
  return g.contents.map((item) => {
    const copy = text(item.id);
    return copy ? { id: item.id, label: copy[0], text: copy[1] } : item;
  });
}
type PageText = Omit<DiaryPageCopy, 'page'>;
function mapPages(g: DiaryPreviewGroup, text: (role: number | 'last') => PageText | null): DiaryPageCopy[] {
  return g.pages.map((page, i) => {
    const copy = text(i === g.pages.length - 1 ? 'last' : page.page);
    return { page: page.page, ...(copy ?? { title: page.title, caption: page.caption, alt: page.alt }) };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// English (British spelling, sentence case)

const enQ = (ko: string, gloss: string) => `“${ko}” (${gloss})`;
const enWord = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'] as const;
const enCap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const enMonth = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;
const enWeekday = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const enList = (items: readonly (string | number)[]) => (items.length < 2 ? items.join('')
  : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
const enYears = (n: number) => `${n} ${n === 1 ? 'year' : 'years'}`;

const EN = {
  record: enQ('오늘의 기록', 'Today’s record'),
  remember: enQ('이날을 기억할 한마디', 'Words to remember this day'),
  picture: enQ('오늘의 한 장', 'Today’s picture'),
  photoWord: enQ('사진 한마디', 'A word on the photo'),
  startMind: enQ('시작할 때의 마음', 'How I feel at the start'),
  keep: enQ('이달에 남기고 싶은 것', 'What I want to keep from this month'),
  photoNote: 'You add photos yourself with your note-taking app’s image tool.',
  navigation: 'The contents page, a date index for each month, the month tabs on the right and the contents, this month, previous and next links at the bottom take you around the pages. How links open can vary with the app you open the PDF in.',
};
const enClosingGloss = (g: DiaryPreviewGroup) => (g.months === 6 ? 'To me, six months on'
  : yearsOf(g) === 1 ? 'To me, one year on' : `To me, ${enWord[yearsOf(g)]} years on`);
const enClosing = (g: DiaryPreviewGroup) => enQ(closingTitle(g), enClosingGloss(g));
const enSingleDay = `A ${EN.picture} photo space, a ${EN.record} line and a ${EN.remember} line.`;
/** Slot parts as printed: 1–3 years “이날을 기억할 한마디”, 4 years “사진 한마디”, 5 years photo + record only. */
const enSlotParts = (years: number) => (years <= 3 ? `a photo space, a ${EN.record} line and a ${EN.remember} line`
  : years === 4 ? `a photo space, a ${EN.record} line and a ${EN.photoWord} line below the photo`
    : `a small photo space and a ${EN.record} line`);
const enSlot = (years: number) => (years <= 3 ? `Each slot has a photo space, a ${EN.record} line and a ${EN.remember} line.`
  : years === 4 ? `Each slot has a photo space, a ${EN.photoWord} line and a ${EN.record} line.`
    : `Each slot has a small photo space and a ${EN.record} line.`);
const enEdition = (g: DiaryPreviewGroup) => {
  const kind = kindOf(g);
  return kind === 'six' ? 'Six-month undated' : kind === 'yearDated' ? `${g.yearFrom} one-year dated`
    : kind === 'yearUndated' ? 'One-year undated' : `${enCap(enWord[yearsOf(g)])}-year ${g.dated ? 'dated' : 'undated'}`;
};

const enIntroCopy: Readonly<Record<string, DiaryIntroCopy>> = {
  '6month-undated': {
    headline: ['Instead of grand resolutions,', 'just six months, kept close.'],
    body: [
      'You don’t have to achieve something every day. The sky you saw today, or one thought you lingered on, is enough to fill a page.',
      'You choose the month you start, and write each date as you go. Pages for the days you rested can simply stay blank.',
    ],
    closing: 'Six months on, use the last page to say a few words to the you who came this far.',
  },
  '1year-dated-2027': {
    headline: ['2027,', 'a year of small moments only you know.'],
    body: [
      'From Friday 1 January to 31 December, a page with the date and weekday already printed is waiting for each day.',
      'Place a photo and write a few words to remember the day by. Even an unremarkable Tuesday will, by the end of the year, have become a story that feels like you.',
    ],
    closing: 'You don’t need to fill every day. The days you keep will add up to your 2027.',
  },
  '1year-undated': {
    headline: ['The day you feel ready', 'is your first page.'],
    body: [
      'There’s no need to wait for the new year. Write down the month you want to start, put today’s date on the first page and begin.',
      'Each day, one page: a photo, a few lines and a few words to remember the day by. After twelve months, a year of your own comes together in one book.',
    ],
    closing: 'It’s fine to start slowly. Whenever you open it again, simply carry on from there.',
  },
  '2year-dated-2027-2028': {
    headline: ['Beneath today, this year,', 'sits today, next year.'],
    body: [
      'Right below your entry for a day in 2027, you write the same day in 2028. The same date from two years meets on a single page.',
      'What mattered to you then, and what changed over a year. A photo and a short note are enough to keep even small changes from slipping by.',
    ],
    closing: 'Open it two years from now, and the same dates will be there, each with a slightly different face.',
  },
  '3year-dated-2027-2029': {
    headline: ['Three times past the same date,', 'meeting a you that slowly changes.'],
    body: [
      'Each page holds the same day from 2027 to 2029, in order from the top. Whenever you write, last year’s today speaks to you from just above.',
      'A photo, a few lines, a few words to remember the day by. Nothing grand, yet as three years build up, you’ll see the grain of your heart coming round like the seasons.',
    ],
    closing: 'Blank spaces are fine. The days you did keep will be welcome enough on their own.',
  },
  '4year-dated-2027-2030': {
    headline: ['The same day, four times,', 'and the story that grew in between.'],
    body: [
      'From 2027 to 2030, entries for the same date gather on one page in four slots. As you write today, the todays of past years lie open beside it.',
      'Each year, leave a photo, a few words for the photo and a short note. Four years stacked on the same date will quietly show you how you’ve changed.',
    ],
    closing: 'You don’t have to write every day. Whenever you want to look back, it will be right where you left it.',
  },
  '5year-dated-2027-2031': {
    headline: ['Today was ordinary,', 'but in five years you may miss it.'],
    body: [
      'What you ate, who you laughed with. Even on a day that felt uneventful, there are moments that will never come back quite the same.',
      'Keep today with a photo and a few lines. As the same day next year, and the year after, gather beside it, you’ll meet again the expressions and feelings you had forgotten.',
    ],
    closing: 'You don’t need to write something wonderful every day. It’s enough that the you of that day remains.',
  },
  '2year-undated': {
    headline: ['Whenever you begin,', 'a year on, the same day is waiting.'],
    body: [
      'Choose your starting month and write the dates yourself. Each page has a first-year and a second-year slot, so a year later you return to the same date and carry on just below.',
      'A photo, a few lines and a few words to remember the day by are enough. With the same day from two years on one page, you can quietly set the you of then beside the you of now.',
    ],
    closing: 'There’s no hurry. The day you begin is this diary’s first year.',
  },
  '3year-undated': {
    headline: ['Three years at your own pace,', 'a record that returns to the same day.'],
    body: [
      'Start in any month you like and write the dates and years yourself. Entries for the same date build up in turn in the first-, second- and third-year slots of one page.',
      'Each year, come back to that day, read what you wrote before and add a new story just below. A photo and a few words will link three years of time.',
    ],
    closing: 'The day you open it again, your earlier sentences will be there to greet you.',
  },
  '4year-undated': {
    headline: ['For four years,', 'a place to come back to yourself on the same day.'],
    body: [
      'An undated diary where you write the starting month, the dates and the years yourself. Each page has four slots, from the first year to the fourth, so entries for the same date gather in order.',
      'Each year, leave a photo, a few words for the photo and a short note. By the time you fill the fourth slot, the you in the first may feel a little unfamiliar, and dear.',
    ],
    closing: 'Empty days are fine. The space will stay just as it is until you come back.',
  },
  '5year-undated': {
    headline: ['Five years of the same day,', 'from a day you choose.'],
    body: [
      'It doesn’t have to be the new year. In the month you want to begin, write the dates and years, and continue the same date in turn across the first- to fifth-year slots of one page.',
      'A small photo and a few lines are enough. When you open a page after five years, the time you’ve built up on that date will be there at a glance.',
    ],
    closing: 'It’s fine to write now and then. The days that remain will add up to five years that are yours alone.',
  },
};

function enFeatures(g: DiaryPreviewGroup): DiaryIntro['features'] {
  const years = yearsOf(g);
  const last = { title: 'A last page to look back', text: `It closes with the ${enClosing(g)} reflection page.` };
  const photo = { title: 'A photo and a few words', text: enSingleDay };
  switch (kindOf(g)) {
    case 'six': return [
      { title: 'Six months, a page a day', text: `31 pages a month, ${recordPages(g)} in all. You write the starting month and the dates yourself.` },
      photo, last,
    ];
    case 'yearDated': return [
      { title: `${recordPages(g)} days of ${g.yearFrom}`, text: 'A page a day from 1 January to 31 December, with the date and weekday printed.' },
      photo, last,
    ];
    case 'yearUndated': return [
      { title: 'Start in any month', text: `31 pages a month for twelve months, ${recordPages(g)} pages. You write the starting month and the dates yourself.` },
      photo, last,
    ];
    case 'multiDated': return [
      { title: `The same day across ${enWord[years]} years, on one page`, text: `One page per date, with the date and weekday printed in each slot from ${g.yearFrom} to ${g.yearTo}.` },
      { title: 'One slot a year', text: enSlot(years) },
      { title: '29 February included', text: `Only the ${enList(leapYears(g))} slot has space to write; the other years’ slots carry a note that the date doesn’t exist that year.` },
    ];
    case 'multiUndated': return [
      { title: `The same date for ${enWord[years]} years, on one page`, text: `From year 1 to year ${years}, write the year in each slot yourself and carry on.` },
      { title: 'Start in any month', text: '31 pages a month for twelve months. You write the starting month and the dates yourself.' },
      { title: 'One slot a year', text: enSlot(years) },
    ];
  }
}

function enSummary(g: DiaryPreviewGroup): string[] {
  const duration = g.months % 12 === 0 ? enYears(g.months / 12) : `${g.months} months`;
  const period = !g.dated ? 'Undated · write your own dates'
    : g.yearFrom === g.yearTo ? `Dated · January–December ${g.yearFrom}` : `Dated · January ${g.yearFrom}–December ${g.yearTo}`;
  return [period, duration, 'Digital diary PDF'];
}

function enContents(g: DiaryPreviewGroup): DiaryContentItem[] {
  const kind = kindOf(g);
  const years = yearsOf(g);
  const n = recordPages(g);
  const months = enWord[monthsShown(g)];
  const pagesLabel = `${n} record pages`;
  const undatedStart = `A how-to page, a contents page for writing the starting year and month of each of the ${months} months, and a ${EN.startMind} space. The first page of each month has a ${EN.keep} space.`;
  const datedStart = (span: string) => `A how-to page, a January–December contents page${span} and a ${EN.startMind} space. The first page of each month has a date index and a ${EN.keep} space.`;
  const undatedDaily = `A date (year, month, day) space, a ${EN.record} line, a ${EN.picture} photo space and a ${EN.remember} line. ${EN.photoNote}`;
  const end = `A ${enClosing(g)} reflection page and notes on using the diary.`;
  return mapContents(g, (id) => {
    if (id === 'navigation') return ['Getting around', EN.navigation];
    if (id === 'end') return ['At the end', end];
    switch (kind) {
      case 'six':
      case 'yearUndated':
        if (id === 'pages') return [pagesLabel, kind === 'six'
          ? `31 for each of ${months} months, and you write the dates yourself. Leave pages blank for short months or days you rested.`
          : `31 for each of ${months} months, and you write the dates yourself. Start in any month you like and leave any spare pages blank.`];
        if (id === 'daily') return ['A page a day', undatedDaily];
        if (id === 'start') return ['At the start', undatedStart];
        return null;
      case 'yearDated':
        if (id === 'pages') return [pagesLabel, `One page a day from 1 January to 31 December ${g.yearFrom}, with the date and weekday already printed.`];
        if (id === 'daily') return ['A page a day', `A ${EN.record} line, a ${EN.picture} photo space and a ${EN.remember} line. ${EN.photoNote}`];
        if (id === 'start') return ['At the start', datedStart(' (showing the number of days in each month)')];
        return null;
      case 'multiDated':
        if (id === 'pages') return [pagesLabel, `One page for each date from 1 January to 31 December. Each page has ${enWord[years]} slots for that date, ${g.yearFrom} to ${g.yearTo}, in order from the top, and every slot has its actual date and weekday printed.`];
        if (id === 'daily') return ['One slot a year', `${enCap(enSlotParts(years))}. ${EN.photoNote}`];
        if (id === 'start') return ['At the start', datedStart(` for ${g.yearFrom}–${g.yearTo}`)];
        if (id === 'leap') {
          const leap = enList(leapYears(g));
          const noLeap = noLeapYears(g);
          return ['29 February', `This page has space to write only in the ${leap} slot; the ${enList(noLeap)} ${noLeap.length === 1 ? 'slot carries' : 'slots carry'} only a note that there is no 29 February that year.`];
        }
        return null;
      case 'multiUndated':
        if (id === 'pages') return [pagesLabel, `31 for each of twelve months. On each page you continue the same date for ${enWord[years]} years, from year 1 to year ${years}. You write the dates and years yourself, and start in any month you like.`];
        if (id === 'daily') return ['One slot a year', `A space for the year, ${enSlotParts(years)}. ${EN.photoNote}`];
        if (id === 'start') return ['At the start', undatedStart];
        return null;
    }
  });
}

function enPages(g: DiaryPreviewGroup): DiaryPageCopy[] {
  const kind = kindOf(g);
  const years = yearsOf(g);
  const ed = enEdition(g);
  const n = recordPages(g);
  const months = enWord[monthsShown(g)];
  const from = g.yearFrom ?? 0;
  const to = g.yearTo ?? from;
  const closing = enClosing(g);
  const lastPage: PageText = {
    title: enClosingGloss(g),
    caption: g.dated
      ? 'A reflection page after 31 December, for the moments you want to reread and how you feel now.'
      : 'A reflection page at the end, for the moments you want to reread and how you feel now.',
    alt: `${ed} final reflection page: the ${closing} title and writing lines`,
  };
  const undatedIndex: PageText = {
    title: 'First month · record-number index',
    caption: `Tap a record number from 01 to 31 to open that page. The ${tabs(g)} tabs on the right take you to other months.`,
    alt: `${ed} first-month index: year and month spaces, number buttons 01–31, tabs ${tabs(g)} on the right${kind === 'multiUndated' ? '' : `, and a ${EN.keep} line`}`,
  };
  const undatedContents: PageText = {
    title: kind === 'multiUndated' ? 'Twelve months · contents' : `${enCap(months)} months of records · contents`,
    caption: `A contents page for writing the starting year and month of the first to the ${kind === 'six' ? 'sixth' : 'twelfth'} month. Tap a month to go to it${kind === 'six' ? `; below it is a ${EN.startMind} space` : ''}.`,
    alt: `${ed} contents page: boxes for the first to ${kind === 'six' ? 'sixth' : 'twelfth'} months with “20__년 __월” (year, month) spaces, and a ${EN.startMind} line`,
  };
  const datedIndex = (extra: string): PageText => ({
    title: 'January · date index',
    caption: `Tap a date from 1 to 31 to open that day’s page${extra}. The 01–12 tabs on the right take you to other months.`,
    alt: `${ed} January index: date buttons 01–31, month tabs 01–12 on the right, and a ${EN.keep} line`,
  });
  return mapPages(g, (role) => {
    if (role === 'last') return lastPage;
    switch (kind) {
      case 'six':
      case 'yearUndated':
        if (role === 2) return {
          title: 'How to use',
          caption: `Explains how to write in your starting month and use all ${n} pages, 31 for each of ${months} months. The numbers in each month are record page numbers, not dates.`,
          alt: `${ed} how-to page with five points: writing your starting month, words and photos, 31 pages a month, moving with tabs, using links`,
        };
        if (role === 3) return undatedContents;
        if (role === 4) return undatedIndex;
        if (role === 5) return {
          title: 'Today’s record',
          caption: kind === 'six'
            ? `A page a day, with a space to write the date yourself, lines for writing, a ${EN.picture} space for one photo and a ${EN.remember} line.`
            : `A page a day, with a space to write the date yourself, lines for writing, a space for one photo and a ${EN.remember} line.`,
          alt: `${ed} ${EN.record} page: date space, writing lines, photo space and a ${EN.remember} line`,
        };
        return null;
      case 'yearDated': {
        const wd = weekday(from, 1, 1);
        if (role === 2) return {
          title: 'How to use',
          caption: `Explains how to use the ${n} pages, dated with weekdays from 1 January to 31 December ${from}, how to add photos and how to move with the tabs.`,
          alt: `${ed} how-to page with five points: following the dates, words and photos, ${n} pages one a day, moving with tabs, using links`,
        };
        if (role === 3) return {
          title: `Records of ${from} · contents`,
          caption: `A January–December contents page. Each month shows its number of days (February has ${isLeap(from) ? 29 : 28}); tap a month to go to it.`,
          alt: `${ed} contents page: January–December boxes with the days in each month, and a ${EN.startMind} line`,
        };
        if (role === 4) return datedIndex('');
        if (role === 5) return {
          title: `${enWeekday[wd]} 1 January ${from}`,
          caption: `A page a day with the date and weekday already printed. It has lines for writing, a space for one photo and a ${EN.remember} line.`,
          alt: `${ed} page for 1 January: “${from}년 1월 1일 ${koWeekday[wd]}요일” (${enWeekday[wd]} 1 January ${from}), writing lines, photo space and a ${EN.remember} line`,
        };
        return null;
      }
      case 'multiDated': {
        const leap = leapYears(g);
        const noLeap = noLeapYears(g);
        if (role === 2) return {
          title: 'How to use',
          caption: `Explains how to gather the same date from ${from} to ${to} on one page, how to leave words and a photo each year, how leap years are handled and how to move with the tabs.`,
          alt: `${ed} how-to page with five points: the same date on one page, one photo each year, every leap day included, moving with tabs, using links`,
        };
        if (role === 3) return {
          title: `Records of ${from}–${to} · contents`,
          caption: 'A January–December contents page. Each month shows its number of dates (February runs to the 29th); tap a month to go to it.',
          alt: `${ed} contents page: January–December boxes with the dates in each month, and a ${EN.startMind} line`,
        };
        if (role === 4) return datedIndex(`, with all ${enWord[years]} years’ entries together`);
        if (role === 5) return {
          title: '1 January · the same day, year by year',
          caption: `1 January for each year from ${from} to ${to}, with its weekday, in order from the top. Each year has ${enSlotParts(years)}.`,
          alt: `${ed} page for 1 January: ${years} slots for 1 January from ${from} to ${to}, each with a photo space and lines for the record`,
        };
        if (role === 65) {
          const leapDays = leap.map((y) => `${enWeekday[weekday(y, 2, 29)]} 29 February ${y}`);
          return {
            title: '29 February · leap year',
            caption: `Only the ${enList(leap)} slot has space to write; the ${enList(noLeap)} ${noLeap.length === 1 ? 'slot carries' : 'slots carry'} only the note ${enQ('이 날짜가 있는 해의 칸에 기록해주세요', 'Please write in the slot for a year that has this date')}.`,
            alt: `${ed} page for 29 February: a writing slot for ${enList(leapDays)}, and notes that ${enList(noLeap)} ${noLeap.length === 1 ? 'has' : 'have'} no 29 February`,
          };
        }
        return null;
      }
      case 'multiUndated':
        if (role === 2) return {
          title: 'How to use',
          caption: `Explains how to write in your starting month and continue the same date on one page for ${enWord[years]} years in turn. There are 31 pages a month; leave any spare pages blank.`,
          alt: `${ed} how-to page with five points: it’s fine to start in any month, the same date on one page, words and a photo each year, moving with tabs, using links`,
        };
        if (role === 3) return undatedContents;
        if (role === 4) return undatedIndex;
        if (role === 5) return {
          title: 'The same day, year by year',
          caption: `Write the date (month and day), then the year in each slot from year 1 to year ${years}, continuing the same date. Each slot has ${enSlotParts(years)}.`,
          alt: `${ed} record page: a date space and ${years} slots, year 1 to year ${years}, each with a year space, a photo space and lines for the record`,
        };
        return null;
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Japanese (です・ます; 日付入り = dated, フリー日付 = undated)

const jaQ = (ko: string, gloss: string) => `「${ko}」（${gloss}）`;
const jaWeekday = ['日', '月', '火', '水', '木', '金', '土'] as const;
const jaList = (items: readonly number[]) => `${items.join('・')}年`;

const JA = {
  record: jaQ('오늘의 기록', '今日の記録'),
  remember: jaQ('이날을 기억할 한마디', 'この日を覚えておくひとこと'),
  picture: jaQ('오늘의 한 장', '今日の一枚'),
  photoWord: jaQ('사진 한마디', '写真にひとこと'),
  startMind: jaQ('시작할 때의 마음', '始めるときの気持ち'),
  keep: jaQ('이달에 남기고 싶은 것', '今月残したいこと'),
  photoNote: '写真は、ノートアプリの画像挿入機能を使ってご自身で入れます。',
  navigation: '目次、月ごとの日付目次、右側の月タブ、下部の目次・今月・前へ・次へのリンクで、ページを行き来できます。リンクの開き方は、PDFを開くアプリによって異なる場合があります。',
};
const jaClosingGloss = (g: DiaryPreviewGroup) => (g.months === 6 ? '6か月を過ごした私へ' : `${yearsOf(g)}年を過ごした私へ`);
const jaClosing = (g: DiaryPreviewGroup) => jaQ(closingTitle(g), jaClosingGloss(g));
const jaSingleDay = `${JA.picture}の写真欄、${JA.record}の欄、${JA.remember}の欄があります。`;
const jaSlotParts = (years: number) => (years <= 3 ? `写真1枚の欄、${JA.record}の欄、${JA.remember}の欄`
  : years === 4 ? `写真1枚の欄、${JA.record}の欄、写真の下の${JA.photoWord}の欄`
    : `小さな写真1枚の欄と${JA.record}の欄`);
const jaSlot = (years: number) => (years <= 3 ? `写真1枚の欄と${JA.record}の欄、${JA.remember}の欄があります。`
  : years === 4 ? `写真1枚の欄と${JA.photoWord}の欄、${JA.record}の欄があります。`
    : `小さな写真1枚の欄と${JA.record}の欄があります。`);
const jaEdition = (g: DiaryPreviewGroup) => {
  const kind = kindOf(g);
  return kind === 'six' ? '6か月・フリー日付' : kind === 'yearDated' ? `1年・${g.yearFrom}年日付入り`
    : kind === 'yearUndated' ? '1年・フリー日付' : `${yearsOf(g)}年・${g.dated ? '日付入り' : 'フリー日付'}`;
};

const jaIntroCopy: Readonly<Record<string, DiaryIntroCopy>> = {
  '6month-undated': {
    headline: ['大きな決意はなくても、', '6か月、そばに置くだけで。'],
    body: [
      '毎日何かを成し遂げなくても大丈夫です。今日見た空や、長く心に残った考えがひとつあれば、1ページを埋めるには十分です。',
      '始める月はご自身で決めて、日付もその日ごとに書き込めば大丈夫です。お休みした日のページは、そのまま空けておいてかまいません。',
    ],
    closing: '6か月後、最後のページで、ここまで歩いてきた自分にひとこと声をかけてみてください。',
  },
  '1year-dated-2027': {
    headline: ['2027年、', '自分だけが知る', '小さな瞬間で満たす1年。'],
    body: [
      '1月1日（金）から12月31日まで、日付と曜日が入ったページが、1日に1ページずつ待っています。',
      '写真を1枚置いて、その日を覚えておくひとことを書いてみてください。何でもない火曜日も、1年が終わる頃には、あなたらしい物語になっているはずです。',
    ],
    closing: 'すべての日を埋めなくても大丈夫です。残した日々が集まって、あなたの2027年になるのですから。',
  },
  '1year-undated': {
    headline: ['準備ができた日が、', 'あなたの最初のページです。'],
    body: [
      '新しい年まで待たなくても大丈夫です。始めたい月を書き込み、最初のページに今日の日付を書いて、書き始めてください。',
      '1日1ページに、写真1枚と数行のことば、その日を覚えておくひとことを残してみてください。12か月が過ぎれば、あなただけの1年が1冊にまとまります。',
    ],
    closing: 'ゆっくり始めても大丈夫です。もう一度開いた日から、続きを書けばいいのですから。',
  },
  '2year-dated-2027-2028': {
    headline: ['今年の今日の下に、', '来年の今日が並びます。'],
    body: [
      '2027年のある日の記録のすぐ下の欄に、2028年の同じ日を書くことになります。1ページの中で、2年分の同じ日付が出会います。',
      'あの頃の自分が何に心を向けていたのか、1年のあいだに何が変わったのか。写真1枚と短い記録があれば、小さな変化も見逃さずにいられます。',
    ],
    closing: '2年後に開いてみると、同じ日付が少し違う表情で残っているはずです。',
  },
  '3year-dated-2027-2029': {
    headline: ['同じ日付を3度めぐりながら、', '少しずつ変わっていく自分に出会う。'],
    body: [
      '1ページに、2027年から2029年までの同じ日が上から順に並んでいます。書くたびに、去年の今日がすぐ上から語りかけてきます。',
      '写真1枚、数行の記録、その日を覚えておくひとこと。大げさでなくても、3年分が重なれば、季節のようにめぐる自分の心の模様が見えてきます。',
    ],
    closing: '空欄があっても大丈夫です。残した日々だけでも、十分にうれしい再会になるはずですから。',
  },
  '4year-dated-2027-2030': {
    headline: ['4度めぐる同じ日、', 'そのあいだに育った私の物語。'],
    body: [
      '2027年から2030年まで、同じ日付の記録が1ページの4つの欄に集まります。今日を書いているあいだ、過ぎた年の今日もそばに開かれています。',
      '毎年、写真1枚とその写真に添えるひとこと、そして短い記録を残してみてください。同じ日付の上に重なった4年が、静かにあなたの変化を見せてくれるはずです。',
    ],
    closing: '毎日すべてを書かなくても大丈夫です。振り返りたい日に開けば、ちゃんとその場所にありますから。',
  },
  '5year-dated-2027-2031': {
    headline: ['今日はふつうの日でも、', '5年後には、きっと懐かしい日。'],
    body: [
      '何を食べたのか、誰と笑ったのか。何もなかったと思う1日にも、二度と同じようには戻らない瞬間があります。',
      '1枚の写真と数行のことばで、今日を残してみてください。来年の同じ日、その次の年の同じ日が並んで重なれば、忘れていた自分の表情や気持ちにまた出会えるはずです。',
    ],
    closing: '毎日すてきな話を書く必要はありません。その日のあなたが残っていれば、それで十分ですから。',
  },
  '2year-undated': {
    headline: ['いつ始めても、', '1年後の同じ日の自分が', '待っています。'],
    body: [
      '始める月を決めて、日付はご自身で書き込みます。1ページに1年目と2年目の欄があるので、1年後に同じ日付へ戻って、そのすぐ下に続きを書くことになります。',
      '写真1枚と数行の記録、その日を覚えておくひとことがあれば十分です。2年分の同じ日が1枚に集まれば、そのあいだの自分を静かに見比べることができます。',
    ],
    closing: '急がなくても大丈夫です。あなたが始めた日から、このダイアリーの1年目が始まります。',
  },
  '3year-undated': {
    headline: ['自分のペースで3年、', '同じ日にまた戻ってくる記録。'],
    body: [
      '好きな月に始めて、日付と年はご自身で書き込みます。1ページの1年目、2年目、3年目の欄に、同じ日付の記録が順に重なっていきます。',
      '毎年その日に戻って前の記録を読み、すぐ下に新しい話を書き足してみてください。写真1枚とひとことが、3年の時間をつないでくれるはずです。',
    ],
    closing: 'もう一度開いた日、過去の自分の文章がうれしそうに迎えてくれるはずです。',
  },
  '4year-undated': {
    headline: ['4年のあいだ、', '同じ日が来るたびに', '自分に戻ってくる場所。'],
    body: [
      '始める月も日付も年も、ご自身で書き込むフリー日付のダイアリーです。1ページに1年目から4年目までの4つの欄があり、同じ日付の記録が順に集まります。',
      '毎年、写真1枚と写真へのひとこと、短い記録を残してみてください。4つ目の欄を埋める頃には、最初の欄の自分が少し見慣れなくて、それでいて愛おしく感じられるはずです。',
    ],
    closing: '書かない日があっても大丈夫です。戻ってくるまで、その場所はそのまま残っていますから。',
  },
  '5year-undated': {
    headline: ['5年分の同じ日を、', '自分で決めた日から。'],
    body: [
      '新しい年でなくても大丈夫です。始めたい月に日付と年を書き込み、1ページの1年目から5年目の欄に、同じ日付を順に書き継いでいきます。',
      '小さな写真1枚と数行の記録があれば十分です。5年が過ぎて1枚を開けば、同じ日付の上に重なった時間がひと目で見渡せるはずです。',
    ],
    closing: 'とびとびに書いても大丈夫です。残った日々が集まって、あなただけの5年になるのですから。',
  },
};

function jaFeatures(g: DiaryPreviewGroup): DiaryIntro['features'] {
  const years = yearsOf(g);
  const last = { title: '振り返る最後のページ', text: `${jaClosing(g)}という振り返りのページで締めくくります。` };
  const photo = { title: '写真1枚とひとこと', text: jaSingleDay };
  switch (kindOf(g)) {
    case 'six': return [
      { title: '6か月、1日1ページ', text: `1か月31ページずつ、全${recordPages(g)}ページ。始める月と日付はご自身で書き込みます。` },
      photo, last,
    ];
    case 'yearDated': return [
      { title: `${g.yearFrom}年の${recordPages(g)}日`, text: '1月1日から12月31日まで、日付と曜日が入った1日1ページです。' },
      photo, last,
    ];
    case 'yearUndated': return [
      { title: '好きな月から始められる', text: `1か月31ページずつ12か月、全${recordPages(g)}ページ。始める月と日付はご自身で書き込みます。` },
      photo, last,
    ];
    case 'multiDated': return [
      { title: `1ページに${years}年分の同じ日`, text: `日付ごとに1ページ。${g.yearFrom}〜${g.yearTo}年の欄それぞれに、日付と曜日が入っています。` },
      { title: '毎年ひとつの欄', text: jaSlot(years) },
      { title: '2月29日もきちんと', text: `記入スペースがあるのは${jaList(leapYears(g))}の欄だけで、ほかの年の欄にはその日がないという案内があります。` },
    ];
    case 'multiUndated': return [
      { title: `1ページに同じ日付を${years}年分`, text: `1年目から${years}年目まで、欄ごとに年をご自身で書き込んで書き継ぎます。` },
      { title: '好きな月から始められる', text: '1か月31ページずつ12か月。始める月と日付はご自身で書き込みます。' },
      { title: '毎年ひとつの欄', text: jaSlot(years) },
    ];
  }
}

function jaSummary(g: DiaryPreviewGroup): string[] {
  const duration = g.months % 12 === 0 ? `${g.months / 12}年` : `${g.months}か月`;
  const period = !g.dated ? 'フリー日付・日付はご自身で記入'
    : g.yearFrom === g.yearTo ? `日付入り・${g.yearFrom}年1月〜12月` : `日付入り・${g.yearFrom}年1月〜${g.yearTo}年12月`;
  return [period, duration, 'デジタルダイアリー（PDF）'];
}

function jaContents(g: DiaryPreviewGroup): DiaryContentItem[] {
  const kind = kindOf(g);
  const years = yearsOf(g);
  const n = recordPages(g);
  const months = monthsShown(g);
  const pagesLabel = `記録ページ（全${n}ページ）`;
  const undatedStart = `使い方のページ、${months}か月それぞれの始まりの年・月を書き込む目次と${JA.startMind}の欄。各月の最初のページに${JA.keep}の欄。`;
  const datedStart = (span: string) => `使い方のページ、${span}1月〜12月の目次${kind === 'yearDated' ? '（月ごとの日数つき）' : ''}と${JA.startMind}の欄。各月の最初のページに日付目次と${JA.keep}の欄。`;
  const undatedDaily = `日付（年・月・日）の欄、${JA.record}の欄、${JA.picture}の写真欄、${JA.remember}の欄。${JA.photoNote}`;
  const end = `${jaClosing(g)}という振り返りのページと、ご利用案内。`;
  return mapContents(g, (id) => {
    if (id === 'navigation') return ['ページの移動', JA.navigation];
    if (id === 'end') return ['最後に', end];
    switch (kind) {
      case 'six':
      case 'yearUndated':
        if (id === 'pages') return [pagesLabel, kind === 'six'
          ? `${months}か月分、1か月31ページずつ用意されていて、日付はご自身で書き込みます。日数の少ない月の余ったページや、お休みした日のページは空けておきます。`
          : `${months}か月分、1か月31ページずつ用意されていて、日付はご自身で書き込みます。好きな月に始めて、余ったページは空けておきます。`];
        if (id === 'daily') return ['1日1ページ', undatedDaily];
        if (id === 'start') return ['はじめに', undatedStart];
        return null;
      case 'yearDated':
        if (id === 'pages') return [pagesLabel, `${g.yearFrom}年1月1日から12月31日まで1日1ページで、日付と曜日があらかじめ入っています。`];
        if (id === 'daily') return ['1日1ページ', `${JA.record}の欄、${JA.picture}の写真欄、${JA.remember}の欄。${JA.photoNote}`];
        if (id === 'start') return ['はじめに', datedStart('')];
        return null;
      case 'multiDated':
        if (id === 'pages') return [pagesLabel, `1月1日から12月31日まで日付ごとに1ページで、1ページに${g.yearFrom}〜${g.yearTo}年の同じ日付の欄が上から順に${years}つあります。欄ごとに実際の日付と曜日が入っています。`];
        if (id === 'daily') return ['毎年ひとつの欄', `${jaSlotParts(years)}。${JA.photoNote}`];
        if (id === 'start') return ['はじめに', datedStart(`${g.yearFrom}〜${g.yearTo}年の`)];
        if (id === 'leap') return ['2月29日', `このページで記入スペースがあるのは${jaList(leapYears(g))}の欄だけで、${jaList(noLeapYears(g))}の欄には、その年に2月29日がないという案内だけがあります。`];
        return null;
      case 'multiUndated':
        if (id === 'pages') return [pagesLabel, `12か月分、1か月31ページずつで、1ページに同じ日付を1年目から${years}年目まで${years}年分書き継ぎます。日付と年はご自身で書き込み、好きな月に始められます。`];
        if (id === 'daily') return ['毎年ひとつの欄', `年の記入欄、${jaSlotParts(years)}。${JA.photoNote}`];
        if (id === 'start') return ['はじめに', undatedStart];
        return null;
    }
  });
}

function jaPages(g: DiaryPreviewGroup): DiaryPageCopy[] {
  const kind = kindOf(g);
  const years = yearsOf(g);
  const ed = jaEdition(g);
  const n = recordPages(g);
  const months = monthsShown(g);
  const from = g.yearFrom ?? 0;
  const to = g.yearTo ?? from;
  const closing = jaClosing(g);
  const lastPage: PageText = {
    title: jaClosingGloss(g),
    caption: g.dated
      ? '12月31日のあとに、読み返したい瞬間と今の気持ちを書く振り返りのページです。'
      : '最後に、読み返したい瞬間と今の気持ちを書く振り返りのページです。',
    alt: `${ed}の最後の振り返りページ：${closing}というタイトルと筆記欄`,
  };
  const undatedIndex: PageText = {
    title: '1か月目・記録番号の目次',
    caption: `01〜31の記録番号をタップすると、その記録ページが開きます。右側の${tabs(g).replace('–', '〜')}タブでほかの月へ移動します。`,
    alt: `${ed}の1か月目の目次：年と月の記入欄、01〜31の番号ボタン、右側の${tabs(g).replace('–', '〜')}タブ${kind === 'multiUndated' ? '' : `、${JA.keep}の欄`}`,
  };
  const undatedContents: PageText = {
    title: kind === 'multiUndated' ? '12か月・目次' : `${months}か月の記録・目次`,
    caption: `1か月目から${months}か月目まで、始まりの年と月を書き込む目次です。月をタップするとその月へ移動します。${kind === 'six' ? `下には${JA.startMind}の欄があります。` : ''}`,
    alt: `${ed}の目次ページ：1か月目〜${months}か月目の欄と「20__년 __월」（年・月）の記入欄、${JA.startMind}の欄`,
  };
  const datedIndex = (extra: string): PageText => ({
    title: '1月・日付目次',
    caption: `1〜31日の日付をタップすると、${extra}その日のページが開きます。右側の01〜12タブでほかの月へ移動します。`,
    alt: `${ed}の1月の目次：01〜31の日付ボタン、右側の01〜12の月タブ、${JA.keep}の欄`,
  });
  return mapPages(g, (role) => {
    if (role === 'last') return lastPage;
    switch (kind) {
      case 'six':
      case 'yearUndated':
        if (role === 2) return {
          title: '使い方',
          caption: `始める月をご自身で書き込み、${months}か月のあいだ1か月31ページずつ、全${n}ページを使う方法を案内しています。各月の数字は日付ではなく、記録ページの番号です。`,
          alt: `${ed}の使い方ページ：始める月の書き込み、文章と写真、1か月31ページ、タブでの移動、リンクの使い方の5項目`,
        };
        if (role === 3) return undatedContents;
        if (role === 4) return undatedIndex;
        if (role === 5) return {
          title: '今日の記録',
          caption: kind === 'six'
            ? `日付をご自身で書き込み、文章を書く欄、写真を1枚置く${JA.picture}の欄、${JA.remember}の欄がある1日1ページです。`
            : `日付をご自身で書き込み、文章を書く欄、写真1枚の欄、${JA.remember}の欄がある1日1ページです。`,
          alt: `${ed}の${JA.record}ページ：日付の記入欄、筆記欄、写真欄、${JA.remember}の欄`,
        };
        return null;
      case 'yearDated': {
        const wd = weekday(from, 1, 1);
        if (role === 2) return {
          title: '使い方',
          caption: `${from}年1月1日から12月31日まで、日付と曜日が入った${n}ページの使い方と、写真の入れ方、タブでの移動を案内しています。`,
          alt: `${ed}の使い方ページ：日付に沿った記録、文章と写真、1日1ページで${n}ページ、タブでの移動、リンクの使い方の5項目`,
        };
        if (role === 3) return {
          title: `${from}年の記録・目次`,
          caption: `1月〜12月の目次です。月ごとに日数が表示され（2月は${isLeap(from) ? 29 : 28}日）、タップするとその月へ移動します。`,
          alt: `${ed}の目次ページ：1月〜12月の欄と各月の日数、${JA.startMind}の欄`,
        };
        if (role === 4) return datedIndex('');
        if (role === 5) return {
          title: `${from}年1月1日（${jaWeekday[wd]}）`,
          caption: `日付と曜日があらかじめ入った1日1ページです。文章を書く欄、写真1枚の欄、${JA.remember}の欄があります。`,
          alt: `${ed}の1月1日のページ：「${from}년 1월 1일 ${koWeekday[wd]}요일」（${from}年1月1日 ${jaWeekday[wd]}曜日）、筆記欄、写真欄、${JA.remember}の欄`,
        };
        return null;
      }
      case 'multiDated': {
        const leap = leapYears(g);
        const noLeap = noLeapYears(g);
        if (role === 2) return {
          title: '使い方',
          caption: `1ページに${from}〜${to}年の同じ日付をまとめて書く方法、毎年文章と写真を1枚ずつ残す方法、うるう年の扱い、タブでの移動を案内しています。`,
          alt: `${ed}の使い方ページ：同じ日付を1ページに、毎年写真を1枚ずつ、うるう年も漏れなく、タブでの移動、リンクの使い方の5項目`,
        };
        if (role === 3) return {
          title: `${from}〜${to}年の記録・目次`,
          caption: '1月〜12月の目次です。月ごとに日付の数が表示され（2月は29日まで）、タップするとその月へ移動します。',
          alt: `${ed}の目次ページ：1月〜12月の欄と各月の日付の数、${JA.startMind}の欄`,
        };
        if (role === 4) return datedIndex(`${years}年分の記録がそろった`);
        if (role === 5) return {
          title: '1月1日・同じ日の記録',
          caption: `${from}〜${to}年の1月1日が、曜日とともに上から順に並んでいます。毎年の欄に、${jaSlotParts(years)}があります。`,
          alt: `${ed}の1月1日のページ：${from}年から${to}年までの1月1日の欄が${years}つ、欄ごとに写真欄と記録欄`,
        };
        if (role === 65) return {
          title: '2月29日・うるう年',
          caption: `記入スペースがあるのは${jaList(leap)}の欄だけで、${jaList(noLeap)}の欄には${jaQ('이 날짜가 있는 해의 칸에 기록해주세요', 'この日付がある年の欄に書いてください')}という案内だけがあります。`,
          alt: `${ed}の2月29日のページ：${leap.map((y) => `${y}年2月29日（${jaWeekday[weekday(y, 2, 29)]}）`).join('・')}の記入欄と、${jaList(noLeap)}には2月29日がないという案内`,
        };
        return null;
      }
      case 'multiUndated':
        if (role === 2) return {
          title: '使い方',
          caption: `始める月をご自身で書き込み、1ページに同じ日付を${years}年にわたって順に書き継ぐ方法を案内しています。1か月31ページで、余ったページは空けておきます。`,
          alt: `${ed}の使い方ページ：どの月から始めても大丈夫、同じ日付を1ページに、毎年文章と写真、タブでの移動、リンクの使い方の5項目`,
        };
        if (role === 3) return undatedContents;
        if (role === 4) return undatedIndex;
        if (role === 5) return {
          title: '同じ日の記録',
          caption: `日付（月・日）を書き込み、1年目から${years}年目まで欄ごとに年を書いて、同じ日付を書き継ぎます。欄ごとに${jaSlotParts(years)}があります。`,
          alt: `${ed}の記録ページ：日付の記入欄と1年目〜${years}年目の${years}つの欄、欄ごとに年の記入欄、写真欄と記録欄`,
        };
        return null;
    }
  });
}

// ---------------------------------------------------------------------------------------------------------------

function introFor(copyTable: Readonly<Record<string, DiaryIntroCopy>>, features: (g: DiaryPreviewGroup) => DiaryIntro['features'],
  summary: (g: DiaryPreviewGroup) => string[]) {
  return (group: DiaryPreviewGroup): DiaryIntro | null => {
    const copy = diaryIntroCopy[group.key] ? copyTable[group.key] : undefined; // only where reviewed Korean copy exists
    return copy ? { key: group.key, ...copy, features: features(group), summary: summary(group) } : null;
  };
}

export const diaryCopy: Record<'en' | 'ja', DiaryLocaleCopy> = {
  en: { intro: introFor(enIntroCopy, enFeatures, enSummary), contents: enContents, pages: enPages },
  ja: { intro: introFor(jaIntroCopy, jaFeatures, jaSummary), contents: jaContents, pages: jaPages },
};
