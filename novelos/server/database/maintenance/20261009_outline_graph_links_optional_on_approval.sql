-- Outline references are optional. Keep existing verification for references that are supplied.
create or replace function public.assert_outline_graph_links_current()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.story_document_versions%rowtype;
  v_active_snapshot_id uuid;
  v_unit jsonb;
  v_link public.outline_graph_links%rowtype;
  v_live_version_id uuid;
  v_live_revision bigint;
  v_candidate_node_id text;
  v_candidate_count integer;
  v_expected_link_count integer := 0;
  v_captured_link_count integer := 0;
begin
  if old.status is not distinct from new.status or new.status <> 'APPROVED'
     or new.target_type <> 'DOCUMENT' or new.review_type <> 'OUTLINE_PROPOSAL'
     or new.target_version_id is null then return new; end if;

  select * into v_version from public.story_document_versions
  where id = new.target_version_id and document_id = new.target_id;
  -- Existing proposals predate structured graph-link enforcement. Only proposals
  -- produced by the new AI workflow carry this marker and are approval-gated.
  if not found or v_version.content_json->>'outlineGraphLinksPolicyVersion' <> '1' then
    return new;
  end if;
  if jsonb_typeof(v_version.content_json->'outlineUnits') is distinct from 'array' then
    raise exception 'OUTLINE_GRAPH_LINK_REQUIRED';
  end if;
  for v_unit in select value from pg_catalog.jsonb_array_elements(v_version.content_json->'outlineUnits')
  loop
    -- Missing references are valid; only supplied references require checking.
    if jsonb_typeof(v_unit->'references') is distinct from 'array' then
      continue;
    end if;
    v_expected_link_count := v_expected_link_count
      + pg_catalog.jsonb_array_length(v_unit->'references');
  end loop;

  perform public.capture_outline_graph_links(new.id);
  select count(*) into v_captured_link_count
  from public.outline_graph_links
  where review_id = new.id and outline_version_id = new.target_version_id;
  -- An outline with no supplied graph references may be approved.
  if v_expected_link_count = 0 then return new; end if;
  if v_captured_link_count <> v_expected_link_count then
    raise exception 'OUTLINE_GRAPH_LINK_REQUIRED';
  end if;
  select active_story_graph_snapshot_id into v_active_snapshot_id
  from public.projects where id = new.project_id for share;
  if v_active_snapshot_id is null then raise exception 'GRAPH_COVERAGE_STALE'; end if;

  for v_link in
    select * from public.outline_graph_links
    where review_id = new.id and outline_version_id = new.target_version_id
    for update
  loop
    if v_link.owner_id is not null then
      if v_link.owner_type = 'DOCUMENT' then
        select current_active_version_id, sync_revision into v_live_version_id, v_live_revision
        from public.story_documents
        where id = v_link.owner_id and project_id = new.project_id and sync_deleted_at is null
        for share;
      else
        select active_version_id, sync_revision into v_live_version_id, v_live_revision
        from public.story_entities
        where id = v_link.owner_id and project_id = new.project_id and sync_deleted_at is null
        for share;
      end if;
      if not found or v_live_version_id is distinct from v_link.owner_version_id
         or v_live_revision is distinct from v_link.owner_revision then
        update public.outline_graph_links set verification = 'STALE', status = 'STALE',
          needs_review = true, updated_at = now() where id = v_link.id;
        raise exception 'OUTLINE_GRAPH_LINK_STALE';
      end if;
    end if;

    select count(*), min(node.node_id) into v_candidate_count, v_candidate_node_id
    from public.story_graph_nodes node
    where node.snapshot_id = v_active_snapshot_id
      and upper(node.status) not in (
        'ARCHIVED', 'DELETED', 'DEPRECATED', 'INACTIVE', 'OBSOLETE',
        'REJECTED', 'STALE', 'SUPERSEDED'
      )
      and (
        node.node_id = v_link.effective_graph_node_id
        or (
          v_link.owner_source_path is not null
          and lower(trim(both '/' from replace(coalesce(
            node.provenance_json->>'sourceFile', node.data_json->>'sourceRef', ''
          ), chr(92), '/')))
            = lower(trim(both '/' from replace(v_link.owner_source_path, chr(92), '/')))
        )
      );
    if v_candidate_count <> 1 then
      update public.outline_graph_links set verification = 'STALE', status = 'STALE',
        needs_review = true, updated_at = now() where id = v_link.id;
      raise exception 'OUTLINE_GRAPH_LINK_STALE';
    end if;
    update public.outline_graph_links set
      graph_snapshot_id = v_active_snapshot_id,
      effective_graph_node_id = v_candidate_node_id,
      verification = case when v_candidate_node_id = original_graph_node_id
        then 'DIRECT' else 'OWNER_STABLE_GRAPH_REMAP' end,
      needs_review = false, updated_at = now()
    where id = v_link.id;
  end loop;
  return new;
end;
$$;

