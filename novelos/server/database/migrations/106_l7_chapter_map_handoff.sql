-- Allow an L7 ARC_OUTLINE to hand off directly to an L7 CHAPTER_OUTLINE.
-- L7 is the semantic-depth ceiling: the chapter map is packaging, not L8.
-- Normal ARC refinement remains strictly adjacent-level.

alter table public.outline_refinement_edges
  drop constraint if exists outline_refinement_edges_parent_resolution_level_check;

alter table public.outline_refinement_edges
  add constraint outline_refinement_edges_parent_resolution_level_check
    check (parent_resolution_level between 1 and 7);

do $$
declare
  v_constraint record;
begin
  for v_constraint in
    select conname
    from pg_constraint
    where conrelid = 'public.outline_refinement_edges'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%child_resolution_level%'
      and pg_get_constraintdef(oid) like '%parent_resolution_level%'
      and pg_get_constraintdef(oid) like '%+ 1%'
  loop
    execute format(
      'alter table public.outline_refinement_edges drop constraint %I',
      v_constraint.conname
    );
  end loop;
end;
$$;

alter table public.outline_refinement_edges
  drop constraint if exists outline_refinement_edges_level_relation_check;

alter table public.outline_refinement_edges
  add constraint outline_refinement_edges_level_relation_check
    check (
      child_resolution_level = parent_resolution_level + 1
      or (parent_resolution_level = 7 and child_resolution_level = 7)
    );

comment on table public.outline_refinement_edges is
  'Verified cross-document semantic outline lineage. Normal ARC refinement is adjacent-level; L7 CHAPTER_OUTLINE packaging may bind directly to its exact L7 ARC source without inventing L8.';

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
         or (
           v_parent_level is distinct from v_child_level - 1
           and not (
             v_child_document.document_type = 'CHAPTER_OUTLINE'
             and v_child_level = 7
             and v_parent_level = 7
           )
         ) then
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
      if v_parent_level = v_child_level and (
        v_child_document.document_type <> 'CHAPTER_OUTLINE'
        or v_child_level <> 7
        or v_parent_document.document_type <> 'ARC_OUTLINE'
        or v_parent_version.id::text is distinct from
          nullif(btrim(v_child_version.content_json->>'sourceOutlineVersionId'), '')
      ) then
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
       or (
         edge.parent_resolution_level <> v_child_level - 1
         and not (
           v_child_document.document_type = 'CHAPTER_OUTLINE'
           and v_child_level = 7
           and edge.parent_resolution_level = 7
           and edge.parent_version_id::text =
             nullif(btrim(v_child.content_json->>'sourceOutlineVersionId'), '')
         )
       )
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

