-- SelfHosted-native story skills, motifs and styles (accumulated Supabase schema:
-- 006/010/016/023/042/045/048/049/050/051/122/126). Reuses the taxonomy functions
-- and classifier trigger created by migration 010.
-- NOT included (still Supabase): create_project_skill_version, sync_project_skill_from_author,
-- skill promotion functions and author_mcp_skill_reads.

-- Permission flags added to GPT credentials by Supabase 023/036/042.
alter table public.gpt_access_credentials
  add column if not exists allow_project_skill_write boolean not null default false,
  add column if not exists allow_outline_chapter_list_self_approval boolean not null default false,
  add column if not exists allow_story_soft_delete boolean not null default false;

create table if not exists public.story_skills (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  owner_user_id uuid references public.app_users(id) on delete cascade,
  slug text not null,
  name text not null,
  description text not null default '',
  domain text not null check (domain in ('STORY','CODE','SYSTEM')),
  category text not null,
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','DRAFT','DEPRECATED','ARCHIVED')),
  version integer not null default 1 check (version > 0),
  instruction_md text not null default '',
  input_schema_json jsonb not null default '{}'::jsonb,
  output_schema_json jsonb not null default '{}'::jsonb,
  tags text[] not null default '{}',
  priority integer not null default 0,
  source_ref text,
  source_hash text,
  source_updated_at timestamptz,
  retrieval_json jsonb not null default '{}'::jsonb,
  reference_files_json jsonb not null default '{}'::jsonb,
  created_by_type text not null default 'SYNC',
  created_by_user_id uuid references public.app_users(id),
  created_by_gpt_credential_id uuid references public.gpt_access_credentials(id),
  promotion_status text not null default 'NOT_REQUESTED',
  promotion_reviewed_by_user_id uuid references public.app_users(id),
  promotion_reviewed_at timestamptz,
  promoted_from_skill_id uuid references public.story_skills(id),
  sync_id uuid not null default gen_random_uuid(),
  sync_revision bigint not null default 1,
  sync_deleted_at timestamptz,
  sync_content_md text,
  taxonomy_key text not null default 'skill.general',
  taxonomy_ancestors text[] not null default '{}',
  index_terms text[] not null default '{}',
  facet_keys text[] not null default '{}',
  resource_scope text generated always as (
    case
      when project_id is not null then 'PROJECT'
      when owner_user_id is not null then 'AUTHOR'
      else 'GLOBAL'
    end
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, slug, version),
  constraint story_skills_scope_owner_check
    check (not (project_id is not null and owner_user_id is not null)),
  constraint story_skills_created_by_type_check
    check (created_by_type in ('SYNC', 'USER', 'GPT', 'ADMIN_PROMOTION')),
  constraint story_skills_promotion_status_check
    check (promotion_status in ('NOT_REQUESTED', 'CANDIDATE', 'APPROVED_FOR_SYSTEM', 'REJECTED')),
  constraint story_skills_gpt_creator_check
    check (
      created_by_type <> 'GPT'
      or (project_id is not null and created_by_user_id is not null and created_by_gpt_credential_id is not null)
    ),
  constraint story_skills_retrieval_object_check
    check (jsonb_typeof(retrieval_json) = 'object'),
  constraint story_skills_approved_scope_check
    check (
      promotion_status <> 'APPROVED_FOR_SYSTEM'
      or status = 'ARCHIVED'
      or (project_id is null and owner_user_id is null)
    )
);

create table if not exists public.story_motifs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  owner_user_id uuid references public.app_users(id) on delete cascade,
  source_key text,
  name text not null,
  summary text not null default '',
  description_md text not null default '',
  category text not null default 'GENERAL',
  status text not null default 'ACTIVE'
    check (status in ('ACTIVE','DRAFT','DEPRECATED','ARCHIVED')),
  tags text[] not null default '{}',
  applicable_contexts text[] not null default '{}',
  avoid_contexts text[] not null default '{}',
  compatible_motifs text[] not null default '{}',
  conflicting_motifs text[] not null default '{}',
  setup_patterns jsonb not null default '[]'::jsonb,
  payoff_patterns jsonb not null default '[]'::jsonb,
  variation_notes text,
  overuse_warning_threshold integer not null default 3 check (overuse_warning_threshold > 0),
  usage_count integer not null default 0 check (usage_count >= 0),
  last_used_at timestamptz,
  repetition_family text,
  source_ref text,
  source_hash text,
  source_updated_at timestamptz,
  sync_id uuid not null default gen_random_uuid(),
  sync_revision bigint not null default 1,
  sync_deleted_at timestamptz,
  taxonomy_key text not null default 'motif.general',
  taxonomy_ancestors text[] not null default '{}',
  index_terms text[] not null default '{}',
  facet_keys text[] not null default '{}',
  resource_scope text generated always as (
    case
      when project_id is not null then 'PROJECT'
      when owner_user_id is not null then 'AUTHOR'
      else 'GLOBAL'
    end
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, source_key),
  constraint story_motifs_scope_owner_check
    check (not (project_id is not null and owner_user_id is not null))
);

