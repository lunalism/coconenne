// Filename-assisted product classification for Studio registration. Pure and deterministic: it reads
// only the file name (never the current date, upload time or file modification time), never renames
// or changes files, and only *suggests*. Anything unrecognised or ambiguous is left blank and reported
// as 확인 필요; the operator confirms every value and mapping before saving, and the server action and
// the database validate the final values again. URLs are never derived from file names.
import { emptyDetails, productDetails, type CategoryKind, type DetailField } from './products.ts';

export type CategoryRef = { code: string; kind: CategoryKind; status?: 'active' | 'archived' };
export type SuggestField = 'category' | DetailField;
export type Suggestion = {
  file: string;
  /** Suggested values as form text; a field is absent when the name says nothing (or something unclear). */
  values: Partial<Record<SuggestField, string>>;
  /** What was recognised, in words, for the review table. */
  notes: string[];
  /** 확인 필요: what could not be used, and why. */
  warnings: string[];
};

// Words that name a category. A category code itself always counts (e.g. "diary", or a code added later).
const aliases: Record<string, string> = {
  다이어리: 'diary', ダイアリー: 'diary', 日記: 'diary', 手帳: 'diary',
  손글씨: 'handwriting', 바른글씨: 'handwriting', 美文字: 'handwriting', bimoji: 'handwriting',
  폰트: 'font', フォント: 'font',
};
const datedWords = new Set(['dated', '날짜형', '날짜있음', '日付あり']);

// Colour names that contain a separator or digits (DEC-067). Kept whole so that “aqua_2027” is one colour and its
// 2027 is never read as a year, and “dusty_blue” is not two leftover words.
const compoundColours = ['dusty_blue', 'rose_beige', 'aqua_2027'];
const compoundColourPattern = new RegExp(`(?<![a-z0-9])(${compoundColours.map((name) => name.replace('_', '[_ -]')).join('|')})(?![a-z0-9])`, 'g');

/**
 * The owner's diary files (session 38 inventory): coconenne_<N>year|6month_<dated_YYYY[_YYYY]|undated>_photo_<colour>.
 * No category word, so the shape itself is the evidence; anything that does not match exactly goes through
 * the general rules instead.
 */
const seriesPattern = /^coconenne_(\d{1,2})(year|month)_(?:dated_(\d{4})(?:_(\d{4}))?|undated)_photo_([a-z]+(?:_[a-z0-9]+)?)$/;
const undatedWords = new Set(['undated', '만년', '만년형', '날짜없음', '日付なし']);

/** Strips folders and the extension; NFKC (full-width digits), lower case, one dash and range style. */
function normalise(name: string) {
  const base = name.split(/[\\/]/).pop() ?? name;
  return base.replace(/\.(pdf|jpe?g|png|webp)$/i, '').normalize('NFKC').toLowerCase().trim()
    .replace(/[–—]/g, '-').replace(/[〜～]/g, '~');
}

/**
 * Turns a name into tokens. Hyphens inside dates (2027-01, 2027-2031, 27-01), "month-01" and the
 * existing "bimoji-monthly-01" are kept together; everything else splits on _ - . , + and spaces.
 */
function tokens(name: string) {
  const protectedName = name
    .replace(compoundColourPattern, (match) => `colour#${compoundColours.indexOf(match.replace(/[ -]/, '_'))}`)
    .replace(/bimoji-monthly-(\d{1,2})(?!\d)/g, 'bimojimonthly:$1')
    .replace(/month-(\d{1,2})(?!\d)/g, 'month:$1')
    .replace(/(?<!\d)(\d{4})-(\d{4}|\d{1,2})(?!\d)/g, '$1:$2')
    .replace(/(?<!\d)(\d{2})-(\d{2})(?!\d)/g, '$1:$2')
    .replace(/(?<![\d:~])(\d{4})_(\d{4})(?![\d:~])/g, '$1:$2'); // 2027_2031: a year range, like 2027-2031
  return protectedName.split(/[\s_.,+-]+/).filter(Boolean);
}

type YM = { year: number; month: number };
const plausibleYear = (year: number) => year >= 2000 && year <= 2100;

