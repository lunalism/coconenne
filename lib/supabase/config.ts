// Shared by proxy.ts, route handlers and server components. Reads only
// server-side environment variables; nothing here is bundled for the browser.
import { siteOriginFrom, supabaseConfigFrom } from '@/lib/auth/policy';
import { databaseRefusal } from '@/lib/site/database-guard';

let told = false;
/** The database this deployment uses, or null: none configured, or one a test deploy may not touch (lib/site/database-guard.ts). */
export function supabaseConfig() {
  const config = supabaseConfigFrom(process.env), refusal = config && databaseRefusal(config.url);
  if (!refusal) return config;
  if (!told) { told = true; console.error(`Database refused on this test deployment: ${refusal}`); }
  return null;
}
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
