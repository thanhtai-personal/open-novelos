-- Persistent activity for creative work started from Author MCP widgets.
-- The service-role MCP server is the only access path; browser roles have no
-- direct table privileges or RLS policies.

create table if not exists public.author_mcp_activity_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  author_user_id uuid not null references public.app_users(id) on delete cascade,
  kind text not null check (
    kind in ('OUTLINE','CHAPTER_DRAFT','CHAPTER_REVISION','REVIEW','WORLD_STATE')
  ),
  status text not null default 'RUNNING' check (
    status in ('RUNNING','COMPLETED','FAILED','CANCELLED')
  ),
  title text not null check (char_length(title) between 1 and 300),
  target_type text check (target_type is null or char_length(target_type) <= 80),
  target_id text check (target_id is null or char_length(target_id) <= 300),
  result_type text check (result_type is null or char_length(result_type) <= 80),
  result_id text check (result_id is null or char_length(result_id) <= 300),
  error_code text check (error_code is null or char_length(error_code) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  check (
    (status = 'RUNNING' and completed_at is null)
    or (status <> 'RUNNING' and completed_at is not null)
  )
);

create index if not exists idx_author_mcp_activity_author_project_updated
  on public.author_mcp_activity_runs(author_user_id, project_id, updated_at desc);

create index if not exists idx_author_mcp_activity_running
  on public.author_mcp_activity_runs(author_user_id, project_id, updated_at desc)
  where status = 'RUNNING';

create or replace function public.guard_author_mcp_activity_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1
    from public.projects
    where id = new.project_id
      and owner_user_id = new.author_user_id
  ) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_author_mcp_activity_owner
  on public.author_mcp_activity_runs;
create trigger guard_author_mcp_activity_owner
before insert or update of project_id, author_user_id
on public.author_mcp_activity_runs
for each row execute function public.guard_author_mcp_activity_owner();

drop trigger if exists touch_author_mcp_activity_runs_updated_at
  on public.author_mcp_activity_runs;
create trigger touch_author_mcp_activity_runs_updated_at
before update on public.author_mcp_activity_runs
for each row execute function public.touch_updated_at();

alter table public.author_mcp_activity_runs enable row level security;
revoke all on table public.author_mcp_activity_runs from anon, authenticated;
revoke execute on function public.guard_author_mcp_activity_owner()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update on table public.author_mcp_activity_runs
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
