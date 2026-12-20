-- Cloud AI provider credentials are encrypted by the Nest API and never
-- exposed to authenticated/anonymous PostgREST clients.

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

alter table public.ai_project_credentials enable row level security;
revoke all on table public.ai_project_credentials from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_project_credentials to service_role;
