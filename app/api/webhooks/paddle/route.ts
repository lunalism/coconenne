import { payments, readEvent } from '@/lib/payments/provider';
import { createServiceClient } from '@/lib/supabase/service';

const answer = (status: number) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * The payment provider's messages. The signature over the raw body is the only authentication. The message is stored
 * first; 200 is sent only once it is, so a failure here makes the provider send it again. Processing afterwards can be
 * repeated (public.card_events_process), so its outcome never changes the answer.
 */
export async function POST(request: Request) {
  const state = payments();
  const service = state.on && state.config.webhookSecret ? createServiceClient() : null;
  if (!state.on || !service) return answer(404);
  if (Number(request.headers.get('content-length') ?? 0) > 512_000) return answer(413);
  const body = await request.text();
  if (body.length > 512_000) return answer(413);
  const event = await readEvent(state.config, body, request.headers.get('paddle-signature') ?? '');
  if (event === null) return answer(401);
  if (event === 'ignored') return answer(200);
  const { error } = await service.rpc('card_event_store', { p_environment: state.config.environment, p_event: event.id, p_type: event.type, p_occurred_at: event.occurredAt, p_data: event.data });
  if (error) { console.error(`Payment event not stored: ${error.code ?? 'unknown'}`); return answer(500); }
  const done = await service.rpc('card_events_process', { p_event: event.id });
  if (done.error) console.error(`Payment event kept for later: ${done.error.code ?? 'unknown'}`);
  return answer(200);
}
