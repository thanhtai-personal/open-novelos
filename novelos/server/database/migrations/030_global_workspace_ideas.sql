-- Global workspace ideas belong to the admin Cloud inbox, not to a local
-- NovelOS checkout. All access is mediated by the authenticated Nest API.

create table if not exists public.global_workspace_ideas (
  id bigint generated always as identity primary key,
  title text not null check (length(btrim(title)) between 1 and 300),
  status text not null default 'NEW'
    check (status in ('NEW', 'CANDIDATE', 'ADOPTED', 'PARKED', 'REJECTED', 'DELETED')),
  type text not null default 'OTHER'
    check (type in ('ARC', 'SCENE', 'FORESHADOW', 'MYSTERY', 'CHARACTER', 'WORLDBUILDING', 'PAYOFF', 'CRAFT', 'OTHER')),
  scope text not null default 'OPEN',
  priority text not null default 'MEDIUM'
    check (priority in ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
  origin text not null default 'WORKSPACE',
  tags text not null default '',
  owner_links text not null default '',
  summary text not null default '',
  story_value text not null default '',
  constraints text not null default '',
  notes text not null default '',
  created_project_ref text,
  created_by_user_id uuid not null references public.app_users(id) on delete restrict,
  updated_by_user_id uuid references public.app_users(id) on delete set null,
  is_archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_global_workspace_ideas_inbox
  on public.global_workspace_ideas(is_archived, status, type, id);
create index if not exists idx_global_workspace_ideas_project
  on public.global_workspace_ideas(created_project_ref)
  where created_project_ref is not null;

alter table public.global_workspace_ideas enable row level security;
revoke all on table public.global_workspace_ideas from public, anon, authenticated;
grant select, insert, update, delete on table public.global_workspace_ideas to service_role;
grant usage, select on sequence public.global_workspace_ideas_id_seq to service_role;
