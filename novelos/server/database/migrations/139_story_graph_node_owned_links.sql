-- Move graph relationships into their source nodes. Existing edge rows are
-- migration input only; drawing and context traversal read node-owned IDs.
create or replace function public.materialize_story_graph_node_links(p_snapshot_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_node record;
  v_edge record;
  v_original jsonb;
  v_data jsonb;
  v_field text;
  v_links jsonb;
  v_details jsonb;
  v_key text;
  v_ids jsonb;
  v_next_count integer;
  v_next_id text;
begin
  -- A current outline has one successor chain across every document and parent.
  -- Normalize current Cloud outline units even when their draft JSON has
  -- default next:null; retain explicit links on other author-owned nodes.
  with ordered as (
    select node_id,
      lead(node_id) over (order by
        coalesce(provenance_json->>'sourceFile', data_json->>'sourceRef', ''),
        case when data_json->>'order' ~ '^[0-9]+$'
          then (data_json->>'order')::integer else 2147483647 end,
        node_id) as successor
    from public.story_graph_nodes
    where snapshot_id = p_snapshot_id and kind = 'outline'
      and upper(status) not in (
        'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
        'REJECTED', 'STALE', 'SUPERSEDED'
      )
      and coalesce(provenance_json->>'source', '') not in (
        'cloud-outline-review-proposal', 'cloud-outline-approved-lineage'
      )
  )
  update public.story_graph_nodes node
  set data_json = pg_catalog.jsonb_set(coalesce(node.data_json, '{}'::jsonb),
    '{next}', case when ordered.successor is null then 'null'::jsonb
      else pg_catalog.to_jsonb(ordered.successor) end, true)
  from ordered
  where node.snapshot_id = p_snapshot_id and node.node_id = ordered.node_id
    and (node.provenance_json->>'source' = 'cloud-outline-current'
      or not (coalesce(node.data_json, '{}'::jsonb) ? 'next'));

  for v_node in
    select node_id, kind, data_json from public.story_graph_nodes
    where snapshot_id = p_snapshot_id
  loop
    v_original := coalesce(v_node.data_json, '{}'::jsonb);
    v_data := v_original;
    v_links := case when jsonb_typeof(v_data->'links') = 'object' then v_data->'links' else '{}'::jsonb end;
    v_details := case when jsonb_typeof(v_data->'linkDetails') = 'object' then v_data->'linkDetails' else '{}'::jsonb end;
    v_next_count := 0;
    v_next_id := null;
    for v_edge in
      select edge.*, target.kind as target_kind
      from public.story_graph_edges edge
      join public.story_graph_nodes target
        on target.snapshot_id = edge.snapshot_id and target.node_id = edge.to_node_id
      where edge.snapshot_id = p_snapshot_id and edge.from_node_id = v_node.node_id
      order by edge.edge_id
    loop
      v_field := null;
      if v_edge.kind = 'sequence_next' and v_edge.scope = v_node.kind
        and v_node.kind in ('outline', 'chapter') then
        v_next_count := v_next_count + 1;
        v_next_id := v_edge.to_node_id;
      elsif v_edge.kind = 'outline_parent' and v_node.kind = 'outline' then
        if not (v_original ? 'parentId') then
          v_data := pg_catalog.jsonb_set(v_data, '{parentId}', pg_catalog.to_jsonb(v_edge.to_node_id), true);
        end if;
      elsif (v_node.kind = 'outline' and v_edge.kind in (
          'outline_character_appears', 'outline_links_canon', 'outline_uses_resource'))
        or (v_node.kind = 'chapter' and v_edge.kind in ('chapter_uses_canon', 'chapter_uses_resource')) then
        v_field := case
          when v_edge.target_kind in ('character', 'character-collection') then 'characters'
          when v_edge.target_kind = 'motif' then 'motifs'
          when v_edge.target_kind in ('idea', 'research', 'skill', 'style') then 'resources'
          else 'canons' end;
      elsif v_node.kind = 'chapter' and v_edge.kind = 'chapter_uses_outline' then
        v_field := 'outlines';
      elsif v_node.kind = 'chapter' and v_edge.kind = 'chapter_candidate_outline' then
        v_field := 'candidateOutlines';
      else
        if not (v_original ? 'links') then
          v_key := pg_catalog.jsonb_build_array(v_edge.kind, v_edge.scope, v_edge.role)::text;
          v_ids := case when jsonb_typeof(v_links->v_key) = 'array' then v_links->v_key else '[]'::jsonb end;
          if not (v_ids ? v_edge.to_node_id) then
            v_links := pg_catalog.jsonb_set(v_links, array[v_key], v_ids || pg_catalog.to_jsonb(v_edge.to_node_id), true);
          end if;
        end if;
      end if;
      if v_field is not null and not (v_original ? v_field) then
        v_ids := case when jsonb_typeof(v_data->v_field) = 'array' then v_data->v_field else '[]'::jsonb end;
        if not (v_ids ? v_edge.to_node_id) then
          v_data := pg_catalog.jsonb_set(v_data, array[v_field], v_ids || pg_catalog.to_jsonb(v_edge.to_node_id), true);
        end if;
      end if;
      if coalesce(v_edge.data_json, '{}'::jsonb) <> '{}'::jsonb then
        v_key := pg_catalog.jsonb_build_array(v_edge.kind, v_edge.to_node_id)::text;
        if not (v_details ? v_key) then
          v_details := pg_catalog.jsonb_set(v_details, array[v_key], v_edge.data_json, true);
        end if;
      end if;
    end loop;
    if v_node.kind in ('outline', 'chapter') then
      if not (v_original ? 'next') then
        v_data := pg_catalog.jsonb_set(v_data, '{next}',
          case when v_next_count = 1 then pg_catalog.to_jsonb(v_next_id) else 'null'::jsonb end, true);
      end if;
      foreach v_field in array array['characters', 'canons', 'motifs', 'resources'] loop
        if not (v_data ? v_field) then
          v_data := pg_catalog.jsonb_set(v_data, array[v_field], '[]'::jsonb, true);
        end if;
      end loop;
    end if;
    if v_links <> '{}'::jsonb and not (v_original ? 'links') then
      v_data := pg_catalog.jsonb_set(v_data, '{links}', v_links, true);
    end if;
    if v_details <> '{}'::jsonb and not (v_original ? 'linkDetails') then
      v_data := pg_catalog.jsonb_set(v_data, '{linkDetails}', v_details, true);
    end if;
    if v_data is distinct from v_original then
      update public.story_graph_nodes set data_json = v_data
      where snapshot_id = p_snapshot_id and node_id = v_node.node_id;
    end if;
  end loop;
end;
$$;

revoke execute on function public.materialize_story_graph_node_links(uuid) from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.materialize_story_graph_node_links(uuid) to service_role;
  end if;
end $$;

drop trigger if exists story_graph_chapter_linked_list_next on public.story_graph_edges;

-- The legacy Cloud rebuild still stages relations internally. Copy them into
-- node JSON in the same transaction, then leave its new ACTIVE snapshot node-only.
alter function public.rebuild_story_graph_from_cloud(uuid, uuid)
  rename to rebuild_story_graph_from_cloud_legacy_edges;
create function public.rebuild_story_graph_from_cloud(p_project_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_snapshot_id uuid;
begin
  v_result := public.rebuild_story_graph_from_cloud_legacy_edges(p_project_id, p_actor_id);
  v_snapshot_id := (v_result->>'snapshotId')::uuid;
  perform public.materialize_story_graph_node_links(v_snapshot_id);
  delete from public.story_graph_edges where snapshot_id = v_snapshot_id;
  update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot_id;
  return pg_catalog.jsonb_set(v_result, '{edgeCount}', '0'::jsonb, true);
end;
$$;

revoke execute on function public.rebuild_story_graph_from_cloud(uuid, uuid) from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rebuild_story_graph_from_cloud(uuid, uuid) to service_role;
  end if;
end $$;

-- Existing chapter-map repair still builds a snapshot through its legacy edge
-- routine. Skip that routine when the node-owned links already match the map,
-- then import/delete its staged rows only for a genuine repair.
alter function public.reconcile_ai_chapter_graph_from_current_outline(uuid, integer)
  rename to reconcile_ai_chapter_graph_from_current_outline_legacy_edges;
create function public.reconcile_ai_chapter_graph_from_current_outline(
  p_project_id uuid, p_target_chapter integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_match_count integer;
  v_map_id uuid;
  v_version_id uuid;
  v_active_id uuid;
  v_complete boolean;
  v_result jsonb;
  v_snapshot_id uuid;
begin
  select count(distinct document_row.id) into v_match_count
  from public.story_documents document_row
  join public.story_document_versions version_row
    on version_row.id = document_row.current_active_version_id
    and version_row.document_id = document_row.id and version_row.status = 'APPROVED'
  where document_row.project_id = p_project_id
    and document_row.document_type = 'CHAPTER_OUTLINE'
    and document_row.sync_deleted_at is null
    and pg_catalog.jsonb_typeof(version_row.content_json->'outlineUnits') = 'array'
    and exists (
      select 1 from pg_catalog.jsonb_array_elements(version_row.content_json->'outlineUnits') as unit(value)
      where unit.value->>'chapterNumber' = p_target_chapter::text
        and unit.value->>'type' = 'chapter'
    );
  if v_match_count = 1 then
    select document_row.id, version_row.id into v_map_id, v_version_id
    from public.story_documents document_row
    join public.story_document_versions version_row
      on version_row.id = document_row.current_active_version_id
      and version_row.document_id = document_row.id and version_row.status = 'APPROVED'
    where document_row.project_id = p_project_id
      and document_row.document_type = 'CHAPTER_OUTLINE'
      and document_row.sync_deleted_at is null
      and exists (
        select 1 from pg_catalog.jsonb_array_elements(
          case when pg_catalog.jsonb_typeof(version_row.content_json->'outlineUnits') = 'array'
            then version_row.content_json->'outlineUnits' else '[]'::jsonb end
        ) as unit(value)
        where unit.value->>'chapterNumber' = p_target_chapter::text
          and unit.value->>'type' = 'chapter'
      ) limit 1;
    select id into v_active_id from public.story_graph_snapshots
      where project_id = p_project_id and status = 'ACTIVE' for update;
    if v_active_id is not null then
      with expected as (
        select 'CHAPTER-' || pg_catalog.lpad(unit.value->>'chapterNumber', 4, '0') as chapter_id,
          'outline:' || v_map_id::text || ':' || (unit.value->>'stableId') as outline_id,
          pg_catalog.lead('CHAPTER-' || pg_catalog.lpad(unit.value->>'chapterNumber', 4, '0'))
            over (order by (unit.value->>'chapterNumber')::integer) as next_id
        from public.story_document_versions version_row
        cross join lateral pg_catalog.jsonb_array_elements(version_row.content_json->'outlineUnits') as unit(value)
        where version_row.id = v_version_id and unit.value->>'type' = 'chapter'
          and unit.value->>'chapterNumber' ~ '^[1-9][0-9]{0,5}$'
      )
      select coalesce(bool_and(
        exists (select 1 from public.story_graph_nodes outline_node
          where outline_node.snapshot_id = v_active_id and outline_node.node_id = expected.outline_id
            and outline_node.kind = 'outline'
            and outline_node.provenance_json->>'documentId' = v_map_id::text
            and outline_node.provenance_json->>'versionId' = v_version_id::text)
        and exists (select 1 from public.story_graph_nodes chapter_node
          where chapter_node.snapshot_id = v_active_id and chapter_node.node_id = expected.chapter_id
            and chapter_node.kind = 'chapter'
            and coalesce(chapter_node.data_json->'candidateOutlines', '[]'::jsonb) ? expected.outline_id
            and (expected.next_id is null or chapter_node.data_json->>'next' = expected.next_id)
        )), false) into v_complete
      from expected;
      if v_complete then
        return pg_catalog.jsonb_build_object('matched', true, 'repaired', false,
          'source', v_version_id, 'snapshotId', v_active_id);
      end if;
    end if;
  end if;

  v_result := public.reconcile_ai_chapter_graph_from_current_outline_legacy_edges(
    p_project_id, p_target_chapter);
  if v_result->>'repaired' = 'true' then
    v_snapshot_id := (v_result->>'snapshotId')::uuid;
    perform public.materialize_story_graph_node_links(v_snapshot_id);
    -- The copied chapter nodes may already contain a stale next/candidate list.
    -- Reapply the approved chapter map directly to those node records.
    with expected as (
      select 'CHAPTER-' || pg_catalog.lpad(unit.value->>'chapterNumber', 4, '0') as chapter_id,
        'outline:' || v_map_id::text || ':' || (unit.value->>'stableId') as outline_id,
        pg_catalog.lead('CHAPTER-' || pg_catalog.lpad(unit.value->>'chapterNumber', 4, '0'))
          over (order by (unit.value->>'chapterNumber')::integer) as next_id
      from public.story_document_versions version_row
      cross join lateral pg_catalog.jsonb_array_elements(version_row.content_json->'outlineUnits') as unit(value)
      where version_row.id = v_version_id and unit.value->>'type' = 'chapter'
        and unit.value->>'chapterNumber' ~ '^[1-9][0-9]{0,5}$'
    )
    update public.story_graph_nodes chapter_node
    set data_json = pg_catalog.jsonb_set(
      pg_catalog.jsonb_set(coalesce(chapter_node.data_json, '{}'::jsonb),
        '{candidateOutlines}', case
          when coalesce(chapter_node.data_json->'candidateOutlines', '[]'::jsonb) ? expected.outline_id
            then coalesce(chapter_node.data_json->'candidateOutlines', '[]'::jsonb)
          else coalesce(chapter_node.data_json->'candidateOutlines', '[]'::jsonb)
            || pg_catalog.to_jsonb(expected.outline_id) end, true),
      '{next}', case when expected.next_id is null then 'null'::jsonb
        else pg_catalog.to_jsonb(expected.next_id) end, true)
    from expected
    where chapter_node.snapshot_id = v_snapshot_id
      and chapter_node.node_id = expected.chapter_id and chapter_node.kind = 'chapter';
    delete from public.story_graph_edges where snapshot_id = v_snapshot_id;
    update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot_id;
    v_result := pg_catalog.jsonb_set(v_result, '{edgeCount}', '0'::jsonb, true);
  end if;
  return v_result;
end;
$$;

revoke execute on function public.reconcile_ai_chapter_graph_from_current_outline(uuid, integer)
  from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.reconcile_ai_chapter_graph_from_current_outline(uuid, integer) to service_role;
  end if;
end $$;

-- The Draft fallback must also inspect node IDs, otherwise an ACTIVE snapshot
-- with no edge rows appears incomplete on every chapter write.
create or replace function public.reconcile_ai_chapter_graph_from_draft(
  p_project_id uuid, p_target_chapter integer
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_draft_count integer;
  v_draft public.story_documents%rowtype;
  v_version public.story_document_versions%rowtype;
  v_active_id uuid;
  v_complete boolean := false;
  v_snapshot_id uuid;
begin
  v_result := public.reconcile_ai_chapter_graph_from_current_outline(
    p_project_id, p_target_chapter);
  if coalesce((v_result->>'matched')::boolean, false) then return v_result; end if;

  perform 1 from public.projects where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  select count(*) into v_draft_count from public.story_documents document_row
  where document_row.project_id = p_project_id
    and document_row.document_type = 'NOVEL_OS_DATA:CHAPTER_LIST_DRAFT'
    and document_row.metadata_json->>'sourcePath' = '.novelos/plans/chapter-list/draft.json'
    and document_row.sync_deleted_at is null;
  if v_draft_count > 1 then raise exception 'CHAPTER_GRAPH_DRAFT_AMBIGUOUS'; end if;

  select * into v_draft from public.story_documents document_row
  where document_row.project_id = p_project_id
    and document_row.document_type = 'NOVEL_OS_DATA:CHAPTER_LIST_DRAFT'
    and document_row.metadata_json->>'sourcePath' = '.novelos/plans/chapter-list/draft.json'
    and document_row.sync_deleted_at is null
  order by document_row.sync_revision desc, document_row.id limit 1;
  if found then
    select * into v_version from public.story_document_versions
    where id = v_draft.current_active_version_id and document_id = v_draft.id
      and status in ('APPROVED', 'PUBLISHED');
    select id into v_active_id from public.story_graph_snapshots
    where project_id = p_project_id and status = 'ACTIVE' for update;
    if v_version.id is not null and v_active_id is not null
      and pg_catalog.jsonb_typeof(v_version.content_json->'rows') = 'array'
      and not exists (
        select 1 from pg_catalog.jsonb_array_elements(v_version.content_json->'rows') as row(value)
        where pg_catalog.jsonb_typeof(row.value) <> 'object'
          or coalesce(row.value->>'chapter', '') !~ '^[1-9][0-9]{0,5}$'
          or pg_catalog.jsonb_typeof(row.value->'title') <> 'string'
          or pg_catalog.btrim(coalesce(row.value->>'title', '')) = ''
          or (row.value ? 'outlineNodeIds'
            and pg_catalog.jsonb_typeof(row.value->'outlineNodeIds') <> 'array')
      ) and exists (
        select 1 from pg_catalog.jsonb_array_elements(v_version.content_json->'rows') as row(value)
        where row.value->>'chapter' = p_target_chapter::text
          and case when pg_catalog.jsonb_typeof(row.value->'outlineNodeIds') = 'array'
            then pg_catalog.jsonb_array_length(row.value->'outlineNodeIds') > 0
            else false end
      ) and (
        select count(*) = count(distinct row.value->>'chapter')
        from pg_catalog.jsonb_array_elements(v_version.content_json->'rows') as row(value)
      ) then
      with expected as (
        select row.value,
          'CHAPTER-' || pg_catalog.lpad(row.value->>'chapter', 4, '0') as chapter_id,
          pg_catalog.lead('CHAPTER-' || pg_catalog.lpad(row.value->>'chapter', 4, '0'))
            over (order by (row.value->>'chapter')::integer) as next_id
        from pg_catalog.jsonb_array_elements(v_version.content_json->'rows') as row(value)
      )
      select coalesce(bool_and(
        exists (select 1 from public.story_graph_nodes chapter_node
          where chapter_node.snapshot_id = v_active_id and chapter_node.node_id = expected.chapter_id
            and chapter_node.kind = 'chapter'
            and coalesce(chapter_node.data_json->'candidateOutlines', '[]'::jsonb)
              @> coalesce(expected.value->'outlineNodeIds', '[]'::jsonb)
            and chapter_node.data_json->>'next' is not distinct from expected.next_id)
        and not exists (
          select 1 from pg_catalog.jsonb_array_elements_text(
            coalesce(expected.value->'outlineNodeIds', '[]'::jsonb)) as outline_id(value)
          where not exists (select 1 from public.story_graph_nodes outline_node
            where outline_node.snapshot_id = v_active_id
              and outline_node.node_id = outline_id.value and outline_node.kind = 'outline'
              and pg_catalog.upper(outline_node.status) in (
                'APPROVED', 'APPROVED_TO_SOURCE', 'APPROVED_CHAPTER_DERIVED'))
        )), false) into v_complete from expected;
    end if;
    if v_complete then
      return pg_catalog.jsonb_build_object('repaired', false, 'source', v_version.id,
        'snapshotId', v_active_id);
    end if;
  end if;

  v_result := public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(
    p_project_id, p_target_chapter);
  if v_result->>'repaired' = 'true' then
    v_snapshot_id := (v_result->>'snapshotId')::uuid;
    perform public.materialize_story_graph_node_links(v_snapshot_id);
    with expected as (
      select row.value,
        'CHAPTER-' || pg_catalog.lpad(row.value->>'chapter', 4, '0') as chapter_id,
        pg_catalog.lead('CHAPTER-' || pg_catalog.lpad(row.value->>'chapter', 4, '0'))
          over (order by (row.value->>'chapter')::integer) as next_id
      from pg_catalog.jsonb_array_elements(v_version.content_json->'rows') as row(value)
    )
    update public.story_graph_nodes chapter_node
    set data_json = pg_catalog.jsonb_set(
      pg_catalog.jsonb_set(coalesce(chapter_node.data_json, '{}'::jsonb),
        '{candidateOutlines}', (
          select coalesce(pg_catalog.jsonb_agg(distinct id.value), '[]'::jsonb)
          from pg_catalog.jsonb_array_elements_text(
            coalesce(chapter_node.data_json->'candidateOutlines', '[]'::jsonb)
              || coalesce(expected.value->'outlineNodeIds', '[]'::jsonb)) as id(value)
        ), true),
      '{next}', case when expected.next_id is null then 'null'::jsonb
        else pg_catalog.to_jsonb(expected.next_id) end, true)
    from expected
    where chapter_node.snapshot_id = v_snapshot_id and chapter_node.node_id = expected.chapter_id
      and chapter_node.kind = 'chapter';
    delete from public.story_graph_edges where snapshot_id = v_snapshot_id;
    update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot_id;
    v_result := pg_catalog.jsonb_set(v_result, '{edgeCount}', '0'::jsonb, true);
  end if;
  return v_result;
end;
$$;

revoke execute on function public.reconcile_ai_chapter_graph_from_draft(uuid, integer)
  from public, anon, authenticated;
do $$ begin
  if exists(select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.reconcile_ai_chapter_graph_from_draft(uuid, integer) to service_role;
  end if;
end $$;

-- ACTIVE snapshots can now be read entirely from their node records.
do $$ declare v_snapshot record; begin
  for v_snapshot in select id from public.story_graph_snapshots where status = 'ACTIVE' loop
    perform public.materialize_story_graph_node_links(v_snapshot.id);
    delete from public.story_graph_edges where snapshot_id = v_snapshot.id;
    update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot.id;
  end loop;
end $$;
