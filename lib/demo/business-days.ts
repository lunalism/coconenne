// LOCAL REVIEW AND TESTS ONLY: the business-day rule of private.refund_deadline (migration 20) in TypeScript, for the
// synthetic Studio copy (/demo/studio) and the browser tests' mock. The database is the authority; tests/compliance.test.ts
// checks that this list equals the migration's and that both give the same dates.
import type { RefundDeadline, RefundOrigin } from '../admin/refunds.ts';
import type { HolidayYear } from '../admin/retention.ts';

type Entry = readonly [day: string, name: string, kind: HolidayYear['days'][number]['kind']];
const list: Record<number, readonly Entry[]> = {
  2026: [
    ['2026-01-01', '1월 1일', 'public'], ['2026-02-16', '설날 연휴', 'public'], ['2026-02-17', '설날', 'public'],
    ['2026-02-18', '설날 연휴', 'public'], ['2026-03-01', '3·1절', 'public'], ['2026-03-02', '3·1절 대체공휴일', 'substitute'],
    ['2026-05-01', '노동절', 'public'], ['2026-05-05', '어린이날', 'public'], ['2026-05-24', '부처님오신날', 'public'],
    ['2026-05-25', '부처님오신날 대체공휴일', 'substitute'], ['2026-06-03', '전국동시지방선거', 'public'], ['2026-06-06', '현충일', 'public'],
    ['2026-07-17', '제헌절', 'public'], ['2026-08-15', '광복절', 'public'], ['2026-08-17', '광복절 대체공휴일', 'substitute'],
    ['2026-09-24', '추석 연휴', 'public'], ['2026-09-25', '추석', 'public'], ['2026-09-26', '추석 연휴', 'public'],
    ['2026-10-03', '개천절', 'public'], ['2026-10-05', '개천절 대체공휴일', 'substitute'], ['2026-10-09', '한글날', 'public'],
    ['2026-12-25', '기독탄신일', 'public'],
  ],
  2027: [
    ['2027-01-01', '1월 1일', 'public'], ['2027-02-06', '설날 연휴', 'public'], ['2027-02-07', '설날', 'public'],
    ['2027-02-08', '설날 연휴', 'public'], ['2027-02-09', '설날 대체공휴일', 'substitute'], ['2027-03-01', '3·1절', 'public'],
    ['2027-05-01', '노동절', 'public'], ['2027-05-03', '노동절 대체공휴일', 'substitute'], ['2027-05-05', '어린이날', 'public'],
    ['2027-05-13', '부처님오신날', 'public'], ['2027-06-06', '현충일', 'public'], ['2027-07-17', '제헌절', 'public'],
    ['2027-07-19', '제헌절 대체공휴일', 'substitute'], ['2027-08-15', '광복절', 'public'], ['2027-08-16', '광복절 대체공휴일', 'substitute'],
    ['2027-09-14', '추석 연휴', 'public'], ['2027-09-15', '추석', 'public'], ['2027-09-16', '추석 연휴', 'public'],
    ['2027-10-03', '개천절', 'public'], ['2027-10-04', '개천절 대체공휴일', 'substitute'], ['2027-10-09', '한글날', 'public'],
    ['2027-10-11', '한글날 대체공휴일', 'substitute'], ['2027-12-25', '기독탄신일', 'public'], ['2027-12-27', '기독탄신일 대체공휴일', 'substitute'],
  ],
  2028: [
    ['2028-01-01', '1월 1일', 'public'], ['2028-01-26', '설날 연휴', 'public'], ['2028-01-27', '설날', 'public'],
    ['2028-01-28', '설날 연휴', 'public'], ['2028-03-01', '3·1절', 'public'], ['2028-04-12', '국회의원선거일', 'public'],
    ['2028-05-01', '노동절', 'public'], ['2028-05-02', '부처님오신날', 'public'], ['2028-05-05', '어린이날', 'public'],
    ['2028-06-06', '현충일', 'public'], ['2028-07-17', '제헌절', 'public'], ['2028-08-15', '광복절', 'public'],
    ['2028-10-02', '추석 연휴', 'public'], ['2028-10-03', '추석 · 개천절', 'public'], ['2028-10-04', '추석 연휴', 'public'],
    ['2028-10-05', '추석 대체공휴일', 'substitute'], ['2028-10-09', '한글날', 'public'], ['2028-12-25', '기독탄신일', 'public'],
  ],
};
export const demoHolidays = (): HolidayYear[] => Object.entries(list).map(([year, days]) => ({
  year: Number(year), status: year === '2028' ? 'preliminary' : 'official', source: year === '2028' ? '한국천문연구원 달력자료 (공식 월력요항 발표 전 자료)' : `${year}년 월력요항`,
  checked_on: '2026-12-27', days: days.map(([day, name, kind]) => ({ day, name, kind })),
}));