create or replace function public.assert_ai_chapter_map_source(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_child_document public.story_documents;
  v_child public.story_document_versions;
  v_source_document public.story_documents;
  v_source public.story_document_versions;
  v_child_level integer;
  v_source_level integer;
  v_source_id text;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id;
  if not found or v_review.status = 'APPROVED'
     or v_review.target_type <> 'DOCUMENT' then
    return;
  end if;

  select * into v_child_document
  from public.story_documents
  where id = v_review.target_id and project_id = p_project_id;
  if not found or v_child_document.document_type <> 'CHAPTER_OUTLINE' then
    return;
  end if;

  select * into v_child
  from public.story_document_versions
  where id = v_review.target_version_id
    and document_id = v_child_document.id;
  if not found then
    raise exception 'REVIEW_VERSION_NOT_FOUND';
  end if;

  v_source_id := nullif(btrim(v_child.content_json->>'sourceOutlineVersionId'), '');
  if v_source_id is null
     or coalesce(v_child.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
    raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED';
  end if;
  v_child_level := (v_child.content_json->>'resolutionLevel')::integer;

  select source_document.* into v_source_document
  from public.story_documents source_document
  join public.story_document_versions source_version
    on source_version.id = source_document.current_active_version_id
   and source_version.document_id = source_document.id
  where source_document.project_id = p_project_id
    and source_document.document_type = 'ARC_OUTLINE'
    and source_document.sync_deleted_at is null
    and source_version.status = 'APPROVED'
    and source_version.id::text = v_source_id
    and coalesce(source_version.content_json->>'resolutionLevel', '') ~ '^[1-7]$'
  for update of source_document, source_version;
  if not found then
    raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED';
  end if;

  select * into v_source
  from public.story_document_versions
  where id::text = v_source_id
    and document_id = v_source_document.id;
  if not found then
    raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED';
  end if;

  v_source_level := (v_source.content_json->>'resolutionLevel')::integer;
  if v_child_level < v_source_level
     or (v_child_level = v_source_level and v_source_level <> 7) then
    raise exception 'INVALID_REFINEMENT_LEVEL';
  end if;

  if not public.ai_arc_outline_role_is_valid(
    v_source.content_json,
    v_source.content_md
  ) then
    raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
  end if;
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
  v_expected_parent_level integer;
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
  if v_child_level < v_source_level
     or (v_child_level = v_source_level and v_source_level <> 7)
  then raise exception 'INVALID_REFINEMENT_LEVEL'; end if;
  v_expected_parent_level := case
    when v_child_level = 7 and v_source_level = 7 then 7
    else v_child_level - 1
  end;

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
        or v_edge.parent_resolution_level <> v_expected_parent_level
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
  v_reference_level integer;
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
      then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
      v_reference_level := (v_reference->>'resolutionLevel')::integer;
      if v_reference_level <> v_level - 1
        and not (
          v_document.document_type = 'CHAPTER_OUTLINE'
          and v_level = 7
          and v_reference_level = 7
          and v_reference->>'sourceVersionId' =
            v_version.content_json->>'sourceOutlineVersionId'
        )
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
          and edge.parent_resolution_level = v_reference_level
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
          and content_json->>'resolutionLevel' = v_reference_level::text
        for share;
        if not found then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
      end loop;
      if v_matches <> 1 then raise exception 'REFINEMENT_REFERENCES_INCOMPLETE'; end if;
    end loop;
  end loop;
end;
$$;

create or replace function public.guard_delegated_ai_chapter_lineage()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_source_version public.story_document_versions;
  v_target_chapter integer;
  v_source_level integer;
  v_level_key text;
  v_stable_ids jsonb;
  v_stable_id text;
  v_matches integer;
  v_has_chapter_map boolean := false;
  v_map_source_version_id text;
  v_source_reference text;
  v_candidate record;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' then return new; end if;
  select * into v_document from public.story_documents
    where id = new.target_id and project_id = new.project_id;
  if not found or v_document.document_type <> 'CHAPTER' then return new; end if;
  select * into v_raw from public.story_document_versions
    where id = new.target_version_id and document_id = v_document.id;
  if not found or v_raw.version_kind <> 'RAW' then
    raise exception 'CHAPTER_RAW_VERSION_REQUIRED';
  end if;
  v_target_chapter := public.ai_positive_chapter_number(
    coalesce(v_raw.proposal_metadata_json->>'chapterNumber',
      v_document.metadata_json->>'chapterNumber')
  );
  if v_target_chapter is null
     or jsonb_typeof(v_raw.content_json->'outlineLineage') is distinct from 'object'
     or v_raw.content_json->'outlineLineage' = '{}'::jsonb then
    raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
  end if;

  for v_level_key, v_stable_ids in
    select key, value from jsonb_each(v_raw.content_json->'outlineLineage')
  loop
    if v_level_key !~ '^level[1-7]$'
       or jsonb_typeof(v_stable_ids) is distinct from 'array'
       or jsonb_array_length(v_stable_ids) = 0 then
      raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_stable_ids) item(value)
      where jsonb_typeof(item.value) is distinct from 'string'
    ) then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;

    for v_stable_id in select value from jsonb_array_elements_text(v_stable_ids)
    loop
      if btrim(v_stable_id) = '' then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
      v_matches := 0;
      for v_candidate in
        select outline_document.document_type, outline_document.metadata_json,
          outline_version.content_json, outline_version.content_md
        from public.story_documents outline_document
        join public.story_document_versions outline_version
          on outline_document.current_active_version_id = outline_version.id
         and outline_version.document_id = outline_document.id
        where outline_document.project_id = new.project_id
          and outline_document.sync_deleted_at is null
          and outline_document.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
          and outline_version.status = 'APPROVED'
          and upper(coalesce(outline_document.metadata_json->>'sourceAuthority', ''))
            not in ('ARCHIVE', 'REFERENCE')
          and upper(coalesce(outline_document.metadata_json->>'workflowStatus',
            outline_document.metadata_json->>'artifactStatus',
            outline_document.metadata_json->>'status', ''))
            not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
          and upper(coalesce(outline_document.metadata_json->>'sourceLifecycle',
            outline_document.metadata_json->>'lifecycleStatus', ''))
            not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
          and upper(coalesce(outline_document.metadata_json->>'artifactRole',
            outline_document.metadata_json->>'role',
            outline_document.metadata_json->>'sourceKind', ''))
            not in ('BUG', 'TEST', 'BASE')
          and outline_document.metadata_json->>'stale' is distinct from 'true'
          and outline_document.metadata_json->>'deprecated' is distinct from 'true'
          and outline_document.metadata_json->>'superseded' is distinct from 'true'
          and lower(replace(coalesce(outline_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
            !~ '^canon/05-dan-y/(.*/)?bug_base[.]md$'
          and lower(replace(coalesce(outline_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
            !~ '^canon/06-danh-sach-chuong/(.*/)?readme[.]md$'
          and outline_version.content_json->>'resolutionLevel' = substring(v_level_key from 6)
          and exists (
            select 1 from jsonb_array_elements(
              case when jsonb_typeof(outline_version.content_json->'outlineUnits') = 'array'
                then outline_version.content_json->'outlineUnits' else '[]'::jsonb end
            ) unit(value)
            where unit.value->>'stableId' = v_stable_id
          )
        for share of outline_document, outline_version
      loop
        v_matches := v_matches + 1;
        if v_candidate.document_type = 'ARC_OUTLINE'
           and not public.ai_arc_outline_role_is_valid(
             v_candidate.content_json, v_candidate.content_md) then
          raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
        end if;
        if v_candidate.document_type = 'CHAPTER_OUTLINE' then
          v_has_chapter_map := true;
          v_map_source_version_id := coalesce(
            nullif(btrim(v_candidate.content_json->>'sourceOutlineVersionId'), ''),
            nullif(btrim(v_candidate.metadata_json->>'sourceOutlineVersionId'), ''),
            nullif(btrim(v_candidate.content_json->>'outlineVersionId'), ''),
            nullif(btrim(v_candidate.metadata_json->>'outlineVersionId'), '')
          );
          if v_map_source_version_id is null
             or coalesce(v_candidate.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          foreach v_source_reference in array array[
            v_candidate.content_json->>'sourceOutlineVersionId',
            v_candidate.metadata_json->>'sourceOutlineVersionId',
            v_candidate.content_json->>'outlineVersionId',
            v_candidate.metadata_json->>'outlineVersionId'
          ] loop
            if nullif(btrim(v_source_reference), '') is not null
               and btrim(v_source_reference) <> v_map_source_version_id then
              raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
            end if;
          end loop;

          select source_version.* into v_source_version
          from public.story_documents source_document
          join public.story_document_versions source_version
            on source_version.document_id = source_document.id
           and source_document.current_active_version_id = source_version.id
          where source_document.project_id = new.project_id
            and source_document.document_type = 'ARC_OUTLINE'
            and source_document.sync_deleted_at is null
            and source_version.id::text = v_map_source_version_id
            and source_version.status = 'APPROVED'
            and upper(coalesce(source_document.metadata_json->>'sourceAuthority', ''))
              not in ('ARCHIVE', 'REFERENCE')
            and upper(coalesce(source_document.metadata_json->>'workflowStatus',
              source_document.metadata_json->>'artifactStatus',
              source_document.metadata_json->>'status', ''))
              not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
            and upper(coalesce(source_document.metadata_json->>'sourceLifecycle',
              source_document.metadata_json->>'lifecycleStatus', ''))
              not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
            and upper(coalesce(source_document.metadata_json->>'artifactRole',
              source_document.metadata_json->>'role',
              source_document.metadata_json->>'sourceKind', ''))
              not in ('BUG', 'TEST', 'BASE')
            and source_document.metadata_json->>'stale' is distinct from 'true'
            and source_document.metadata_json->>'deprecated' is distinct from 'true'
            and source_document.metadata_json->>'superseded' is distinct from 'true'
            and lower(replace(coalesce(source_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
              !~ '^canon/05-dan-y/(.*/)?bug_base[.]md$'
          for share of source_document, source_version;
          if not found or coalesce(v_source_version.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          v_source_level := (v_source_version.content_json->>'resolutionLevel')::integer;
          if (v_candidate.content_json->>'resolutionLevel')::integer < v_source_level
             or (
               (v_candidate.content_json->>'resolutionLevel')::integer = v_source_level
               and v_source_level <> 7
             ) then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          if not public.ai_arc_outline_role_is_valid(
            v_source_version.content_json, v_source_version.content_md) then
            raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
          end if;
          if not public.ai_chapter_map_unit_bound_to_chapter(
            v_candidate.content_json, v_candidate.metadata_json,
            v_candidate.content_md, v_stable_id, v_target_chapter
          ) then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
        end if;
      end loop;
      if v_matches <> 1 then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
    end loop;
  end loop;
  if not v_has_chapter_map then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
  return new;
end;
$$;

revoke execute on function public.capture_outline_refinement_edges(uuid)
  from public, anon, authenticated;
revoke execute on function public.assert_ai_outline_approval(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.assert_ai_chapter_map_source(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.assert_ai_chapter_map_source_ancestry(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.assert_ai_outline_refinements_complete(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_lineage()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.capture_outline_refinement_edges(uuid)
      to service_role;
    grant execute on function public.assert_ai_outline_approval(uuid, uuid)
      to service_role;
    grant execute on function public.assert_ai_chapter_map_source(uuid, uuid)
      to service_role;
    grant execute on function public.assert_ai_chapter_map_source_ancestry(uuid, uuid)
      to service_role;
    grant execute on function public.assert_ai_outline_refinements_complete(uuid, uuid)
      to service_role;
  end if;
end;
$$;

-- Backfill normalized 7->7 edges for pending/approved L7 chapter maps that may
-- have been created by the application before this migration landed.
do $$
declare
  v_review public.review_items%rowtype;
begin
  for v_review in
    select review_row.*
    from public.review_items review_row
    join public.story_documents document_row
      on document_row.id = review_row.target_id
    join public.story_document_versions version_row
      on version_row.id = review_row.target_version_id
    where review_row.target_type = 'DOCUMENT'
      and review_row.review_type = 'OUTLINE_PROPOSAL'
      and document_row.document_type = 'CHAPTER_OUTLINE'
      and version_row.content_json->>'resolutionLevel' = '7'
      and review_row.target_version_id is not null
  loop
    perform public.capture_outline_refinement_edges(v_review.id);
  end loop;
end;
$$;

notify pgrst, 'reload schema';
