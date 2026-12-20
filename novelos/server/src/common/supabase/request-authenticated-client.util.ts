import type { Request } from 'express';
import { createClient } from '@supabase/supabase-js';
import { getAccessTokenFromRequest } from '@server/root/common/supabase/request-token.util';
import { resolveSupabaseTargetConfig } from '@server/root/common/config/supabase-target';

type RequestSupabaseClient = ReturnType<typeof createClient>;

export interface AuthenticatedSupabaseClientContext {
  supabase: RequestSupabaseClient;
  userId: string;
}

export function createSupabaseClientWithToken(
  token: string,
): RequestSupabaseClient {
  const selected = resolveSupabaseTargetConfig(process.env);
  const supabaseUrl = selected.url;
  const supabaseAnonKey = selected.anonKey;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('SUPABASE_CONFIG_MISSING');
  }

  const supabase: RequestSupabaseClient = createClient(
    supabaseUrl,
    supabaseAnonKey,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    },
  );
  return supabase;
}

export async function getAuthenticatedSupabaseClient(
  request: Request,
): Promise<AuthenticatedSupabaseClientContext> {
  const token = getAccessTokenFromRequest(
    request,
    resolveSupabaseTargetConfig(process.env).url,
  );
  if (!token) {
    throw new Error('UNAUTHORIZED');
  }

  const supabase = createSupabaseClientWithToken(token);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    throw new Error('UNAUTHORIZED');
  }

  return {
    supabase,
    userId: data.user.id,
  };
}
