// Shared by proxy.ts, route handlers and server components. Reads only
// server-side environment variables; nothing here is bundled for the browser.
import { siteOriginFrom, supabaseConfigFrom } from '@/lib/auth/policy';

export const supabaseConfig = () => supabaseConfigFrom(process.env);
export const siteOrigin = () => siteOriginFrom(process.env);

/** Auth cookies are HttpOnly: the app never uses a browser Supabase client. */
export function authCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: siteOrigin()?.startsWith('https://') ?? process.env.NODE_ENV === 'production',
    path: '/',
  };
}
