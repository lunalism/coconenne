import { siteOrigin } from '@/lib/supabase/config';

/**
 * Same-origin check for state-changing route handlers. Uses the configured
 * site origin when present; otherwise the request's own Host header (local
 * runs without COCONENNE_SITE_URL, where nothing else is trusted anyway).
 */
export function isSameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const configured = siteOrigin();
  if (configured) return origin === configured;
  const host = request.headers.get('host');
  return !!host && (origin === `http://${host}` || origin === `https://${host}`);
}

/** 303 to a fixed path on the configured origin, or a relative Location when unset. */
export function seeOther(path: string) {
  const origin = siteOrigin();
  return new Response(null, {
    status: 303,
    headers: { Location: origin ? new URL(path, origin).toString() : path, 'Cache-Control': 'private, no-store' },
  });
}