create table if not exists public.story_styles (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  owner_user_id uuid references public.app_users(id) on delete cascade,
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
  taxonomy_key text not null default 'style.general',
  taxonomy_ancestors text[] not null default '{}',
  index_terms text[] not null default '{}',
  facet_keys text[] not null default '{}',
  resource_scope text generated always as (
    case
      when project_id is not null then 'PROJECT'
      when owner_user_id is not null then 'AUTHOR'
      else 'GLOBAL'
    end
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, source_key),
  constraint story_styles_scope_owner_check
    check (not (project_id is not null and owner_user_id is not null))
);

-- Skills indexes
create unique index if not exists idx_story_skills_active_project_sync
  on public.story_skills(project_id, sync_id)
  where project_id is not null and status = 'ACTIVE';
create unique index if not exists idx_story_skills_author_slug_version
  on public.story_skills(owner_user_id, slug, version)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_skills_search
  on public.story_skills(domain, status, category, priority desc);
create index if not exists idx_story_skills_project_catalog
  on public.story_skills(project_id, status, category, priority desc);
create index if not exists idx_story_skills_promotion_review
  on public.story_skills(project_id, promotion_status, updated_at desc);
create index if not exists idx_story_skills_trash
  on public.story_skills(project_id, sync_deleted_at) where sync_deleted_at is not null;
create index if not exists idx_story_skills_author_catalog
  on public.story_skills(owner_user_id, status, category, priority desc)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_skills_taxonomy
  on public.story_skills(domain, status, taxonomy_key, priority desc);
create index if not exists idx_story_skills_taxonomy_ancestors
  on public.story_skills using gin(taxonomy_ancestors);
create index if not exists idx_story_skills_index_terms
  on public.story_skills using gin(index_terms);
create index if not exists idx_story_skills_facet_keys
  on public.story_skills using gin(facet_keys);
create index if not exists idx_story_skills_tags
  on public.story_skills using gin(tags);
create index if not exists story_skills_mcp_slug_trgm_idx
  on public.story_skills using gin (slug gin_trgm_ops);
create index if not exists story_skills_mcp_name_trgm_idx
  on public.story_skills using gin (name gin_trgm_ops);
create index if not exists story_skills_mcp_description_trgm_idx
  on public.story_skills using gin (description gin_trgm_ops);

-- Motifs indexes
create unique index if not exists idx_story_motifs_project_sync_id
  on public.story_motifs(project_id, sync_id) nulls not distinct;
create unique index if not exists idx_story_motifs_author_source_key
  on public.story_motifs(owner_user_id, source_key)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_motifs_search
  on public.story_motifs(status, category, last_used_at);
create index if not exists idx_story_motifs_author_catalog
  on public.story_motifs(owner_user_id, status, category, updated_at desc)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_motifs_taxonomy
  on public.story_motifs(status, taxonomy_key, last_used_at);
create index if not exists idx_story_motifs_taxonomy_ancestors
  on public.story_motifs using gin(taxonomy_ancestors);
create index if not exists idx_story_motifs_index_terms
  on public.story_motifs using gin(index_terms);
create index if not exists idx_story_motifs_facet_keys
  on public.story_motifs using gin(facet_keys);

-- Styles indexes
create unique index if not exists idx_story_styles_scope_sync_id
  on public.story_styles(project_id, sync_id) nulls not distinct;
create unique index if not exists idx_story_styles_author_source_key
  on public.story_styles(owner_user_id, source_key)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_styles_retrieval
  on public.story_styles(resource_kind, status, priority desc, updated_at desc);
create index if not exists idx_story_styles_project_retrieval
  on public.story_styles(project_id, resource_kind, status, priority desc);
create index if not exists idx_story_styles_author_catalog
  on public.story_styles(owner_user_id, status, resource_kind, priority desc)
  where owner_user_id is not null and project_id is null;
create index if not exists idx_story_styles_taxonomy
  on public.story_styles(resource_kind, status, taxonomy_key, priority desc);
create index if not exists idx_story_styles_taxonomy_ancestors
  on public.story_styles using gin(taxonomy_ancestors);
create index if not exists idx_story_styles_index_terms
  on public.story_styles using gin(index_terms);
create index if not exists idx_story_styles_facet_keys
  on public.story_styles using gin(facet_keys);

-- Triggers: touch updated_at, bump sync revision, classify taxonomy.
do $triggers$
declare
  v_table text;
begin
  foreach v_table in array array['story_skills', 'story_motifs', 'story_styles']
  loop
    execute format('drop trigger if exists touch_%I_updated_at on public.%I', v_table, v_table);
    execute format(
      'create trigger touch_%I_updated_at before update on public.%I for each row execute function public.selfhosted_touch_project_updated_at()',
      v_table, v_table);
    execute format('drop trigger if exists bump_%I_sync_revision on public.%I', v_table, v_table);
    execute format(
      'create trigger bump_%I_sync_revision before update on public.%I for each row execute function public.selfhosted_bump_project_sync_revision()',
      v_table, v_table);
    execute format('drop trigger if exists classify_%I_taxonomy on public.%I', v_table, v_table);
    execute format(
      'create trigger classify_%I_taxonomy before insert or update on public.%I for each row execute function public.classify_story_resource_taxonomy()',
      v_table, v_table);
  end loop;
end;
$triggers$;

revoke all on public.story_skills, public.story_motifs, public.story_styles from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.story_skills, public.story_motifs, public.story_styles from novelos_app';
    execute 'grant select, insert, update on public.story_skills, public.story_motifs, public.story_styles to novelos_app';
  end if;
end;
$grant_runtime$;
