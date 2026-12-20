-- Delegated AI must not approve a chapter map derived from a legacy CURRENT
-- ARC_OUTLINE whose structure is already chapter-shaped. This only checks
-- future delegated approvals; it does not change existing story rows or
-- author-direct approval behavior.

alter function public.assert_ai_chapter_map_source(uuid, uuid)
  rename to assert_ai_chapter_map_source_before_arc_role_guard;

create or replace function public.assert_ai_chapter_map_source(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_child_document public.story_documents;
  v_child public.story_document_versions;
  v_source public.story_document_versions;
  v_content jsonb;
  v_units jsonb;
  v_source_id text;
begin
  -- The previous guard verifies current, approved source identity and level.
  perform public.assert_ai_chapter_map_source_before_arc_role_guard(
    p_project_id, p_review_id
  );

  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id;
  if not found or v_review.status = 'APPROVED'
     or v_review.target_type <> 'DOCUMENT' then return; end if;
  select * into v_child_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id;
  if not found or v_child_document.document_type <> 'CHAPTER_OUTLINE' then return; end if;
  select * into v_child from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_child_document.id;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;

  v_source_id := nullif(btrim(v_child.content_json->>'sourceOutlineVersionId'), '');
  select source_version.* into v_source
  from public.story_documents source_document
  join public.story_document_versions source_version
    on source_version.document_id = source_document.id
  where source_document.project_id = p_project_id
    and source_document.document_type = 'ARC_OUTLINE'
    and source_document.sync_deleted_at is null
    and source_document.current_active_version_id = source_version.id
    and source_version.id::text = v_source_id
    and source_version.status = 'APPROVED';
  if not found then raise exception 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED'; end if;

  v_content := case when jsonb_typeof(v_source.content_json) = 'object'
    then v_source.content_json else '{}'::jsonb end;
  v_units := case when jsonb_typeof(v_content->'outlineUnits') = 'array'
    then v_content->'outlineUnits' else '[]'::jsonb end;
  if exists (
    select 1 from jsonb_object_keys(v_content) field(key)
    where lower(regexp_replace(field.key, '[^a-z0-9]', '', 'gi')) = any(array[
      'chapter', 'chapterid', 'chapternumber', 'chapterboundary',
      'chapters', 'chapterlist', 'chaptermap', 'chapteroutline'
    ])
  ) or exists (
    select 1 from jsonb_array_elements(v_units) unit(value)
    where lower(regexp_replace(coalesce(unit.value->>'type', ''), '[^a-z0-9]', '', 'gi')) = 'chapter'
      or coalesce(unit.value->>'stableId', '') ~* '(^|[-_.:])(ch|chapter|chuong)0*[0-9]+($|[-_.:])'
      or coalesce(unit.value->>'title', '') ~* '^(chương|chuong|chapter)[[:blank:]]*0*[0-9]+'
      or exists (
        select 1 from jsonb_object_keys(
          case when jsonb_typeof(unit.value) = 'object' then unit.value else '{}'::jsonb end
        ) field(key)
        where lower(regexp_replace(field.key, '[^a-z0-9]', '', 'gi')) = any(array[
          'chapter', 'chapterid', 'chapternumber', 'chapterboundary',
          'chapters', 'chapterlist', 'chaptermap', 'chapteroutline'
        ])
      )
  ) or v_source.content_md ~* ('(^|' || chr(10) || ')[[:blank:]]*#{1,6}[[:blank:]]*(chương|chuong|chapter)[[:blank:]]*0*[0-9]+') then
    raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
  end if;
end;
$$;

revoke execute on function public.assert_ai_chapter_map_source(uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.assert_ai_chapter_map_source_before_arc_role_guard(uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.assert_ai_chapter_map_source_before_arc_role_guard(uuid, uuid)
      from service_role;
    grant execute on function public.assert_ai_chapter_map_source(uuid, uuid)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
