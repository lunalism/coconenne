import { isSameOrigin } from '@/lib/auth/http';
import { getSession } from '@/lib/auth/session';
import { errorCode, errorMessage, errorStatus } from '@/lib/commerce/errors';
import { isUuid } from '@/lib/commerce/labels';
import { createServiceClient } from '@/lib/supabase/service';

const headers = { 'Cache-Control': 'private, no-store' };
const json = (body: object, status = 200) => Response.json(body, { status, headers });
const fail = (code: string) => json({ error: errorMessage(code) ?? errorMessage('CN_UNKNOWN'), code }, errorStatus(code));

/** A signed URL only has to be valid when the browser starts the request. */
const SIGNED_URL_SECONDS = 60;

/**
 * Authorization gateway for paid PDFs. File bytes never pass through this
 * function: Vercel Function responses are limited to 4.5 MB unless streamed
 * and duration includes sending, while candidate workbooks are 4.6–57 MB.
 *   issue    -> public.issue_download: ownership, paid status, no active attempt,
 *               active download-consent version recorded, bound to this session
 *   transfer -> public.begin_download (size-based lease), then a 60 s signed
 *               Storage URL created with the secret key for exactly that object
 *   finish   -> public.finish_download: counts only an exact length + SHA-256
 *               acknowledgement for a transferring attempt of a still-paid order
 * getSession() confirms the session with the Auth server first, and every SQL
 * function rejects tokens whose session was signed out.
 */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return fail('CN_AUTH_REQUIRED');
  if (!isSameOrigin(request)) return json({ error: '동일한 사이트에서 다시 시도해 주세요.' }, 403);
  let data: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object') return json({ error: '잘못된 요청입니다.' }, 400);
    data = parsed;
  } catch {
    return json({ error: '잘못된 요청입니다.' }, 400);
  }
  const { supabase } = session;
  if (typeof data.id !== 'string' || !isUuid(data.id)) return json({ error: '잘못된 요청입니다.' }, 400);

  if (data.action === 'issue') {
    if (data.consent !== true || typeof data.consentDocument !== 'string') return fail('CN_CONSENT_REQUIRED');
    const { data: id, error } = await supabase.rpc('issue_download', { p_order: data.id, p_consent_document: data.consentDocument });
    return error ? fail(errorCode(error)) : json({ id });
  }

  if (data.action === 'transfer') {
    const storage = createServiceClient();
    if (!storage) return fail('CN_DELIVERY_UNAVAILABLE');
    const { data: rows, error } = await supabase.rpc('begin_download', { p_attempt: data.id });
    if (error) return fail(errorCode(error));
    const asset = (rows as { object_path: string; byte_length: number; expires_at: string }[] | null)?.[0];
    if (!asset) return fail('CN_DELIVERY_UNAVAILABLE');
    const { data: signed, error: signError } = await storage.storage.from('paid-workbooks')
      .createSignedUrl(asset.object_path, SIGNED_URL_SECONDS);
    if (signError || !signed?.signedUrl) return fail('CN_DELIVERY_UNAVAILABLE');
    return json({ url: signed.signedUrl, bytes: Number(asset.byte_length), leaseEnds: asset.expires_at });
  }

  if (data.action === 'finish') {
    const failed = data.failed === true;
    const { data: verified, error } = await supabase.rpc('finish_download', {
      p_attempt: data.id,
      p_bytes: !failed && Number.isSafeInteger(data.bytes) ? data.bytes : null,
      p_digest: !failed && typeof data.digest === 'string' ? data.digest : null,
      p_failed: failed,
    });
    return error ? fail(errorCode(error)) : json({ verified: verified === true });
  }

  return json({ error: '잘못된 요청입니다.' }, 400);
}
