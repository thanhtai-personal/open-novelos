-- Server-only GPT API credentials for active admin accounts.
-- Identity is the Supabase Auth UUID mirrored in SelfHosted app_users; no Auth schema is referenced.

create table if not exists public.admin_gpt_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  label text,
  token_hash text not null unique,
  token_prefix text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint admin_gpt_api_keys_expiry_check check (expires_at > created_at)
);

create index if not exists admin_gpt_api_keys_user_created_idx
  on public.admin_gpt_api_keys (user_id, created_at desc);

revoke all on public.admin_gpt_api_keys from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.admin_gpt_api_keys from novelos_app';
    execute 'grant select, insert, update on public.admin_gpt_api_keys to novelos_app';
  end if;
end;
$grant_runtime$;
