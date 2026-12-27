import { addHoliday, confirmHolidayYear, removeHoliday } from '@/app/[locale]/studio/actions';
import { HolidaysView } from '@/components/studio-compliance';
import { StudioShell } from '@/components/studio-shell';
import { studioHolidaysPath } from '@/lib/admin/paths';
import type { HolidayYear } from '@/lib/admin/retention';
import { requireAdmin } from '@/lib/auth/session';
import { errorMessage } from '@/lib/commerce/errors';

export const metadata = { title: '관리자 · 영업일' };

export default async function StudioHolidays({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase, access } = await requireAdmin(studioHolidaysPath);
  const { data, error } = await supabase.rpc('studio_holidays');
  const query = await searchParams;
  return <StudioShell title="영업일" path={studioHolidaysPath} access={access} problem={errorMessage(query.error)} description="환불 송금 기한을 계산할 때 쓰는 공휴일입니다.">
    <HolidaysView result={error ? { ok: false, code: error.code ?? 'unknown' } : { ok: true, data: data as HolidayYear[] }} saved={query.saved}
      actions={{ add: addHoliday, remove: (day) => removeHoliday.bind(null, day), confirm: (year) => confirmHolidayYear.bind(null, year) }} />
  </StudioShell>;
}
