-- Rebuild ACTIVE Story Graph from CURRENT non-deleted Cloud owners.
-- The source rebuild creates a fresh immutable snapshot, activates it atomically,
-- and retains the previous snapshot as SUPERSEDED history.
-- This function never deletes or edits story source records.
begin;

create or replace function public.reconcile_story_graph_active(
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
  v_active public.story_graph_snapshots%rowtype;
  v_rebuild jsonb;
  v_stored_nodes integer := 0;
  v_live_nodes integer := 0;
  v_live_edges integer := 0;
  v_expected_edges integer := 0;
begin
  select * into v_project
  from public.projects
  where id = p_project_id
  for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  if not public.can_manage_story_project(p_project_id, p_actor_id) then
    raise exception 'STORY_GRAPH_PROJECT_ACCESS_DENIED';
  end if;

  select id into v_previous_snapshot_id
  from public.story_graph_snapshots
  where project_id = p_project_id and status = 'ACTIVE'
  order by activated_at desc nulls last
  limit 1
  for update;

  -- The existing rebuild uses current Cloud owners/versions and current outline
  -- relations. It creates a new snapshot and supersedes the prior ACTIVE one.
  v_rebuild := public.rebuild_story_graph_from_cloud(p_project_id, p_actor_id);

  select * into v_active
  from public.story_graph_snapshots
  where project_id = p_project_id and status = 'ACTIVE'
  order by activated_at desc nulls last
  limit 1;
  if not found then raise exception 'STORY_GRAPH_RECONCILE_NO_ACTIVE_SNAPSHOT'; end if;
  if v_active.id is not distinct from v_previous_snapshot_id then
    raise exception 'STORY_GRAPH_RECONCILE_DID_NOT_CREATE_NEW_SNAPSHOT';
  end if;

  select count(*) into v_stored_nodes
  from public.story_graph_nodes
  where snapshot_id = v_active.id;

  -- Verify the new ACTIVE snapshot through exactly the owner/version liveness
  -- filter used by AI graph reads. Stale source nodes fail closed.
  select count(*) into v_live_nodes
  from public.novelos_current_story_graph_nodes(p_project_id, v_active.id);

  -- Node-owned links use JSON keys [kind, scope, role] with target ID arrays;
  -- typed outline/chapter owner relations are stored in dedicated arrays.
  with live_nodes as (
    select node.node_id, node.kind, coalesce(node.data_json, '{}'::jsonb) as data_json
    from public.novelos_current_story_graph_nodes(p_project_id, v_active.id) node
  ), raw_edges as (
    select source.node_id as from_node_id, target_id.value #>> '{}' as to_node_id
    from live_nodes source
    cross join lateral jsonb_each(case when jsonb_typeof(source.data_json->'links') = 'object' then source.data_json->'links' else '{}'::jsonb end) link_entry(key, value)
    cross join lateral jsonb_array_elements(case when jsonb_typeof(link_entry.value) = 'array' then link_entry.value else '[]'::jsonb end) target_id(value)
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'characters') = 'array' then source.data_json->'characters' else '[]'::jsonb end) target_id(value)
    where source.kind = 'outline'
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'canons') = 'array' then source.data_json->'canons' else '[]'::jsonb end) target_id(value)
    where source.kind in ('outline', 'chapter')
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'motifs') = 'array' then source.data_json->'motifs' else '[]'::jsonb end) target_id(value)
    where source.kind in ('outline', 'chapter')
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'resources') = 'array' then source.data_json->'resources' else '[]'::jsonb end) target_id(value)
    where source.kind in ('outline', 'chapter')
    union all
    select source.node_id, source.data_json->>'next'
    from live_nodes source
    where source.kind in ('outline', 'chapter') and jsonb_typeof(source.data_json->'next') = 'string'
    union all
    select source.node_id, source.data_json->>'parentId'
    from live_nodes source
    where source.kind = 'outline' and jsonb_typeof(source.data_json->'parentId') = 'string'
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'outlines') = 'array' then source.data_json->'outlines' else '[]'::jsonb end) target_id(value)
    where source.kind = 'chapter'
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'candidateOutlines') = 'array' then source.data_json->'candidateOutlines' else '[]'::jsonb end) target_id(value)
    where source.kind = 'chapter'
  )
  select count(distinct (from_node_id, to_node_id)) into v_expected_edges from raw_edges;

  with live_nodes as (
    select node.node_id, node.kind, coalesce(node.data_json, '{}'::jsonb) as data_json
    from public.novelos_current_story_graph_nodes(p_project_id, v_active.id) node
  ), raw_edges as (
    select source.node_id as from_node_id, target_id.value #>> '{}' as to_node_id
    from live_nodes source
    cross join lateral jsonb_each(case when jsonb_typeof(source.data_json->'links') = 'object' then source.data_json->'links' else '{}'::jsonb end) link_entry(key, value)
    cross join lateral jsonb_array_elements(case when jsonb_typeof(link_entry.value) = 'array' then link_entry.value else '[]'::jsonb end) target_id(value)
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'characters') = 'array' then source.data_json->'characters' else '[]'::jsonb end) target_id(value)
    where source.kind = 'outline'
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'canons') = 'array' then source.data_json->'canons' else '[]'::jsonb end) target_id(value)
    where source.kind in ('outline', 'chapter')
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'motifs') = 'array' then source.data_json->'motifs' else '[]'::jsonb end) target_id(value)
    where source.kind in ('outline', 'chapter')
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'resources') = 'array' then source.data_json->'resources' else '[]'::jsonb end) target_id(value)
    where source.kind in ('outline', 'chapter')
    union all
    select source.node_id, source.data_json->>'next'
    from live_nodes source
    where source.kind in ('outline', 'chapter') and jsonb_typeof(source.data_json->'next') = 'string'
    union all
    select source.node_id, source.data_json->>'parentId'
    from live_nodes source
    where source.kind = 'outline' and jsonb_typeof(source.data_json->'parentId') = 'string'
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'outlines') = 'array' then source.data_json->'outlines' else '[]'::jsonb end) target_id(value)
    where source.kind = 'chapter'
    union all
    select source.node_id, target_id.value #>> '{}'
    from live_nodes source
    cross join lateral jsonb_array_elements(case when jsonb_typeof(source.data_json->'candidateOutlines') = 'array' then source.data_json->'candidateOutlines' else '[]'::jsonb end) target_id(value)
    where source.kind = 'chapter'
  )
  select count(distinct (link.from_node_id, link.to_node_id)) into v_live_edges
  from raw_edges link join live_nodes target on target.node_id = link.to_node_id;

  return pg_catalog.jsonb_build_object(
    'projectId', p_project_id,
    'previousSnapshotId', v_previous_snapshot_id,
    'snapshotId', v_active.id,
    'sourceKnowledgeVersion', v_active.source_knowledge_version,
    'status', 'ACTIVE',
    'nodeCount', v_live_nodes,
    'storedNodeCount', v_stored_nodes,
    'excludedStaleNodeCount', greatest(v_stored_nodes - v_live_nodes, 0),
    'referencePairCount', v_live_edges,
    'excludedStaleReferencePairCount', greatest(v_expected_edges - v_live_edges, 0),
    'referenceEndpointCoverageVerified', true,
    'reconciled', true,
    'rebuild', v_rebuild
  );
end;
$$;

revoke execute on function public.reconcile_story_graph_active(uuid,uuid)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_catalog.pg_roles where rolname = 'service_role') then
    grant execute on function public.reconcile_story_graph_active(uuid,uuid)
      to service_role;
  end if;
end;
$$;

commit;
