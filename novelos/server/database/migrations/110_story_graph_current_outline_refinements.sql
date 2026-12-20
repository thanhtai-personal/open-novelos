-- Keep the immutable Cloud Story Graph projection aligned with refinement
-- lineage declared by the current outline version. Migration 109 only joined
-- normalized review edges by exact child version, which can omit an approved
-- current WORKING version whose review edge belongs to its approved PROPOSAL.
-- Source documents/resources remain authoritative and are never rewritten.

create index if not exists idx_story_graph_nodes_resource_identity
  on public.story_graph_nodes ((data_json->>'resourceId'))
  where kind in ('idea', 'motif', 'research', 'skill', 'style');

create or replace function public.rebuild_story_graph_from_cloud(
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

  insert into public.story_graph_edges (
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

  insert into public.story_graph_edges (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  )
  select v_snapshot_id,
    'edge:outline-parent:' || child.document_id::text || ':' || child.stable_id,
    'outline_parent', child.node_id, parent.node_id, 'outline', 'hierarchy', '{}'::jsonb
  from pg_temp.story_graph_outline_units child
  join pg_temp.story_graph_outline_units parent
    on parent.document_id = child.document_id
   and parent.stable_id = child.parent_stable_id;

  insert into public.story_graph_edges (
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
  insert into public.story_graph_edges (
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
  insert into public.story_graph_edges (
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
  insert into public.story_graph_edges (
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
  insert into public.story_graph_edges (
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
    insert into public.story_graph_edges (
      snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
    )
    select v_snapshot_id, edge.edge_id, edge.kind, edge.from_node_id,
      edge.to_node_id, edge.scope, edge.role, edge.data_json
    from public.story_graph_edges edge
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
  from public.story_graph_edges where snapshot_id = v_snapshot_id;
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
      expected_edge_count = v_edge_count,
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

revoke execute on function public.rebuild_story_graph_from_cloud(uuid, uuid)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.rebuild_story_graph_from_cloud(uuid, uuid) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
