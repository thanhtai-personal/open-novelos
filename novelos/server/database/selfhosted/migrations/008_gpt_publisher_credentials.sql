-- SelfHosted-native GPT Publisher Open ID credentials.
-- Preserve the Supabase project-scoped contract without Auth schema/RLS dependencies.

create table if not exists public.gpt_access_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  open_id text not null unique,
  label text,
  token_hash text not null unique,
  token_prefix text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by_user_id uuid not null references public.app_users(id),
  created_at timestamptz not null default now(),
  constraint gpt_access_credentials_open_id_check
    check (open_id ~ '^oid_[A-Za-z0-9_-]{16,80}$'),
  constraint gpt_access_credentials_label_check
    check (label is null or char_length(label) <= 80),
  constraint gpt_access_credentials_lifetime_check
    check (
      expires_at >= created_at + interval '7 days'
      and expires_at <= created_at + interval '90 days'
    ),
  constraint gpt_access_credentials_active_project_check
    check (project_id is not null or revoked_at is not null)
);

create index if not exists idx_gpt_access_credentials_user_project_created
  on public.gpt_access_credentials(user_id, project_id, created_at desc);
create index if not exists idx_gpt_access_credentials_project_active_expiry
  on public.gpt_access_credentials(project_id, expires_at)
  where revoked_at is null;
create index if not exists idx_gpt_access_credentials_active_expiry
  on public.gpt_access_credentials(expires_at)
  where revoked_at is null;

revoke all on public.gpt_access_credentials from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.gpt_access_credentials from novelos_app';
    execute 'grant select, update on public.gpt_access_credentials to novelos_app';
  end if;
end;
$grant_runtime$;

comment on table public.gpt_access_credentials is
  'Hashed, expiring GPT Publisher credentials scoped to a project; raw bearer tokens are never stored.';
