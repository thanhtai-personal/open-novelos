import { createClient } from '@supabase/supabase-js';
import { resolveSupabaseTargetConfig } from '@server/root/common/config/supabase-target';

export function createServiceRoleClient() {
  const selected = resolveSupabaseTargetConfig(process.env);
  const supabaseUrl = selected.url;
  const serviceRoleKey = selected.serviceRoleKey;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing service role config');
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
