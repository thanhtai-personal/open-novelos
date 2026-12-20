-- Bring legacy publication entry points onto the author EDIT/PUBLIC lifecycle.
-- Each RPC call is one database transaction; failures leave reader and owner unchanged.

create or replace function public.publish_author_chapter_snapshots(
  p_project_id uuid, p_author_id uuid, p_chapters jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_story public.stories;
  v_item jsonb;
  v_document public.story_documents;
  v_approved public.story_document_versions;
  v_edit_id uuid;
  v_number integer;
  v_title text;
  v_content text;
  v_excerpt text;
  v_source_id uuid;
  v_next integer;
  v_matches integer;
  v_count integer := 0;
  v_total integer;
begin
  if p_author_id is null or p_chapters is null or jsonb_typeof(p_chapters) <> 'array'
     or jsonb_array_length(p_chapters) = 0 then
    raise exception 'PUBLIC_STORY_CHAPTERS_INVALID';
  end if;
  select * into v_story from public.stories
  where project_id = p_project_id for update;
  if not found or not v_story.is_public then raise exception 'PUBLIC_STORY_REQUIRED'; end if;

  for v_item in select value from jsonb_array_elements(p_chapters)
  loop
    if jsonb_typeof(v_item) <> 'object' then raise exception 'PUBLIC_CHAPTER_INVALID'; end if;
    if v_item ? 'documentId' or v_item ? 'approvedVersionId' then
      if nullif(v_item->>'documentId', '') is null
         or nullif(v_item->>'approvedVersionId', '') is null then
        raise exception 'PUBLIC_CHAPTER_APPROVED_VERSION_REQUIRED';
      end if;
      select * into v_document from public.story_documents
      where id = (v_item->>'documentId')::uuid and project_id = p_project_id
        and document_type = 'CHAPTER' and sync_deleted_at is null for update;
      if not found then raise exception 'PUBLIC_CHAPTER_DOCUMENT_NOT_FOUND'; end if;
      select * into v_approved from public.story_document_versions
      where id = (v_item->>'approvedVersionId')::uuid
        and document_id = v_document.id;
      if not found or v_approved.version_kind <> 'APPROVED'
         or v_approved.status <> 'APPROVED'
         or v_document.current_approved_version_id is distinct from v_approved.id then
        raise exception 'PUBLIC_CHAPTER_APPROVED_VERSION_REQUIRED';
      end if;
      v_edit_id := (public.create_author_chapter_edit(
        p_project_id, v_document.id, v_approved.id, p_author_id,
        'Migrated from legacy approved chapter'
      )->>'versionId')::uuid;
    else
      if coalesce(v_item->>'number', '') !~ '^[1-9][0-9]{0,5}$' then
        raise exception 'PUBLIC_CHAPTER_INVALID';
      end if;
      v_number := (v_item->>'number')::integer;
      v_title := nullif(btrim(v_item->>'title'), '');
      v_content := v_item->>'content';
      v_excerpt := nullif(btrim(v_item->>'excerpt'), '');
      if v_title is null or nullif(btrim(v_content), '') is null then
        raise exception 'PUBLIC_CHAPTER_INVALID';
      end if;
      select count(*)::integer into v_matches from public.story_documents
      where project_id = p_project_id and document_type = 'CHAPTER'
        and sync_deleted_at is null
        and metadata_json->>'chapterNumber' = v_number::text;
      if v_matches > 1 then raise exception 'CHAPTER_NUMBER_AMBIGUOUS'; end if;
      if v_matches = 0 then
        insert into public.story_documents(
          project_id, document_type, slug, title, metadata_json
        ) values (
          p_project_id, 'CHAPTER', 'chapter-' || v_number::text,
          v_title, jsonb_build_object('chapterNumber', v_number)
        ) returning * into v_document;
      else
        select * into v_document from public.story_documents
        where project_id = p_project_id and document_type = 'CHAPTER'
          and sync_deleted_at is null
          and metadata_json->>'chapterNumber' = v_number::text
        for update;
        if v_document.title is distinct from v_title then
          update public.story_documents set title = v_title, updated_at = now()
          where id = v_document.id returning * into v_document;
        end if;
      end if;
      v_source_id := coalesce(
        v_document.current_public_version_id, v_document.current_edit_version_id,
        v_document.current_raw_version_id, v_document.current_approved_version_id,
        v_document.current_active_version_id
      );
      select coalesce(max(version_number), 0) + 1 into v_next
      from public.story_document_versions where document_id = v_document.id;
      insert into public.story_document_versions(
        document_id, version_number, version_kind, status, content_md,
        content_json, base_version_id, created_by_type, created_by_id,
        change_summary, updated_at
      ) values (
        v_document.id, v_next, 'EDIT', 'DRAFT', v_content,
        jsonb_build_object('sourceKind', 'LOCAL_AUTHOR')
          || case when v_excerpt is null then '{}'::jsonb
            else jsonb_build_object('publicExcerpt', v_excerpt) end,
        v_source_id,
        'AUTHOR', p_author_id::text, 'Published from local author workspace',
        clock_timestamp()
      ) returning id into v_edit_id;
      update public.story_documents set current_edit_version_id = v_edit_id
      where id = v_document.id;
    end if;

    perform public.publish_author_chapter_edit(
      p_project_id, v_document.id, v_edit_id, p_author_id
    );
    v_count := v_count + 1;
    v_excerpt := null;
  end loop;

  select count(*)::integer into v_total from public.chapters
  where story_id = v_story.id and status = 'published';
  return jsonb_build_object('published', v_count, 'publishedChapterCount', v_total);
end;
$$;

create or replace function public.unpublish_author_chapter_public(
  p_project_id uuid, p_chapter_number integer, p_author_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_story public.stories;
  v_document public.story_documents;
  v_matches integer;
  v_total integer;
  v_changed boolean := false;
begin
  if p_author_id is null or p_chapter_number is null or p_chapter_number <= 0 then
    raise exception 'PUBLIC_CHAPTER_INVALID';
  end if;
  select * into v_story from public.stories
  where project_id = p_project_id for update;
  if not found then raise exception 'PUBLIC_STORY_REQUIRED'; end if;
  select count(*)::integer into v_matches from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER'
    and sync_deleted_at is null
    and metadata_json->>'chapterNumber' = p_chapter_number::text;
  if v_matches > 1 then raise exception 'CHAPTER_NUMBER_AMBIGUOUS'; end if;
  if v_matches = 1 then
    select * into v_document from public.story_documents
    where project_id = p_project_id and document_type = 'CHAPTER'
      and sync_deleted_at is null
      and metadata_json->>'chapterNumber' = p_chapter_number::text
    for update;
    if v_document.current_public_version_id is not null then
      update public.story_document_versions set status = 'SUPERSEDED'
      where id = v_document.current_public_version_id and version_kind = 'PUBLIC';
      update public.story_documents set current_public_version_id = null,
        public_revision = public_revision + 1
      where id = v_document.id;
      v_changed := true;
    end if;
  end if;
  update public.chapters set status = 'archived', updated_at = now()
  where story_id = v_story.id and chapter_number = p_chapter_number
    and status = 'published';
  if found then v_changed := true; end if;
  select count(*)::integer into v_total from public.chapters
  where story_id = v_story.id and status = 'published';
  update public.stories set total_chapters = v_total, updated_at = now()
  where id = v_story.id;
  if v_changed then
    perform public.issue_story_knowledge_version(p_project_id, 'chapter-public-unpublish');
  end if;
  return jsonb_build_object('chapterNumber', p_chapter_number,
    'publishedChapterCount', v_total, 'changed', v_changed);
end;
$$;

revoke execute on function public.publish_author_chapter_snapshots(uuid, uuid, jsonb)
  from public, anon, authenticated;
revoke execute on function public.unpublish_author_chapter_public(uuid, integer, uuid)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    -- Retire the direct reader-table routes, including service-role callers.
    revoke execute on function public.publish_story_chapters(uuid, jsonb)
      from service_role;
    revoke execute on function public.publish_story_chapter_versions(uuid, jsonb)
      from service_role;
    revoke execute on function public.unpublish_story_chapter(uuid, integer)
      from service_role;
    grant execute on function public.publish_author_chapter_snapshots(uuid, uuid, jsonb)
      to service_role;
    grant execute on function public.unpublish_author_chapter_public(uuid, integer, uuid)
      to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
