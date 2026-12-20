-- Keep each skill's optional reference files on the same immutable skill version.
-- Catalog reads continue to select only retrieval metadata, not the full library.
alter table public.story_skills
  add column if not exists reference_files_json jsonb not null default '{}'::jsonb;

-- A tool read is evidence that the current conversation fetched a skill body.
-- It is scoped to a project, author, client, conversation, and immutable skill version.
create table if not exists public.author_mcp_skill_reads (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null,
  oauth_client_id text not null,
  chat_session_hash text not null,
  skill_id uuid not null references public.story_skills(id) on delete cascade,
  skill_version integer not null check (skill_version > 0),
  read_at timestamptz not null default now(),
  primary key (project_id, user_id, oauth_client_id, chat_session_hash, skill_id, skill_version)
);

create index if not exists author_mcp_skill_reads_expiry_idx
  on public.author_mcp_skill_reads(read_at);

alter table public.author_mcp_skill_reads enable row level security;
revoke all on table public.author_mcp_skill_reads from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.author_mcp_skill_reads to service_role;
  end if;
end;
$$;
