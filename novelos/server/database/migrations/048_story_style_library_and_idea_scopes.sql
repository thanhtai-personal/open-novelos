-- First-class style resources and explicit creative routing scopes.
-- Source Markdown remains authoritative; these rows are rebuildable projections.

alter table public.story_ideas
  add column if not exists creative_scope text not null default 'GENERAL';

update public.story_ideas
set creative_scope = case
  when upper(coalesce(metadata_json->>'role', '')) = 'SOURCE_PATTERN' then 'MOTIF'
  when upper(coalesce(metadata_json->>'type', '')) = 'SCENE' then 'SCENE'
  when upper(coalesce(metadata_json->>'type', '')) = 'WORLDBUILDING' then 'WORLD_INITIAL'
  when upper(coalesce(metadata_json->>'type', '')) in (
    'ARC', 'FORESHADOW', 'MYSTERY', 'CHARACTER', 'PAYOFF', 'CRAFT'
  ) then 'MOTIF'
  else 'GENERAL'
end
where creative_scope = 'GENERAL';

alter table public.story_ideas
  drop constraint if exists story_ideas_creative_scope_check;
alter table public.story_ideas
  add constraint story_ideas_creative_scope_check
  check (creative_scope in ('GENERAL', 'WORLD_INITIAL', 'MOTIF', 'SCENE'));

create index if not exists idx_story_ideas_creative_scope
  on public.story_ideas(project_id, creative_scope, status, updated_at desc);

comment on column public.story_ideas.creative_scope is
  'Runtime routing scope. This is distinct from the author-facing free-form Scope field stored in metadata_json.';

create table if not exists public.story_styles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  source_key text not null,
  sync_id uuid not null default gen_random_uuid(),
  sync_revision bigint not null default 1,
  sync_deleted_at timestamptz,
  name text not null,
  summary text not null default '',
  instruction_md text not null default '',
  resource_kind text not null default 'STYLE_PROFILE'
    check (resource_kind in ('STYLE_PROFILE', 'SCENE_DESCRIPTION')),
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE', 'DRAFT', 'DEPRECATED', 'ARCHIVED')),
  tags text[] not null default '{}',
  genre_refs text[] not null default '{}',
  applicable_contexts text[] not null default '{}',
  avoid_contexts text[] not null default '{}',
  priority integer not null default 0,
  metadata_json jsonb not null default '{}'::jsonb,
  source_ref text,
  source_hash text,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, source_key)
);

create unique index if not exists idx_story_styles_scope_sync_id
  on public.story_styles(project_id, sync_id) nulls not distinct;
create index if not exists idx_story_styles_retrieval
  on public.story_styles(resource_kind, status, priority desc, updated_at desc);
create index if not exists idx_story_styles_project_retrieval
  on public.story_styles(project_id, resource_kind, status, priority desc);

drop trigger if exists touch_story_styles_updated_at on public.story_styles;
create trigger touch_story_styles_updated_at
before update on public.story_styles
for each row execute function public.touch_updated_at();

drop trigger if exists bump_story_styles_sync_revision on public.story_styles;
create trigger bump_story_styles_sync_revision
before update on public.story_styles
for each row execute function public.bump_story_sync_revision();

alter table public.story_resource_usage
  drop constraint if exists story_resource_usage_resource_type_check;
alter table public.story_resource_usage
  add constraint story_resource_usage_resource_type_check
  check (resource_type in ('SKILL', 'IDEA', 'MOTIF', 'STYLE'));

alter table public.story_resource_feedback
  drop constraint if exists story_resource_feedback_resource_type_check;
alter table public.story_resource_feedback
  add constraint story_resource_feedback_resource_type_check
  check (resource_type in ('SKILL', 'IDEA', 'MOTIF', 'STYLE', 'REFERENCE'));

alter table public.story_resource_events
  drop constraint if exists story_resource_events_resource_type_check;
alter table public.story_resource_events
  add constraint story_resource_events_resource_type_check
  check (resource_type in ('SKILL', 'IDEA', 'MOTIF', 'STYLE', 'REFERENCE'));

-- Keep explicit review attribution aligned with the expanded resource type.
-- Reuse the audited 018 function body and change only its allow-list.
do $$
declare
  v_definition text;
  v_updated text;
begin
  select pg_get_functiondef(routine.oid)
  into v_definition
  from pg_proc routine
  join pg_namespace namespace on namespace.oid = routine.pronamespace
  where namespace.nspname = 'public'
    and routine.proname = 'submit_story_review_decision'
  limit 1;

  if v_definition is null then
    raise exception 'submit_story_review_decision function is missing';
  end if;

  v_updated := replace(
    v_definition,
    'not in (''SKILL'', ''IDEA'', ''MOTIF'')',
    'not in (''SKILL'', ''IDEA'', ''MOTIF'', ''STYLE'')'
  );
  if v_updated = v_definition then
    raise exception 'submit_story_review_decision resource allow-list was not found';
  end if;
  execute v_updated;
end;
$$;

alter table public.story_styles enable row level security;

-- Authoring resources are service-bound. Keep them outside the browser Data API;
-- NestJS applies membership/role checks and uses the service role for storage.
revoke all on table public.story_styles from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete
      on table public.story_styles to service_role;
  end if;
end;
$$;

comment on table public.story_styles is
  'Rebuildable style library projection. STYLE_PROFILE controls voice/register; SCENE_DESCRIPTION provides conditional scene-description material.';
