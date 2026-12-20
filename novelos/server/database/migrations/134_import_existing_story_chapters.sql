-- Import original manuscripts into the same Cloud chapter owners used by
-- chapter-first and outline-first writing. An import never updates a manuscript.
-- Repeated source IDs are skipped when unchanged and reported when edited.
create or replace function public.import_story_chapters_from_author(
  p_project_id uuid, p_author_id uuid, p_chapters jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_item jsonb;
  v_source_id text;
  v_title text;
  v_source_path text;
  v_content text;
  v_chapter integer;
  v_document public.story_documents;
  v_original public.story_document_versions;
  v_approved public.story_document_versions;
  v_version public.story_document_versions;
  v_results jsonb := '[]'::jsonb;
  v_seen_sources text[] := '{}'::text[];
  v_seen_chapters integer[] := '{}'::integer[];
  v_imported integer := 0;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  if (case when jsonb_typeof(p_chapters) = 'array'
    then jsonb_array_length(p_chapters) not between 1 and 100
    else true end) then
    raise exception 'INVALID_IMPORT_BATCH';
  end if;
  -- Serializes source and chapter-number allocation across concurrent imports.
  select active_knowledge_version into v_knowledge from public.projects
  where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;

  for v_item in select value from jsonb_array_elements(p_chapters) loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception 'INVALID_IMPORT_CHAPTER';
    end if;
    v_source_id := nullif(btrim(v_item->>'sourceId'), '');
    v_title := nullif(btrim(v_item->>'title'), '');
    v_content := v_item->>'contentMd';
    v_source_path := nullif(btrim(v_item->>'sourcePath'), '');
    if coalesce(v_item->>'chapterNumber', '') !~ '^[1-9][0-9]{0,5}$'
      or v_source_id is null or char_length(v_source_id) > 160
      or v_title is null or char_length(v_title) > 500
      or v_content is null or char_length(v_content) > 2000000
      or (v_source_path is not null and char_length(v_source_path) > 2000) then
      raise exception 'INVALID_IMPORT_CHAPTER';
    end if;
    v_chapter := (v_item->>'chapterNumber')::integer;
    if v_source_id = any(v_seen_sources) or v_chapter = any(v_seen_chapters) then
      raise exception 'DUPLICATE_IMPORT_CHAPTER';
    end if;
    v_seen_sources := array_append(v_seen_sources, v_source_id);
    v_seen_chapters := array_append(v_seen_chapters, v_chapter);
    v_source_path := coalesce(v_source_path,
      'imports/chapters/chapter-' || lpad(v_chapter::text, 4, '0') || '.md');

    select * into v_document from public.story_documents
    where project_id = p_project_id and document_type = 'CHAPTER'
      and metadata_json->>'importSourceId' = v_source_id for update;
    if v_document.id is not null then
      select * into v_original from public.story_document_versions
      where id = nullif(v_document.metadata_json->>'importOriginalVersionId', '')::uuid
        and document_id = v_document.id;
      select * into v_version from public.story_document_versions
      where id = v_document.current_active_version_id
        and document_id = v_document.id;
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'sourceId', v_source_id, 'chapterNumber', v_chapter,
        'documentId', v_document.id,
        'status', case when v_document.sync_deleted_at is null
          and v_document.timeline_chapter_number = v_chapter
          and v_document.title = v_title
          and v_document.metadata_json->>'sourcePath' = v_source_path
          and v_original.content_md = v_content
          and v_version.content_md = v_content then 'UNCHANGED' else 'CONFLICT' end));
      continue;
    end if;

    select * into v_document from public.story_documents
    where project_id = p_project_id and document_type = 'CHAPTER'
      and sync_deleted_at is null and timeline_chapter_number = v_chapter
    limit 1 for update;
    if v_document.id is not null then
      v_results := v_results || jsonb_build_array(jsonb_build_object(
        'sourceId', v_source_id, 'chapterNumber', v_chapter,
        'documentId', v_document.id, 'status', 'CONFLICT'));
      continue;
    end if;

    insert into public.story_documents (
      project_id, document_type, slug, title, metadata_json
    ) values (
      p_project_id, 'CHAPTER', 'import-' || md5(v_source_id), v_title,
      jsonb_build_object('sourcePath', v_source_path,
        'sourceLifecycle', 'IMPORTED', 'chapterNumber', v_chapter,
        'importSourceId', v_source_id, 'importedBy', p_author_id)
    ) returning * into v_document;
    insert into public.story_document_versions (
      document_id, version_number, version_kind, status, content_md,
      content_json, knowledge_version, created_by_type, created_by_id,
      change_summary
    ) values (
      v_document.id, 1, 'RELEASE', 'APPROVED', v_content,
      jsonb_build_object('chapterNumber', v_chapter,
        'importProvenance', jsonb_build_object('sourceId', v_source_id,
          'sourcePath', v_source_path, 'originalPreserved', true),
        'analysisStatus', 'UNVERIFIED'),
      v_knowledge, 'IMPORT', p_author_id::text, 'Imported original chapter'
    ) returning * into v_original;
    -- The explicit author import accepts the manuscript as an existing
    -- Approved chapter, while the untouched RELEASE remains the citation
    -- source and a separate Working copy remains editable.
    insert into public.story_document_versions (
      document_id, version_number, version_kind, status, content_md,
      content_json, base_version_id, knowledge_version, created_by_type,
      created_by_id, change_summary, reviewed_by, reviewed_at
    ) values (
      v_document.id, 2, 'APPROVED', 'APPROVED', v_content,
      v_original.content_json, v_original.id, v_knowledge,
      'IMPORT', p_author_id::text, 'Author-imported approved manuscript',
      p_author_id, now()
    ) returning * into v_approved;
    insert into public.story_document_versions (
      document_id, version_number, version_kind, status, content_md,
      content_json, base_version_id, knowledge_version, created_by_type,
      created_by_id, change_summary
    ) values (
      v_document.id, 3, 'WORKING', 'APPROVED', v_content,
      v_original.content_json, v_approved.id, v_knowledge,
      'IMPORT', p_author_id::text, 'Working copy from imported original'
    ) returning * into v_version;
    update public.story_documents set current_active_version_id = v_version.id,
      current_approved_version_id = v_approved.id, approved_revision = approved_revision + 1,
      metadata_json = metadata_json || jsonb_build_object(
        'importOriginalVersionId', v_original.id,
        'importApprovedVersionId', v_approved.id)
    where id = v_document.id;
    v_imported := v_imported + 1;
    v_results := v_results || jsonb_build_array(jsonb_build_object(
      'sourceId', v_source_id, 'chapterNumber', v_chapter,
      'documentId', v_document.id, 'versionId', v_version.id,
      'originalVersionId', v_original.id, 'approvedVersionId', v_approved.id,
      'status', 'IMPORTED'));
  end loop;
  if v_imported > 0 then
    perform public.issue_story_knowledge_version(p_project_id, 'chapter-import');
  end if;
  return jsonb_build_object('importedCount', v_imported, 'chapters', v_results,
    'nextStep', 'Analyze imported chapter evidence before proposing canon or outline links');
