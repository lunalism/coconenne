// Pure authentication policy helpers. No Next.js or Supabase imports so they
// can be unit-tested directly with node --test.
import { servedLocalesSync } from '../i18n/availability.ts';
import { pathLocale, type Locale } from '../i18n/config.ts';

/** Paths a successful sign-in may return to. Everything else falls back. */
// /studio is the operator console (DEC-043); the old /admin location is not a return target.
// /checkout/ is the diary checkout (DEC-075): signing in from it returns to the exact SKU's checkout.
const returnPrefixes = ['/library', '/orders/', '/studio', '/books/', '/checkout/', '/account'];

/**
 * Accept only same-origin relative paths from an allowlist. Rejects absolute
 * and protocol-relative URLs, backslashes, control characters and anything
 * that would resolve outside the site origin. The same paths under an enabled
 * storefront locale prefix (/en/library, /ja/orders/…) are accepted as they are;
 * the prefix only chooses the interface language of the page signed in to.
 */
export function safeNextPath(value: unknown, fallback = '/library', enabled: readonly Locale[] = servedLocalesSync()): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 200) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(value)) return fallback;
  let parsed: URL;
  try {
    parsed = new URL(value, 'https://coconenne.invalid');
  } catch {
    return fallback;
  }
  if (parsed.origin !== 'https://coconenne.invalid') return fallback;
  const path = parsed.pathname + parsed.search;
  const locale = pathLocale(parsed.pathname);
  if (locale && !enabled.includes(locale)) return fallback;
  const inner = locale ? path.slice(locale.length + 1) : path;
  const allowed = returnPrefixes.some((prefix) => prefix.endsWith('/')
    ? inner.startsWith(prefix)
    : inner === prefix || inner.startsWith(`${prefix}/`) || inner.startsWith(`${prefix}?`));
  return allowed ? path : fallback;
}

type Claims = { app_metadata?: unknown; amr?: unknown } | null | undefined;

/**
 * Customers sign in with Google only. The verified JWT must name Google among
 * the user's providers and carry an OAuth authentication method. The database
 * functions enforce the same rule (private.require_user).
 */
export function isGoogleOAuthSession(claims: Claims): boolean {
  if (!claims) return false;
  const metadata = claims.app_metadata as { providers?: unknown } | undefined;
  const providers = Array.isArray(metadata?.providers) ? metadata.providers : [];
  const amr = Array.isArray(claims.amr) ? claims.amr : [];
  return providers.includes('google')
    && amr.some((entry) => entry === 'oauth'
      || (typeof entry === 'object' && entry !== null && (entry as { method?: unknown }).method === 'oauth'));
}

type Env = Record<string, string | undefined>;

/**
 * Origin used for the OAuth redirect. Never derived from request headers or
 * platform-generated preview URLs: without COCONENNE_SITE_URL login is
 * "not configured". The OAuth redirect is always exactly
 * `${origin}/auth/callback` (no query), so Supabase can allowlist exact URLs.
 */
export function siteOriginFrom(env: Env): string | null {
  const configured = env.COCONENNE_SITE_URL?.trim();
  if (configured) {
    const url = new URL(configured);
    const loopback = url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost');
    if (url.protocol !== 'https:' && !loopback) throw new Error('COCONENNE_SITE_URL must use https (or http on a loopback host).');
    return url.origin;
  }
  return null;
}

/** Short-lived HttpOnly cookie carrying the post-login path, so redirectTo has no query string. */
export const nextCookie = 'cn_auth_next';

export type SupabaseConfig = { url: string; publishableKey: string };

/** Server-only Supabase settings, or null when the project is not configured. */
export function supabaseConfigFrom(env: Env): SupabaseConfig | null {
  const url = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url && !publishableKey) return null;
  if (!url || !publishableKey) throw new Error('Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.');
  const parsed = new URL(url);
  const loopback = parsed.protocol === 'http:' && (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost');
  if (parsed.protocol !== 'https:' && !loopback) throw new Error('SUPABASE_URL must use https.');
  if (/^(sb_secret_|service_role)/.test(publishableKey)) throw new Error('SUPABASE_PUBLISHABLE_KEY must not be a secret key.');
  return { url: parsed.origin, publishableKey };
}

/** The application's profile of a signed-in user: the stable id (authorization) plus name and email (display). */
export type Viewer = { id: string; email: string | null; name: string | null };

/**
 * Projects a Supabase user onto the application profile. Only the name and
 * email are read from it. Supabase also keeps Google's profile-photo fields
 * (picture, avatar_url) in user_metadata; the app deliberately ignores them,
 * so they never reach rendered pages or browser payloads (PRIV-01).
 */
export function viewerFromUser(user: { id: string; email?: string | null; user_metadata?: unknown }): Viewer {
  const metadata = (user.user_metadata ?? {}) as { full_name?: unknown; name?: unknown };
  const pick = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : null;
  return { id: user.id, email: pick(user.email), name: pick(metadata.full_name) ?? pick(metadata.name) };
}
