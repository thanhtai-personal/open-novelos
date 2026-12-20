-- Delegated chapter approval follows the exact CURRENT arc named by each
-- approved chapter map. A different current arc's priority cannot replace it.
-- Existing story rows and direct author approvals are not changed.

create or replace function public.ai_arc_outline_role_is_valid(
  p_content_json jsonb, p_content_md text
) returns boolean language plpgsql stable set search_path = public as $$
declare
  v_content jsonb := case when jsonb_typeof(p_content_json) = 'object'
    then p_content_json else '{}'::jsonb end;
  v_units jsonb;
begin
  v_units := case when jsonb_typeof(v_content->'outlineUnits') = 'array'
    then v_content->'outlineUnits' else '[]'::jsonb end;
  return not (
    exists (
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
    ) or coalesce(p_content_md, '') ~* ('(^|' || chr(10) || ')[[:blank:]]*#{1,6}[[:blank:]]*(chương|chuong|chapter)[[:blank:]]*0*[0-9]+')
  );
end;
$$;

create or replace function public.guard_delegated_ai_chapter_lineage()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_source_version public.story_document_versions;
  v_target_chapter integer;
  v_source_level integer;
  v_level_key text;
  v_stable_ids jsonb;
  v_stable_id text;
  v_matches integer;
  v_has_chapter_map boolean := false;
  v_map_source_version_id text;
  v_source_reference text;
  v_candidate record;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' then return new; end if;
  select * into v_document from public.story_documents
    where id = new.target_id and project_id = new.project_id;
  if not found or v_document.document_type <> 'CHAPTER' then return new; end if;
  select * into v_raw from public.story_document_versions
    where id = new.target_version_id and document_id = v_document.id;
  if not found or v_raw.version_kind <> 'RAW' then
    raise exception 'CHAPTER_RAW_VERSION_REQUIRED';
  end if;
  v_target_chapter := public.ai_positive_chapter_number(
    coalesce(v_raw.proposal_metadata_json->>'chapterNumber',
      v_document.metadata_json->>'chapterNumber')
  );
  if v_target_chapter is null
     or jsonb_typeof(v_raw.content_json->'outlineLineage') is distinct from 'object'
     or v_raw.content_json->'outlineLineage' = '{}'::jsonb then
    raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
  end if;

  for v_level_key, v_stable_ids in
    select key, value from jsonb_each(v_raw.content_json->'outlineLineage')
  loop
    if v_level_key !~ '^level[1-7]$'
       or jsonb_typeof(v_stable_ids) is distinct from 'array'
       or jsonb_array_length(v_stable_ids) = 0 then
      raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
    end if;
    if exists (
      select 1 from jsonb_array_elements(v_stable_ids) item(value)
      where jsonb_typeof(item.value) is distinct from 'string'
    ) then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;

    for v_stable_id in select value from jsonb_array_elements_text(v_stable_ids)
    loop
      if btrim(v_stable_id) = '' then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
      v_matches := 0;
      for v_candidate in
        select outline_document.document_type, outline_document.metadata_json,
          outline_version.content_json, outline_version.content_md
        from public.story_documents outline_document
        join public.story_document_versions outline_version
          on outline_document.current_active_version_id = outline_version.id
         and outline_version.document_id = outline_document.id
        where outline_document.project_id = new.project_id
          and outline_document.sync_deleted_at is null
          and outline_document.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
          and outline_version.status = 'APPROVED'
          and upper(coalesce(outline_document.metadata_json->>'sourceAuthority', ''))
            not in ('ARCHIVE', 'REFERENCE')
          and upper(coalesce(outline_document.metadata_json->>'workflowStatus',
            outline_document.metadata_json->>'artifactStatus',
            outline_document.metadata_json->>'status', ''))
            not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
          and upper(coalesce(outline_document.metadata_json->>'sourceLifecycle',
            outline_document.metadata_json->>'lifecycleStatus', ''))
            not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
          and upper(coalesce(outline_document.metadata_json->>'artifactRole',
            outline_document.metadata_json->>'role',
            outline_document.metadata_json->>'sourceKind', ''))
            not in ('BUG', 'TEST', 'BASE')
          and outline_document.metadata_json->>'stale' is distinct from 'true'
          and outline_document.metadata_json->>'deprecated' is distinct from 'true'
          and outline_document.metadata_json->>'superseded' is distinct from 'true'
          and lower(replace(coalesce(outline_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
            !~ '^canon/05-dan-y/(.*/)?bug_base[.]md$'
          and lower(replace(coalesce(outline_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
            !~ '^canon/06-danh-sach-chuong/(.*/)?readme[.]md$'
          and outline_version.content_json->>'resolutionLevel' = substring(v_level_key from 6)
          and exists (
            select 1 from jsonb_array_elements(
              case when jsonb_typeof(outline_version.content_json->'outlineUnits') = 'array'
                then outline_version.content_json->'outlineUnits' else '[]'::jsonb end
            ) unit(value)
            where unit.value->>'stableId' = v_stable_id
          )
        for share of outline_document, outline_version
      loop
        v_matches := v_matches + 1;
        if v_candidate.document_type = 'ARC_OUTLINE'
           and not public.ai_arc_outline_role_is_valid(
             v_candidate.content_json, v_candidate.content_md) then
          raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
        end if;
        if v_candidate.document_type = 'CHAPTER_OUTLINE' then
          v_has_chapter_map := true;
          v_map_source_version_id := coalesce(
            nullif(btrim(v_candidate.content_json->>'sourceOutlineVersionId'), ''),
            nullif(btrim(v_candidate.metadata_json->>'sourceOutlineVersionId'), ''),
            nullif(btrim(v_candidate.content_json->>'outlineVersionId'), ''),
            nullif(btrim(v_candidate.metadata_json->>'outlineVersionId'), '')
          );
          if v_map_source_version_id is null
             or coalesce(v_candidate.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          foreach v_source_reference in array array[
            v_candidate.content_json->>'sourceOutlineVersionId',
            v_candidate.metadata_json->>'sourceOutlineVersionId',
            v_candidate.content_json->>'outlineVersionId',
            v_candidate.metadata_json->>'outlineVersionId'
          ] loop
            if nullif(btrim(v_source_reference), '') is not null
               and btrim(v_source_reference) <> v_map_source_version_id then
              raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
            end if;
          end loop;

          select source_version.* into v_source_version
          from public.story_documents source_document
          join public.story_document_versions source_version
            on source_version.document_id = source_document.id
           and source_document.current_active_version_id = source_version.id
          where source_document.project_id = new.project_id
            and source_document.document_type = 'ARC_OUTLINE'
            and source_document.sync_deleted_at is null
            and source_version.id::text = v_map_source_version_id
            and source_version.status = 'APPROVED'
            and upper(coalesce(source_document.metadata_json->>'sourceAuthority', ''))
              not in ('ARCHIVE', 'REFERENCE')
            and upper(coalesce(source_document.metadata_json->>'workflowStatus',
              source_document.metadata_json->>'artifactStatus',
              source_document.metadata_json->>'status', ''))
              not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
            and upper(coalesce(source_document.metadata_json->>'sourceLifecycle',
              source_document.metadata_json->>'lifecycleStatus', ''))
              not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
            and upper(coalesce(source_document.metadata_json->>'artifactRole',
              source_document.metadata_json->>'role',
              source_document.metadata_json->>'sourceKind', ''))
              not in ('BUG', 'TEST', 'BASE')
            and source_document.metadata_json->>'stale' is distinct from 'true'
            and source_document.metadata_json->>'deprecated' is distinct from 'true'
            and source_document.metadata_json->>'superseded' is distinct from 'true'
            and lower(replace(coalesce(source_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
              !~ '^canon/05-dan-y/(.*/)?bug_base[.]md$'
          for share of source_document, source_version;
          if not found or coalesce(v_source_version.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          v_source_level := (v_source_version.content_json->>'resolutionLevel')::integer;
          if (v_candidate.content_json->>'resolutionLevel')::integer <= v_source_level then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          if not public.ai_arc_outline_role_is_valid(
            v_source_version.content_json, v_source_version.content_md) then
            raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
          end if;
          if not public.ai_chapter_map_unit_bound_to_chapter(
            v_candidate.content_json, v_candidate.metadata_json,
            v_candidate.content_md, v_stable_id, v_target_chapter
          ) then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
        end if;
      end loop;
      if v_matches <> 1 then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
    end loop;
  end loop;
  if not v_has_chapter_map then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
  return new;
end;
$$;

revoke execute on function public.ai_arc_outline_role_is_valid(jsonb, text)
  from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_lineage()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
