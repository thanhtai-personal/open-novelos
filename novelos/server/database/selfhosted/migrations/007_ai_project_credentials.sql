-- SelfHosted-native encrypted AI provider credentials scoped to projects.
-- The NestJS API encrypts/decrypts values; raw provider keys are never stored.

create table if not exists public.ai_project_credentials (
  project_id uuid not null references public.projects(id) on delete cascade,
  provider text not null check (provider in ('openai', 'anthropic')),
  ciphertext text not null,
  nonce text not null,
  auth_tag text not null,
  key_version integer not null check (key_version > 0),
  updated_by_user_id uuid references public.app_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (project_id, provider)
);

create index if not exists idx_ai_project_credentials_updated
  on public.ai_project_credentials(updated_at desc);

revoke all on public.ai_project_credentials from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.ai_project_credentials from novelos_app';
    execute 'grant select, insert, update, delete on public.ai_project_credentials to novelos_app';
  end if;
end;
$grant_runtime$;

comment on table public.ai_project_credentials is
  'Encrypted BYOK provider credentials. Ciphertext is produced by the API; never persist plaintext provider keys.';
