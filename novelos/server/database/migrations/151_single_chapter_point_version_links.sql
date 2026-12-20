-- A chapter is one stable Story Graph point; prose is versioned DOCUMENT data.
-- Keep every version under story_document_versions(document_id), not graph nodes.
-- Patch the *current* Cloud rebuild after migrations 140/141, preserving their
-- additional reference/graph changes. No story versions or historical snapshots
-- are deleted. A new rebuild promotes the canonical shape.
begin;

create or replace function public.align_story_graph_chapter_next(p_snapshot_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  with ordered as (
    select node_id, lead(node_id) over (
      order by (substring(node_id from '^CHAPTER-([0-9]+)$'))::integer
    ) as next_id
    from public.story_graph_nodes
    where snapshot_id = p_snapshot_id and kind = 'chapter'
      and node_id ~ '^CHAPTER-[0-9]+$'
  )
  update public.story_graph_nodes node
  set data_json = pg_catalog.jsonb_set(
    coalesce(node.data_json, '{}'::jsonb), '{next}',
    coalesce(pg_catalog.to_jsonb(ordered.next_id), 'null'::jsonb), true)
  from ordered
  where node.snapshot_id = p_snapshot_id and node.node_id = ordered.node_id;
end;
$$;

do $chapter_graph$
declare
  v_definition text;
  v_owner_block text := $needle$
  from public.story_documents document_row
  join public.story_document_versions version_row
    on version_row.id = document_row.current_active_version_id
   and version_row.document_id = document_row.id
  where document_row.project_id = p_project_id
    and document_row.sync_deleted_at is null
    and version_row.status not in ('REJECTED', 'STALE', 'SUPERSEDED');$needle$;
  v_owner_replacement text := $needle$
  from public.story_documents document_row
  join public.story_document_versions version_row
    on version_row.id = document_row.current_active_version_id
   and version_row.document_id = document_row.id
  where document_row.project_id = p_project_id
    and document_row.document_type <> 'CHAPTER'
    and document_row.sync_deleted_at is null
    and version_row.status not in ('REJECTED', 'STALE', 'SUPERSEDED');$needle$;
  v_anchor text := '  -- Every current Cloud entity is an independently addressable PROJECT owner.';
  v_chapter_points text := $patch$
  -- CHAPTER_SINGLE_NODE_VERSION_OWNER: a manuscript is never an owner:document graph node.
  -- The document id is the durable link to all RAW/EDIT/PUBLIC versions.
  with numbered as (
    select d.*,
      case when d.timeline_chapter_number between 1 and 999999
        then d.timeline_chapter_number
        when coalesce(d.metadata_json->>'chapterNumber', '') ~ '^[1-9][0-9]{0,5}$'
          then (d.metadata_json->>'chapterNumber')::integer
        else null end as chapter_no
    from public.story_documents d
    where d.project_id = p_project_id and d.document_type = 'CHAPTER'
      and d.sync_deleted_at is null
  ), distinct_owners as (
    select d.*, count(*) over (partition by d.chapter_no) as owner_count
    from numbered d where d.chapter_no is not null
  ), version_links as (
    select d.*,
      coalesce((
        select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', version_row.id,
          'kind', version_row.version_kind,
          'status', version_row.status
        ) order by version_row.version_number, version_row.id)
        from public.story_document_versions version_row
        where version_row.document_id = d.id
          and version_row.version_kind in ('RAW', 'EDIT', 'PUBLIC', 'APPROVED', 'WORKING', 'RELEASE')
      ), '[]'::jsonb) as all_versions
    from distinct_owners d where d.owner_count = 1
  )
  insert into public.story_graph_nodes (
    snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
  )
  select v_snapshot_id,
    'CHAPTER-' || pg_catalog.lpad(d.chapter_no::text, 4, '0'),
    'chapter', 'chapter-point', d.title,
    case when d.current_public_version_id is not null then 'published' else 'planned' end,
    pg_catalog.jsonb_build_object('source', 'cloud-chapter-point', 'documentId', d.id),
    pg_catalog.jsonb_build_object(
      'chapter', d.chapter_no, 'documentId', d.id,
      'chapterContent', pg_catalog.jsonb_build_object(
        'documentId', d.id,
        'activeVersionId', coalesce(
          d.current_author_view_version_id, d.current_edit_version_id, d.current_raw_version_id
        ),
        'publicVersionId', d.current_public_version_id,
        'versionHistoryOwnerId', d.id,
        'versions', d.all_versions)
    )
  from version_links d
  on conflict (snapshot_id, node_id) do update
  set data_json = coalesce(public.story_graph_nodes.data_json, '{}'::jsonb)
    || pg_catalog.jsonb_build_object(
      'documentId', excluded.data_json->'documentId',
      'chapterContent', excluded.data_json->'chapterContent');

