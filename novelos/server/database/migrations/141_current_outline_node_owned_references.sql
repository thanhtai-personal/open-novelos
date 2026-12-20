-- Migration 140 replaced the rebuild body and lost migration 121's projection
-- of references declared on CURRENT approved outline units. Restore that
-- projection in the transaction-local edge stage consumed by the node-owned
-- materializer. Existing story content and historical snapshots stay intact.
begin;

do $migration$
declare
  v_definition text;
  v_anchor text := '  -- Resource usage is projected to a unit only when usage evidence names that';
  v_patch text := $sql$
  -- Current approved unit references are authoritative even when older review
  -- link rows still point at a previous proposal version. Never inherit links
  -- from a parent or infer chapter usage from a reference.
  with explicit_refs as (
    select unit.node_id as from_id, unit.version_id, unit.stable_id,
      upper(ref.value->>'type') as resource_type,
      nullif(pg_catalog.btrim(ref.value->>'graphNodeId'), '') as requested_node_id,
      case upper(ref.value->>'type')
        when 'CANON' then 'owner:document:' || nullif(pg_catalog.btrim(ref.value->>'ownerId'), '')
        when 'CHAPTER_SOURCE' then 'owner:document:' || nullif(pg_catalog.btrim(ref.value->>'ownerId'), '')
        when 'CHARACTER' then 'owner:entity:' || nullif(pg_catalog.btrim(ref.value->>'ownerId'), '')
        when 'CHARACTER_APPEARS' then 'owner:entity:' || nullif(pg_catalog.btrim(ref.value->>'ownerId'), '')
        when 'IDEA' then 'owner:idea:' || nullif(pg_catalog.btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'MOTIF' then 'owner:motif:' || nullif(pg_catalog.btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'SKILL' then 'owner:skill:' || nullif(pg_catalog.btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'STYLE' then 'owner:style:' || nullif(pg_catalog.btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'RESEARCH' then 'owner:research:' || nullif(pg_catalog.btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
      end as owner_node_id
    from pg_temp.story_graph_outline_units unit
    join public.story_documents document_row
      on document_row.id = unit.document_id
      and document_row.current_active_version_id = unit.version_id
      and document_row.sync_deleted_at is null
    join public.story_document_versions version_row
      on version_row.id = unit.version_id
      and version_row.document_id = document_row.id
      and version_row.status in ('APPROVED', 'PUBLISHED')
    cross join lateral pg_catalog.jsonb_array_elements(
      case when pg_catalog.jsonb_typeof(unit.unit_json->'references') = 'array'
        then unit.unit_json->'references' else '[]'::jsonb end
    ) ref(value)
    where pg_catalog.jsonb_typeof(ref.value) = 'object'
      and upper(coalesce(ref.value->>'resolutionState', '')) <> 'UNVERIFIED'
  ), candidates as (
    select distinct explicit_refs.from_id, target.node_id as to_id,
      explicit_refs.version_id, explicit_refs.stable_id,
      case
        when explicit_refs.resource_type in ('CHARACTER', 'CHARACTER_APPEARS')
          then 'outline_character_appears'
        when explicit_refs.resource_type = 'CANON' then 'outline_links_canon'
        when explicit_refs.resource_type = 'CHAPTER_SOURCE' then 'references'
        else 'outline_uses_resource'
      end as edge_kind, explicit_refs.resource_type
    from explicit_refs
    left join public.story_graph_nodes requested
      on requested.snapshot_id = v_snapshot_id
      and requested.node_id = explicit_refs.requested_node_id
    join public.story_graph_nodes target
      on target.snapshot_id = v_snapshot_id
      and target.node_id = coalesce(requested.node_id, explicit_refs.owner_node_id)
    where upper(target.status) not in (
      'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
      'REJECTED', 'STALE', 'SUPERSEDED'
    ) and (
      (explicit_refs.resource_type = 'CANON' and target.kind in (
        'canon', 'character-collection', 'faction', 'geography',
        'world', 'artifact', 'artifact-collection'))
      or (explicit_refs.resource_type in ('CHARACTER', 'CHARACTER_APPEARS')
        and target.kind = 'character')
      or (explicit_refs.resource_type = 'CHAPTER_SOURCE' and target.kind = 'chapter')
      or (explicit_refs.resource_type = 'IDEA' and target.kind = 'idea')
      or (explicit_refs.resource_type = 'MOTIF' and target.kind = 'motif')
      or (explicit_refs.resource_type = 'SKILL' and target.kind = 'skill')
      or (explicit_refs.resource_type = 'STYLE' and target.kind = 'style')
      or (explicit_refs.resource_type = 'RESEARCH' and target.kind = 'research')
    )
  )
  insert into pg_temp.story_graph_edge_stage (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select v_snapshot_id,
    'edge:active-outline-ref:' || candidate.from_id || ':'
      || candidate.edge_kind || ':' || candidate.to_id,
    candidate.edge_kind, candidate.from_id, candidate.to_id,
    'outline', lower(candidate.resource_type),
    pg_catalog.jsonb_build_object('verification', 'CURRENT_APPROVED_OUTLINE',
      'sourceVersionId', candidate.version_id,
      'sourceStableId', candidate.stable_id)
  from candidates candidate
  on conflict (snapshot_id, edge_id) do nothing;

$sql$;
begin
  select pg_catalog.pg_get_functiondef(
    'public.rebuild_story_graph_from_cloud_legacy_edges(uuid,uuid)'::regprocedure)
    into v_definition;
  if position('Current approved unit references are authoritative' in v_definition) > 0 then
    return;
  end if;
  if position(v_anchor in v_definition) = 0 then
    raise exception 'CURRENT_OUTLINE_REFERENCE_PATCH_ANCHOR_NOT_FOUND';
  end if;
  execute replace(v_definition, v_anchor, v_patch || v_anchor);
end;
$migration$;

-- Keep rebuild and activation atomic: a failed node-owned projection rolls
-- back only this rebuild RPC. The caller can warn the author after a saved
-- outline or approved review without reverting that creative work.
do $migration$
declare
  v_definition text;
  v_anchor text := '  perform public.materialize_story_graph_node_links(v_snapshot_id);';
  v_check text := $sql$
  if exists (
    select 1
    from pg_temp.story_graph_edge_stage edge
    join public.story_graph_nodes source
      on source.snapshot_id = edge.snapshot_id and source.node_id = edge.from_node_id
    join public.story_graph_nodes target
      on target.snapshot_id = edge.snapshot_id and target.node_id = edge.to_node_id
    where edge.snapshot_id = v_snapshot_id
      and edge.data_json->>'verification' = 'CURRENT_APPROVED_OUTLINE'
      and not case
        when edge.kind = 'outline_character_appears'
          then coalesce(source.data_json->'characters', '[]'::jsonb) ? edge.to_node_id
        when edge.kind = 'outline_links_canon'
          then coalesce(source.data_json->'canons', '[]'::jsonb) ? edge.to_node_id
        when edge.kind = 'outline_uses_resource' and target.kind = 'motif'
          then coalesce(source.data_json->'motifs', '[]'::jsonb) ? edge.to_node_id
        when edge.kind = 'outline_uses_resource'
          then coalesce(source.data_json->'resources', '[]'::jsonb) ? edge.to_node_id
        else coalesce(source.data_json->'links'->
          pg_catalog.jsonb_build_array(edge.kind, edge.scope, edge.role)::text,
          '[]'::jsonb) ? edge.to_node_id
      end
  ) then raise exception 'CURRENT_OUTLINE_GRAPH_EDGE_NOT_MATERIALIZED'; end if;
$sql$;
begin
  select pg_catalog.pg_get_functiondef(
    'public.rebuild_story_graph_from_cloud(uuid,uuid)'::regprocedure)
    into v_definition;
  if position('CURRENT_OUTLINE_GRAPH_EDGE_NOT_MATERIALIZED' in v_definition) > 0 then return; end if;
  if position(v_anchor in v_definition) = 0 then
    raise exception 'CURRENT_OUTLINE_GRAPH_AUDIT_ANCHOR_NOT_FOUND';
  end if;
  execute replace(v_definition, v_anchor, v_anchor || v_check);
end;
$migration$;

-- Cloud outline JSON can already contain empty node-owned arrays/links. The
-- migration 140 materializer treats mere field presence as an override and
-- would discard the explicit reference staged above. Merge only these exact
-- CURRENT reference edges; its array membership guard keeps IDs unique.
do $migration$
declare
  v_definition text;
  v_old_field text := 'if v_field is not null and not (v_original ? v_field) then';
  v_new_field text := 'if v_field is not null and (not (v_original ? v_field) or v_edge.data_json->>''verification'' = ''CURRENT_APPROVED_OUTLINE'') then';
  v_old_links text := 'if not (v_original ? ''links'') then';
  v_new_links text := 'if not (v_original ? ''links'') or v_edge.data_json->>''verification'' = ''CURRENT_APPROVED_OUTLINE'' then';
  v_old_links_write text := 'if v_links <> ''{}''::jsonb and not (v_original ? ''links'') then';
  v_new_links_write text := 'if v_links <> ''{}''::jsonb and v_links is distinct from v_original->''links'' then';
  v_old_detail text := 'if not (v_details ? v_key) then';
  v_new_detail text := 'if not (v_details ? v_key) or v_edge.data_json->>''verification'' = ''CURRENT_APPROVED_OUTLINE'' then';
  v_old_details_write text := 'if v_details <> ''{}''::jsonb and not (v_original ? ''linkDetails'') then';
  v_new_details_write text := 'if v_details <> ''{}''::jsonb and v_details is distinct from v_original->''linkDetails'' then';
  v_old_canon text := 'when v_edge.target_kind in (''character'', ''character-collection'') then ''characters''';
  v_new_canon text := 'when v_edge.kind = ''outline_links_canon'' then ''canons''
          when v_edge.target_kind in (''character'', ''character-collection'') then ''characters''';
begin
  select pg_catalog.pg_get_functiondef(
    'public.materialize_story_graph_node_links(uuid)'::regprocedure)
    into v_definition;
  if position(v_new_field in v_definition) > 0 then return; end if;
  if position(v_old_field in v_definition) = 0 or position(v_old_links in v_definition) = 0
    or position(v_old_links_write in v_definition) = 0
    or position(v_old_detail in v_definition) = 0
    or position(v_old_details_write in v_definition) = 0
    or position(v_old_canon in v_definition) = 0 then
    raise exception 'CURRENT_OUTLINE_NODE_LINK_PATCH_ANCHOR_NOT_FOUND';
  end if;
  execute replace(replace(replace(replace(replace(replace(v_definition, v_old_field, v_new_field),
    v_old_links, v_new_links), v_old_links_write, v_new_links_write),
    v_old_detail, v_new_detail), v_old_details_write, v_new_details_write),
    v_old_canon, v_new_canon);
end;
$migration$;

commit;
