-- AI chapter drafting must bind to the CURRENT approved Cloud CHAPTER_OUTLINE
-- when one exists for the requested chapter. A legacy synced Draft may remain
-- APPROVED as history but must not override the current chapter-map owner.
-- This migration only adds a source-aware graph projection; no story owners,
-- historical outlines, historical review rows, or chapter prose are rewritten.

create or replace function public.reconcile_ai_chapter_graph_from_current_outline(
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

  select * into v_active from public.story_graph_snapshots
    where project_id=p_project_id and status='ACTIVE' for update;
  if not found then raise exception 'CHAPTER_GRAPH_SNAPSHOT_REQUIRED'; end if;

  -- Verify every source node before any write; no fabricated or old-version ids.
  if exists (
    select 1 from pg_temp.active_chapter_map_graph_units u
    where not exists (
      select 1 from public.story_graph_nodes n
      where n.snapshot_id=v_active.id and n.node_id=u.node_id
        and n.kind='outline'
        and pg_catalog.upper(n.status) in ('APPROVED','APPROVED_TO_SOURCE','APPROVED_CHAPTER_DERIVED')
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
      or not exists (select 1 from public.story_graph_edges e
        where e.snapshot_id=v_active.id and e.kind='chapter_candidate_outline'
          and e.from_node_id='CHAPTER-' || pg_catalog.lpad(v_row.chapter_number::text,4,'0')
          and e.to_node_id=v_row.node_id)
    then v_missing:=true; end if;
    if v_previous_id is not null and not exists (
      select 1 from public.story_graph_edges e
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

  insert into public.story_graph_edges(
    snapshot_id,edge_id,kind,from_node_id,to_node_id,scope,role,data_json
  ) select v_new_id,edge_id,kind,from_node_id,to_node_id,scope,role,data_json
    from public.story_graph_edges where snapshot_id=v_active.id;

  insert into public.story_graph_edges(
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
    select 1 from public.story_graph_edges e
      where e.snapshot_id=v_new_id and e.kind='chapter_candidate_outline'
        and e.from_node_id='CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0')
        and e.to_node_id=u.node_id
  );

  insert into public.story_graph_edges(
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
    select 1 from public.story_graph_edges e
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
      select 1 from public.story_graph_edges e where e.snapshot_id=v_new_id
        and e.kind='chapter_candidate_outline'
        and e.from_node_id='CHAPTER-' || pg_catalog.lpad(u.chapter_number::text,4,'0')
        and e.to_node_id=u.node_id
    )
  ) then raise exception 'CHAPTER_GRAPH_RECONCILIATION_INCOMPLETE'; end if;

  select count(*) into v_node_count from public.story_graph_nodes where snapshot_id=v_new_id;
  select count(*) into v_edge_count from public.story_graph_edges where snapshot_id=v_new_id;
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

-- Preserve the old Draft reconciliation as a fallback only for scopes which
-- have no approved CURRENT Cloud chapter-map unit for the target chapter.
create or replace function public.reconcile_ai_chapter_graph_from_draft(
  p_project_id uuid, p_target_chapter integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_draft_count integer;
begin
  v_result:=public.reconcile_ai_chapter_graph_from_current_outline(
    p_project_id,p_target_chapter
  );
  if coalesce((v_result->>'matched')::boolean,false) then return v_result; end if;

  perform 1 from public.projects where id=p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  select count(*) into v_draft_count from public.story_documents d
  where d.project_id=p_project_id
    and d.document_type='NOVEL_OS_DATA:CHAPTER_LIST_DRAFT'
    and d.metadata_json->>'sourcePath'='.novelos/plans/chapter-list/draft.json'
    and d.sync_deleted_at is null;
  if v_draft_count>1 then raise exception 'CHAPTER_GRAPH_DRAFT_AMBIGUOUS'; end if;

  return public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(
    p_project_id,p_target_chapter
  );
end;
$$;

revoke execute on function public.reconcile_ai_chapter_graph_from_current_outline(uuid,integer)
  from public,anon,authenticated;
revoke execute on function public.reconcile_ai_chapter_graph_from_draft(uuid,integer)
  from public,anon,authenticated;
do $grant$
begin
  if exists (select 1 from pg_roles where rolname='service_role') then
    grant execute on function public.reconcile_ai_chapter_graph_from_draft(uuid,integer)
      to service_role;
  end if;
end;
$grant$;

notify pgrst,'reload schema';
