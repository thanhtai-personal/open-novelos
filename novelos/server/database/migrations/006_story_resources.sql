-- Creative resource registry for STORY-domain skills, ideas and motifs.

create table if not exists public.story_skills (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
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
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, slug, version)
);

create table if not exists public.story_ideas (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  source_key text,
  title text not null,
  summary text not null default '',
  content_md text not null default '',
  status text not null default 'INBOX'
    check (status in ('INBOX','ACTIVE','CONSIDERED','USED','REJECTED','ARCHIVED')),
  priority text not null default 'MEDIUM'
    check (priority in ('LOW','MEDIUM','HIGH','CRITICAL')),
  tags text[] not null default '{}',
  characters text[] not null default '{}',
  locations text[] not null default '{}',
  arc_refs text[] not null default '{}',
  theme_refs text[] not null default '{}',
  source text,
  origin text,
  created_by_type text not null default 'IMPORT'
    check (created_by_type in ('GPT','AUTHOR','IMPORT','SYSTEM')),
  created_by_id text not null default 'import',
  source_ref text,
  source_hash text,
  source_updated_at timestamptz,
  metadata_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, source_key)
);

create table if not exists public.story_motifs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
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
  source_ref text,
  source_hash text,
  source_updated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, source_key)
);

create table if not exists public.story_resource_usage (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  artifact_type text not null check (artifact_type in ('DOCUMENT_VERSION','ENTITY_VERSION','IDEA')),
  artifact_id uuid not null,
  resource_type text not null check (resource_type in ('SKILL','IDEA','MOTIF')),
  resource_id uuid not null,
  resource_version integer,
  usage_json jsonb not null default '{}'::jsonb,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  unique (artifact_type, artifact_id, resource_type, resource_id)
);

create index if not exists idx_story_skills_search
  on public.story_skills(domain, status, category, priority desc);
create index if not exists idx_story_ideas_search
  on public.story_ideas(project_id, status, priority, updated_at desc);
create index if not exists idx_story_motifs_search
  on public.story_motifs(status, category, last_used_at);
create index if not exists idx_story_resource_usage_resource
  on public.story_resource_usage(project_id, resource_type, resource_id, approved_at desc);

drop trigger if exists touch_story_skills_updated_at on public.story_skills;
create trigger touch_story_skills_updated_at
before update on public.story_skills
for each row execute function public.touch_updated_at();

drop trigger if exists touch_story_ideas_updated_at on public.story_ideas;
create trigger touch_story_ideas_updated_at
before update on public.story_ideas
for each row execute function public.touch_updated_at();

drop trigger if exists touch_story_motifs_updated_at on public.story_motifs;
create trigger touch_story_motifs_updated_at
before update on public.story_motifs
for each row execute function public.touch_updated_at();

alter table public.story_skills enable row level security;
alter table public.story_ideas enable row level security;
alter table public.story_motifs enable row level security;
alter table public.story_resource_usage enable row level security;
