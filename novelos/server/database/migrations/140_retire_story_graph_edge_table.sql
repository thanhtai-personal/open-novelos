-- Retire persistent edge rows after copying every snapshot's relations into
-- its nodes. Legacy projection SQL may still assemble links during one RPC,
-- but its staging table is transaction-local and never stores graph state.
begin;

lock table public.story_graph_snapshots, public.story_graph_nodes
  in access exclusive mode;
do $$ begin
  if pg_catalog.to_regclass('public.story_graph_edges') is not null then
    execute 'lock table public.story_graph_edges in access exclusive mode';
  end if;
end $$;

-- Restore the legacy materializer before backfill. A failed SQL Editor run may
-- already have replaced it with the temp-stage version below. Backfill reads
-- the persistent table directly, without relying on session-local staging.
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

do $$ declare v_snapshot record; begin
  if pg_catalog.to_regclass('public.story_graph_edges') is not null then
    for v_snapshot in select id from public.story_graph_snapshots loop
      perform public.materialize_story_graph_node_links(v_snapshot.id);
    end loop;
  elsif exists (
    select 1 from public.story_graph_snapshots where expected_edge_count <> 0
  ) then
    raise exception 'STORY_GRAPH_EDGE_TABLE_MISSING_WITH_UNMIGRATED_SNAPSHOTS';
  end if;
end $$;

update public.story_graph_snapshots set expected_edge_count = 0;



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
  if exists (
    select 1 from pg_temp.story_graph_edge_stage edge
    left join public.story_graph_nodes source
      on source.snapshot_id = edge.snapshot_id and source.node_id = edge.from_node_id
    left join public.story_graph_nodes target
      on target.snapshot_id = edge.snapshot_id and target.node_id = edge.to_node_id
    where edge.snapshot_id = p_snapshot_id
      and (source.node_id is null or target.node_id is null or edge.from_node_id = edge.to_node_id)
  ) then raise exception 'STORY_GRAPH_LINK_NODE_NOT_FOUND'; end if;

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
      from pg_temp.story_graph_edge_stage edge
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

