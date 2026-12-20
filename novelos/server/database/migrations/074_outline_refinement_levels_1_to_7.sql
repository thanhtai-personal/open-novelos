-- Extend semantic outline refinement lineage to the adaptive L1..LN model.
-- N is capped at 7. Existing L1..L5 rows remain valid.

alter table public.outline_refinement_edges
  drop constraint if exists outline_refinement_edges_parent_resolution_level_check;
alter table public.outline_refinement_edges
  drop constraint if exists outline_refinement_edges_child_resolution_level_check;

alter table public.outline_refinement_edges
  add constraint outline_refinement_edges_parent_resolution_level_check
    check (parent_resolution_level between 1 and 6);
alter table public.outline_refinement_edges
  add constraint outline_refinement_edges_child_resolution_level_check
    check (child_resolution_level between 2 and 7);

create or replace function public.capture_outline_refinement_edges(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_review public.review_items%rowtype;
  v_child_document public.story_documents%rowtype;
  v_child_version public.story_document_versions%rowtype;
  v_parent_document public.story_documents%rowtype;
  v_parent_version public.story_document_versions%rowtype;
  v_unit jsonb;
  v_reference jsonb;
  v_references jsonb;
  v_child_stable_id text;
  v_parent_stable_id text;
  v_parent_document_ref text;
  v_parent_version_ref text;
  v_child_level integer;
  v_parent_level integer;
  v_parent_resolution_level integer;
  v_parent_document_count integer;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id;
  if not found or v_review.target_type <> 'DOCUMENT'
     or v_review.review_type <> 'OUTLINE_PROPOSAL'
     or v_review.target_version_id is null then
    return;
  end if;

  select * into v_child_document
  from public.story_documents
  where id = v_review.target_id and project_id = v_review.project_id;
  select * into v_child_version
  from public.story_document_versions
  where id = v_review.target_version_id
    and document_id = v_child_document.id;
  if not found or v_child_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then
    return;
  end if;

  v_child_level := case
    when v_child_version.content_json->>'resolutionLevel' ~ '^[0-9]+$'
      then (v_child_version.content_json->>'resolutionLevel')::integer
    else null
  end;
  if v_child_level is null or v_child_level not between 2 and 7
     or jsonb_typeof(v_child_version.content_json->'outlineUnits') is distinct from 'array' then
    return;
  end if;

  for v_unit in
    select unit_row.value
    from jsonb_array_elements(v_child_version.content_json->'outlineUnits') as unit_row(value)
  loop
    v_child_stable_id := nullif(btrim(v_unit->>'stableId'), '');
    if v_child_stable_id is null then continue; end if;

    if jsonb_typeof(v_unit->'refinesFrom') = 'array' then
      v_references := v_unit->'refinesFrom';
    elsif jsonb_typeof(v_unit->'refinesFrom') = 'object' then
      v_references := jsonb_build_array(v_unit->'refinesFrom');
    elsif jsonb_typeof(v_child_version.content_json->'refinesFrom') = 'array' then
      v_references := v_child_version.content_json->'refinesFrom';
    elsif jsonb_typeof(v_child_version.content_json->'refinesFrom') = 'object' then
      v_references := jsonb_build_array(v_child_version.content_json->'refinesFrom');
    else
      v_references := '[]'::jsonb;
    end if;

    for v_reference in
      select reference_row.value
      from jsonb_array_elements(v_references) as reference_row(value)
    loop
      v_parent_stable_id := nullif(btrim(coalesce(
        v_reference->>'stableId', v_reference->>'refinesFromStableId'
      )), '');
      v_parent_document_ref := nullif(btrim(coalesce(
        v_reference->>'outlineId', v_reference->>'sourceOutlineId'
      )), '');
      v_parent_version_ref := nullif(btrim(v_reference->>'sourceVersionId'), '');
      v_parent_level := case
        when coalesce(v_reference->>'resolutionLevel', v_reference->>'level', (v_child_level - 1)::text) ~ '^[0-9]+$'
          then coalesce(v_reference->>'resolutionLevel', v_reference->>'level', (v_child_level - 1)::text)::integer
        else null
      end;
      if v_parent_stable_id is null or v_parent_document_ref is null
         or v_parent_level is distinct from v_child_level - 1 then
        continue;
      end if;

      select count(*) into v_parent_document_count
      from public.story_documents document_row
      where document_row.project_id = v_review.project_id
        and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
        and (document_row.id::text = v_parent_document_ref or document_row.slug = v_parent_document_ref)
        and document_row.sync_deleted_at is null;
      if v_parent_document_count <> 1 then continue; end if;

      select * into v_parent_document
      from public.story_documents document_row
      where document_row.project_id = v_review.project_id
        and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
        and (document_row.id::text = v_parent_document_ref or document_row.slug = v_parent_document_ref)
        and document_row.sync_deleted_at is null
      limit 1;
      if not found then continue; end if;

      if v_parent_version_ref is not null then
        select * into v_parent_version
        from public.story_document_versions version_row
        where version_row.document_id = v_parent_document.id
          and version_row.id::text = v_parent_version_ref;
      else
        select * into v_parent_version
        from public.story_document_versions version_row
        where version_row.document_id = v_parent_document.id
          and version_row.id = v_parent_document.current_active_version_id;
      end if;
      if not found then continue; end if;

      v_parent_resolution_level := case
        when v_parent_version.content_json->>'resolutionLevel' ~ '^[0-9]+$'
          then (v_parent_version.content_json->>'resolutionLevel')::integer
        else null
      end;
      if v_parent_resolution_level is distinct from v_parent_level then
        continue;
      end if;
      if not exists (
        select 1
        from jsonb_array_elements(
          case when jsonb_typeof(v_parent_version.content_json->'outlineUnits') = 'array'
            then v_parent_version.content_json->'outlineUnits'
            else '[]'::jsonb
          end
        ) as parent_unit(value)
        where parent_unit.value->>'stableId' = v_parent_stable_id
      ) then
        continue;
      end if;

      insert into public.outline_refinement_edges (
        project_id, review_id, parent_document_id, parent_version_id,
        parent_stable_id, child_document_id, child_version_id, child_stable_id,
        parent_resolution_level, child_resolution_level,
        parent_owner_revision, status
      ) values (
        v_review.project_id, v_review.id, v_parent_document.id, v_parent_version.id,
        v_parent_stable_id, v_child_document.id, v_child_version.id, v_child_stable_id,
        v_parent_level, v_child_level, v_parent_document.sync_revision,
        case v_review.status
          when 'APPROVED' then 'APPROVED'
          when 'STALE' then 'STALE'
          when 'REJECTED' then 'REJECTED'
          else 'PENDING_REVIEW'
        end
      )
      on conflict (
        review_id, child_version_id, child_stable_id,
        parent_version_id, parent_stable_id
      ) do update set
        parent_owner_revision = excluded.parent_owner_revision,
        status = excluded.status,
        updated_at = now();
    end loop;
  end loop;
end;
$$;

-- Re-run capture so any L6/L7 proposals created after code deployment but before
-- this migration receive the same normalized lineage projection.
do $$
declare
  v_review public.review_items%rowtype;
begin
  for v_review in
    select review_row.*
    from public.review_items review_row
    where review_row.target_type = 'DOCUMENT'
      and review_row.review_type = 'OUTLINE_PROPOSAL'
      and review_row.target_version_id is not null
  loop
    perform public.capture_outline_refinement_edges(v_review.id);
  end loop;
end;
$$;

revoke execute on function public.capture_outline_refinement_edges(uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.capture_outline_refinement_edges(uuid) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