end;
$$;

revoke execute on function public.import_story_chapters_from_author(uuid, uuid, jsonb)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.import_story_chapters_from_author(uuid, uuid, jsonb)
      to service_role;
  end if;
end $$;

-- A chapter-first project has no current chapter map. List only chapters
-- explicitly imported through this workflow until a map is approved.
create or replace function public.novelos_mcp_page_imported_chapters(
  p_project_id uuid, p_status text default null, p_page integer default 1,
  p_page_size integer default 20, p_desc boolean default false
) returns jsonb language sql stable security invoker set search_path = public as $$
with candidates as (
  select d.id, d.slug, d.title, d.metadata_json,
    d.timeline_chapter_number as chapter_number, v.version_number, v.status
  from public.story_documents d
  join public.story_document_versions v on v.id = d.current_active_version_id
    and v.document_id = d.id
  where d.project_id = p_project_id and d.document_type = 'CHAPTER'
    and d.sync_deleted_at is null
    and d.metadata_json ? 'importSourceId'
    and d.timeline_chapter_number is not null
    and (p_status is null or upper(v.status) = upper(p_status))
), ordered as (
  select candidates.*, row_number() over (
    order by case when p_desc then -chapter_number else chapter_number end,
      id) as result_rank
  from candidates
)
select jsonb_build_object(
  'rows', coalesce((select jsonb_agg(to_jsonb(item) - 'result_rank'
    order by item.result_rank) from ordered item
    where item.result_rank > (greatest(p_page, 1) - 1) * least(greatest(p_page_size, 1), 50)
      and item.result_rank <= greatest(p_page, 1) * least(greatest(p_page_size, 1), 50)), '[]'::jsonb),
  'total', (select count(*) from candidates)
);
$$;

revoke execute on function public.novelos_mcp_page_imported_chapters(uuid, text, integer, integer, boolean)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.novelos_mcp_page_imported_chapters(uuid, text, integer, integer, boolean)
      to service_role;
  end if;
end $$;

-- A partially reconstructed chapter map must not hide the remaining imported
-- manuscripts. Historical non-import chapters still follow the current map.
create or replace function public.novelos_mcp_page_current_chapters(
  p_project_id uuid, p_chapter_numbers integer[], p_status text default null,
  p_page integer default 1, p_page_size integer default 20,
  p_desc boolean default false
) returns jsonb language sql stable security invoker set search_path = public as $$
with candidates as (
  select d.id, d.slug, d.title, d.metadata_json,
    d.timeline_chapter_number as chapter_number, v.version_number, v.status
  from public.story_documents d
  join public.story_document_versions v on v.id = d.current_active_version_id
    and v.document_id = d.id
  where d.project_id = p_project_id and d.document_type = 'CHAPTER'
    and d.sync_deleted_at is null and d.timeline_chapter_number is not null
    and (d.timeline_chapter_number = any(p_chapter_numbers)
      or d.metadata_json ? 'importSourceId')
    and (p_status is null or upper(v.status) = upper(p_status))
), ordered as (
  select candidates.*, row_number() over (
    order by case when p_desc then -chapter_number else chapter_number end,
      title, id) as result_rank
  from candidates
)
select jsonb_build_object(
  'rows', coalesce((select jsonb_agg(to_jsonb(item) - 'result_rank'
    order by item.result_rank) from ordered item
    where item.result_rank > (greatest(p_page, 1) - 1) * least(greatest(p_page_size, 1), 50)
      and item.result_rank <= greatest(p_page, 1) * least(greatest(p_page_size, 1), 50)), '[]'::jsonb),
  'total', (select count(*) from candidates)
);
$$;

revoke execute on function public.novelos_mcp_page_current_chapters(
  uuid, integer[], text, integer, integer, boolean) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.novelos_mcp_page_current_chapters(
      uuid, integer[], text, integer, integer, boolean) to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
