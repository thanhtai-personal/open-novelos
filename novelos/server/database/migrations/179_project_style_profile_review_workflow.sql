-- Style Profile updates use the existing review_items lifecycle.
alter table public.review_items
  drop constraint if exists review_items_target_type_check,
  drop constraint if exists review_items_review_type_check;

alter table public.review_items
  add constraint review_items_target_type_check
    check (target_type in ('DOCUMENT','ENTITY','IDEA','MOTIF','STYLE')),
  add constraint review_items_review_type_check
    check (review_type in (
      'CHAPTER_DRAFT','OUTLINE_PROPOSAL','CANON_PROPOSAL','CHARACTER_PROPOSAL',
      'WORLD_PROPOSAL','REVISION','IDEA','MOTIF_PROPOSAL','STYLE_PROFILE_UPDATE'
    )),
  add column if not exists proposal_json jsonb not null default '{}'::jsonb,
  add column if not exists base_target_revision bigint;

create index if not exists idx_review_items_pending_style
  on public.review_items(project_id, target_id, created_at desc)
  where target_type = 'STYLE' and status = 'PENDING_REVIEW';

create or replace function public.create_project_style_review(
  p_project_id uuid,
  p_style_id uuid,
  p_author_id uuid,
  p_proposal jsonb
)
returns public.review_items
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_style public.story_styles;
  v_review public.review_items;
begin
  if not exists (
    select 1 from public.projects
    where id = p_project_id and owner_user_id = p_author_id
  ) then
    raise exception 'PROJECT_STYLE_OWNER_REQUIRED';
  end if;

  if jsonb_typeof(p_proposal) is distinct from 'object' then
    raise exception 'PROJECT_STYLE_PROPOSAL_INVALID';
  end if;
  if p_proposal - array['name','summary','instructionMd','tags'] <> '{}'::jsonb
    or length(btrim(coalesce(p_proposal->>'name',''))) not between 1 and 200
    or length(coalesce(p_proposal->>'summary','')) > 2000
    or length(btrim(coalesce(p_proposal->>'instructionMd',''))) not between 1 and 40000
    or jsonb_typeof(p_proposal->'tags') is distinct from 'array'
  then
    raise exception 'PROJECT_STYLE_PROPOSAL_INVALID';
  end if;
  if jsonb_array_length(p_proposal->'tags') > 30
    or exists (
      select 1 from jsonb_array_elements(p_proposal->'tags') tag
      where jsonb_typeof(tag) is distinct from 'string'
        or char_length(tag #>> '{}') > 80
    )
  then
    raise exception 'PROJECT_STYLE_PROPOSAL_INVALID';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_project_id::text || ':' || p_style_id::text, 0));

  select * into v_style
  from public.story_styles
  where id = p_style_id
    and project_id = p_project_id
    and resource_kind = 'STYLE_PROFILE'
    and status = 'ACTIVE'
    and sync_deleted_at is null
    and metadata_json->>'activeForProject' = 'true'
  for update;

  if not found then
    raise exception 'ACTIVE_PROJECT_STYLE_NOT_FOUND';
  end if;

  update public.review_items
  set status = 'STALE',
      review_note = 'Superseded by a newer Style Profile proposal.'
  where project_id = p_project_id
    and target_type = 'STYLE'
    and target_id = p_style_id
    and review_type = 'STYLE_PROFILE_UPDATE'
    and status = 'PENDING_REVIEW';

  insert into public.review_items (
    project_id, target_type, target_id, target_version_id, review_type, status,
    priority, title, summary, created_by_type, created_by_id,
    proposal_json, base_target_revision
  )
  values (
    p_project_id, 'STYLE', p_style_id, null, 'STYLE_PROFILE_UPDATE', 'PENDING_REVIEW',
    'MEDIUM', 'Đề xuất cập nhật phong cách: ' || v_style.name,
    coalesce(p_proposal->>'summary', 'AI đề xuất cập nhật Style Profile.'),
    'GPT', p_author_id::text, p_proposal, v_style.sync_revision
  )
  returning * into v_review;

  return v_review;
