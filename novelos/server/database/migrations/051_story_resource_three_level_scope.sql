-- Three-level ownership for reusable creative resources.
-- GLOBAL: owner_user_id IS NULL AND project_id IS NULL
-- AUTHOR: owner_user_id IS NOT NULL AND project_id IS NULL
-- PROJECT: owner_user_id IS NULL AND project_id IS NOT NULL
--
-- Existing rows keep their current meaning. This migration intentionally does not
-- guess which historical GLOBAL rows belong to an author/project; those rows need
-- an explicit source-of-truth reassignment.

alter table public.story_skills
  add column if not exists owner_user_id uuid references public.app_users(id) on delete cascade;
alter table public.story_motifs
  add column if not exists owner_user_id uuid references public.app_users(id) on delete cascade;
alter table public.story_styles
  add column if not exists owner_user_id uuid references public.app_users(id) on delete cascade;

alter table public.story_skills
  drop constraint if exists story_skills_scope_owner_check;
alter table public.story_skills
  add constraint story_skills_scope_owner_check
  check (not (project_id is not null and owner_user_id is not null));

alter table public.story_motifs
  drop constraint if exists story_motifs_scope_owner_check;
alter table public.story_motifs
  add constraint story_motifs_scope_owner_check
  check (not (project_id is not null and owner_user_id is not null));

alter table public.story_styles
  drop constraint if exists story_styles_scope_owner_check;
alter table public.story_styles
  add constraint story_styles_scope_owner_check
  check (not (project_id is not null and owner_user_id is not null));

alter table public.story_skills
  add column if not exists resource_scope text generated always as (
    case
      when project_id is not null then 'PROJECT'
      when owner_user_id is not null then 'AUTHOR'
      else 'GLOBAL'
    end
  ) stored;
alter table public.story_motifs
  add column if not exists resource_scope text generated always as (
    case
      when project_id is not null then 'PROJECT'
      when owner_user_id is not null then 'AUTHOR'
      else 'GLOBAL'
    end
  ) stored;
alter table public.story_styles
  add column if not exists resource_scope text generated always as (
    case
      when project_id is not null then 'PROJECT'
      when owner_user_id is not null then 'AUTHOR'
      else 'GLOBAL'
    end
  ) stored;

-- Keep historical GLOBAL/PROJECT uniqueness semantics intact. Tightening NULL
-- semantics here could fail on already-synced global duplicates. AUTHOR is a new
-- scope, so these partial unique indexes are safe to introduce forward-only.
create unique index if not exists idx_story_skills_author_slug_version
  on public.story_skills(owner_user_id, slug, version)
  where owner_user_id is not null and project_id is null;
create unique index if not exists idx_story_motifs_author_source_key
  on public.story_motifs(owner_user_id, source_key)
  where owner_user_id is not null and project_id is null;
create unique index if not exists idx_story_styles_author_source_key
  on public.story_styles(owner_user_id, source_key)
  where owner_user_id is not null and project_id is null;

create index if not exists idx_story_skills_author_catalog
  on public.story_skills(owner_user_id, status, category, priority desc)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_motifs_author_catalog
  on public.story_motifs(owner_user_id, status, category, updated_at desc)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_styles_author_catalog
  on public.story_styles(owner_user_id, status, resource_kind, priority desc)
  where owner_user_id is not null and project_id is null;

-- Approved system skills are GLOBAL, not merely "not project-scoped".
alter table public.story_skills
  drop constraint if exists story_skills_approved_scope_check;
alter table public.story_skills
  add constraint story_skills_approved_scope_check
  check (
    promotion_status <> 'APPROVED_FOR_SYSTEM'
    or status = 'ARCHIVED'
    or (project_id is null and owner_user_id is null)
  );

comment on column public.story_skills.owner_user_id is
  'Scope owner for AUTHOR resources. Mutually exclusive with project_id; NULL with project_id NULL means GLOBAL.';
comment on column public.story_motifs.owner_user_id is
  'Scope owner for AUTHOR resources. Mutually exclusive with project_id; NULL with project_id NULL means GLOBAL.';
comment on column public.story_styles.owner_user_id is
  'Scope owner for AUTHOR resources. Mutually exclusive with project_id; NULL with project_id NULL means GLOBAL.';
