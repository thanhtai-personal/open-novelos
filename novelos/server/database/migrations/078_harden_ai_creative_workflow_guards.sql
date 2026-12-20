



-- Recheck delegated AI outline approvals before any active version can mutate.
-- This migration adds guards only; it does not rewrite or backfill story data.

create or replace function public.assert_ai_outline_approval(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_child_document public.story_documents;
  v_child public.story_document_versions;
  v_active public.story_document_versions;
  v_child_level integer;
  v_active_level integer;
  v_expected_children integer;
  v_edge_children integer;
  edge record;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id
  for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.status = 'APPROVED' then return; end if;
  if v_review.status <> 'PENDING_REVIEW' then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;
  if v_review.target_type <> 'DOCUMENT' then return; end if;

  select * into v_child_document
  from public.story_documents
  where id = v_review.target_id
    and project_id = p_project_id
    and sync_deleted_at is null
  for update;
  if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;
  if v_child_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then
    return;
  end if;
  if v_review.review_type <> 'OUTLINE_PROPOSAL' then
    raise exception 'AI_OUTLINE_REVIEW_TYPE_REQUIRED';
  end if;

  select * into v_child
  from public.story_document_versions
  where id = v_review.target_version_id
    and document_id = v_child_document.id
  for update;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  if v_child.version_kind <> 'PROPOSAL'
     or v_child.status <> 'PENDING_REVIEW' then
    raise exception 'INVALID_VERSION_KIND';
  end if;
  if coalesce(v_child.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
    raise exception 'OUTLINE_LEVEL_SEMANTIC_MISMATCH';
  end if;
  v_child_level := (v_child.content_json->>'resolutionLevel')::integer;
  if jsonb_typeof(v_child.content_json->'outlineUnits') is distinct from 'array'
     or jsonb_array_length(v_child.content_json->'outlineUnits') = 0 then
    raise exception 'OUTLINE_UNITS_REQUIRED';
  end if;

  if v_child_document.current_active_version_id is not null then
    select * into v_active
    from public.story_document_versions
    where id = v_child_document.current_active_version_id
      and document_id = v_child_document.id
    for update;
    if not found then raise exception 'ACTIVE_VERSION_NOT_FOUND'; end if;
    v_active_level := case
      when coalesce(v_active.content_json->>'resolutionLevel', '') ~ '^[1-7]$'
        then (v_active.content_json->>'resolutionLevel')::integer
      else null
    end;
    if v_active_level is distinct from v_child_level then
      raise exception 'OUTLINE_LEVEL_REQUIRES_NEW_NODE';
    end if;
  end if;

  if v_child_level = 1 then
    if exists (
      select 1 from public.outline_refinement_edges edge
      where edge.review_id = v_review.id
        and edge.child_version_id = v_child.id
    ) then
      raise exception 'INVALID_REFINEMENT_LEVEL';
    end if;
    return;
  end if;

  v_expected_children := jsonb_array_length(v_child.content_json->'outlineUnits');
  select count(distinct refinement.child_stable_id)::integer
    into v_edge_children
  from public.outline_refinement_edges refinement
  where refinement.review_id = v_review.id
    and refinement.child_document_id = v_child_document.id
    and refinement.child_version_id = v_child.id
    and refinement.status = 'PENDING_REVIEW';
  if v_edge_children <> v_expected_children then
    raise exception 'REFINEMENT_PARENT_NOT_APPROVED';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(v_child.content_json->'outlineUnits') child_unit(value)
    where not exists (
      select 1
      from public.outline_refinement_edges refinement
      where refinement.review_id = v_review.id
        and refinement.child_version_id = v_child.id
        and refinement.child_stable_id = child_unit.value->>'stableId'
        and refinement.status = 'PENDING_REVIEW'
    )
  ) then
    raise exception 'REFINEMENT_PARENT_NOT_APPROVED';
  end if;

  for edge in
    select refinement.*
    from public.outline_refinement_edges refinement
    where refinement.review_id = v_review.id
      and refinement.child_document_id = v_child_document.id
      and refinement.child_version_id = v_child.id
  loop
    if edge.status <> 'PENDING_REVIEW'
       or edge.child_resolution_level <> v_child_level
       or edge.parent_resolution_level <> v_child_level - 1
       or not exists (
         select 1
         from public.story_documents parent_document
         join public.story_document_versions parent_version
           on parent_version.id = edge.parent_version_id
          and parent_version.document_id = parent_document.id
         where parent_document.id = edge.parent_document_id
           and parent_document.project_id = p_project_id
           and parent_document.sync_deleted_at is null
           and parent_document.current_active_version_id = edge.parent_version_id
           and parent_document.sync_revision = edge.parent_owner_revision
           and parent_version.status = 'APPROVED'
           and coalesce(parent_version.content_json->>'resolutionLevel', '') =
             edge.parent_resolution_level::text
       ) then
      raise exception 'REFINEMENT_PARENT_NOT_APPROVED';
    end if;
  end loop;
end;
$$;

create or replace function public.guard_current_chapter_raw_approval()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_version public.story_document_versions;
begin
  if new.status <> 'APPROVED'
     or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' then
    return new;
  end if;

  select * into v_document
  from public.story_documents
  where id = new.target_id and project_id = new.project_id;
  if not found or v_document.document_type <> 'CHAPTER' then
    return new;
  end if;

  select * into v_version
  from public.story_document_versions
  where id = new.target_version_id and document_id = v_document.id;
  if not found or v_version.version_kind <> 'RAW' or v_version.status <> 'RAW' then
    raise exception 'CHAPTER_RAW_VERSION_REQUIRED';
  end if;
  if v_document.current_raw_version_id is distinct from new.target_version_id then
    raise exception 'CHAPTER_RAW_NOT_CURRENT';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_current_chapter_raw_approval on public.review_items;
create trigger guard_current_chapter_raw_approval
before update of status on public.review_items
for each row execute function public.guard_current_chapter_raw_approval();

create or replace function public.approve_story_review_with_mcp_session(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_oauth_client_id text, p_chat_session_hash text,
  p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_story_review_with_mcp_session_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_oauth_client_id,
    p_chat_session_hash, p_expected_base_version_id
  );
end;
$$;

create or replace function public.approve_gpt_outline_proposal(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_credential_id uuid, p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_gpt_outline_proposal_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_credential_id,
    p_expected_base_version_id
  );
end;
$$;

revoke execute on function public.assert_ai_outline_approval(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assert_ai_outline_approval(uuid, uuid)
      to service_role;
    grant execute on function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid)
      to service_role;
    grant execute on function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
