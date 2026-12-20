type Input = {
  primaryUrl?: string;
  primaryKey?: string;
};

export function resolveWebSupabaseProject(input: Input): {
  target: 'primary';
  url: string;
  key: string;
} {
  const url = input.primaryUrl?.trim();
  const key = input.primaryKey?.trim();
  if (!url || !key) {
    throw new Error('Missing public Supabase project configuration');
  }
  return { target: 'primary', url, key };
}
