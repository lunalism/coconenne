import 'server-only';
import { cache } from 'react';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { payments } from './provider';

export type CardOption = { refundDays: number; test: boolean };
/** Card payment for one product, only when this deployment and the database both allow it. Any doubt means no. */
export const cardOption = cache(async (slug: string): Promise<CardOption | null> => {
  const state = payments();
  const supabase = state.on ? await createSupabaseServerClient() : null;
  if (!state.on || !supabase) return null;
  const { data, error } = await supabase.rpc('card_option', { p_slug: slug, p_environment: state.config.environment });
  const found = data as { available?: boolean; refund_days?: number } | null;
  return error || found?.available !== true || !found.refund_days ? null : { refundDays: found.refund_days, test: state.config.environment === 'sandbox' };
});
