import { paymentFilters, paymentsCsv, type CardPayments } from '@/lib/admin/payments';
import { studioPath } from '@/lib/admin/paths';
import { requireAdmin } from '@/lib/auth/session';

/** The payment list as a file for a spreadsheet. Same authorization as the page; no customer data. */
export async function GET(request: Request) {
  const { supabase } = await requireAdmin(studioPath('payments'));
  const query = new URL(request.url).searchParams, filter = query.get('state') ?? 'all', environment = query.get('env') === 'sandbox' ? 'sandbox' : 'live';
  if (!Object.hasOwn(paymentFilters, filter)) return new Response(null, { status: 400 });
  const rows: CardPayments['rows'] = [];
  // 200 rows a call; ten thousand is far above what one spreadsheet needs from here.
  for (let offset = 0; offset < 10_000; offset += 200) {
    const { data, error } = await supabase.rpc('studio_card_payments', { p_environment: environment, p_filter: filter, p_offset: offset, p_limit: 200 });
    if (error) return new Response('결제 목록을 불러오지 못했습니다.', { status: 503, headers: { 'Cache-Control': 'private, no-store' } });
    const page = (data as CardPayments).rows;
    rows.push(...page);
    if (page.length < 200) break;
  }
  return new Response(paymentsCsv(rows), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="coconenne-payments-${environment}.csv"`, 'Cache-Control': 'private, no-store' } });
}
