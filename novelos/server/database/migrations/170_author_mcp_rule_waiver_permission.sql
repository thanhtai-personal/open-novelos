-- Session rule waiver: the author may let the AI save with recorded warnings
-- when waivable NovelOS rules are not met, for one project and chat session.
-- Additive: existing grants and the three existing permissions are unchanged.
--
-- Rollback (run only after revoking every workflow.rule_waiver row):
--   delete from public.author_mcp_session_permissions where permission = 'workflow.rule_waiver';
--   then re-run the constraint and both functions from migration 073 unchanged.

alter table public.author_mcp_session_permissions
  drop constraint if exists author_mcp_session_permissions_permission_check;
alter table public.author_mcp_session_permissions
  add constraint author_mcp_session_permissions_permission_check
  check (permission in ('review.approve', 'review.reject', 'story.soft_delete', 'workflow.rule_waiver'));

create or replace function public.grant_author_mcp_session_permission(
  p_project_id uuid, p_user_id uuid, p_oauth_client_id text,
  p_chat_session_hash text, p_permission text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_row public.author_mcp_session_permissions%rowtype;
begin
  if p_permission not in ('review.approve', 'review.reject', 'story.soft_delete', 'workflow.rule_waiver')
     or length(coalesce(p_oauth_client_id, '')) not between 1 and 200
     or coalesce(p_chat_session_hash, '') !~ '^[a-f0-9]{64}$' then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_INPUT_INVALID';
  end if;
  if not exists (select 1 from public.projects where id = p_project_id and owner_user_id = p_user_id) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  insert into public.author_mcp_session_permissions
    (project_id, user_id, oauth_client_id, chat_session_hash, permission, granted_at, expires_at, revoked_at)
  values (p_project_id, p_user_id, p_oauth_client_id, p_chat_session_hash,
          p_permission, now(), now() + interval '24 hours', null)
  on conflict (project_id, user_id, oauth_client_id, chat_session_hash, permission)
  do update set granted_at = now(), expires_at = now() + interval '24 hours', revoked_at = null
  returning * into v_row;
  return jsonb_build_object('granted', true, 'scope', v_row.permission, 'expiresAt', v_row.expires_at);
end;
$$;
revoke execute on function public.grant_author_mcp_session_permission(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.grant_author_mcp_session_permission(uuid, uuid, text, text, text) to service_role;

create or replace function public.revoke_author_mcp_session_permission(
  p_project_id uuid, p_user_id uuid, p_oauth_client_id text,
  p_chat_session_hash text, p_permission text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_count integer;
begin
  if p_permission not in ('review.approve', 'review.reject', 'story.soft_delete', 'workflow.rule_waiver') then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_INPUT_INVALID';
  end if;
  if not exists (select 1 from public.projects where id = p_project_id and owner_user_id = p_user_id) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  update public.author_mcp_session_permissions set revoked_at = now()
  where project_id = p_project_id and user_id = p_user_id
    and oauth_client_id = p_oauth_client_id and chat_session_hash = p_chat_session_hash
    and permission = p_permission and revoked_at is null;
  get diagnostics v_count = row_count;
  return jsonb_build_object('revoked', v_count > 0, 'scope', p_permission);
end;
$$;
revoke execute on function public.revoke_author_mcp_session_permission(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.revoke_author_mcp_session_permission(uuid, uuid, text, text, text) to service_role;
