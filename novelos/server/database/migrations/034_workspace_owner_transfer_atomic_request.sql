-- Create transfer requests atomically with the ownership check so stale admin
-- selections cannot leave a pending request that the current owner cannot act on.

create or replace function public.request_workspace_owner_transfer(
  p_project_id uuid,
  p_current_owner_user_id uuid,
  p_requested_owner_user_id uuid,
  p_requested_by_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  current_project_owner uuid;
begin
  if not exists (
    select 1 from public.app_users
    where id = p_requested_by_user_id
      and status = 'active'
      and role = 'admin'
  ) then
    raise exception 'WORKSPACE_OWNER_TRANSFER_ADMIN_REQUIRED';
  end if;

  select owner_user_id into current_project_owner
  from public.projects
  where id = p_project_id
  for update;
  if not found then
    raise exception 'WORKSPACE_OWNER_TRANSFER_NOT_FOUND';
  end if;
  if current_project_owner is null
     or current_project_owner <> p_current_owner_user_id then
    raise exception 'WORKSPACE_OWNER_TRANSFER_OWNER_CHANGED';
  end if;
  if p_current_owner_user_id = p_requested_owner_user_id then
    raise exception 'WORKSPACE_OWNER_TRANSFER_TARGET_UNCHANGED';
  end if;
  if not exists (
    select 1 from public.app_users
    where id = p_requested_owner_user_id
      and status = 'active'
      and role in ('editor', 'admin')
  ) then
    raise exception 'WORKSPACE_OWNER_TRANSFER_TARGET_INVALID';
  end if;

  insert into public.workspace_owner_transfer_requests (
    project_id,
    current_owner_user_id,
    requested_owner_user_id,
    requested_by_user_id
  ) values (
    p_project_id,
    p_current_owner_user_id,
    p_requested_owner_user_id,
    p_requested_by_user_id
  );

  return jsonb_build_object('projectId', p_project_id, 'status', 'PENDING');
end;
$$;

revoke execute on function public.request_workspace_owner_transfer(uuid, uuid, uuid, uuid)
from public, anon, authenticated;
grant execute on function public.request_workspace_owner_transfer(uuid, uuid, uuid, uuid)
to service_role;
