-- Keep project content owner-only. Admins can use a separate summary registry,
-- while ownership changes require an explicit decision from the current owner.

create or replace function public.can_manage_story_project(
  p_project_id uuid,
  p_actor_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.projects p
    join public.app_users actor on actor.id = p_actor_id
    where p.id = p_project_id
      and p.owner_user_id = p_actor_id
      and actor.status = 'active'
      and actor.role in ('editor', 'admin')
  );
$$;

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

alter table public.workspace_owner_transfer_requests enable row level security;
revoke all on table public.workspace_owner_transfer_requests from public, anon, authenticated;
grant select, insert, update on table public.workspace_owner_transfer_requests to service_role;

create or replace function public.decide_workspace_owner_transfer(
  p_request_id uuid,
  p_current_owner_user_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  transfer_row public.workspace_owner_transfer_requests;
  project_owner_user_id uuid;
begin
  if p_decision not in ('APPROVE', 'REJECT') then
    raise exception 'WORKSPACE_OWNER_TRANSFER_DECISION_INVALID';
  end if;

  select * into transfer_row
  from public.workspace_owner_transfer_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'WORKSPACE_OWNER_TRANSFER_NOT_FOUND';
  end if;
  if transfer_row.status <> 'PENDING' then
    raise exception 'WORKSPACE_OWNER_TRANSFER_NOT_PENDING';
  end if;
  if transfer_row.current_owner_user_id <> p_current_owner_user_id then
    raise exception 'WORKSPACE_OWNER_TRANSFER_FORBIDDEN';
  end if;

  select owner_user_id into project_owner_user_id
  from public.projects
  where id = transfer_row.project_id
  for update;
  if not found or project_owner_user_id <> p_current_owner_user_id then
    raise exception 'WORKSPACE_OWNER_TRANSFER_OWNER_CHANGED';
  end if;

  if p_decision = 'APPROVE' then
    if not exists (
      select 1 from public.app_users
      where id = transfer_row.requested_owner_user_id
        and status = 'active'
        and role in ('editor', 'admin')
    ) then
      raise exception 'WORKSPACE_OWNER_TRANSFER_TARGET_INVALID';
    end if;
    update public.projects
    set owner_user_id = transfer_row.requested_owner_user_id,
        updated_at = now()
    where id = transfer_row.project_id;
  end if;

  update public.workspace_owner_transfer_requests
  set status = case when p_decision = 'APPROVE' then 'APPROVED' else 'REJECTED' end,
      decided_at = now()
  where id = p_request_id;

  return jsonb_build_object(
    'requestId', p_request_id,
    'projectId', transfer_row.project_id,
    'status', case when p_decision = 'APPROVE' then 'APPROVED' else 'REJECTED' end
  );
end;
$$;

revoke execute on function public.decide_workspace_owner_transfer(uuid, uuid, text)
from public, anon, authenticated;
grant execute on function public.decide_workspace_owner_transfer(uuid, uuid, text)
to service_role;
