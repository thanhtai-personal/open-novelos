-- SelfHosted-native project foundation.
-- Ported from the accumulated Supabase project contract in migrations 005,
-- 010, 017 and 060. The story graph snapshot FK is added with the graph schema
-- after public.story_graph_snapshots exists.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  name text not null,
  status text not null default 'ACTIVE',
  active_knowledge_version bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  owner_user_id uuid references public.app_users(id) on delete restrict,
  sync_id uuid not null default gen_random_uuid(),
  sync_revision bigint not null default 1,
  active_story_graph_snapshot_id uuid,
  ai_supporter_learning_enabled boolean not null default true,
  ai_supporter_learning_updated_at timestamptz
);

-- Keep the migration safe if a manually provisioned schema already has the
-- initial project table, while ensuring every column in the accumulated
-- application contract exists before the migration is marked applied.
alter table public.projects
  add column if not exists owner_user_id uuid references public.app_users(id) on delete restrict,
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1,
  add column if not exists active_story_graph_snapshot_id uuid,
  add column if not exists ai_supporter_learning_enabled boolean not null default true,
  add column if not exists ai_supporter_learning_updated_at timestamptz;

do $project_owner_fk$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_owner_user_id_fkey'
      and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_owner_user_id_fkey
      foreign key (owner_user_id) references public.app_users(id) on delete restrict;
  end if;
end;
$project_owner_fk$;

update public.projects
set sync_id = gen_random_uuid()
where sync_id is null;

alter table public.projects
  alter column sync_id set not null,
  alter column sync_revision set default 1,
  alter column sync_revision set not null,
  alter column ai_supporter_learning_enabled set default true,
  alter column ai_supporter_learning_enabled set not null;

alter table public.projects
  drop constraint if exists projects_slug_key;

-- Supabase migration 010 intentionally permits ownerless legacy rows and
-- scopes slug uniqueness to the owner. NULLS NOT DISTINCT preserves one
-- ownerless row per slug, matching the existing unique-index semantics.
create unique index if not exists idx_projects_owner_slug_unique
  on public.projects(owner_user_id, slug) nulls not distinct;
create unique index if not exists idx_projects_sync_id_unique
  on public.projects(sync_id);

create or replace function public.selfhosted_touch_project_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.selfhosted_bump_project_sync_revision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.sync_revision := old.sync_revision + 1;
  return new;
end;
$$;

drop trigger if exists touch_projects_updated_at on public.projects;
create trigger touch_projects_updated_at
before update on public.projects
for each row execute function public.selfhosted_touch_project_updated_at();

drop trigger if exists bump_projects_sync_revision on public.projects;
create trigger bump_projects_sync_revision
before update on public.projects
for each row execute function public.selfhosted_bump_project_sync_revision();

create table if not exists public.knowledge_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version bigint not null,
  hash text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

create index if not exists idx_knowledge_versions_project
  on public.knowledge_versions(project_id, version desc);

create table if not exists public.gpt_action_idempotency (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  idempotency_key text not null,
  operation text not null,
  response_json jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (project_id, idempotency_key)
);

revoke all on public.projects, public.knowledge_versions, public.gpt_action_idempotency from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.projects, public.knowledge_versions, public.gpt_action_idempotency from novelos_app';
    execute 'grant select, insert, update on public.projects to novelos_app';
    execute 'grant select, insert on public.knowledge_versions to novelos_app';
    execute 'grant select, insert, update, delete on public.gpt_action_idempotency to novelos_app';
  end if;
end;
$grant_runtime$;

comment on table public.projects is
  'NovelOS project/workspace root. User identity references SelfHosted app_users; nullable owners preserve unclaimed legacy projects.';
comment on column public.projects.active_story_graph_snapshot_id is
  'References story_graph_snapshots after the SelfHosted story-graph schema migration is applied.';
comment on column public.projects.ai_supporter_learning_enabled is
  'Project-level author opt-out for system-wide AI supporter learning.';