const shift = (day: string, by: number) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
export const kstDay = (at: string | number | Date) => new Date(new Date(at).getTime() + 9 * 3600_000).toISOString().slice(0, 10);
export function isBusinessDay(day: string, years: readonly HolidayYear[]): boolean {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !years.some((year) => year.status === 'official' && year.days.some((holiday) => holiday.day === day));
}
function between(from: string, to: string, years: readonly HolidayYear[]): number {
  let n = 0;
  for (let day = shift(from, 1); day <= to; day = shift(day, 1)) if (isBusinessDay(day, years)) n += 1;
  return n;
}

type Request = { reason: 'change' | 'remedy'; state: string; requested_at: string; completed_at: string | null; origin?: RefundOrigin; basis_at?: string | null };
export function deadlineOf(r: Request, now: Date, years: readonly HolidayYear[]): RefundDeadline {
  const starts = kstDay(r.basis_at ?? r.requested_at);
  let due = starts;
  for (let n = 0; n < 3;) { due = shift(due, 1); if (isBusinessDay(due, years)) n += 1; }
  const today = kstDay(now);
  const closed = r.state === 'rejected' || r.state === 'completed';
  const known = (day: string) => years.some((year) => year.status === 'official' && year.year === Number(day.slice(0, 4)));
  return {
    basis: r.origin === 'closure' ? 'closure' : r.origin === 'operator' ? 'message' : r.reason === 'remedy' ? 'nonconformity' : 'withdrawal',
    starts_on: starts, due_on: due, conditional: r.reason === 'remedy' && (r.state === 'requested' || r.state === 'reviewing'), certain: known(starts) && known(due),
    status: r.state === 'rejected' ? 'none' : r.state === 'completed' ? (kstDay(r.completed_at!) <= due ? 'met' : 'late') : today > due ? 'overdue' : today === due ? 'today' : 'open',
    days_left: closed ? null : today > due ? -between(due, today, years) : between(today, due, years),
  };
}

/** Figures and tabs by deadline, as studio_refunds and studio_refund_metrics count them. */
export function dueCounts(rows: readonly { deadline?: RefundDeadline; needs_check?: boolean }[]) {
  const having = (test: (d: RefundDeadline) => boolean) => rows.filter((row) => row.deadline && test(row.deadline)).length;
  return { due_today: having((d) => d.status === 'today'), overdue: having((d) => d.status === 'overdue'),
    due_next: having((d) => d.status === 'open' && d.days_left === 1), needs_check: rows.filter((row) => row.needs_check).length };
}
export const inDueState = (row: { deadline?: RefundDeadline; needs_check?: boolean }, state: string): boolean =>
  state === 'due_today' ? row.deadline?.status === 'today' : state === 'overdue' ? row.deadline?.status === 'overdue'
    : state === 'due_next' ? row.deadline?.status === 'open' && row.deadline.days_left === 1 : state === 'needs_check' && !!row.needs_check;
