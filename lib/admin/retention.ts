// Studio → 설정 → 개인정보·탈퇴: row shapes of public.studio_retention() and public.studio_closures(). Pure types and labels.
export type RetentionPolicy = {
  code: string; title: string; items: string; purpose: string; basis: string; basis_kind: 'statutory' | 'proposed' | 'external'; location: string;
  period: string; starts: string; destroy_when: string; separate: string; processor: string; access: string; automatic: boolean;
  tracked: number; open: number; upcoming: number; expired: number; held: number;
};
export type Retention = {
  destruction_enabled: boolean; scheduled: boolean; separate: number; next_check_at: string | null;
  last: { ran_at: string; mode: 'dry_run' | 'destroy'; due: number; held: number; destroyed: number; failed: number } | null;
  policies: RetentionPolicy[]; holds: { id: string; order_number: string; reason: string; created_at: string }[];
};
export type Closures = {
  enabled: boolean; total: number; unfinished: number;
  rows: { id: string; state: 'access_ended' | 'completed'; requested_at: string; completed_at: string | null; attempts: number; last_error: string | null; awaiting: number; refunds: number }[];
};
export type HolidayYear = { year: number; status: 'official' | 'preliminary'; source: string; checked_on: string; days: { day: string; name: string; kind: 'public' | 'substitute' | 'temporary' }[] };
export const basisLabel = { statutory: '법정 기간', proposed: '소유자 결정 필요', external: '제공업체 설정 확인 필요' } as const;
export const holidayKind = { public: '공휴일', substitute: '대체공휴일', temporary: '임시공휴일' } as const;