create or replace function public.activate_story_graph_snapshot(
  p_project_id uuid, p_snapshot_id uuid, p_actor_id uuid,
  p_expected_active_snapshot_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_snapshot public.story_graph_snapshots;
  v_active public.story_graph_snapshots;
  v_node_count integer;
  v_edge_count integer;
begin
  if not public.can_manage_story_project(p_project_id, p_actor_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  perform 1 from public.projects where id = p_project_id for update;
  select * into v_snapshot from public.story_graph_snapshots
  where id = p_snapshot_id and project_id = p_project_id for update;
  if not found then raise exception 'STORY_GRAPH_SNAPSHOT_NOT_FOUND'; end if;
  if v_snapshot.status <> 'UPLOADING' then raise exception 'STORY_GRAPH_SNAPSHOT_NOT_UPLOADING'; end if;
  select * into v_active from public.story_graph_snapshots
  where project_id = p_project_id and status = 'ACTIVE' for update;
  if v_active.id is distinct from p_expected_active_snapshot_id then
    raise exception 'STORY_GRAPH_STALE_SNAPSHOT';
  end if;
  select count(*) into v_node_count from public.story_graph_nodes where snapshot_id = p_snapshot_id;
  v_edge_count := 0;
  if v_node_count <> v_snapshot.expected_node_count then raise exception 'STORY_GRAPH_NODE_COUNT_MISMATCH'; end if;
  if v_snapshot.expected_edge_count <> 0 then raise exception 'STORY_GRAPH_EDGE_COUNT_MISMATCH'; end if;

  if v_active.id is not null then
    update public.story_graph_snapshots set
      status = 'SUPERSEDED',
      version_kind = case when v_snapshot.version_number > v_active.version_number then 'RELEASE' else 'SNAPSHOT' end
    where id = v_active.id;
  end if;
  update public.story_graph_snapshots set status = 'ACTIVE', version_kind = 'WORKING', activated_at = now()
  where id = p_snapshot_id returning * into v_snapshot;
  update public.projects set active_story_graph_snapshot_id = p_snapshot_id where id = p_project_id;
  return jsonb_build_object(
    'snapshotId', p_snapshot_id, 'contentHash', v_snapshot.content_hash,
    'nodeCount', v_node_count, 'edgeCount', v_edge_count,
    'versionNumber', v_snapshot.version_number, 'versionKind', v_snapshot.version_kind,
    'status', 'ACTIVE'
  );
end;
$$;

create or replace function public.rebuild_story_graph_from_cloud_legacy_edges(
  p_project_id uuid,
  p_actor_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_previous_snapshot_id uuid;
  v_snapshot_id uuid;
  v_version_number integer;
  v_node_count integer;
  v_edge_count integer;
  v_outline_node_count integer;
  v_level2_node_count integer;
  v_level2_group_count integer;
  v_global_resource_count integer;
  v_project_resource_count integer;
  v_activation jsonb;
begin
  create temporary table if not exists pg_temp.story_graph_edge_stage (
    snapshot_id uuid not null,
    edge_id text not null,
    kind text not null,
    from_node_id text not null,
    to_node_id text not null,
    scope text,
    role text,
    data_json jsonb not null default '{}'::jsonb,
    primary key (snapshot_id, edge_id),
    check (from_node_id <> to_node_id)
  ) on commit drop;
  truncate pg_temp.story_graph_edge_stage;

  if not public.can_manage_story_project(p_project_id, p_actor_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;

  select project_row.* into v_project
  from public.projects project_row
  where project_row.id = p_project_id
  for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;

  v_previous_snapshot_id := v_project.active_story_graph_snapshot_id;
  select coalesce(max(snapshot.version_number), 0) + 1
  into v_version_number
  from public.story_graph_snapshots snapshot
  where snapshot.project_id = p_project_id;

  insert into public.story_graph_snapshots (
    project_id, status, version_kind, version_number, schema_version,
    generated_at, source_knowledge_version, content_hash,
    expected_node_count, expected_edge_count, view_metadata_json, created_by
  ) values (
    p_project_id, 'UPLOADING', 'WORKING', v_version_number,
    'cloud-library-story-graph/1.0', now(), v_project.active_knowledge_version::text,
    md5(p_project_id::text || ':' || v_project.active_knowledge_version::text || ':' || clock_timestamp()::text),
    0, 0, '{}'::jsonb, p_actor_id
  ) returning id into v_snapshot_id;

  create temporary table if not exists pg_temp.story_graph_outline_units (
    document_id uuid not null,
    document_sync_id uuid not null,
    version_id uuid not null,
    source_path text not null,
    resolution_level integer,
    stable_id text not null,
    parent_stable_id text,
    node_id text not null primary key,
    unit_order integer not null,
    subtype text not null,
    label text not null,
    status text not null,
    unit_json jsonb not null
  ) on commit drop;
  truncate pg_temp.story_graph_outline_units;

  -- Preserve non-owner semantic/runtime nodes from the prior immutable snapshot.
  if v_previous_snapshot_id is not null then
    insert into public.story_graph_nodes (
      snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
    )
    select v_snapshot_id, node.node_id, node.kind, node.subtype, node.label,
      node.status, node.provenance_json, node.data_json
    from public.story_graph_nodes node
    where node.snapshot_id = v_previous_snapshot_id
      and coalesce(node.provenance_json->>'source', '') not in (
        'local-workspace-current-record', 'local-workspace-current-outline',
        'cloud-current-record', 'cloud-library-resource', 'cloud-outline-current'
      )
      and node.node_id not like 'owner:%'
      and node.node_id not like 'outline:%'
      and node.node_id not like 'cloud-resource:%';
  end if;

  -- Every current Cloud document is an independently addressable PROJECT owner.
  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id,
    'owner:document:' || document_row.id::text,
    case
      when document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then 'outline-source'
      when document_row.document_type = 'CANON' then 'canon'
      when document_row.document_type = 'CHARACTER_REFERENCE' then 'character-collection'
      when document_row.document_type = 'STYLE_GUIDE' then 'style'
      when document_row.document_type = 'THREAD' then 'foreshadow'
      when document_row.document_type = 'CHAPTER' then 'chapter'
      when lower(coalesce(document_row.metadata_json->>'sourcePath', '')) like 'research/%'
        or lower(coalesce(document_row.metadata_json->>'sourcePath', '')) like 'template-novels/%'
        then 'research'
      else 'supporting-data'
    end,
    document_row.document_type,
    document_row.title,
    version_row.status,
    jsonb_build_object(
      'source', 'cloud-current-record', 'syncId', document_row.sync_id,
      'cloudId', document_row.id, 'documentId', document_row.id,
      'versionId', version_row.id, 'sourceFile',
      coalesce(document_row.metadata_json->>'sourcePath', 'documents/' || document_row.slug || '.md'),
      'resourceScope', 'PROJECT'
    ),
    jsonb_build_object(
      'ownerId', document_row.id, 'ownerType', 'DOCUMENT',
      'syncId', document_row.sync_id, 'documentId', document_row.id,
      'versionId', version_row.id, 'status', version_row.status,
      'resourceType', document_row.document_type, 'resourceScope', 'PROJECT',
      'sourceRef', coalesce(document_row.metadata_json->>'sourcePath', 'documents/' || document_row.slug || '.md'),
      'ownerSource', coalesce(document_row.metadata_json->>'sourcePath', 'documents/' || document_row.slug || '.md')
    )
  from public.story_documents document_row
  join public.story_document_versions version_row
    on version_row.id = document_row.current_active_version_id
   and version_row.document_id = document_row.id
  where document_row.project_id = p_project_id
    and document_row.sync_deleted_at is null
    and version_row.status not in ('REJECTED', 'STALE', 'SUPERSEDED');

  -- Every current Cloud entity is an independently addressable PROJECT owner.
  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id,
    'owner:entity:' || entity_row.id::text,
    case upper(entity_row.entity_type)
      when 'FACTION' then 'faction'
      when 'LOCATION' then 'geography'
      when 'WORLD' then 'world'
      when 'ARTIFACT' then 'artifact'
      else 'character'
    end,
    entity_row.entity_type,
    entity_row.canonical_name,
    version_row.status,
    jsonb_build_object(
      'source', 'cloud-current-record', 'syncId', entity_row.sync_id,
      'cloudId', entity_row.id, 'entityId', entity_row.id,
      'versionId', version_row.id, 'sourceFile',
      coalesce(entity_row.metadata_json->>'sourcePath', 'entities/' || entity_row.slug || '.md'),
      'resourceScope', 'PROJECT'
    ),
    jsonb_build_object(
      'ownerId', entity_row.id, 'ownerType', 'ENTITY',
      'syncId', entity_row.sync_id, 'entityId', entity_row.id,
      'versionId', version_row.id, 'status', version_row.status,
      'resourceType', entity_row.entity_type, 'resourceScope', 'PROJECT',
      'sourceRef', coalesce(entity_row.metadata_json->>'sourcePath', 'entities/' || entity_row.slug || '.md'),
      'ownerSource', coalesce(entity_row.metadata_json->>'sourcePath', 'entities/' || entity_row.slug || '.md')
    )
  from public.story_entities entity_row
  join public.story_entity_versions version_row
    on version_row.id = entity_row.active_version_id
   and version_row.entity_id = entity_row.id
  where entity_row.project_id = p_project_id
    and entity_row.sync_deleted_at is null
    and version_row.status not in ('REJECTED', 'STALE', 'SUPERSEDED');

  -- Project ideas are first-class library nodes.
  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id, 'owner:idea:' || resource.id::text, 'idea',
    resource.creative_scope, resource.title, resource.status,
    jsonb_build_object(
      'source', 'cloud-library-resource', 'resourceId', resource.id,
      'syncId', resource.sync_id, 'sourceFile',
      coalesce(resource.source_ref, 'ideas/' || resource.id::text || '.md'),
      'resourceType', 'IDEA', 'resourceScope', 'PROJECT'
    ),
    jsonb_build_object(
      'resourceId', resource.id, 'syncId', resource.sync_id,
      'resourceType', 'IDEA', 'resourceScope', 'PROJECT',
      'sourceRef', coalesce(resource.source_ref, 'ideas/' || resource.id::text || '.md'),
      'taxonomyKey', resource.taxonomy_key,
      'status', resource.status
    )
  from public.story_ideas resource
  where resource.project_id = p_project_id
    and resource.sync_deleted_at is null
    and resource.status not in ('ARCHIVED', 'REJECTED');

  -- GLOBAL and AUTHOR resources are shared into a project snapshot by reference;
  -- no project-local copy is created.
  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id, 'owner:motif:' || resource.id::text, 'motif',
    resource.category, resource.name, resource.status,
    jsonb_build_object(
      'source', 'cloud-library-resource', 'resourceId', resource.id,
      'syncId', resource.sync_id, 'sourceFile',
      coalesce(resource.source_ref, 'library/motifs/' || resource.id::text || '.md'),
      'resourceType', 'MOTIF', 'resourceScope', resource.resource_scope
    ),
    jsonb_build_object(
      'resourceId', resource.id, 'syncId', resource.sync_id,
      'resourceType', 'MOTIF', 'resourceScope', resource.resource_scope,
      'sourceRef', coalesce(resource.source_ref, 'library/motifs/' || resource.id::text || '.md'),
      'taxonomyKey', resource.taxonomy_key,
      'status', resource.status, 'projectId', resource.project_id,
      'ownerUserId', resource.owner_user_id
    )
  from public.story_motifs resource
  where resource.sync_deleted_at is null
    and resource.status not in ('ARCHIVED', 'DEPRECATED')
    and (
      resource.project_id = p_project_id
      or (resource.project_id is null and resource.owner_user_id is null)
      or (resource.project_id is null and resource.owner_user_id = v_project.owner_user_id)
    );

  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id, 'owner:skill:' || resource.id::text, 'skill',
    resource.category, resource.name, resource.status,
    jsonb_build_object(
      'source', 'cloud-library-resource', 'resourceId', resource.id,
      'syncId', resource.sync_id, 'sourceFile',
      coalesce(resource.source_ref, 'library/skills/' || resource.slug || '.md'),
      'resourceType', 'SKILL', 'resourceScope', resource.resource_scope
    ),
    jsonb_build_object(
      'resourceId', resource.id, 'syncId', resource.sync_id,
      'resourceType', 'SKILL', 'resourceScope', resource.resource_scope,
      'sourceRef', coalesce(resource.source_ref, 'library/skills/' || resource.slug || '.md'),
      'taxonomyKey', resource.taxonomy_key,
      'status', resource.status, 'version', resource.version,
      'projectId', resource.project_id, 'ownerUserId', resource.owner_user_id
    )
  from public.story_skills resource
  where resource.domain = 'STORY'
    and resource.sync_deleted_at is null
    and resource.status not in ('ARCHIVED', 'DEPRECATED')
    and (
      resource.project_id = p_project_id
      or (resource.project_id is null and resource.owner_user_id is null)
      or (resource.project_id is null and resource.owner_user_id = v_project.owner_user_id)
    );

  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id, 'owner:style:' || resource.id::text, 'style',
    resource.resource_kind, resource.name, resource.status,
    jsonb_build_object(
      'source', 'cloud-library-resource', 'resourceId', resource.id,
      'syncId', resource.sync_id, 'sourceFile',
      coalesce(resource.source_ref, 'library/styles/' || resource.id::text || '.md'),
      'resourceType', 'STYLE', 'resourceScope', resource.resource_scope
    ),
    jsonb_build_object(
      'resourceId', resource.id, 'syncId', resource.sync_id,
      'resourceType', 'STYLE', 'resourceScope', resource.resource_scope,
      'sourceRef', coalesce(resource.source_ref, 'library/styles/' || resource.id::text || '.md'),
      'taxonomyKey', resource.taxonomy_key,
      'status', resource.status, 'projectId', resource.project_id,
      'ownerUserId', resource.owner_user_id
    )
  from public.story_styles resource
  where resource.sync_deleted_at is null
    and resource.status not in ('ARCHIVED', 'DEPRECATED')
    and (
      resource.project_id = p_project_id
      or (resource.project_id is null and resource.owner_user_id is null)
      or (resource.project_id is null and resource.owner_user_id = v_project.owner_user_id)
    );

  -- Normalize active outlineUnits once, then materialize nodes and only their
  -- explicitly declared relations. Parent links are never copied to children.
  insert into pg_temp.story_graph_outline_units (
    document_id, document_sync_id, version_id, source_path, resolution_level,
    stable_id, parent_stable_id, node_id, unit_order, subtype, label, status, unit_json
  )
  select document_row.id, document_row.sync_id, version_row.id,
    coalesce(document_row.metadata_json->>'sourcePath', 'outlines/' || document_row.slug || '.md'),
    case when version_row.content_json->>'resolutionLevel' ~ '^[1-7]$'
      then (version_row.content_json->>'resolutionLevel')::integer else null end,
    btrim(unit.value->>'stableId'), nullif(btrim(unit.value->>'parentId'), ''),
    'outline:' || document_row.id::text || ':' || btrim(unit.value->>'stableId'),
    case when unit.value->>'order' ~ '^[0-9]+$' then (unit.value->>'order')::integer else unit.ordinality::integer end,
    coalesce(nullif(btrim(unit.value->>'type'), ''), 'outline'),
    coalesce(nullif(btrim(unit.value->>'title'), ''), document_row.title),
    coalesce(nullif(btrim(unit.value->>'status'), ''), version_row.status),
    unit.value
  from public.story_documents document_row
  join public.story_document_versions version_row
    on version_row.id = document_row.current_active_version_id
   and version_row.document_id = document_row.id
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(version_row.content_json->'outlineUnits') = 'array'
      then version_row.content_json->'outlineUnits' else '[]'::jsonb end
  ) with ordinality as unit(value, ordinality)
  where document_row.project_id = p_project_id
    and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
    and document_row.sync_deleted_at is null
    and version_row.status not in ('REJECTED', 'STALE', 'SUPERSEDED')
    and nullif(btrim(unit.value->>'stableId'), '') is not null
    and upper(coalesce(unit.value->>'status', version_row.status)) not in (
      'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
      'REJECTED', 'STALE', 'SUPERSEDED'
    );

  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id, unit.node_id, 'outline', unit.subtype, unit.label, unit.status,
    jsonb_build_object(
      'source', 'cloud-outline-current', 'documentId', unit.document_id,
      'syncId', unit.document_sync_id, 'versionId', unit.version_id,
      'outlineUnitStableId', unit.stable_id, 'sourceFile', unit.source_path,
      'resourceScope', 'PROJECT'
    ),
    unit.unit_json || jsonb_build_object(
      'stableId', unit.stable_id, 'order', unit.unit_order,
      'parentId', case when parent.node_id is null then null else parent.node_id end,
      'ownerId', unit.document_id, 'ownerType', 'DOCUMENT',
      'ownerDocumentSyncId', unit.document_sync_id,
      'documentId', unit.document_id, 'versionId', unit.version_id,
      'sourceRef', unit.source_path, 'ownerSource', unit.source_path,
      'resolutionLevel', unit.resolution_level, 'resourceScope', 'PROJECT'
    )
  from pg_temp.story_graph_outline_units unit
  left join pg_temp.story_graph_outline_units parent
    on parent.document_id = unit.document_id
   and parent.stable_id = unit.parent_stable_id;

  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select v_snapshot_id,
    'edge:semantic-owner:' || unit.document_id::text || ':' || unit.stable_id,
    'semantic_owner_source', unit.node_id,
    'owner:document:' || unit.document_id::text, 'outline', 'provenance', '{}'::jsonb
  from pg_temp.story_graph_outline_units unit
  join public.story_graph_nodes target
    on target.snapshot_id = v_snapshot_id
   and target.node_id = 'owner:document:' || unit.document_id::text;

  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select v_snapshot_id,
    'edge:outline-parent:' || child.document_id::text || ':' || child.stable_id,
    'outline_parent', child.node_id, parent.node_id, 'outline', 'hierarchy', '{}'::jsonb
  from pg_temp.story_graph_outline_units child
  join pg_temp.story_graph_outline_units parent
    on parent.document_id = child.document_id
   and parent.stable_id = child.parent_stable_id;

  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select v_snapshot_id,
    'edge:outline-sequence:' || ordered.document_id::text || ':' || ordered.stable_id,
    'sequence_next', ordered.previous_node_id, ordered.node_id,
    'outline', 'sequence', '{}'::jsonb
  from (
    select unit.*,
      lag(unit.node_id) over (
        partition by unit.document_id, coalesce(unit.parent_stable_id, '')
        order by unit.unit_order, unit.stable_id
      ) as previous_node_id
    from pg_temp.story_graph_outline_units unit
  ) ordered
  where ordered.previous_node_id is not null;

  -- Cross-resolution direction is explicitly L(n) -> L(n-1).
  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select distinct v_snapshot_id,
    'edge:outline-refines-parent:' || child.node_id || ':' || parent.node_id,
    'outline_refines_parent', child.node_id, parent.node_id,
    'outline', 'semantic-refinement',
    jsonb_build_object(
      'childResolutionLevel', refinement.child_resolution_level,
      'parentResolutionLevel', refinement.parent_resolution_level
    )
  from public.outline_refinement_edges refinement
  join pg_temp.story_graph_outline_units child
    on child.document_id = refinement.child_document_id
   and child.version_id = refinement.child_version_id
   and child.stable_id = refinement.child_stable_id
  join pg_temp.story_graph_outline_units parent
    on parent.document_id = refinement.parent_document_id
   and parent.version_id = refinement.parent_version_id
   and parent.stable_id = refinement.parent_stable_id
  where refinement.project_id = p_project_id
    and refinement.status = 'APPROVED'
  on conflict (snapshot_id, edge_id) do nothing;

  -- A current outline unit can remain authoritative after approval while the
  -- normalized review edge still names the approved proposal version. Its
  -- explicit refinesFrom payload is current source truth, so project that
  -- lineage when the declared parent is also present at the exact version.
  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select distinct v_snapshot_id,
    'edge:outline-refines-parent:' || child.node_id || ':' || parent.node_id,
    'outline_refines_parent', child.node_id, parent.node_id,
    'outline', 'semantic-refinement',
    jsonb_build_object(
      'childResolutionLevel', child.resolution_level,
      'parentResolutionLevel', parent.resolution_level,
      'source', 'current-outline-refinesFrom'
    )
  from pg_temp.story_graph_outline_units child
  cross join lateral jsonb_array_elements(
    case
      when jsonb_typeof(child.unit_json->'refinesFrom') = 'array'
        then child.unit_json->'refinesFrom'
      else '[]'::jsonb
    end
  ) refinement(value)
  join pg_temp.story_graph_outline_units parent
    on parent.document_id::text = refinement.value->>'outlineId'
   and parent.stable_id = refinement.value->>'stableId'
   and (
     nullif(btrim(refinement.value->>'sourceVersionId'), '') is null
     or parent.version_id::text = refinement.value->>'sourceVersionId'
   )
  where child.resolution_level = parent.resolution_level + 1
    and (
      nullif(btrim(refinement.value->>'resolutionLevel'), '') is null
      or refinement.value->>'resolutionLevel' = parent.resolution_level::text
    )
  on conflict (snapshot_id, edge_id) do nothing;

  -- Direct outline references retain semantics: CHARACTER means appearance,
  -- not merely a consulted character document.
  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select distinct v_snapshot_id,
    'edge:outline-link:' || link.id::text,
    case
      when upper(link.relation_type) in ('CHARACTER', 'CHARACTER_APPEARS')
        and target.kind = 'character' then 'outline_character_appears'
      when target.kind in (
        'artifact', 'artifact-collection', 'canon', 'character-collection',
        'faction', 'geography', 'world'
      ) then 'outline_links_canon'
      when target.kind in ('idea', 'motif', 'research', 'skill', 'style')
        then 'outline_uses_resource'
      else 'references'
    end,
    outline_unit.node_id, target.node_id, 'outline', lower(link.relation_type),
    jsonb_build_object('outlineGraphLinkId', link.id, 'verification', link.verification)
  from public.outline_graph_links link
  join pg_temp.story_graph_outline_units outline_unit
    on outline_unit.document_id = link.outline_document_id
   and outline_unit.version_id = link.outline_version_id
   and outline_unit.stable_id = link.outline_stable_id
  join public.story_graph_nodes target
    on target.snapshot_id = v_snapshot_id
   and target.node_id = link.effective_graph_node_id
  where link.project_id = p_project_id
    and link.status = 'APPROVED'
    and link.needs_review = false
  on conflict (snapshot_id, edge_id) do nothing;

  -- Resource usage is projected to a unit only when usage evidence names that
  -- unit. Document-level usage is not cloned onto every outline child.
  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select distinct v_snapshot_id,
    'edge:outline-resource-usage:' || usage.id::text || ':' || unit.stable_id,
    'outline_uses_resource', unit.node_id, target.node_id,
    'outline', lower(usage.resource_type),
    jsonb_build_object('resourceUsageId', usage.id, 'approvedAt', usage.approved_at)
  from public.story_resource_usage usage
  cross join lateral jsonb_array_elements_text(
    case
      when jsonb_typeof(usage.usage_json->'outlineStableIds') = 'array'
        then usage.usage_json->'outlineStableIds'
      when nullif(usage.usage_json->>'outlineStableId', '') is not null
        then jsonb_build_array(usage.usage_json->>'outlineStableId')
      else '[]'::jsonb
    end
  ) stable_id(value)
  join pg_temp.story_graph_outline_units unit
    on unit.version_id = usage.artifact_id
   and unit.stable_id = stable_id.value
  join public.story_graph_nodes target
    on target.snapshot_id = v_snapshot_id
   and target.node_id = 'owner:' || lower(usage.resource_type) || ':' || usage.resource_id::text
  where usage.project_id = p_project_id
    and usage.artifact_type = 'DOCUMENT_VERSION'
    and usage.approved_at is not null
    and coalesce(usage.review_outcome, 'APPROVED') = 'APPROVED'
  on conflict (snapshot_id, edge_id) do nothing;

  -- Retain unrelated semantic edges only when both endpoints survived. The
  -- existing composite foreign key remains the final dangling-edge guard.
  if v_previous_snapshot_id is not null then
    insert into pg_temp.story_graph_edge_stage (
      snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
    )
    select v_snapshot_id, edge.edge_id, edge.kind, edge.from_node_id,
      edge.to_node_id, edge.scope, edge.role, edge.data_json
    from pg_temp.story_graph_edge_stage edge
    join public.story_graph_nodes source
      on source.snapshot_id = v_snapshot_id and source.node_id = edge.from_node_id
    join public.story_graph_nodes target
      on target.snapshot_id = v_snapshot_id and target.node_id = edge.to_node_id
    where edge.snapshot_id = v_previous_snapshot_id
      and edge.kind not in (
        'semantic_owner_source', 'outline_parent', 'sequence_next',
        'outline_refines_parent', 'refines_to', 'outline_links_canon',
        'outline_character_appears', 'outline_uses_resource'
      )
    on conflict (snapshot_id, edge_id) do nothing;
  end if;

  select count(*) into v_node_count
  from public.story_graph_nodes where snapshot_id = v_snapshot_id;
  select count(*) into v_edge_count
  from pg_temp.story_graph_edge_stage where snapshot_id = v_snapshot_id;
  select count(*) into v_outline_node_count
  from public.story_graph_nodes where snapshot_id = v_snapshot_id and kind = 'outline';
  select count(*) into v_level2_node_count
  from pg_temp.story_graph_outline_units where resolution_level = 2;
  select count(distinct document_id) into v_level2_group_count
  from pg_temp.story_graph_outline_units where resolution_level = 2;
  select count(*) filter (where data_json->>'resourceScope' = 'GLOBAL'),
    count(*) filter (where data_json->>'resourceScope' = 'PROJECT')
  into v_global_resource_count, v_project_resource_count
  from public.story_graph_nodes
  where snapshot_id = v_snapshot_id
    and kind in ('idea', 'motif', 'research', 'skill', 'style');

  update public.story_graph_snapshots snapshot
  set expected_node_count = v_node_count,
      expected_edge_count = 0,
      view_metadata_json = jsonb_build_object(
        'projectionSource', 'CLOUD_CURRENT_WITH_SHARED_LIBRARY',
        'counts', jsonb_build_object(
          'nodes', v_node_count, 'edges', v_edge_count,
          'outlineNodes', v_outline_node_count,
          'level2Nodes', v_level2_node_count,
          'level2Groups', v_level2_group_count,
          'globalResources', v_global_resource_count,
          'projectResources', v_project_resource_count
        ),
        'coverage', jsonb_build_object(
          'indexedSourceFiles', (
            select count(distinct coalesce(node.provenance_json->>'sourceFile', node.data_json->>'sourceRef'))
            from public.story_graph_nodes node where node.snapshot_id = v_snapshot_id
          ),
          'sourceNodes', v_node_count - v_outline_node_count,
          'ungraphedSourceFiles', '[]'::jsonb,
          'pendingSemanticMigrations', '[]'::jsonb
        ),
        'linkedLists', jsonb_build_object(
          'outline', '[]'::jsonb,
          'chapter', jsonb_build_object('nodeCount', 0, 'headIds', '[]'::jsonb, 'tailIds', '[]'::jsonb, 'nodeIds', '[]'::jsonb)
        ),
        'issues', '[]'::jsonb
      )
  where snapshot.id = v_snapshot_id;

  select public.activate_story_graph_snapshot(
    p_project_id, v_snapshot_id, p_actor_id, v_previous_snapshot_id
  ) into v_activation;
  -- activate_story_graph_snapshot keeps history by making the previous snapshot
  -- status = 'SUPERSEDED'; it never mutates source documents or canon.

  update public.outline_graph_links link
  set graph_snapshot_id = v_snapshot_id,
      updated_at = now()
  where link.project_id = p_project_id
    and link.status = 'APPROVED'
    and exists (
      select 1 from public.story_graph_nodes target
      where target.snapshot_id = v_snapshot_id
        and target.node_id = link.effective_graph_node_id
    );

  return v_activation || jsonb_build_object(
    'outlineNodeCount', v_outline_node_count,
    'level2NodeCount', v_level2_node_count,
    'level2GroupCount', v_level2_group_count,
    'globalResourceCount', v_global_resource_count,
    'projectResourceCount', v_project_resource_count
  );
exception when others then
  if v_snapshot_id is not null then
    update public.story_graph_snapshots set status = 'FAILED'
    where id = v_snapshot_id and status = 'UPLOADING';
  end if;
  raise;
end;
$$;

create or replace function public.reconcile_ai_chapter_graph_from_current_outline_legacy_edges(
  p_project_id uuid, p_target_chapter integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_map public.story_documents%rowtype;
  v_map_version public.story_document_versions%rowtype;
  v_active public.story_graph_snapshots%rowtype;
  v_new_id uuid;
  v_match_count integer;
  v_node_count integer;
  v_edge_count integer;
  v_chapter_count integer;
  v_next_version integer;
  v_previous_id text;
  v_row record;
  v_missing boolean := false;
begin
  create temporary table if not exists pg_temp.story_graph_edge_stage (
    snapshot_id uuid not null,
    edge_id text not null,
    kind text not null,
    from_node_id text not null,
    to_node_id text not null,
    scope text,
    role text,
    data_json jsonb not null default '{}'::jsonb,
    primary key (snapshot_id, edge_id),
    check (from_node_id <> to_node_id)
  ) on commit drop;
  truncate pg_temp.story_graph_edge_stage;

  if p_target_chapter is null or p_target_chapter < 1 then
    raise exception 'CHAPTER_GRAPH_TARGET_INVALID';
  end if;

  select * into v_project from public.projects where id=p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;

  select count(distinct d.id) into v_match_count
  from public.story_documents d
  join public.story_document_versions v on v.id=d.current_active_version_id
    and v.document_id=d.id and v.status='APPROVED'
  where d.project_id=p_project_id and d.document_type='CHAPTER_OUTLINE'
    and d.sync_deleted_at is null
    and pg_catalog.jsonb_typeof(v.content_json->'outlineUnits')='array'
    and exists (
      select 1 from pg_catalog.jsonb_array_elements(v.content_json->'outlineUnits') as u(unit)
      where u.unit->>'chapterNumber'=p_target_chapter::text
        and u.unit->>'type'='chapter'
    );

  if v_match_count=0 then
    return pg_catalog.jsonb_build_object('matched',false);
  end if;
  if v_match_count<>1 then
    raise exception 'CHAPTER_GRAPH_CURRENT_MAP_AMBIGUOUS';
  end if;

  select d.* into strict v_map
  from public.story_documents d
  join public.story_document_versions v on v.id=d.current_active_version_id
    and v.document_id=d.id and v.status='APPROVED'
  where d.project_id=p_project_id and d.document_type='CHAPTER_OUTLINE'
    and d.sync_deleted_at is null
    and pg_catalog.jsonb_typeof(v.content_json->'outlineUnits')='array'
    and exists (
      select 1 from pg_catalog.jsonb_array_elements(v.content_json->'outlineUnits') as u(unit)
      where u.unit->>'chapterNumber'=p_target_chapter::text
        and u.unit->>'type'='chapter'
    );
  select * into strict v_map_version
  from public.story_document_versions where id=v_map.current_active_version_id
    and document_id=v_map.id and status='APPROVED';

  create temporary table if not exists pg_temp.active_chapter_map_graph_units (
    chapter_number integer primary key,
    node_id text not null unique,
    title text not null,
    summary text not null
  ) on commit drop;
  truncate pg_temp.active_chapter_map_graph_units;

  if exists (
    select 1
    from pg_catalog.jsonb_array_elements(v_map_version.content_json->'outlineUnits') as u(unit)
    where u.unit->>'type'='chapter'
      and (coalesce(u.unit->>'chapterNumber','') !~ '^[1-9][0-9]{0,5}$'
        or pg_catalog.btrim(coalesce(u.unit->>'stableId',''))=''
        or pg_catalog.btrim(coalesce(u.unit->>'title',''))='')
  ) then raise exception 'CHAPTER_GRAPH_CURRENT_MAP_INVALID'; end if;

  insert into pg_temp.active_chapter_map_graph_units(chapter_number,node_id,title,summary)
  select (u.unit->>'chapterNumber')::integer,
    'outline:' || v_map.id::text || ':' || (u.unit->>'stableId'),
    pg_catalog.btrim(u.unit->>'title'),
    coalesce(u.unit->>'summary','')
  from pg_catalog.jsonb_array_elements(v_map_version.content_json->'outlineUnits') as u(unit)
  where u.unit->>'type'='chapter';

  if not exists (select 1 from pg_temp.active_chapter_map_graph_units
    where chapter_number=p_target_chapter)
  then raise exception 'CHAPTER_GRAPH_TARGET_NOT_IN_CURRENT_MAP'; end if;

  -- Automatic source-aware self-heal. The approved chapter-map version (and
  -- stableId) is the authority; a stale ACTIVE graph is only a materialized view.
  -- Rebuild once, then verify the exact owner and version again.
  select * into v_active from public.story_graph_snapshots
    where project_id=p_project_id and status='ACTIVE' for update;
  if not found or exists (
    select 1 from pg_temp.active_chapter_map_graph_units u
    where not exists (
      select 1 from public.story_graph_nodes n
      where n.snapshot_id=v_active.id and n.node_id=u.node_id
        and n.kind='outline'
        and n.provenance_json->>'documentId'=v_map.id::text
        and n.provenance_json->>'versionId'=v_map_version.id::text
    )
  ) then
    if v_project.owner_user_id is null then
      raise exception 'CHAPTER_GRAPH_RECOVERY_OWNER_REQUIRED';
    end if;
    -- Uses the existing atomic snapshot activation and PROJECT ownership guard.
    perform public.rebuild_story_graph_from_cloud(p_project_id,v_project.owner_user_id);
    select * into v_active from public.story_graph_snapshots
      where project_id=p_project_id and status='ACTIVE' for update;
    if not found then raise exception 'CHAPTER_GRAPH_REBUILD_FAILED'; end if;
  end if;

  -- Verify reconciliation from the exact approved source. Fail explicitly if
  -- the Cloud projection still has missing or wrong-version outline identities.
  if exists (
    select 1 from pg_temp.active_chapter_map_graph_units u
    where not exists (
      select 1 from public.story_graph_nodes n
      where n.snapshot_id=v_active.id and n.node_id=u.node_id
        and n.kind='outline'
        and n.provenance_json->>'documentId'=v_map.id::text
        and n.provenance_json->>'versionId'=v_map_version.id::text
    )
  ) then raise exception 'CHAPTER_GRAPH_CURRENT_OUTLINE_NODE_MISSING'; end if;

  if exists (
    select 1 from pg_temp.active_chapter_map_graph_units u
    join public.story_graph_nodes n on n.snapshot_id=v_active.id
      and n.node_id='CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0')
    where n.kind<>'chapter'
  ) then raise exception 'CHAPTER_GRAPH_NODE_CONFLICT'; end if;

  for v_row in select * from pg_temp.active_chapter_map_graph_units
    order by chapter_number
  loop
    if not exists (select 1 from public.story_graph_nodes n
      where n.snapshot_id=v_active.id
        and n.node_id='CHAPTER-' || pg_catalog.lpad(v_row.chapter_number::text,4,'0')
        and n.kind='chapter')
      or not exists (select 1 from pg_temp.story_graph_edge_stage e
        where e.snapshot_id=v_active.id and e.kind='chapter_candidate_outline'
          and e.from_node_id='CHAPTER-' || pg_catalog.lpad(v_row.chapter_number::text,4,'0')
          and e.to_node_id=v_row.node_id)
    then v_missing:=true; end if;
    if v_previous_id is not null and not exists (
      select 1 from pg_temp.story_graph_edge_stage e
        where e.snapshot_id=v_active.id and e.kind='sequence_next'
          and e.scope='chapter' and e.from_node_id=v_previous_id
          and e.to_node_id='CHAPTER-' || pg_catalog.lpad(v_row.chapter_number::text,4,'0')
    ) then v_missing:=true; end if;
    v_previous_id:='CHAPTER-' || pg_catalog.lpad(v_row.chapter_number::text,4,'0');
  end loop;

  if not v_missing then return pg_catalog.jsonb_build_object(
    'matched',true,'repaired',false,'source',v_map_version.id,
    'snapshotId',v_active.id);
  end if;

  select coalesce(max(version_number),0)+1 into v_next_version
    from public.story_graph_snapshots where project_id=p_project_id;
  insert into public.story_graph_snapshots(
    project_id,status,version_kind,version_number,schema_version,
    generated_at,source_knowledge_version,content_hash,expected_node_count,
    expected_edge_count,view_metadata_json,created_by
  ) values (
    p_project_id,'UPLOADING','WORKING',v_next_version,
    v_active.schema_version,now(),v_active.source_knowledge_version,
    'cloud-chapter-map-reconcile:' || pg_catalog.md5(v_active.id::text||':'||v_map_version.id::text),
    0,0,coalesce(v_active.view_metadata_json,'{}'::jsonb),v_project.owner_user_id
  ) returning id into v_new_id;

  insert into public.story_graph_nodes(
    snapshot_id,node_id,kind,subtype,label,status,provenance_json,data_json
  ) select v_new_id,node_id,kind,subtype,label,status,provenance_json,data_json
    from public.story_graph_nodes where snapshot_id=v_active.id;

  insert into public.story_graph_nodes(
    snapshot_id,node_id,kind,subtype,label,status,provenance_json,data_json
  )
  select v_new_id,
    'CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0'),
    'chapter','planned',u.title,'planned',
    pg_catalog.jsonb_build_object(
      'source','cloud-current-chapter-outline',
      'sourceFile',coalesce(v_map.metadata_json->>'sourcePath',''),
      'documentId',v_map.id,'versionId',v_map_version.id),
    pg_catalog.jsonb_build_object(
      'chapter',u.chapter_number,'title',u.title,
      'summary',u.summary,'plannedOutlineNodeIds',
      pg_catalog.jsonb_build_array(u.node_id))
  from pg_temp.active_chapter_map_graph_units u
  on conflict(snapshot_id,node_id) do nothing;

  insert into pg_temp.story_graph_edge_stage(
    snapshot_id,edge_id,kind,from_node_id,to_node_id,scope,role,data_json
  ) select v_new_id,edge_id,kind,from_node_id,to_node_id,scope,role,data_json
    from pg_temp.story_graph_edge_stage where snapshot_id=v_active.id;

  insert into pg_temp.story_graph_edge_stage(
    snapshot_id,edge_id,kind,from_node_id,to_node_id,scope,role,data_json
  )
  select v_new_id,'cloud-chapter-map-outline:' || u.chapter_number::text || ':' || u.node_id,
    'chapter_candidate_outline',
    'CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0'),
    u.node_id,'chapter','CURRENT_APPROVED',
    pg_catalog.jsonb_build_object('sourceDocumentId',v_map.id,
      'sourceVersionId',v_map_version.id)
  from pg_temp.active_chapter_map_graph_units u
  where not exists (
    select 1 from pg_temp.story_graph_edge_stage e
      where e.snapshot_id=v_new_id and e.kind='chapter_candidate_outline'
        and e.from_node_id='CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0')
        and e.to_node_id=u.node_id
  );

  insert into pg_temp.story_graph_edge_stage(
    snapshot_id,edge_id,kind,from_node_id,to_node_id,scope,role,data_json
  )
  select v_new_id,'cloud-chapter-map-sequence:' || p.chapter_number || ':' || n.chapter_number,
    'sequence_next',
    'CHAPTER-' || pg_catalog.lpad(p.chapter_number::text,4,'0'),
    'CHAPTER-' || pg_catalog.lpad(n.chapter_number::text,4,'0'),
    'chapter','CURRENT_APPROVED','{}'::jsonb
  from (
    select chapter_number, pg_catalog.lag(chapter_number) over(order by chapter_number) prev
    from pg_temp.active_chapter_map_graph_units
  ) n
  join pg_temp.active_chapter_map_graph_units p on p.chapter_number=n.prev
  where not exists (
    select 1 from pg_temp.story_graph_edge_stage e
    where e.snapshot_id=v_new_id and e.kind='sequence_next'
      and e.scope='chapter'
      and e.from_node_id='CHAPTER-' || pg_catalog.lpad(p.chapter_number::text,4,'0')
      and e.to_node_id='CHAPTER-' || pg_catalog.lpad(n.chapter_number::text,4,'0')
  );

  if exists (
    select 1 from pg_temp.active_chapter_map_graph_units u
    where not exists (
      select 1 from public.story_graph_nodes n where n.snapshot_id=v_new_id
        and n.kind='chapter' and n.node_id='CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0')
    ) or not exists (
      select 1 from pg_temp.story_graph_edge_stage e where e.snapshot_id=v_new_id
        and e.kind='chapter_candidate_outline'
        and e.from_node_id='CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0')
        and e.to_node_id=u.node_id
    )
  ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;

  select count(*) into v_node_count from public.story_graph_nodes where snapshot_id=v_new_id;
  select count(*) into v_edge_count from pg_temp.story_graph_edge_stage where snapshot_id=v_new_id;
  select count(*) into v_chapter_count from public.story_graph_nodes
    where snapshot_id=v_new_id and kind='chapter';

  update public.story_graph_snapshots set
    expected_node_count=v_node_count, expected_edge_count=v_edge_count,
    view_metadata_json=coalesce(view_metadata_json,'{}'::jsonb) ||
      pg_catalog.jsonb_build_object('counts',
        coalesce(view_metadata_json->'counts','{}'::jsonb) ||
        pg_catalog.jsonb_build_object('nodes',v_node_count,
          'edges',v_edge_count,'chapterNodes',v_chapter_count))
    where id=v_new_id;

  update public.story_graph_snapshots set status='SUPERSEDED',version_kind='RELEASE'
    where id=v_active.id;
  update public.story_graph_snapshots set status='ACTIVE', activated_at=now()
    where id=v_new_id;
  update public.projects set active_story_graph_snapshot_id=v_new_id
    where id=p_project_id;

  return pg_catalog.jsonb_build_object(
    'matched',true,'repaired',true,'source',v_map_version.id,
    'snapshotId',v_new_id,'nodeCount',v_node_count,'edgeCount',v_edge_count);