end;
$$;

revoke execute on function public.create_project_style_review(uuid, uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_project_style_review(uuid, uuid, uuid, jsonb)
  to service_role;

-- Preserve the mature document/entity approval implementation. Only STYLE
-- proposals take the revision-guarded branch below.
alter function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  rename to approve_story_review_before_style_profile;

create or replace function public.approve_story_review(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_expected_base_version_id uuid default null,
  p_review_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review public.review_items;
  v_style public.story_styles;
  v_knowledge bigint;
  v_rows integer;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id
  for update;

  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;

  if v_review.target_type <> 'STYLE' then
    return public.approve_story_review_before_style_profile(
      p_project_id, p_review_id, p_reviewer_id,
      p_expected_base_version_id, p_review_note
    );
  end if;

  if v_review.status <> 'PENDING_REVIEW'
    or p_expected_base_version_id is not null
    or v_review.review_type <> 'STYLE_PROFILE_UPDATE'
    or v_review.target_version_id is not null
    or v_review.base_target_revision is null
  then
    raise exception 'INVALID_STYLE_REVIEW_STATE';
  end if;

  select * into v_style
  from public.story_styles
  where id = v_review.target_id
    and project_id = p_project_id
    and resource_kind = 'STYLE_PROFILE'
    and status = 'ACTIVE'
    and sync_deleted_at is null
  for update;

  if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;
  if v_style.sync_revision <> v_review.base_target_revision then
    raise exception 'STALE_PROPOSAL';
  end if;

  update public.story_styles
  set name = btrim(v_review.proposal_json->>'name'),
      summary = btrim(v_review.proposal_json->>'summary'),
      instruction_md = v_review.proposal_json->>'instructionMd',
      tags = array(select jsonb_array_elements_text(v_review.proposal_json->'tags')),
      metadata_json = jsonb_set(
        jsonb_set(coalesce(metadata_json, '{}'::jsonb), '{referenceOnly}', 'false'::jsonb, true),
        '{activeForProject}', 'true'::jsonb, true
      )
  where id = v_style.id
    and project_id = p_project_id
    and sync_revision = v_review.base_target_revision;

  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'STALE_PROPOSAL'; end if;

  update public.review_items
  set status = 'APPROVED',
      reviewed_by = p_reviewer_id,
      reviewed_at = now(),
      review_note = p_review_note
  where id = v_review.id;

  v_knowledge := public.issue_story_knowledge_version(
    p_project_id, 'review:' || v_review.id::text || ':style-profile-approved'
  );

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata, project_id,
    actor_type, actor_external_id, story_target_type, story_target_id, payload_json
  ) values (
    p_reviewer_id, 'story.review.approve', 'story_review', v_review.id,
    jsonb_build_object('knowledgeVersion', v_knowledge), p_project_id,
    'AUTHOR', p_reviewer_id::text, 'STYLE', v_style.id::text,
    jsonb_build_object(
      'reviewId', v_review.id,
      'targetId', v_style.id,
      'baseTargetRevision', v_review.base_target_revision,
      'knowledgeVersion', v_knowledge
    )
  );

  return jsonb_build_object(
    'reviewId', v_review.id,
    'status', 'APPROVED',
    'targetType', 'STYLE',
    'targetId', v_style.id,
    'baseTargetRevision', v_review.base_target_revision,
    'knowledgeVersion', v_knowledge
  );
end;
$$;

alter function public.reject_story_review(uuid, uuid, uuid, text)
  rename to reject_story_review_before_style_profile;

create or replace function public.reject_story_review(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_review_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review public.review_items;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id
  for update;

  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.target_type <> 'STYLE' then
    return public.reject_story_review_before_style_profile(
      p_project_id, p_review_id, p_reviewer_id, p_review_note
    );
  end if;
  if v_review.status <> 'PENDING_REVIEW'
    or v_review.review_type <> 'STYLE_PROFILE_UPDATE'
    or v_review.target_version_id is not null
  then
    raise exception 'INVALID_STYLE_REVIEW_STATE';
  end if;

  update public.review_items
  set status = 'REJECTED',
      reviewed_by = p_reviewer_id,
      reviewed_at = now(),
      review_note = p_review_note
  where id = v_review.id;

  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata, project_id,
    actor_type, actor_external_id, story_target_type, story_target_id, payload_json
  ) values (
    p_reviewer_id, 'story.review.reject', 'story_review', v_review.id,
    jsonb_build_object('note', p_review_note), p_project_id,
    'AUTHOR', p_reviewer_id::text, 'STYLE', v_review.target_id::text,
    jsonb_build_object('reviewId', v_review.id, 'note', p_review_note)
  );

  return jsonb_build_object(
    'reviewId', v_review.id,
    'status', 'REJECTED',
    'targetType', 'STYLE',
    'targetId', v_review.target_id
  );
end;
$$;

revoke execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  to service_role;
revoke execute on function public.reject_story_review(uuid, uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.reject_story_review(uuid, uuid, uuid, text)
  to service_role;

-- Allow the existing session-scoped review.approve grant to approve STYLE
-- proposals. The grant remains bound to author, project, OAuth client and chat.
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
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;

  if v_review.target_type = 'STYLE' then
    if v_review.status <> 'PENDING_REVIEW'
      or v_review.review_type <> 'STYLE_PROFILE_UPDATE'
      or v_review.target_version_id is not null
      or v_review.base_target_revision is null
      or p_expected_base_version_id is not null
    then
      raise exception 'MCP_SESSION_APPROVAL_TARGET_DENIED';
    end if;
  elsif v_review.status <> 'PENDING_REVIEW'
    or v_review.target_type not in ('DOCUMENT', 'ENTITY')
    or v_review.target_version_id is null
  then
    raise exception 'MCP_SESSION_APPROVAL_TARGET_DENIED';
  end if;

  return public.submit_story_review_decision(
    p_project_id, p_review_id, p_reviewer_id, 'APPROVED',
    p_expected_base_version_id, null, null,
    'Approved through NovelOS Author MCP under the author-granted session permission.',
    '[]'::jsonb
  );
end;
$$;

create or replace function public.reject_story_review_with_mcp_session(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_oauth_client_id text,
  p_chat_session_hash text,
  p_reason_code text,
  p_reason_text text default null,
  p_review_note text default null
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
    and permission_row.permission = 'review.reject'
    and permission_row.revoked_at is null
    and permission_row.expires_at > now()
  for share;
  if not found then raise exception 'AUTHOR_MCP_SESSION_REJECT_REQUIRED'; end if;

  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id
  for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;

  if v_review.target_type = 'STYLE' then
    if v_review.status <> 'PENDING_REVIEW'
      or v_review.review_type <> 'STYLE_PROFILE_UPDATE'
      or v_review.target_version_id is not null
    then raise exception 'MCP_SESSION_REJECT_TARGET_DENIED'; end if;
  elsif v_review.status <> 'PENDING_REVIEW'
    or v_review.target_type <> 'DOCUMENT'
    or v_review.target_version_id is null
  then
    raise exception 'MCP_SESSION_REJECT_TARGET_DENIED';
  end if;

  return public.submit_story_review_decision(
    p_project_id, p_review_id, p_reviewer_id, 'REJECTED', null,
    p_reason_code, p_reason_text, p_review_note, '[]'::jsonb
  );
end;
$$;

revoke execute on function public.approve_story_review_with_mcp_session_before_ai_guards(uuid, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.approve_story_review_with_mcp_session_before_ai_guards(uuid, uuid, uuid, text, text, uuid)
  to service_role;
revoke execute on function public.reject_story_review_with_mcp_session(uuid, uuid, uuid, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.reject_story_review_with_mcp_session(uuid, uuid, uuid, text, text, text, text, text)
  to service_role;

notify pgrst, 'reload schema';
