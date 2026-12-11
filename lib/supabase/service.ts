import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabaseConfig } from './config';

/**
 * Service-role client for reading paid PDFs from the private bucket. Use it
 * only after public.begin_download has authorized a specific attempt for the
 * signed-in user; never for authorization decisions or with client input.
 */
export function createServiceClient() {
  const config = supabaseConfig();
  const secret = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!config || !secret) return null;
  return createClient(config.url, secret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
