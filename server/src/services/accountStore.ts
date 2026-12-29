import { createClient, type SupabaseClient } from '@supabase/supabase-js';
let client: SupabaseClient | undefined;

/** Account data is accessed only through the service role and verified ownership checks. */
export function getAccountStore(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Account database is not configured');
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

export function setAccountStoreForTests(value: SupabaseClient | undefined) {
  if (process.env.NODE_ENV !== 'test') throw new Error('Test store injection is disabled');
  client = value;
}
