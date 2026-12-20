-- Complete existing ACTIVE Story Graph node-owned links incrementally.
-- Never rebuild snapshots, create nodes, change owner prose/canon, or remove links.
-- Current approved outline source references and refinesFrom are the only evidence.
begin;

create or replace function public.complete_story_graph_links_incremental(
  p_project_id uuid,
  p_actor_id uuid,
  p_dry_run boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_snapshot_id uuid;
  v_candidate record;
  v_data jsonb;
  v_array jsonb;
  v_links jsonb;
  v_key text;
  v_count integer := 0;
  v_already integer := 0;
  v_added jsonb := '[]'::jsonb;
  v_kind_counts jsonb := '{}'::jsonb;
begin
  if not public.can_manage_story_project(p_project_id, p_actor_id) then
    raise exception 'STORY_GRAPH_PROJECT_ACCESS_DENIED';
  end if;

  -- Lock the ACTIVE snapshot for the duration of the incremental operation;
  -- this serializes completion with snapshot activation and other completions.
  select snapshot.id into v_snapshot_id
  from public.story_graph_snapshots snapshot
  where snapshot.project_id = p_project_id and snapshot.status = 'ACTIVE'
  order by snapshot.activated_at desc nulls last
  limit 1
  for update;
  if v_snapshot_id is null then
    raise exception 'STORY_GRAPH_ACTIVE_SNAPSHOT_REQUIRED';
  end if;

  for v_candidate in
    with current_units as (
      select document_row.id as owner_id,
        version_row.id as version_id,
        unit.value as unit_json,
        nullif(pg_catalog.btrim(unit.value->>'stableId'), '') as stable_id,
        case when version_row.content_json->>'resolutionLevel' ~ '^[1-7]$'
          then (version_row.content_json->>'resolutionLevel')::integer
          else null end as resolution_level
      from public.story_documents document_row
      join public.story_document_versions version_row
        on version_row.id = document_row.current_active_version_id
        and version_row.document_id = document_row.id
        and version_row.status in ('APPROVED', 'PUBLISHED')
      cross join lateral pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(version_row.content_json->'outlineUnits') = 'array'
          then version_row.content_json->'outlineUnits'
          else '[]'::jsonb end
      ) unit(value)
      where document_row.project_id = p_project_id
        and document_row.sync_deleted_at is null
        and document_row.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
        and pg_catalog.jsonb_typeof(unit.value) = 'object'
        and pg_catalog.upper(coalesce(unit.value->>'status', 'APPROVED')) not in (
          'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
          'PENDING', 'REJECTED', 'STALE', 'SUPERSEDED')
    ), live_units as (
      select unit.*,
        'outline:' || unit.owner_id::text || ':' || unit.stable_id as node_id
      from current_units unit
      join public.story_graph_nodes source
        on source.snapshot_id = v_snapshot_id
        and source.node_id = 'outline:' || unit.owner_id::text || ':' || unit.stable_id
        and source.kind = 'outline'
        and source.provenance_json->>'versionId' = unit.version_id::text
        and pg_catalog.upper(source.status) not in (
          'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
          'REJECTED', 'STALE', 'SUPERSEDED')
      where unit.stable_id is not null
    ), explicit_refs as (
      select child.node_id as from_id,
        child.version_id as source_version,
        pg_catalog.upper(ref.value->>'type') as resource_type,
        nullif(pg_catalog.btrim(ref.value->>'graphNodeId'), '') as requested_id,
        case pg_catalog.upper(ref.value->>'type')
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
      from live_units child
      cross join lateral pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(child.unit_json->'references') = 'array'
          then child.unit_json->'references' else '[]'::jsonb end
      ) ref(value)
      where pg_catalog.jsonb_typeof(ref.value) = 'object'
        and pg_catalog.upper(coalesce(ref.value->>'resolutionState', '')) <> 'UNVERIFIED'
    ), reference_links as (
      select distinct ref.from_id, target.node_id as to_id,
        case when ref.resource_type in ('CHARACTER', 'CHARACTER_APPEARS')
          then 'outline_character_appears'
          when ref.resource_type = 'CANON' then 'outline_links_canon'
          when ref.resource_type = 'CHAPTER_SOURCE' then 'references'
          else 'outline_uses_resource' end as relation,
        case when ref.resource_type in ('CHARACTER', 'CHARACTER_APPEARS')
          then 'characters'
          when ref.resource_type = 'CANON' then 'canons'
          when ref.resource_type = 'MOTIF' then 'motifs'
          when ref.resource_type = 'CHAPTER_SOURCE' then 'links'
          else 'resources' end as field,
        pg_catalog.lower(ref.resource_type) as role
      from explicit_refs ref
      left join public.story_graph_nodes requested
        on requested.snapshot_id = v_snapshot_id
        and requested.node_id = ref.requested_id
      join public.story_graph_nodes target
        on target.snapshot_id = v_snapshot_id
        and target.node_id = coalesce(requested.node_id, ref.owner_node_id)
      where pg_catalog.upper(target.status) not in (
        'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
        'REJECTED', 'STALE', 'SUPERSEDED')
        and (
          (ref.resource_type = 'CANON' and target.kind in (
            'canon', 'character-collection', 'faction', 'geography',
            'world', 'artifact', 'artifact-collection'))
          or (ref.resource_type in ('CHARACTER', 'CHARACTER_APPEARS') and target.kind = 'character')
          or (ref.resource_type = 'CHAPTER_SOURCE' and target.kind = 'chapter')
          or (ref.resource_type = 'IDEA' and target.kind = 'idea')
          or (ref.resource_type = 'MOTIF' and target.kind = 'motif')
          or (ref.resource_type = 'SKILL' and target.kind = 'skill')
          or (ref.resource_type = 'STYLE' and target.kind = 'style')
          or (ref.resource_type = 'RESEARCH' and target.kind = 'research')
        )
        and target.node_id <> ref.from_id
    ), refinement_links as (
      select distinct child.node_id as from_id, parent.node_id as to_id,
        'outline_refines_parent'::text as relation,
        'links'::text as field, 'semantic-refinement'::text as role
      from live_units child
      cross join lateral pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(child.unit_json->'refinesFrom') = 'array'
          then child.unit_json->'refinesFrom' else '[]'::jsonb end
      ) ref(value)
      join live_units parent
        on parent.owner_id::text = ref.value->>'outlineId'
        and parent.stable_id = ref.value->>'stableId'
        and (nullif(pg_catalog.btrim(ref.value->>'sourceVersionId'), '') is null
          or parent.version_id::text = ref.value->>'sourceVersionId')
        and parent.resolution_level = child.resolution_level - 1
      where pg_catalog.jsonb_typeof(ref.value) = 'object'
        and child.node_id <> parent.node_id
    )
    select * from reference_links
    union
    select * from refinement_links
    order by from_id, relation, to_id
  loop
    select node.data_json into v_data
    from public.story_graph_nodes node
    where node.snapshot_id = v_snapshot_id and node.node_id = v_candidate.from_id
    for update;
    if not found then
      raise exception 'STORY_GRAPH_SOURCE_NODE_CHANGED';
    end if;
    v_data := coalesce(v_data, '{}'::jsonb);
    if v_candidate.field = 'links' then
      v_key := pg_catalog.jsonb_build_array(
        v_candidate.relation, 'outline', v_candidate.role)::text;
      v_links := case when pg_catalog.jsonb_typeof(v_data->'links') = 'object'
        then v_data->'links' else '{}'::jsonb end;
      v_array := case when pg_catalog.jsonb_typeof(v_links->v_key) = 'array'
        then v_links->v_key else '[]'::jsonb end;
    else
      v_array := case when pg_catalog.jsonb_typeof(v_data->v_candidate.field) = 'array'
        then v_data->v_candidate.field else '[]'::jsonb end;
    end if;
    if v_array ? v_candidate.to_id then
      v_already := v_already + 1;
      continue;
    end if;

    v_count := v_count + 1;
    v_kind_counts := pg_catalog.jsonb_set(v_kind_counts,
      array[v_candidate.relation],
      pg_catalog.to_jsonb(coalesce((v_kind_counts->>v_candidate.relation)::integer, 0) + 1),
      true);
    if pg_catalog.jsonb_array_length(v_added) < 40 then
      v_added := v_added || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('from', v_candidate.from_id,
          'to', v_candidate.to_id, 'relation', v_candidate.relation));
    end if;
    if not p_dry_run then
      v_array := v_array || pg_catalog.to_jsonb(v_candidate.to_id);
      if v_candidate.field = 'links' then
        v_links := pg_catalog.jsonb_set(v_links, array[v_key], v_array, true);
        v_data := pg_catalog.jsonb_set(v_data, '{links}', v_links, true);
      else
        v_data := pg_catalog.jsonb_set(v_data, array[v_candidate.field], v_array, true);
      end if;
      update public.story_graph_nodes node
      set data_json = v_data
      where node.snapshot_id = v_snapshot_id and node.node_id = v_candidate.from_id;
    end if;
  end loop;

  return pg_catalog.jsonb_build_object(
    'projectId', p_project_id,
    'snapshotId', v_snapshot_id,
    'dryRun', p_dry_run,
    'added', v_count,
    'alreadyPresent', v_already,
    'byRelation', v_kind_counts,
    'sample', v_added,
    'sampleTruncated', v_count > 40);
end;
$function$;

revoke execute on function public.complete_story_graph_links_incremental(uuid,uuid,boolean)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.complete_story_graph_links_incremental(uuid,uuid,boolean)
      to service_role;
  end if;
end $$;

commit;
