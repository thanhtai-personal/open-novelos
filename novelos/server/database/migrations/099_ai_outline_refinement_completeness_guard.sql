-- Edge capture intentionally skips unresolved references. Before delegated AI
-- approval, require every declared refinesFrom entry to match one current,
-- approved edge; one valid edge cannot conceal an extra invalid parent.
-- Direct author approval and existing story data are unchanged.

create or replace function public.assert_ai_outline_refinements_complete(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_version public.story_document_versions;
  v_parent_document public.story_documents;
  v_parent_version public.story_document_versions;
  v_level integer;
  v_document_references jsonb;
  v_references jsonb;
  v_unit jsonb;
  v_reference jsonb;
  v_edge public.outline_refinement_edges;
  v_edges integer;
  v_matches integer;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id;
  if not found or v_review.target_type <> 'DOCUMENT'
    or v_review.review_type <> 'OUTLINE_PROPOSAL' then return; end if;
  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id;
  if not found or v_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then
    return;
  end if;
  select * into v_version from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  if coalesce(v_version.content_json->>'resolutionLevel', '') !~ '^[1-7]$'
    or jsonb_typeof(v_version.content_json->'outlineUnits') is distinct from 'array'
  then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
  v_level := (v_version.content_json->>'resolutionLevel')::integer;
  v_document_references := v_version.content_json->'refinesFrom';

  if v_level = 1 then
    if v_document_references is not null
      and v_document_references <> 'null'::jsonb
      and v_document_references <> '[]'::jsonb
    then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
    for v_unit in select value from jsonb_array_elements(v_version.content_json->'outlineUnits') loop
      v_references := v_unit->'refinesFrom';
      if v_references is not null
        and v_references <> 'null'::jsonb
        and v_references <> '[]'::jsonb
      then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
    end loop;
    return;
  end if;

  if jsonb_typeof(v_document_references) is distinct from 'array'
    or jsonb_array_length(v_document_references) not between 1 and 500
  then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;

  for v_unit in select value from jsonb_array_elements(v_version.content_json->'outlineUnits') loop
    v_references := case when v_unit ? 'refinesFrom'
      then v_unit->'refinesFrom' else v_document_references end;
    if jsonb_typeof(v_references) is distinct from 'array'
      or jsonb_array_length(v_references) not between 1 and 500
    then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;

    select count(*) into v_edges from public.outline_refinement_edges edge
    where edge.project_id = p_project_id
      and edge.review_id = p_review_id
      and edge.child_document_id = v_document.id
      and edge.child_version_id = v_version.id
      and edge.child_stable_id = v_unit->>'stableId'
      and edge.status = 'PENDING_REVIEW';
    if v_edges <> jsonb_array_length(v_references) then
      raise exception 'REFINEMENT_REFERENCES_INCOMPLETE';
    end if;

    for v_reference in select value from jsonb_array_elements(v_references) loop
      if jsonb_typeof(v_reference) is distinct from 'object'
        or nullif(btrim(v_reference->>'outlineId'), '') is null
        or nullif(btrim(v_reference->>'stableId'), '') is null
        or nullif(btrim(v_reference->>'sourceVersionId'), '') is null
        or jsonb_typeof(v_reference->'resolutionLevel') is distinct from 'number'
        or v_reference->>'resolutionLevel' <> (v_level - 1)::text
      then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;

      v_matches := 0;
      for v_edge in
        select edge.* from public.outline_refinement_edges edge
        join public.story_documents parent_document
          on parent_document.id = edge.parent_document_id
        where edge.project_id = p_project_id
          and edge.review_id = p_review_id
          and edge.child_document_id = v_document.id
          and edge.child_version_id = v_version.id
          and edge.child_stable_id = v_unit->>'stableId'
          and edge.parent_stable_id = v_reference->>'stableId'
          and edge.parent_version_id::text = v_reference->>'sourceVersionId'
          and edge.parent_resolution_level = v_level - 1
          and edge.child_resolution_level = v_level
          and edge.status = 'PENDING_REVIEW'
          and parent_document.project_id = p_project_id
          and (parent_document.id::text = v_reference->>'outlineId'
            or parent_document.slug = v_reference->>'outlineId')
      loop
        v_matches := v_matches + 1;
        select * into v_parent_document from public.story_documents
        where id = v_edge.parent_document_id and project_id = p_project_id
          and sync_deleted_at is null
          and current_active_version_id = v_edge.parent_version_id
          and sync_revision = v_edge.parent_owner_revision
        for share;
        if not found then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
        select * into v_parent_version from public.story_document_versions
        where id = v_edge.parent_version_id
          and document_id = v_parent_document.id
          and status = 'APPROVED'
          and content_json->>'resolutionLevel' = (v_level - 1)::text
        for share;
        if not found then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
      end loop;
      if v_matches <> 1 then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
    end loop;
  end loop;
end;
$$;

create or replace function public.guard_ai_outline_refinements_complete()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
    or new.status <> 'APPROVED' or old.status = 'APPROVED' then
    return new;
  end if;
  perform public.assert_ai_outline_refinements_complete(new.project_id, new.id);
  return new;
end;
$$;

drop trigger if exists guard_ai_outline_refinements_complete on public.review_items;
create trigger guard_ai_outline_refinements_complete
before update of status on public.review_items
for each row execute function public.guard_ai_outline_refinements_complete();

revoke execute on function public.assert_ai_outline_refinements_complete(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.guard_ai_outline_refinements_complete()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
