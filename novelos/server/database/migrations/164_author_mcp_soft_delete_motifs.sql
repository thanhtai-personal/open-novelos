-- Extend recoverable Author MCP trash to project motifs.
-- Keep the existing session-scoped permission, owner checks, audit event and
-- reversible sync_deleted_at semantics; only expand the supported target set.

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
    when 'MOTIF' then 'story_motifs'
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
