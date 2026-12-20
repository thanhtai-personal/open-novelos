-- Before AI saves chapter prose, restore only missing graph nodes/links from
-- the author's synced Draft chapter list. Author prose and document versions
-- are never changed here. A new immutable graph snapshot replaces the old
-- snapshot only after all rows and outline links have been validated.
create or replace function public.reconcile_ai_chapter_graph_from_draft(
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
        select 1 from public.story_graph_edges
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
      select 1 from public.story_graph_edges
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

  insert into public.story_graph_edges (
    snapshot_id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
  ) select v_new.id, edge_id, kind, from_node_id, to_node_id, scope, role, data_json
    from public.story_graph_edges where snapshot_id = v_active.id;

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
        select 1 from public.story_graph_edges
        where snapshot_id = v_new.id and kind = 'chapter_candidate_outline'
          and from_node_id = v_id and to_node_id = v_outline_id
      ) then
        insert into public.story_graph_edges (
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
        select 1 from public.story_graph_edges
        where snapshot_id = v_new.id and kind = 'sequence_next'
          and from_node_id = v_previous_id and to_node_id = v_id and scope = 'chapter'
      ) then
        insert into public.story_graph_edges (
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
        select 1 from public.story_graph_edges
        where snapshot_id = v_new.id and kind = 'chapter_candidate_outline'
          and from_node_id = v_id and to_node_id = v_outline_id
      ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;
    end loop;
    if v_previous is not null and not exists (
      select 1 from public.story_graph_edges
      where snapshot_id = v_new.id and kind = 'sequence_next'
        and from_node_id = 'CHAPTER-' || pg_catalog.lpad(v_previous::text, 4, '0')
        and to_node_id = v_id and scope = 'chapter'
    ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;
    v_previous := v_chapter;
  end loop;

  select count(*) into v_node_count from public.story_graph_nodes where snapshot_id = v_new.id;
  select count(*) into v_edge_count from public.story_graph_edges where snapshot_id = v_new.id;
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

revoke execute on function public.reconcile_ai_chapter_graph_from_draft(uuid, integer)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.reconcile_ai_chapter_graph_from_draft(uuid, integer)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
