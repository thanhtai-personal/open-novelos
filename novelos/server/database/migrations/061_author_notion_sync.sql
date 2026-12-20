-- Per-author public Notion OAuth connection and explicit Cloud-project binding.
-- Credentials and project sync manifests are server-only service-role data.

create table if not exists public.author_notion_connections (
  user_id uuid primary key references public.app_users(id) on delete cascade,
  notion_workspace_id uuid not null,
  notion_workspace_name text,
  notion_workspace_icon text,
  notion_owner_json jsonb not null default '{}'::jsonb,
  access_token_ciphertext text not null,
  access_token_nonce text not null,
  access_token_auth_tag text not null,
  refresh_token_ciphertext text,
  refresh_token_nonce text,
  refresh_token_auth_tag text,
  key_version integer not null check (key_version > 0),
  access_token_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint author_notion_connections_refresh_token_check check (
    (refresh_token_ciphertext is null and refresh_token_nonce is null and refresh_token_auth_tag is null)
    or
    (refresh_token_ciphertext is not null and refresh_token_nonce is not null and refresh_token_auth_tag is not null)
  )
);

create table if not exists public.author_notion_oauth_states (
  state_hash text primary key check (char_length(state_hash) = 64),
  user_id uuid not null references public.app_users(id) on delete cascade,
  redirect_path text not null default '/settings/notion-sync'
    check (redirect_path ~ '^/settings/notion-sync(?:[/?#].*)?$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_author_notion_oauth_states_expiry
  on public.author_notion_oauth_states(expires_at);
create unique index if not exists idx_author_notion_oauth_states_user
  on public.author_notion_oauth_states(user_id);

create table if not exists public.notion_project_bindings (
  project_id uuid primary key references public.projects(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  page_id uuid not null,
  page_title text not null check (char_length(page_title) between 1 and 255),
  page_url text,
  last_synced_knowledge_version bigint,
  last_manifest_json jsonb not null default '{}'::jsonb,
  last_synced_at timestamptz,
  sync_lock_token uuid,
  sync_locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, page_id)
);

create index if not exists idx_notion_project_bindings_user
  on public.notion_project_bindings(user_id, updated_at desc);

alter table public.author_notion_connections enable row level security;
alter table public.author_notion_oauth_states enable row level security;
alter table public.notion_project_bindings enable row level security;

revoke all on table public.author_notion_connections from public, anon, authenticated;
revoke all on table public.author_notion_oauth_states from public, anon, authenticated;
revoke all on table public.notion_project_bindings from public, anon, authenticated;

grant select, insert, update, delete on table public.author_notion_connections to service_role;
grant select, insert, update, delete on table public.author_notion_oauth_states to service_role;
grant select, insert, update, delete on table public.notion_project_bindings to service_role;

comment on table public.author_notion_connections is
  'Server-only encrypted Notion public OAuth credentials scoped to one NovelOS Author.';
comment on table public.notion_project_bindings is
  'Explicit one-Cloud-project to one author-authorized Notion root page binding and sync base.';

create or replace function public.claim_notion_project_sync_lock(
  p_user_id uuid,
  p_project_id uuid,
  p_page_id uuid,
  p_lock_token uuid,
  p_locked_until timestamptz
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.notion_project_bindings
  set sync_lock_token = p_lock_token,
      sync_locked_until = p_locked_until
  where user_id = p_user_id
    and project_id = p_project_id
    and page_id = p_page_id
    and (sync_lock_token is null or sync_locked_until <= now());
  return found;
end;
$$;

create or replace function public.release_notion_project_sync_lock(
  p_user_id uuid,
  p_project_id uuid,
  p_lock_token uuid
)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.notion_project_bindings
  set sync_lock_token = null,
      sync_locked_until = null
  where user_id = p_user_id
    and project_id = p_project_id
    and sync_lock_token = p_lock_token;
$$;

revoke execute on function public.claim_notion_project_sync_lock(uuid, uuid, uuid, uuid, timestamptz)
  from public, anon, authenticated;
revoke execute on function public.release_notion_project_sync_lock(uuid, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.claim_notion_project_sync_lock(uuid, uuid, uuid, uuid, timestamptz)
  to service_role;
grant execute on function public.release_notion_project_sync_lock(uuid, uuid, uuid)
  to service_role;
