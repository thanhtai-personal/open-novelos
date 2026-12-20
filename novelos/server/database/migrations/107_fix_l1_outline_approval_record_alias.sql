-- The L1 branch previously used `edge` both as a PL/pgSQL record variable and
-- as a SQL relation alias. PL/pgSQL resolved `edge.review_id` as the unassigned
-- record before the later loop ran, so otherwise valid L1 approvals failed with
-- `record "edge" is not assigned yet`. Keep the approval behavior unchanged,
-- but give the record and relation aliases distinct names.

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
  v_refinement record;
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
      select 1
      from public.outline_refinement_edges refinement
      where refinement.review_id = v_review.id
        and refinement.child_version_id = v_child.id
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

  for v_refinement in
    select refinement.*
    from public.outline_refinement_edges refinement
    where refinement.review_id = v_review.id
      and refinement.child_document_id = v_child_document.id
      and refinement.child_version_id = v_child.id
  loop
    if v_refinement.status <> 'PENDING_REVIEW'
       or v_refinement.child_resolution_level <> v_child_level
       or (
         v_refinement.parent_resolution_level <> v_child_level - 1
         and not (
           v_child_document.document_type = 'CHAPTER_OUTLINE'
           and v_child_level = 7
           and v_refinement.parent_resolution_level = 7
           and v_refinement.parent_version_id::text =
             nullif(btrim(v_child.content_json->>'sourceOutlineVersionId'), '')
         )
       )
       or not exists (
         select 1
         from public.story_documents parent_document
         join public.story_document_versions parent_version
           on parent_version.id = v_refinement.parent_version_id
          and parent_version.document_id = parent_document.id
         where parent_document.id = v_refinement.parent_document_id
           and parent_document.project_id = p_project_id
           and parent_document.sync_deleted_at is null
           and parent_document.current_active_version_id = v_refinement.parent_version_id
           and parent_document.sync_revision = v_refinement.parent_owner_revision
           and parent_version.status = 'APPROVED'
           and coalesce(parent_version.content_json->>'resolutionLevel', '') =
             v_refinement.parent_resolution_level::text
       ) then
      raise exception 'REFINEMENT_PARENT_NOT_APPROVED';
    end if;
  end loop;
end;
$$;

revoke execute on function public.assert_ai_outline_approval(uuid, uuid)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
