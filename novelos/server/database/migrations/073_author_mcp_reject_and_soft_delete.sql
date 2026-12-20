-- Give rejection and reversible deletion their own conversation-scoped grants.
alter table public.author_mcp_session_permissions
  drop constraint if exists author_mcp_session_permissions_permission_check;
alter table public.author_mcp_session_permissions
  add constraint author_mcp_session_permissions_permission_check
  check (permission in ('review.approve', 'review.reject', 'story.soft_delete'));

create or replace function public.grant_author_mcp_session_permission(
  p_project_id uuid, p_user_id uuid, p_oauth_client_id text,
  p_chat_session_hash text, p_permission text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_row public.author_mcp_session_permissions%rowtype;
begin
  if p_permission not in ('review.approve', 'review.reject', 'story.soft_delete')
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
  if p_permission not in ('review.approve', 'review.reject', 'story.soft_delete') then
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

create or replace function public.reject_story_review_with_mcp_session(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_oauth_client_id text, p_chat_session_hash text,
  p_reason_code text, p_reason_text text default null, p_review_note text default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_review public.review_items%rowtype;
begin
  if not exists (select 1 from public.projects where id = p_project_id and owner_user_id = p_reviewer_id) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  perform 1 from public.author_mcp_session_permissions permission_row
  where permission_row.project_id = p_project_id and permission_row.user_id = p_reviewer_id
    and permission_row.oauth_client_id = p_oauth_client_id
    and permission_row.chat_session_hash = p_chat_session_hash
    and permission_row.permission = 'review.reject'
    and permission_row.revoked_at is null and permission_row.expires_at > now()
  for share;
  if not found then raise exception 'AUTHOR_MCP_SESSION_REJECT_REQUIRED'; end if;
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.status <> 'PENDING_REVIEW' or v_review.target_type <> 'DOCUMENT'
     or v_review.target_version_id is null then
    raise exception 'MCP_SESSION_REJECT_TARGET_DENIED';
  end if;
  return public.submit_story_review_decision(
    p_project_id, p_review_id, p_reviewer_id, 'REJECTED', null,
    p_reason_code, p_reason_text, p_review_note, '[]'::jsonb
  );
end;
$$;
revoke execute on function public.reject_story_review_with_mcp_session(uuid, uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.reject_story_review_with_mcp_session(uuid, uuid, uuid, text, text, text, text, text) to service_role;

create or replace function public.soft_delete_story_record_with_mcp_session(
  p_project_id uuid, p_user_id uuid, p_oauth_client_id text,
  p_chat_session_hash text, p_target_type text, p_target_id uuid, p_reason text
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare v_table text; v_deleted_at timestamptz := now(); v_id uuid;
begin
  if not exists (select 1 from public.projects where id = p_project_id and owner_user_id = p_user_id) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  perform 1 from public.author_mcp_session_permissions permission_row
  where permission_row.project_id = p_project_id and permission_row.user_id = p_user_id
    and permission_row.oauth_client_id = p_oauth_client_id
    and permission_row.chat_session_hash = p_chat_session_hash
    and permission_row.permission = 'story.soft_delete'
    and permission_row.revoked_at is null and permission_row.expires_at > now()
  for share;
  if not found then raise exception 'AUTHOR_MCP_SESSION_SOFT_DELETE_REQUIRED'; end if;
  if length(btrim(coalesce(p_reason, ''))) not between 1 and 500 then
    raise exception 'SOFT_DELETE_REASON_REQUIRED';
  end if;
  v_table := case p_target_type
    when 'DOCUMENT' then 'story_documents'
    when 'ENTITY' then 'story_entities'
    when 'IDEA' then 'story_ideas'
    when 'SKILL' then 'story_skills'
  end;
  if v_table is null then raise exception 'SOFT_DELETE_TARGET_TYPE_INVALID'; end if;
  execute format('update public.%I set sync_deleted_at = $1 where id = $2 and project_id = $3 and sync_deleted_at is null returning id', v_table)
    into v_id using v_deleted_at, p_target_id, p_project_id;
  if v_id is null then raise exception 'SOFT_DELETE_TARGET_NOT_FOUND'; end if;
  insert into public.audit_logs
    (actor_id, action, entity_type, entity_id, metadata, project_id,
     actor_type, actor_external_id, story_target_type, story_target_id, payload_json)
  values
    (p_user_id, 'story.record.soft_delete', 'story_record', v_id,
     jsonb_build_object('reason', p_reason), p_project_id,
     'AUTHOR', p_user_id::text, p_target_type, v_id::text,
     jsonb_build_object('reason', p_reason, 'targetType', p_target_type));
  return jsonb_build_object('id', v_id, 'targetType', p_target_type, 'deletedAt', v_deleted_at);
end;
$$;
revoke execute on function public.soft_delete_story_record_with_mcp_session(uuid, uuid, text, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.soft_delete_story_record_with_mcp_session(uuid, uuid, text, text, text, uuid, text) to service_role;
