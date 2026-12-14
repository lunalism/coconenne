import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConsentDocument } from './types';

type Client = Pick<SupabaseClient, 'from'>;

/**
 * The owner-activated disclosure for a kind, or null. Without one, ordering or
 * downloading is not offered: the app never falls back to built-in legal text.
 */
export async function activeConsent(supabase: Client, kind: ConsentDocument['kind']): Promise<ConsentDocument | null> {
  const { data, error } = await supabase.from('consent_documents')
    .select('id, kind, title, body, body_sha256, activated_at').eq('kind', kind).eq('status', 'active').maybeSingle();
  if (error) throw new Error(`Consent query failed: ${error.message}`);
  return (data as ConsentDocument | null) ?? null;
}
