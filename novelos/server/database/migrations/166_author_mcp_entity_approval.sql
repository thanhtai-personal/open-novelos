-- Permit an explicitly owner-authorized ChatGPT session to approve pending
-- ENTITY proposals, just like DOCUMENT proposals. Preserve all existing
-- owner/session/expiry checks and delegate version/owner guards to the
-- existing story review decision function. The AI outline wrapper remains
-- untouched; this migration only replaces its inner permission gate.

create or replace function public.approve_story_review_with_mcp_session_before_ai_guards(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_oauth_client_id text,
  p_chat_session_hash text,
  p_expected_base_version_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.review_items%rowtype;
begin
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_reviewer_id
  ) then
    raise exception 'AUTHOR_MCP_SESSION_PERMISSION_OWNER_REQUIRED';
  end if;
  perform 1
  from public.author_mcp_session_permissions permission_row
  where permission_row.project_id = p_project_id
    and permission_row.user_id = p_reviewer_id
    and permission_row.oauth_client_id = p_oauth_client_id
    and permission_row.chat_session_hash = p_chat_session_hash
    and permission_row.permission = 'review.approve'
    and permission_row.revoked_at is null
    and permission_row.expires_at > now()
  for share;
  if not found then
    raise exception 'AUTHOR_MCP_SESSION_APPROVAL_REQUIRED';
  end if;

  select * into v_review
  from public.review_items review_row
  where review_row.id = p_review_id
    and review_row.project_id = p_project_id
  for update;
  if not found then
    raise exception 'REVIEW_NOT_FOUND';
  end if;
  if v_review.status <> 'PENDING_REVIEW'
     or v_review.target_type not in ('DOCUMENT', 'ENTITY')
     or v_review.target_version_id is null then
    raise exception 'MCP_SESSION_APPROVAL_TARGET_DENIED';
  end if;

  return public.submit_story_review_decision(
    p_project_id,
    p_review_id,
    p_reviewer_id,
    'APPROVED',
    p_expected_base_version_id,
    null,
    null,
    'Approved through NovelOS Author MCP under the author-granted session permission.',
    '[]'::jsonb
  );
end;
$$;

revoke execute on function public.approve_story_review_with_mcp_session_before_ai_guards(uuid, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.approve_story_review_with_mcp_session_before_ai_guards(uuid, uuid, uuid, text, text, uuid)
  to service_role;
