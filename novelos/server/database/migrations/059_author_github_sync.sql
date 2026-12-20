-- Author-scoped GitHub connection, project binding and short-lived MCP handoff.
-- Secrets remain service-role only and are encrypted by the Nest API.

create table if not exists public.author_github_connections (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  github_user_id bigint not null,
  github_login text not null check (char_length(github_login) between 1 and 255),
  access_token_ciphertext text not null,
  access_token_nonce text not null,
  access_token_auth_tag text not null,
  refresh_token_ciphertext text,
  refresh_token_nonce text,
  refresh_token_auth_tag text,
  key_version integer not null check (key_version > 0),
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scopes text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint author_github_connections_refresh_token_check check (
    (refresh_token_ciphertext is null and refresh_token_nonce is null and refresh_token_auth_tag is null)
    or
    (refresh_token_ciphertext is not null and refresh_token_nonce is not null and refresh_token_auth_tag is not null)
  )
);

create unique index if not exists idx_author_github_connections_identity
  on public.author_github_connections(github_user_id);

create table if not exists public.author_github_oauth_states (
  state_hash text primary key check (char_length(state_hash) = 64),
  user_id uuid not null references public.app_users(id) on delete cascade,
  redirect_path text not null default '/settings/github-mcp'
    check (redirect_path ~ '^/settings/github-mcp(?:[/?#].*)?$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_author_github_oauth_states_expiry
  on public.author_github_oauth_states(expires_at);

create unique index if not exists idx_author_github_oauth_states_user
  on public.author_github_oauth_states(user_id);

create table if not exists public.github_project_bindings (
  project_id uuid primary key references public.projects(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  repository_id bigint not null,
  repository_owner text not null check (char_length(repository_owner) between 1 and 255),
  repository_name text not null check (char_length(repository_name) between 1 and 255),
  repository_full_name text generated always as (repository_owner || '/' || repository_name) stored,
  branch text not null check (char_length(branch) between 1 and 255),
  root_path text not null default '' check (
    root_path !~ '(^|/)\.\.(/|$)'
    and root_path !~ '^/'
    and root_path !~ '/$'
  ),
  can_push boolean not null default false,
  last_synced_commit_sha text check (
    last_synced_commit_sha is null or last_synced_commit_sha ~ '^[0-9a-f]{40}$'
  ),
  last_synced_knowledge_version bigint,
  last_manifest_json jsonb not null default '{}'::jsonb,
  last_sync_mode text check (
    last_sync_mode is null or last_sync_mode in ('DIRECT', 'PLUGIN')
  ),
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (repository_id, branch, root_path)
);

create index if not exists idx_github_project_bindings_user
  on public.github_project_bindings(user_id, updated_at desc);

create table if not exists public.github_sync_handoffs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  direction text not null check (direction in ('CLOUD_TO_GITHUB', 'GITHUB_TO_CLOUD')),
  expected_head_sha text check (
    expected_head_sha is null or expected_head_sha ~ '^[0-9a-f]{40}$'
  ),
  expected_knowledge_version bigint not null,
  payload_json jsonb not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_github_sync_handoffs_active
  on public.github_sync_handoffs(user_id, project_id, expires_at desc)
  where consumed_at is null;

alter table public.author_github_connections enable row level security;
alter table public.author_github_oauth_states enable row level security;
alter table public.github_project_bindings enable row level security;
alter table public.github_sync_handoffs enable row level security;

revoke all on table public.author_github_connections from public, anon, authenticated;
revoke all on table public.author_github_oauth_states from public, anon, authenticated;
revoke all on table public.github_project_bindings from public, anon, authenticated;
revoke all on table public.github_sync_handoffs from public, anon, authenticated;

grant select, insert, update, delete on table public.author_github_connections to service_role;
grant select, insert, update, delete on table public.author_github_oauth_states to service_role;
grant select, insert, update, delete on table public.github_project_bindings to service_role;
grant select, insert, update, delete on table public.github_sync_handoffs to service_role;

comment on table public.author_github_connections is
  'Server-only encrypted GitHub OAuth credentials scoped to one NovelOS Author.';
comment on table public.github_project_bindings is
  'Explicit one-project to one repository/branch/root binding for author-controlled sync.';
comment on table public.github_sync_handoffs is
  'Short-lived bounded payloads for NovelOS GPT Plugin plus separately authorized GitHub MCP fallback.';