end;
$$;

create or replace function public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(
  p_project_id uuid, p_target_chapter integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_project public.projects%rowtype;
  v_draft public.story_documents%rowtype;
  v_draft_version public.story_document_versions%rowtype;
  v_active public.story_graph_snapshots%rowtype;
  v_new public.story_graph_snapshots%rowtype;
  v_row jsonb;
  v_chapters integer[] := '{}'::integer[];
  v_chapter integer;
  v_previous integer;
  v_id text;
  v_previous_id text;
  v_outline_id text;
  v_title text;
  v_missing boolean := false;
  v_node_count integer;
  v_edge_count integer;
  v_chapter_count integer;
  v_next_version integer;
begin
  create temporary table if not exists pg_temp.story_graph_edge_stage (
    snapshot_id uuid not null,
    edge_id text not null,
    kind text not null,
    from_node_id text not null,
    to_node_id text not null,
    scope text,
    role text,
    data_json jsonb not null default '{}'::jsonb,
    primary key (snapshot_id, edge_id),
    check (from_node_id <> to_node_id)
  ) on commit drop;
  truncate pg_temp.story_graph_edge_stage;

  if p_target_chapter is null or p_target_chapter < 1 then
    raise exception 'CHAPTER_GRAPH_TARGET_INVALID';
  end if;

  -- Serialize graph activation with other snapshot activations for this project.
  select * into v_project from public.projects
  where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;

  select * into v_draft from public.story_documents
  where project_id = p_project_id
    and document_type = 'NOVEL_OS_DATA:CHAPTER_LIST_DRAFT'
    and metadata_json->>'sourcePath' = '.novelos/plans/chapter-list/draft.json'
    and sync_deleted_at is null
  order by sync_revision desc, id
  limit 1 for share;
  -- Without a synced Draft there is no authoritative source from which to
  -- invent missing chapter nodes. Existing complete Cloud graphs may proceed.
  if not found then
    if not exists (
      select 1 from public.story_graph_snapshots snapshot
      join public.story_graph_nodes chapter_node
        on chapter_node.snapshot_id = snapshot.id
      where snapshot.project_id = p_project_id and snapshot.status = 'ACTIVE'
        and chapter_node.node_id = 'CHAPTER-' || pg_catalog.lpad(p_target_chapter::text, 4, '0')
        and chapter_node.kind = 'chapter'
    ) then raise exception 'CHAPTER_GRAPH_DRAFT_REQUIRED'; end if;
    return jsonb_build_object('repaired', false, 'source', 'none');
  end if;
  select * into v_draft_version from public.story_document_versions
  where id = v_draft.current_active_version_id
    and document_id = v_draft.id
    and status in ('APPROVED', 'PUBLISHED')
  for share;
  if not found or jsonb_typeof(v_draft_version.content_json->'rows') is distinct from 'array' then
    raise exception 'CHAPTER_GRAPH_DRAFT_INVALID';
  end if;

  select * into v_active from public.story_graph_snapshots
  where project_id = p_project_id and status = 'ACTIVE'
  for update;
  if not found then raise exception 'CHAPTER_GRAPH_SNAPSHOT_REQUIRED'; end if;

  -- Validate the whole Draft before changing graph state. No partial graph
  -- repair may permit AI prose for just one chapter in a damaged chapter list.
  for v_row in select value from pg_catalog.jsonb_array_elements(v_draft_version.content_json->'rows')
  loop
    if jsonb_typeof(v_row) is distinct from 'object'
       or coalesce(v_row->>'chapter', '') !~ '^[0-9]{1,6}$'
       or (v_row->>'chapter')::integer < 1
       or jsonb_typeof(v_row->'title') is distinct from 'string'
       or pg_catalog.btrim(coalesce(v_row->>'title', '')) = ''
       or (v_row ? 'outlineNodeIds' and
         jsonb_typeof(v_row->'outlineNodeIds') is distinct from 'array') then
      raise exception 'CHAPTER_GRAPH_DRAFT_INVALID';
    end if;
    v_chapter := (v_row->>'chapter')::integer;
    if v_chapter = any(v_chapters) then raise exception 'CHAPTER_GRAPH_DRAFT_DUPLICATE'; end if;
    if v_chapter = p_target_chapter and
       pg_catalog.jsonb_array_length(coalesce(v_row->'outlineNodeIds', '[]'::jsonb)) = 0 then
      raise exception 'CHAPTER_GRAPH_TARGET_OUTLINE_REQUIRED';
    end if;
    v_chapters := pg_catalog.array_append(v_chapters, v_chapter);
    v_id := 'CHAPTER-' || pg_catalog.lpad(v_chapter::text, 4, '0');
    if exists (
      select 1 from public.story_graph_nodes
      where snapshot_id = v_active.id and node_id = v_id and kind <> 'chapter'
    ) then raise exception 'CHAPTER_GRAPH_NODE_CONFLICT'; end if;
    if not exists (
      select 1 from public.story_graph_nodes
      where snapshot_id = v_active.id and node_id = v_id and kind = 'chapter'
    ) then v_missing := true; end if;

    for v_outline_id in
      select distinct value from pg_catalog.jsonb_array_elements_text(
        coalesce(v_row->'outlineNodeIds', '[]'::jsonb)
      ) as outline(value)
    loop
      if pg_catalog.btrim(v_outline_id) = '' or not exists (
        select 1 from public.story_graph_nodes
        where snapshot_id = v_active.id and node_id = v_outline_id
          and kind = 'outline' and pg_catalog.upper(status) in
            ('APPROVED', 'APPROVED_TO_SOURCE', 'APPROVED_CHAPTER_DERIVED')
      ) then raise exception 'CHAPTER_GRAPH_OUTLINE_NODE_MISSING'; end if;
      if not exists (
        select 1 from pg_temp.story_graph_edge_stage
        where snapshot_id = v_active.id and kind = 'chapter_candidate_outline'
          and from_node_id = v_id and to_node_id = v_outline_id
      ) then v_missing := true; end if;
    end loop;
  end loop;
  if not p_target_chapter = any(v_chapters) then
    raise exception 'CHAPTER_GRAPH_TARGET_NOT_IN_DRAFT';
  end if;

  v_previous := null;
  for v_chapter in select value from pg_catalog.unnest(v_chapters) as chapters(value) order by value
  loop
    if v_previous is not null and not exists (
      select 1 from pg_temp.story_graph_edge_stage
      where snapshot_id = v_active.id and kind = 'sequence_next'
        and from_node_id = 'CHAPTER-' || pg_catalog.lpad(v_previous::text, 4, '0')
        and to_node_id = 'CHAPTER-' || pg_catalog.lpad(v_chapter::text, 4, '0')
        and scope = 'chapter'
    ) then v_missing := true; end if;
    v_previous := v_chapter;
  end loop;
  if not v_missing then
    return jsonb_build_object('repaired', false, 'source', v_draft_version.id,
      'snapshotId', v_active.id);
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next_version
  from public.story_graph_snapshots where project_id = p_project_id;

  insert into public.story_graph_snapshots (
    project_id, status, version_kind, schema_version, generated_at,
    source_knowledge_version, content_hash, expected_node_count,
    expected_edge_count, view_metadata_json, created_by, version_number
  ) values (
    p_project_id, 'UPLOADING', 'WORKING', v_active.schema_version, now(),
    v_active.source_knowledge_version,
    'ai-draft-reconcile:' || pg_catalog.md5(v_active.id::text || ':' || v_draft_version.id::text),
    0, 0, coalesce(v_active.view_metadata_json, '{}'::jsonb),
    v_project.owner_user_id, v_next_version
  ) returning * into v_new;

  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  ) select v_new.id, node_id, kind, subtype, label, status, provenance_json, data_json
    from public.story_graph_nodes where snapshot_id = v_active.id;

  for v_chapter in select value from pg_catalog.unnest(v_chapters) as chapters(value) order by value
  loop
    select value into v_row from pg_catalog.jsonb_array_elements(v_draft_version.content_json->'rows')
      as rows(value) where (value->>'chapter')::integer = v_chapter limit 1;
    v_id := 'CHAPTER-' || pg_catalog.lpad(v_chapter::text, 4, '0');
    v_title := pg_catalog.btrim(v_row->>'title');
    insert into public.story_graph_nodes (
      snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
    ) values (
      v_new.id, v_id, 'chapter', 'planned', 'Chương ' || v_chapter || ' — ' || v_title,
      'planned', jsonb_build_object('sourceFile', '.novelos/plans/chapter-list/draft.json',
        'syncId', v_draft.sync_id),
      jsonb_build_object('chapter', v_chapter, 'title', v_title,
        'summary', coalesce(v_row->>'summary', ''),
        'plannedOutlineNodeIds', coalesce(v_row->'outlineNodeIds', '[]'::jsonb))
    ) on conflict (snapshot_id, node_id) do nothing;
  end loop;

  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  ) select v_new.id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
    from pg_temp.story_graph_edge_stage where snapshot_id = v_active.id;

  v_previous := null;
  for v_chapter in select value from pg_catalog.unnest(v_chapters) as chapters(value) order by value
  loop
    select value into v_row from pg_catalog.jsonb_array_elements(v_draft_version.content_json->'rows')
      as rows(value) where (value->>'chapter')::integer = v_chapter limit 1;
    v_id := 'CHAPTER-' || pg_catalog.lpad(v_chapter::text, 4, '0');
    for v_outline_id in
      select distinct value from pg_catalog.jsonb_array_elements_text(
        coalesce(v_row->'outlineNodeIds', '[]'::jsonb)
      ) as outline(value)
    loop
      if not exists (
        select 1 from pg_temp.story_graph_edge_stage
        where snapshot_id = v_new.id and kind = 'chapter_candidate_outline'
          and from_node_id = v_id and to_node_id = v_outline_id
      ) then
        insert into pg_temp.story_graph_edge_stage (
          snapshot_id, edge_id, kind, from_node_id, to_node_id, data_json
        ) values (
          v_new.id, 'ai-draft-outline:' || v_id || ':' || v_outline_id,
          'chapter_candidate_outline', v_id, v_outline_id, '{}'::jsonb
        );
      end if;
    end loop;
    if v_previous is not null then
      v_previous_id := 'CHAPTER-' || pg_catalog.lpad(v_previous::text, 4, '0');
      if not exists (
        select 1 from pg_temp.story_graph_edge_stage
        where snapshot_id = v_new.id and kind = 'sequence_next'
          and from_node_id = v_previous_id and to_node_id = v_id and scope = 'chapter'
      ) then
        insert into pg_temp.story_graph_edge_stage (
          snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, data_json
        ) values (
          v_new.id, 'ai-draft-sequence:' || v_previous_id || ':' || v_id,
          'sequence_next', v_previous_id, v_id, 'chapter', '{}'::jsonb
        );
      end if;
    end if;
    v_previous := v_chapter;
  end loop;

  -- Re-read the candidate snapshot before promotion; the repair is complete
  -- only if every Draft chapter and declared relationship now exists.
  v_previous := null;
  for v_chapter in select value from pg_catalog.unnest(v_chapters) as chapters(value) order by value
  loop
    v_id := 'CHAPTER-' || pg_catalog.lpad(v_chapter::text, 4, '0');
    if not exists (
      select 1 from public.story_graph_nodes
      where snapshot_id = v_new.id and node_id = v_id and kind = 'chapter'
    ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;
    select value into v_row from pg_catalog.jsonb_array_elements(v_draft_version.content_json->'rows')
      as rows(value) where (value->>'chapter')::integer = v_chapter limit 1;
    for v_outline_id in
      select distinct value from pg_catalog.jsonb_array_elements_text(
        coalesce(v_row->'outlineNodeIds', '[]'::jsonb)
      ) as outline(value)
    loop
      if not exists (
        select 1 from pg_temp.story_graph_edge_stage
        where snapshot_id = v_new.id and kind = 'chapter_candidate_outline'
          and from_node_id = v_id and to_node_id = v_outline_id
      ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;
    end loop;
    if v_previous is not null and not exists (
      select 1 from pg_temp.story_graph_edge_stage
      where snapshot_id = v_new.id and kind = 'sequence_next'
        and from_node_id = 'CHAPTER-' || pg_catalog.lpad(v_previous::text, 4, '0')
        and to_node_id = v_id and scope = 'chapter'
    ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;
    v_previous := v_chapter;
  end loop;

  select count(*) into v_node_count from public.story_graph_nodes where snapshot_id = v_new.id;
  select count(*) into v_edge_count from pg_temp.story_graph_edge_stage where snapshot_id = v_new.id;
  select count(*) into v_chapter_count from public.story_graph_nodes
    where snapshot_id = v_new.id and kind = 'chapter';
  update public.story_graph_snapshots set
    expected_node_count = v_node_count, expected_edge_count = v_edge_count,
    view_metadata_json = coalesce(view_metadata_json, '{}'::jsonb) ||
      jsonb_build_object('counts', coalesce(view_metadata_json->'counts', '{}'::jsonb) ||
        jsonb_build_object('nodes', v_node_count, 'edges', v_edge_count,
          'chapterNodes', v_chapter_count))
  where id = v_new.id;
  update public.story_graph_snapshots set status = 'SUPERSEDED', version_kind = 'RELEASE'
    where id = v_active.id;
  update public.story_graph_snapshots set status = 'ACTIVE', activated_at = now()
    where id = v_new.id;
  update public.projects set active_story_graph_snapshot_id = v_new.id
    where id = p_project_id;
  return jsonb_build_object('repaired', true, 'source', v_draft_version.id,
    'snapshotId', v_new.id, 'nodeCount', v_node_count, 'edgeCount', v_edge_count);
end;
$$;

create or replace function public.rebuild_story_graph_from_cloud(p_project_id uuid, p_actor_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_snapshot_id uuid;
begin
  v_result := public.rebuild_story_graph_from_cloud_legacy_edges(p_project_id, p_actor_id);
  v_snapshot_id := (v_result->>'snapshotId')::uuid;
  perform public.materialize_story_graph_node_links(v_snapshot_id);
  
  update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot_id;
  return pg_catalog.jsonb_set(v_result, '{edgeCount}', '0'::jsonb, true);
end;
$$;

create or replace function public.reconcile_ai_chapter_graph_from_current_outline(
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
    
    update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot_id;
    v_result := pg_catalog.jsonb_set(v_result, '{edgeCount}', '0'::jsonb, true);
  end if;
  return v_result;
end;
$$;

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
    
    update public.story_graph_snapshots set expected_edge_count = 0 where id = v_snapshot_id;
    v_result := pg_catalog.jsonb_set(v_result, '{edgeCount}', '0'::jsonb, true);
  end if;
  return v_result;
end;
$$;


-- The trigger was detached in migration 139. Remove its obsolete function
-- before removing the old physical table and its policies/indexes.
drop function if exists public.sync_chapter_linked_list_next_pointer();
drop table if exists public.story_graph_edges;

revoke execute on function public.materialize_story_graph_node_links(uuid)
  from public, anon, authenticated;
revoke execute on function public.rebuild_story_graph_from_cloud_legacy_edges(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.reconcile_ai_chapter_graph_from_current_outline_legacy_edges(uuid, integer)
  from public, anon, authenticated;
revoke execute on function public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(uuid, integer)
  from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;