export function parseFilename(file: string, categories: readonly CategoryRef[]): Suggestion {
  const series = normalise(file).match(seriesPattern);
  if (series) return parseSeries(file, series, categories);
  const values: Suggestion['values'] = {};
  const notes: string[] = [];
  const warnings: string[] = [];
  const active = categories.filter((item) => item.status !== 'archived');
  const known = new Map(active.map((item) => [item.code, item]));

  const found = new Set<string>();
  let flag: 'dated' | 'undated' | 'both' | null = null;
  const durations: number[] = [];
  const yearRanges: [number, number][] = [];
  const monthRanges: [YM, YM][] = [];
  const yearMonths: YM[] = [];
  const years: number[] = [];
  const months: number[] = [];
  const unknown: string[] = [];
  const colours: string[] = [];
  const addCategory = (code: string) => { if (known.has(code)) found.add(code); };

  for (const token of tokens(normalise(file))) {
    let m: RegExpMatchArray | null;
    if (known.has(token)) { found.add(token); continue; }
    if ((m = token.match(/^colour#(\d)$/))) { colours.push(compoundColours[Number(m[1])]); continue; }
    if (aliases[token]) { addCategory(aliases[token]); continue; }
    if (datedWords.has(token)) { flag = flag === 'undated' ? 'both' : flag === 'both' ? 'both' : 'dated'; continue; }
    if (undatedWords.has(token)) { flag = flag === 'dated' ? 'both' : flag === 'both' ? 'both' : 'undated'; continue; }
    if ((m = token.match(/^(\d{1,2})(?:y|yr|yrs|year|years|년)$/))) { durations.push(Number(m[1]) * 12); continue; }
    if ((m = token.match(/^(\d{1,2})(?:m|mo|month|months|개월|ヶ月|か月|ヵ月|カ月)$/))) { durations.push(Number(m[1])); continue; }
    if ((m = token.match(/^(\d{4}):(\d{1,2})~(\d{4}):(\d{1,2})$/))) {
      monthRanges.push([{ year: Number(m[1]), month: Number(m[2]) }, { year: Number(m[3]), month: Number(m[4]) }]); continue;
    }
    if ((m = token.match(/^(\d{4})[:~](\d{4})$/))) { yearRanges.push([Number(m[1]), Number(m[2])]); continue; }
    if ((m = token.match(/^(\d{4}):(\d{1,2})$/))) { yearMonths.push({ year: Number(m[1]), month: Number(m[2]) }); continue; }
    if ((m = token.match(/^(\d{2}):(\d{2})$/))) { warnings.push(`‘${token.replace(':', '-')}’: 두 자리 연도는 해석하지 않습니다`); continue; }
    if ((m = token.match(/^(\d{4})$/))) {
      if (plausibleYear(Number(m[1]))) years.push(Number(m[1])); else unknown.push(token);
      continue;
    }
    if ((m = token.match(/^bimojimonthly:(\d{1,2})$/))) { addCategory('handwriting'); months.push(Number(m[1])); continue; }
    if ((m = token.match(/^month:(\d{1,2})$/))) { months.push(Number(m[1])); continue; }
    // Korean/Japanese names often run words together: look inside for category words and "N월(호)/N月(号)".
    if (/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(token)) {
      let rest = token;
      for (const [word, code] of Object.entries(aliases)) if (rest.includes(word)) { addCategory(code); rest = rest.replaceAll(word, ' '); }
      for (const match of rest.matchAll(/(?<!\d)(\d{1,2})\s*(?:월호|월|月号|月)/g)) months.push(Number(match[1]));
      const left = rest.replace(/(?<!\d)(\d{1,2})\s*(?:월호|월|月号|月)/g, ' ').replace(/\s+/g, ' ').trim();
      if (left) unknown.push(left);
      continue;
    }
    unknown.push(token);
  }

  // Category: exactly one, or blank.
  const codes = [...found];
  let kind: CategoryKind | undefined;
  if (codes.length === 1) {
    values.category = codes[0];
    kind = known.get(codes[0])!.kind;
  } else if (codes.length > 1) warnings.push(`분류 후보가 여럿(${codes.join(', ')})이라 비워 둠`);
  else warnings.push('파일 이름에 분류가 없음');

  const diaryHints = flag !== null || durations.length > 0 || yearRanges.length > 0 || monthRanges.length > 0;
  const treatAs: CategoryKind | undefined = kind ?? (diaryHints ? undefined : months.length || yearMonths.length ? 'workbook' : undefined);

  if (treatAs === 'diary') parseDiary();
  else if (treatAs === 'workbook') parseIssue();
  else if (diaryHints || years.length || yearMonths.length || months.length) {
    warnings.push(kind ? '이 분류에는 날짜·기간·월호 정보를 쓰지 않음' : '분류를 알 수 없어 날짜·기간 정보를 쓰지 않음');
  }

  // Words nobody recognised (the colour is taken out first for diaries).
  if (treatAs !== 'diary') unknown.push(...colours);
  if (unknown.length) warnings.push(`알 수 없는 부분: ${unknown.join(', ')}`);
  notes.push(...describe(values));
  return { file, values, notes, warnings };

  function parseDiary() {
    if (months.length) warnings.push('월호 표기는 다이어리에 쓰지 않음');
    if (flag === 'both') warnings.push('dated와 undated가 함께 있어 날짜 형식을 비워 둠');
    else if (flag) values.dated = flag;

    const ranges = monthRanges.length + yearRanges.length + (yearMonths.length === 2 ? 1 : 0) + (yearMonths.length && yearMonths.length !== 2 ? 1 : 0) + (years.length ? 1 : 0);
    if (ranges > 1) warnings.push('날짜 표기가 여럿이라 범위를 비워 둠');
    else if (monthRanges.length || yearMonths.length === 2) {
      const [from, to] = monthRanges[0] ?? [yearMonths[0], yearMonths[1]];
      if (![from.month, to.month].every((month) => month >= 1 && month <= 12)) warnings.push('없는 월이 있어 범위를 비워 둠');
      else if (!plausibleYear(from.year) || !plausibleYear(to.year)) warnings.push('연도는 2000~2100만 씀');
      else if (to.year * 12 + to.month < from.year * 12 + from.month) warnings.push('끝이 시작보다 앞서 범위를 비워 둠');
      else if (to.year > from.year + 10) warnings.push('범위가 10년을 넘어 비워 둠');
      else {
        Object.assign(values, { yearFrom: String(from.year), monthFrom: String(from.month), yearTo: String(to.year), monthTo: String(to.month) });
      }
    } else if (yearMonths.length === 1) warnings.push(`시작 월(${yearMonths[0].year}-${String(yearMonths[0].month).padStart(2, '0')})만 있어 범위를 정할 수 없음`);
    else if (yearMonths.length > 2) warnings.push('연월 표기가 셋 이상이라 범위를 비워 둠');
    else if (yearRanges.length) {
      const [from, to] = yearRanges[0];
      if (!plausibleYear(from) || !plausibleYear(to)) warnings.push('연도는 2000~2100만 씀');
      else if (to < from) warnings.push('끝 연도가 시작 연도보다 앞서 범위를 비워 둠');
      else if (to > from + 10) warnings.push('범위가 10년을 넘어 비워 둠');
      else {
        Object.assign(values, { yearFrom: String(from), yearTo: String(to) });
      }
    } else if (years.length === 1) {
      values.yearFrom = String(years[0]);
    }
    if (values.yearFrom) {
      if (flag === 'undated') { warnings.push('undated인데 날짜 범위가 있어 범위를 비워 둠'); clear(['yearFrom', 'yearTo', 'monthFrom', 'monthTo']); }
      else if (!flag) { values.dated = 'dated'; warnings.push('dated 표기는 없지만 날짜 범위가 있어 ‘날짜 있음’으로 제안'); }
    }

    const distinct = [...new Set(durations)];
    if (distinct.length > 1) warnings.push('기간 표기가 여럿이라 비워 둠');
    else if (distinct.length === 1) {
      if (distinct[0] < 1 || distinct[0] > 60) warnings.push(`기간 ${distinct[0]}개월은 1~60개월 밖이라 비워 둠`);
      else values.duration = String(distinct[0]);
    }
    // Duration must agree with the range; a disagreement is reported, never resolved by guessing.
    if (values.duration && values.yearFrom) {
      const checked = productDetails({ ...emptyDetails, ...pick(['duration', 'dated', 'yearFrom', 'yearTo', 'monthFrom', 'monthTo']) }, 'diary');
      if (checked.issues.some((issue) => issue.field === 'duration')) {
        warnings.push(`${checked.issues.find((issue) => issue.field === 'duration')!.message}: 기간을 비워 둠`);
        clear(['duration']);
      }
    } else if (!values.duration && values.yearFrom && !values.monthFrom) {
      warnings.push('연도 범위만으로는 정확한 개월 수를 알 수 없어 기간을 비워 둠');
    }

    // Colour: a known compound colour name, else by convention the last word (one leftover word, letters only).
    const words = unknown.filter((word) => /^\p{L}+$/u.test(word));
    if (colours.length > 1 || (colours.length === 1 && words.length)) {
      warnings.push(`색상 후보가 여럿(${[...colours, ...words].join(', ')})이라 비워 둠`);
      unknown.splice(0, unknown.length, ...unknown.filter((word) => !words.includes(word)));
      return;
    }
    if (colours.length === 1) { values.colour = colours[0]; return; }
    const all = tokens(normalise(file));
    const last = all[all.length - 1];
    if (unknown.length === 1 && unknown[0] === last && /^\p{L}{2,40}$/u.test(last)) {
      values.colour = unknown.pop()!;
    } else if (unknown.length > 1 && unknown.every((word) => /^\p{L}+$/u.test(word))) {
      warnings.push(`색상 후보가 여럿(${unknown.join(', ')})이라 비워 둠`);
      unknown.length = 0;
    }
  }

  function parseIssue() {
    if (diaryHints) warnings.push('다이어리 표기(dated, 기간, 범위)는 교재에 쓰지 않음');
    const fromYearMonth = yearMonths.map((item) => item.month);
    const all = [...new Set([...months, ...fromYearMonth])];
    if (all.length > 1) { warnings.push(`월 후보가 여럿(${all.join(', ')})이라 비워 둠`); return; }
    if (yearMonths.length > 1 || years.length > 1 || (years.length && yearMonths.length)) { warnings.push('연도 표기가 여럿이라 비워 둠'); return; }
    const month = all[0];
    if (month === undefined) {
      if (years.length) warnings.push(`연도(${years[0]})만 있고 월이 없어 비워 둠`);
      return;
    }
    if (month < 1 || month > 12) { warnings.push(`${month}월은 없는 월이라 비워 둠`); return; }
    values.issueMonth = String(month);
    const year = yearMonths[0]?.year ?? years[0];
    if (year !== undefined) {
      if (!plausibleYear(year)) warnings.push('연도는 2000~2100만 씀');
      else values.issueYear = String(year);
    }
  }

  function pick(fields: DetailField[]) {
    return Object.fromEntries(fields.map((field) => [field, values[field] ?? '']));
  }
  function clear(fields: SuggestField[]) {
    for (const field of fields) delete values[field];
  }
}

/**
 * A file named like the owner's diary series. Category: the one active diary-kind category (blank if there
 * is none or several). Dated names give the start year (and end year); undated names give none. Months are
 * never derived (the names do not state them). The colour is the rest of the name, verbatim.
 */
function parseSeries(file: string, m: RegExpMatchArray, categories: readonly CategoryRef[]): Suggestion {
  const values: Suggestion['values'] = {};
  const notes: string[] = ['coconenne 다이어리 파일 이름 형식으로 읽음'];
  const warnings: string[] = [];
  const diaries = categories.filter((item) => item.status !== 'archived' && item.kind === 'diary');
  if (diaries.length !== 1) {
    warnings.push(diaries.length ? `다이어리 분류가 여럿(${diaries.map((item) => item.code).join(', ')})이라 비워 둠` : '다이어리 분류가 없어 비워 둠');
    return { file, values, notes, warnings };
  }
  const [, count, unit, from, to, colour] = m;
  values.category = diaries[0].code;
  const months = Number(count) * (unit === 'year' ? 12 : 1);
  if (months >= 1 && months <= 60) values.duration = String(months);
  else warnings.push(`기간 ${months}개월은 1~60개월 밖이라 비워 둠`);
  if (from) {
    values.dated = 'dated';
    const start = Number(from), end = to ? Number(to) : null;
    if (!plausibleYear(start) || (end !== null && !plausibleYear(end))) warnings.push('연도는 2000~2100만 씀');
    else if (end !== null && (end < start || end > start + 10)) warnings.push('연도 범위가 맞지 않아 비워 둠');
    else { values.yearFrom = String(start); if (end !== null) values.yearTo = String(end); }
  } else values.dated = 'undated';
  values.colour = colour;
  if (/\d/.test(colour)) notes.push(`색상 이름 ‘${colour}’의 숫자는 연도로 쓰지 않음`);
  if (!compoundColours.includes(colour) && !['sage', 'oatmeal'].includes(colour)) warnings.push(`확인된 색상(sage, oatmeal, ${compoundColours.join(', ')})이 아님: 색상 확인 필요`);
  // Duration and years must agree (the same rule the form and the database apply); a conflict is never guessed.
  if (values.duration && values.yearFrom) {
    const checked = productDetails({ ...emptyDetails, duration: values.duration, dated: 'dated', yearFrom: values.yearFrom, yearTo: values.yearTo ?? '' }, 'diary');
    const issue = checked.issues.find((item) => item.field === 'duration');
    if (issue) { warnings.push(`${issue.message}: 기간을 비워 둠`); delete values.duration; }
  }
  notes.push(...describe(values));
  return { file, values, notes, warnings };
}

/** Same suggested category and details on more than one file: each is flagged, none is dropped. */
export function duplicateSuggestions(list: readonly Suggestion[]) {
  const key = (item: Suggestion) => {
    const entries = Object.entries(item.values).filter(([field]) => field !== 'colour' || item.values.category === 'diary');
    return entries.length > 1 || (entries.length === 1 && entries[0][0] !== 'category') ? JSON.stringify(entries.sort()) : null;
  };
  const counts = new Map<string, number>();
  for (const item of list) { const k = key(item); if (k) counts.set(k, (counts.get(k) ?? 0) + 1); }
  return list.map((item) => { const k = key(item); return k !== null && (counts.get(k) ?? 0) > 1; });
}

/**
 * A cover whose name matches the PDF's (ignoring a trailing cover/표지/表紙/thumb word). Only a
 * suggestion: the operator confirms it. Several matches → none (ambiguous).
 */
export function suggestCover(pdfName: string, coverNames: readonly string[]): { index: number | null; reason: string } {
  const stem = (name: string) => normalise(name).replace(/[\s_.+-]*(cover|표지|表紙|thumb|thumbnail)$/u, '').replace(/[\s_.+-]+/g, '_');
  const target = stem(pdfName);
  const hits = coverNames.map((name, index) => (stem(name) === target ? index : -1)).filter((index) => index >= 0);
  if (hits.length === 1) return { index: hits[0], reason: '파일 이름이 같음' };
  return { index: null, reason: hits.length > 1 ? '이름이 같은 표지가 여럿' : '이름이 같은 표지 없음' };
}

/**
 * Applies a suggestion to a row without overwriting anything the operator typed: fields in `edited`
 * keep their value, and a different suggestion for them is reported. Other fields take the new
 * suggestion, or become blank when the new file says nothing about them.
 */
export function applySuggestion(current: Record<SuggestField, string>, edited: ReadonlySet<SuggestField>, suggestion: Suggestion) {
  const patch: Partial<Record<SuggestField, string>> = {};
  const kept: { field: SuggestField; mine: string; suggested: string }[] = [];
  for (const field of ['category', ...Object.keys(emptyDetails)] as SuggestField[]) {
    const suggested = suggestion.values[field] ?? '';
    if (edited.has(field)) {
      if (suggested !== '' && suggested !== current[field]) kept.push({ field, mine: current[field], suggested });
      continue;
    }
    if (current[field] !== suggested) patch[field] = suggested;
  }
  return { patch, kept };
}

/** The recognised values in words (built from the final values, so nothing cleared is described). */
export function describe(values: Suggestion['values']): string[] {
  const out: string[] = [];
  if (values.category) out.push(`분류 ${values.category}`);
  if (values.dated) out.push(values.dated === 'dated' ? '날짜 있음' : '날짜 없음');
  if (values.monthFrom && values.monthTo) out.push(`${values.yearFrom}년 ${values.monthFrom}월 ~ ${values.yearTo}년 ${values.monthTo}월`);
  else if (values.yearFrom) out.push(`${values.yearFrom}${values.yearTo && values.yearTo !== values.yearFrom ? `~${values.yearTo}` : ''}년 (시작·끝 월은 파일 이름에 없음)`);
  if (values.duration) out.push(`기간 ${values.duration}개월`);
  if (values.colour) out.push(`색상 ${values.colour}`);
  if (values.issueMonth) out.push(values.issueYear ? `${values.issueYear}년 ${values.issueMonth}월호` : `${values.issueMonth}월호 (연도 없음)`);
  return out;
}
