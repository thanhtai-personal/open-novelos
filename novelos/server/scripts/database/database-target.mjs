export function selectedDatabaseUrl(env = process.env) {
  return env.DATABASE_URL?.trim() || null;
}

export function resolveSelectedDatabaseUrl(env = process.env) {
  const url = selectedDatabaseUrl(env);
  if (!url) throw new Error('DATABASE_URL is required for database migrations');
  return url;
}

export function resolveSelectedStorySupabase(env = process.env) {
  const url = (
    env.SUPABASE_URL ||
    env.VITE_SUPABASE_URL ||
    env.NEXT_PUBLIC_SUPABASE_URL
  )?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required');
  }
  return { url, serviceRoleKey };
}

/**
 * Resolves the business PostgreSQL URL independently from the Supabase Auth
 * project. SelfHosted application data and its DBA migration connection are
 * explicitly configured and never selected through Supabase settings.
 */
export function resolveSelfHostedDatabaseUrl(env = process.env) {
  const url = env.SELFHOSTED_DATABASE_URL?.trim();
  if (!url) throw new Error('SELFHOSTED_DATABASE_URL is required for SelfHosted PostgreSQL');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('SELFHOSTED_DATABASE_URL must be a valid PostgreSQL connection URL');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('SELFHOSTED_DATABASE_URL must use postgres:// or postgresql://');
  }
  if (!parsed.hostname || !parsed.pathname || parsed.pathname === '/') {
    throw new Error('SELFHOSTED_DATABASE_URL must include a host and database name');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'supabase.co' || hostname.endsWith('.supabase.co')) {
    throw new Error('SELFHOSTED_DATABASE_URL must point to SelfHosted PostgreSQL, not Supabase');
  }
  return url;
}

/** Resolves the temporary DBA connection used only by schema migrations. */
export function resolveSelfHostedAdminDatabaseUrl(env = process.env) {
  const url = env.SELFHOSTED_ADMIN_DATABASE_URL?.trim();
  if (!url) {
    throw new Error('SELFHOSTED_ADMIN_DATABASE_URL is required for SelfHosted schema migrations');
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('SELFHOSTED_ADMIN_DATABASE_URL must be a valid PostgreSQL connection URL');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('SELFHOSTED_ADMIN_DATABASE_URL must use postgres:// or postgresql://');
  }
  if (!parsed.hostname || !parsed.pathname || parsed.pathname === '/') {
    throw new Error('SELFHOSTED_ADMIN_DATABASE_URL must include a host and database name');
  }
  const hostname = parsed.hostname.toLowerCase();
  if (hostname === 'supabase.co' || hostname.endsWith('.supabase.co')) {
    throw new Error('SELFHOSTED_ADMIN_DATABASE_URL must point to SelfHosted PostgreSQL, not Supabase');
  }
  return url;
}
