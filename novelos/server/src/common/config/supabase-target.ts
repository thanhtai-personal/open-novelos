type Environment = Record<string, string | undefined>;

export function resolveSupabaseTargetConfig(env: Environment) {
  return {
    target: 'primary' as const,
    url:
      env.SUPABASE_URL?.trim() ||
      env.VITE_SUPABASE_URL?.trim() ||
      env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
      null,
    anonKey:
      env.SUPABASE_ANON_KEY?.trim() ||
      env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
      null,
    serviceRoleKey: env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null,
  };
}
