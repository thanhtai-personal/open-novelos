-- Restore exact, explicit owner references from CURRENT approved outlineUnits
-- when normalized review edges still refer to a previously approved proposal.
-- Projection only: documents, versions, reviews and historical links remain immutable.
-- Rebuild remains idempotent and the snapshot is activated by its normal validator.
do $migration$
declare
  v_definition text;
  v_anchor text := '  -- Resource usage is projected to a unit only when usage evidence names that';
  v_patch text := $sql$
  -- Active approved outline references that are absent from normalized links.
  -- Do not copy a parent reference to descendants; each unit must declare it.
  with explicit_refs as (
    select unit.node_id as from_id, unit.version_id, unit.stable_id,
      upper(ref.value->>'type') as resource_type,
      case upper(ref.value->>'type')
        when 'CANON' then 'owner:document:' || nullif(btrim(ref.value->>'ownerId'), '')
        when 'CHARACTER' then 'owner:entity:' || nullif(btrim(ref.value->>'ownerId'), '')
        when 'CHARACTER_APPEARS' then 'owner:entity:' || nullif(btrim(ref.value->>'ownerId'), '')
        when 'IDEA' then 'owner:idea:' || nullif(btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'MOTIF' then 'owner:motif:' || nullif(btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'SKILL' then 'owner:skill:' || nullif(btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
        when 'STYLE' then 'owner:style:' || nullif(btrim(coalesce(ref.value->>'resourceId', ref.value->>'ownerId')), '')
      end as to_id
    from pg_temp.story_graph_outline_units unit
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(unit.unit_json->'references') = 'array'
        then unit.unit_json->'references' else '[]'::jsonb end
    ) ref(value)
    where jsonb_typeof(ref.value) = 'object'
  ), candidates as (
    select distinct explicit_refs.from_id, target.node_id as to_id,
      explicit_refs.version_id, explicit_refs.stable_id,
      case
        when explicit_refs.resource_type in ('CHARACTER', 'CHARACTER_APPEARS')
          then 'outline_character_appears'
        when explicit_refs.resource_type = 'CANON' then 'outline_links_canon'
        else 'outline_uses_resource'
      end as edge_kind,
      explicit_refs.resource_type
    from explicit_refs
    join public.story_graph_nodes target
      on target.snapshot_id = v_snapshot_id and target.node_id = explicit_refs.to_id
    where
      (explicit_refs.resource_type = 'CANON'
        and target.kind in ('canon','character-collection','faction','geography','world','artifact','artifact-collection'))
      or (explicit_refs.resource_type in ('CHARACTER','CHARACTER_APPEARS') and target.kind = 'character')
      or (explicit_refs.resource_type = 'IDEA' and target.kind = 'idea')
      or (explicit_refs.resource_type = 'MOTIF' and target.kind = 'motif')
      or (explicit_refs.resource_type = 'SKILL' and target.kind = 'skill')
      or (explicit_refs.resource_type = 'STYLE' and target.kind = 'style')
  )
  insert into public.story_graph_edges (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select v_snapshot_id,
    'edge:active-outline-ref:' || candidate.from_id || ':' || candidate.to_id,
    candidate.edge_kind, candidate.from_id, candidate.to_id,
    'outline', lower(candidate.resource_type),
    jsonb_build_object('verification','CURRENT_APPROVED_OUTLINE',
      'sourceVersionId',candidate.version_id,'sourceStableId',candidate.stable_id)
  from candidates candidate
  where not exists (
    select 1 from public.story_graph_edges existing
    where existing.snapshot_id = v_snapshot_id
      and existing.kind = candidate.edge_kind
      and existing.from_node_id = candidate.from_id
      and existing.to_node_id = candidate.to_id
  )
  on conflict (snapshot_id, edge_id) do nothing;

$sql$;
begin
  select pg_get_functiondef('public.rebuild_story_graph_from_cloud(uuid,uuid)'::regprocedure)
    into v_definition;
  if position('Active approved outline references that are absent from normalized links.' in v_definition) > 0 then
    return;
  end if;
  if position(v_anchor in v_definition) = 0 then
    raise exception 'ACTIVE_OUTLINE_GRAPH_PATCH_ANCHOR_NOT_FOUND';
  end if;
  execute replace(v_definition, v_anchor, v_patch || v_anchor);
end;
$migration$;
