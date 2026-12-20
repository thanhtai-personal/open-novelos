-- Story-domain versioning foundation for NovelOS × GPT ltthiendao.
-- Append-only migration: does not alter or remove existing publishing tables.

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  status text not null default 'ACTIVE',
  active_knowledge_version bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.story_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  document_type text not null,
  slug text not null,
  title text not null,
  current_active_version_id uuid,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, document_type, slug)
);

create table if not exists public.story_document_versions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.story_documents(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null check (
    status in ('RAW','DRAFT','PENDING_REVIEW','APPROVED','REJECTED','SUPERSEDED','PUBLISHED','STALE')
  ),
  content_md text not null default '',
  content_json jsonb,
  base_version_id uuid references public.story_document_versions(id),
  knowledge_version bigint not null default 0,
  created_by_type text not null check (created_by_type in ('GPT','AUTHOR','IMPORT','SYSTEM')),
  created_by_id text not null,
  change_summary text,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users(id),
  reviewed_at timestamptz,
  unique (document_id, version_number)
);

alter table public.story_documents
  drop constraint if exists story_documents_current_active_version_id_fkey;
alter table public.story_documents
  add constraint story_documents_current_active_version_id_fkey
  foreign key (current_active_version_id)
  references public.story_document_versions(id)
  on delete set null;

create table if not exists public.story_entities (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  entity_type text not null,
  canonical_name text not null,
  slug text not null,
  active_version_id uuid,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, entity_type, slug)
);

create table if not exists public.story_entity_versions (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.story_entities(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  status text not null check (
    status in ('RAW','DRAFT','PENDING_REVIEW','APPROVED','REJECTED','SUPERSEDED','PUBLISHED','STALE')
  ),
  data_json jsonb not null default '{}'::jsonb,
  content_md text not null default '',
  base_version_id uuid references public.story_entity_versions(id),
  knowledge_version bigint not null default 0,
  created_by_type text not null check (created_by_type in ('GPT','AUTHOR','IMPORT','SYSTEM')),
  created_by_id text not null,
  change_summary text,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users(id),
  reviewed_at timestamptz,
  unique (entity_id, version_number)
);

alter table public.story_entities
  drop constraint if exists story_entities_active_version_id_fkey;
alter table public.story_entities
  add constraint story_entities_active_version_id_fkey
  foreign key (active_version_id)
  references public.story_entity_versions(id)
  on delete set null;

create table if not exists public.review_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  target_type text not null check (target_type in ('DOCUMENT','ENTITY','IDEA','MOTIF')),
  target_id uuid not null,
  target_version_id uuid,
  review_type text not null check (
    review_type in (
      'CHAPTER_DRAFT','OUTLINE_PROPOSAL','CANON_PROPOSAL','CHARACTER_PROPOSAL',
      'WORLD_PROPOSAL','REVISION','IDEA','MOTIF_PROPOSAL'
    )
  ),
  status text not null default 'PENDING_REVIEW'
    check (status in ('PENDING_REVIEW','APPROVED','REJECTED','STALE')),
  priority text not null default 'MEDIUM'
    check (priority in ('LOW','MEDIUM','HIGH','CRITICAL')),
  title text not null,
  summary text,
  created_by_type text not null check (created_by_type in ('GPT','AUTHOR','IMPORT','SYSTEM')),
  created_by_id text not null,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.app_users(id),
  reviewed_at timestamptz,
  review_note text
);

create table if not exists public.knowledge_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version bigint not null,
  hash text not null,
  reason text not null,
  created_at timestamptz not null default now(),
  unique (project_id, version)
);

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

alter table public.audit_logs add column if not exists project_id uuid references public.projects(id) on delete set null;
alter table public.audit_logs add column if not exists actor_type text;
alter table public.audit_logs add column if not exists actor_external_id text;
alter table public.audit_logs add column if not exists story_target_type text;
alter table public.audit_logs add column if not exists story_target_id text;
alter table public.audit_logs add column if not exists payload_json jsonb;

create index if not exists idx_story_documents_project_type
  on public.story_documents(project_id, document_type);
create index if not exists idx_story_document_versions_document_status
  on public.story_document_versions(document_id, status, version_number desc);
create index if not exists idx_story_entities_project_type
  on public.story_entities(project_id, entity_type);
create index if not exists idx_story_entity_versions_entity_status
  on public.story_entity_versions(entity_id, status, version_number desc);
create index if not exists idx_review_items_project_status
  on public.review_items(project_id, status, created_at desc);
create index if not exists idx_knowledge_versions_project
  on public.knowledge_versions(project_id, version desc);

drop trigger if exists touch_projects_updated_at on public.projects;
create trigger touch_projects_updated_at
before update on public.projects
for each row execute function public.touch_updated_at();

drop trigger if exists touch_story_documents_updated_at on public.story_documents;
create trigger touch_story_documents_updated_at
before update on public.story_documents
for each row execute function public.touch_updated_at();

drop trigger if exists touch_story_entities_updated_at on public.story_entities;
create trigger touch_story_entities_updated_at
before update on public.story_entities
for each row execute function public.touch_updated_at();

alter table public.projects enable row level security;
alter table public.story_documents enable row level security;
alter table public.story_document_versions enable row level security;
alter table public.story_entities enable row level security;
alter table public.story_entity_versions enable row level security;
alter table public.review_items enable row level security;
alter table public.knowledge_versions enable row level security;
alter table public.gpt_action_idempotency enable row level security;
