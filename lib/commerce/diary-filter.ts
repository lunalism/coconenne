// Pure module (node --test). Also read by proxy.ts through lib/cache/routes.ts, so it stays small.
/** Customer diary filters (/diaries?duration=&format=&year=&colour=). Unknown values are ignored, never errors. */
export type DiaryFilter = { duration: number | null; format: 'dated' | 'undated' | ''; year: number | null; colour: string };
export function parseDiaryFilter(query: Record<string, string | string[] | undefined>): DiaryFilter {
  const one = (value: string | string[] | undefined) => (typeof value === 'string' ? value : '');
  const format = one(query.format) === 'dated' || one(query.format) === 'undated' ? one(query.format) as 'dated' | 'undated' : '';
  const year = /^\d{4}$/.test(one(query.year)) ? Number(one(query.year)) : null;
  const duration = /^\d{1,2}$/.test(one(query.duration)) ? Number(one(query.duration)) : null;
  return { duration: duration && duration >= 1 && duration <= 60 ? duration : null, format,
    year: year && year >= 2000 && year <= 2100 ? year : null, colour: one(query.colour).trim().slice(0, 40) };
}
