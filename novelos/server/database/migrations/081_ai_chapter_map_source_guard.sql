-- A delegated AI chapter-map approval must remain attached to a current,
-- approved arc outline below its semantic level. Author-direct approval is
-- intentionally unchanged. Existing story data is not rewritten.

create or replace function public.assert_ai_chapter_map_source(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_child public.story_document_versions;
  source_document public.story_documents;
  source_version public.story_document_versions;
  source_id text;
  child_level integer;
  source_level integer;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id;
  if not found or v_review.status = 'APPROVED'
     or v_review.target_type <> 'DOCUMENT' then return; end if;

  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id;
  if not found or v_document.document_type <> 'CHAPTER_OUTLINE' then return; end if;

  select * into v_child from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;

  source_id := nullif(btrim(v_child.content_json->>'sourceOutlineVersionId'), '');
  if source_id is null
     or coalesce(v_child.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
    raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED';
  end if;
  child_level := (v_child.content_json->>'resolutionLevel')::integer;

  select parent_document.* into source_document
  from public.story_documents parent_document
  join public.story_document_versions parent_version
    on parent_version.document_id = parent_document.id
   and parent_version.id::text = source_id
  where parent_document.project_id = p_project_id
    and parent_document.sync_deleted_at is null
    and parent_document.document_type = 'ARC_OUTLINE'
    and parent_document.current_active_version_id = parent_version.id
    and parent_version.status = 'APPROVED'
  for update of parent_document, parent_version;
  if not found then raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED'; end if;
  select * into source_version from public.story_document_versions
  where id::text = source_id and document_id = source_document.id;
  if coalesce(source_version.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
    raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED';
  end if;
  source_level := (source_version.content_json->>'resolutionLevel')::integer;
  if source_level >= child_level then
    raise exception 'INVALID_REFINEMENT_LEVEL';
  end if;
end;
$$;

create or replace function public.approve_story_review_with_mcp_session(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_oauth_client_id text, p_chat_session_hash text,
  p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform public.assert_ai_outline_document_role(p_project_id, p_review_id);
  perform public.assert_ai_chapter_map_source(p_project_id, p_review_id);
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
  perform public.assert_ai_outline_document_role(p_project_id, p_review_id);
  perform public.assert_ai_chapter_map_source(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_gpt_outline_proposal_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_credential_id,
    p_expected_base_version_id
  );
end;
$$;

revoke execute on function public.assert_ai_chapter_map_source(uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assert_ai_chapter_map_source(uuid, uuid)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