$patch$;
  v_old_chapter_ref text := $needle$when 'CHAPTER_SOURCE' then 'owner:document:' || nullif(pg_catalog.btrim(ref.value->>'ownerId'), '')$needle$;
  v_new_chapter_ref text := $needle$when 'CHAPTER_SOURCE' then (
          select 'CHAPTER-' || pg_catalog.lpad(
            coalesce(chapter_ref.timeline_chapter_number,
              case when coalesce(chapter_ref.metadata_json->>'chapterNumber','')
                  ~ '^[1-9][0-9]{0,5}$'
                then (chapter_ref.metadata_json->>'chapterNumber')::integer
                else null end)::text, 4, '0')
          from public.story_documents chapter_ref
          where chapter_ref.id::text = nullif(pg_catalog.btrim(ref.value->>'ownerId'), '')
            and chapter_ref.document_type = 'CHAPTER'
          limit 1
        )$needle$;
begin
  select pg_catalog.pg_get_functiondef(
    'public.rebuild_story_graph_from_cloud_legacy_edges(uuid,uuid)'::regprocedure
  ) into v_definition;
  if position('CHAPTER_SINGLE_NODE_VERSION_OWNER' in v_definition) > 0 then return; end if;
  if position(v_owner_block in v_definition) = 0
     or position(v_anchor in v_definition) = 0
     or position(v_old_chapter_ref in v_definition) = 0 then
    raise exception 'CHAPTER_GRAPH_CURRENT_REBUILD_PATCH_ANCHOR_NOT_FOUND';
  end if;
  v_definition := replace(v_definition, v_owner_block, v_owner_replacement);
  v_definition := replace(v_definition, v_anchor, v_chapter_points || v_anchor);
  v_definition := replace(v_definition, v_old_chapter_ref, v_new_chapter_ref);
  execute v_definition;
end;
$chapter_graph$;

-- Reconcile and rebuild are snapshot transactions. After their existing
-- node-owned relation materialization, maintain a single chapter successor
-- across separate outline sprints (e.g. chapter 004 -> 005).
do $chapter_next$
declare
  v_signature text;
  v_definition text;
  v_anchor text := '  perform public.materialize_story_graph_node_links(v_snapshot_id);';
begin
  foreach v_signature in array array[
    'public.rebuild_story_graph_from_cloud(uuid,uuid)',
    'public.reconcile_ai_chapter_graph_from_current_outline(uuid,integer)',
    'public.reconcile_ai_chapter_graph_from_draft(uuid,integer)'
  ] loop
    select pg_catalog.pg_get_functiondef(v_signature::regprocedure) into v_definition;
    if position('public.align_story_graph_chapter_next(v_snapshot_id)' in v_definition) > 0
      then continue; end if;
    if position(v_anchor in v_definition) > 0 then
      execute replace(v_definition, v_anchor,
        v_anchor || pg_catalog.chr(10) ||
        '  perform public.align_story_graph_chapter_next(v_snapshot_id);');
    end if;
  end loop;
end;
$chapter_next$;

commit;
