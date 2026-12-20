import { resolveWebSupabaseProject } from "@/shared/config/supabase-project";

export function selectedWebSupabaseProject() {
  return resolveWebSupabaseProject({
    primaryUrl: import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL,
    primaryKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
      || import.meta.env.VITE_SUPABASE_ANON_KEY
      || process.env.SUPABASE_PUBLISHABLE_KEY,
  });
}
