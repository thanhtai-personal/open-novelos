-- A delegated AI chapter map must refine the declared current arc through
-- every intermediate current/approved outline owner. This adds validation only;
-- existing story rows and direct author approvals are unchanged.

create or replace function public.ai_chapter_map_unit_reaches_source(
  p_project_id uuid, p_document_id uuid, p_version_id uuid,
  p_stable_id text, p_level integer,
  p_source_version_id uuid, p_source_level integer
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_version public.story_document_versions;
  v_unit jsonb;
  v_references jsonb;
  v_reference jsonb;
  v_parent_document_id uuid;
  v_parent_version_id uuid;
begin
  if p_level < p_source_level or p_level not between 1 and 7 then return false; end if;
  select * into v_document from public.story_documents
  where id = p_document_id and project_id = p_project_id
    and sync_deleted_at is null
    and document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
    and current_active_version_id = p_version_id
  for share;
  if not found then return false; end if;
  select * into v_version from public.story_document_versions
  where id = p_version_id and document_id = v_document.id and status = 'APPROVED'
    and content_json->>'resolutionLevel' = p_level::text
  for share;
  if not found then return false; end if;
  select unit.value into v_unit
  from jsonb_array_elements(case
    when jsonb_typeof(v_version.content_json->'outlineUnits') = 'array'
      then v_version.content_json->'outlineUnits'
    else '[]'::jsonb end) unit(value)
  where unit.value->>'stableId' = p_stable_id;
  if not found then return false; end if;
  if p_level = p_source_level then
    return v_version.id = p_source_version_id
      and v_document.document_type = 'ARC_OUTLINE';
  end if;

  v_references := case
    when jsonb_typeof(v_unit->'refinesFrom') = 'array' then v_unit->'refinesFrom'
    when jsonb_typeof(v_unit->'refinesFrom') = 'object' then jsonb_build_array(v_unit->'refinesFrom')
    when jsonb_typeof(v_version.content_json->'refinesFrom') = 'array'
      then v_version.content_json->'refinesFrom'
    when jsonb_typeof(v_version.content_json->'refinesFrom') = 'object'
      then jsonb_build_array(v_version.content_json->'refinesFrom')
    else '[]'::jsonb end;
  if jsonb_array_length(v_references) = 0 then return false; end if;
  for v_reference in select value from jsonb_array_elements(v_references) loop
    if jsonb_typeof(v_reference) <> 'object'
      or nullif(btrim(v_reference->>'stableId'), '') is null
      or nullif(btrim(v_reference->>'outlineId'), '') is null
      or nullif(btrim(v_reference->>'sourceVersionId'), '') is null
      or coalesce(v_reference->>'resolutionLevel', (p_level - 1)::text) <> (p_level - 1)::text
    then return false; end if;
    select parent_document.id, parent_version.id
      into v_parent_document_id, v_parent_version_id
    from public.story_documents parent_document
    join public.story_document_versions parent_version
      on parent_version.document_id = parent_document.id
     and parent_version.id = parent_document.current_active_version_id
    where parent_document.project_id = p_project_id
      and parent_document.sync_deleted_at is null
      and (parent_document.id::text = v_reference->>'outlineId'
        or parent_document.slug = v_reference->>'outlineId')
      and parent_version.id::text = v_reference->>'sourceVersionId'
      and parent_version.status = 'APPROVED';
    if not found or not public.ai_chapter_map_unit_reaches_source(
      p_project_id, v_parent_document_id, v_parent_version_id,
      v_reference->>'stableId', p_level - 1,
      p_source_version_id, p_source_level
    ) then return false; end if;
  end loop;
  return true;
end;
$$;

create or replace function public.assert_ai_chapter_map_source_ancestry(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_child public.story_document_versions;
  v_source_version_id uuid;
  v_source_level integer;
  v_child_level integer;
  v_unit jsonb;
  v_edge public.outline_refinement_edges;
  v_edge_count integer;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found or v_review.status = 'APPROVED'
    or v_review.target_type <> 'DOCUMENT' then return; end if;
  if not exists (select 1 from public.story_documents document_row
    where document_row.id = v_review.target_id
      and document_row.project_id = p_project_id
      and document_row.document_type = 'CHAPTER_OUTLINE') then return; end if;
  select * into v_child from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_review.target_id;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  select source_version.id,
    (source_version.content_json->>'resolutionLevel')::integer
    into v_source_version_id, v_source_level
  from public.story_documents source_document
  join public.story_document_versions source_version
    on source_version.id = source_document.current_active_version_id
  where source_document.project_id = p_project_id
    and source_document.document_type = 'ARC_OUTLINE'
    and source_document.sync_deleted_at is null
    and source_version.status = 'APPROVED'
    and source_version.id::text = v_child.content_json->>'sourceOutlineVersionId'
    and coalesce(source_version.content_json->>'resolutionLevel', '') ~ '^[1-7]$';
  if not found then raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED'; end if;
  if coalesce(v_child.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
    raise exception 'INVALID_REFINEMENT_LEVEL';
  end if;
  v_child_level := (v_child.content_json->>'resolutionLevel')::integer;
  if v_child_level <= v_source_level then raise exception 'INVALID_REFINEMENT_LEVEL'; end if;

  for v_unit in select value from jsonb_array_elements(case
    when jsonb_typeof(v_child.content_json->'outlineUnits') = 'array'
      then v_child.content_json->'outlineUnits'
    else '[]'::jsonb end) loop
    v_edge_count := 0;
    for v_edge in select * from public.outline_refinement_edges edge
      where edge.project_id = p_project_id
        and edge.review_id = p_review_id
        and edge.child_document_id = v_review.target_id
        and edge.child_version_id = v_child.id
        and edge.child_stable_id = v_unit->>'stableId'
        and edge.status = 'PENDING_REVIEW' loop
      v_edge_count := v_edge_count + 1;
      if v_edge.child_resolution_level <> v_child_level
        or v_edge.parent_resolution_level <> v_child_level - 1
        or not public.ai_chapter_map_unit_reaches_source(
          p_project_id, v_edge.parent_document_id, v_edge.parent_version_id,
          v_edge.parent_stable_id, v_edge.parent_resolution_level,
          v_source_version_id, v_source_level
        ) then
        raise exception 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH';
      end if;
    end loop;
    if v_edge_count = 0 then raise exception 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH'; end if;
  end loop;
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
  perform public.assert_ai_chapter_map_source_ancestry(p_project_id, p_review_id);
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
  perform public.assert_ai_chapter_map_source_ancestry(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_gpt_outline_proposal_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_credential_id,
    p_expected_base_version_id
  );
end;
$$;

revoke execute on function public.ai_chapter_map_unit_reaches_source(
  uuid, uuid, uuid, text, integer, uuid, integer
) from public, anon, authenticated;
revoke execute on function public.assert_ai_chapter_map_source_ancestry(uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assert_ai_chapter_map_source_ancestry(uuid, uuid)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
