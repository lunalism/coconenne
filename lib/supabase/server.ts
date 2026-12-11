import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { authCookieOptions, supabaseConfig } from './config';

/**
 * Per-request Supabase client bound to the visitor's auth cookies. Returns
 * null when Supabase is not configured, so callers fail closed rather than
 * falling back to the local demo.
 */
export async function createSupabaseServerClient() {
  // Read cookies first so every caller renders per request, even when the
  // build ran without Supabase settings (never a prerendered auth decision).
  const jar = await cookies();
  const config = supabaseConfig();
  if (!config) return null;
  return createServerClient(config.url, config.publishableKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Server Components cannot write cookies; proxy.ts refreshes sessions.
        }
      },
    },
  });
}
