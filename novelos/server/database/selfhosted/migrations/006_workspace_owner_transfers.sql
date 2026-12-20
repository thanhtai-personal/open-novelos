-- SelfHosted-native workspace ownership transfer requests.
-- The request/decision operations are implemented transactionally in the API;
-- this table preserves the Supabase 033/034 state and uniqueness contracts.

create table if not exists public.workspace_owner_transfer_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  current_owner_user_id uuid not null references public.app_users(id) on delete restrict,
  requested_owner_user_id uuid not null references public.app_users(id) on delete restrict,
  requested_by_user_id uuid references public.app_users(id) on delete set null,
  status text not null default 'PENDING'
    check (status in ('PENDING', 'APPROVED', 'REJECTED')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (current_owner_user_id <> requested_owner_user_id)
);

create unique index if not exists idx_workspace_owner_transfer_pending_project
  on public.workspace_owner_transfer_requests(project_id)
  where status = 'PENDING';

create index if not exists idx_workspace_owner_transfer_pending_owner
  on public.workspace_owner_transfer_requests(current_owner_user_id, created_at desc)
  where status = 'PENDING';

create index if not exists idx_workspace_owner_transfer_requested_owner
  on public.workspace_owner_transfer_requests(requested_owner_user_id, created_at desc);

revoke all on public.workspace_owner_transfer_requests from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.workspace_owner_transfer_requests from novelos_app';
    execute 'grant select, insert, update on public.workspace_owner_transfer_requests to novelos_app';
  end if;
end;
$grant_runtime$;

comment on table public.workspace_owner_transfer_requests is
  'Owner-consented transfer requests. Request and decision operations must lock the project and request rows in one transaction.';
