-- Recheck AI chapter lineage against CURRENT approved outline units when a
-- delegated approval promotes Raw. This catches older pending Raw versions
-- created before the proposal-side chapter binding guard existed.
-- Direct author approval and existing story rows are unchanged.

create or replace function public.ai_positive_chapter_number(p_value text)
returns integer language plpgsql immutable strict set search_path = public as $$
declare
  v_number bigint;
begin
  if p_value !~ '^[0-9]{1,9}$' then return null; end if;
  v_number := p_value::bigint;
  if v_number < 1 or v_number > 2147483647 then return null; end if;
  return v_number::integer;
end;
$$;

create or replace function public.ai_chapter_map_unit_bound_to_chapter(
  p_content_json jsonb, p_metadata_json jsonb, p_content_md text,
  p_stable_id text, p_chapter integer
) returns boolean
language plpgsql stable set search_path = public as $$
declare
  v_unit jsonb;
  v_row jsonb;
  v_extra text;
  v_match text[];
  v_row_ids text[];
  v_source_path text;
  v_lines text[];
  v_header_cells text[];
  v_row_cells text[];
  v_line_index integer;
  v_row_index integer;
  v_cell_index integer;
  v_chapter_column integer;
  v_header text;
  v_chapter integer;
  v_chapters integer[] := array[]::integer[];
  v_unit_bindings boolean := false;
  v_unit_match boolean := false;
  v_row_bindings boolean := false;
  v_row_match boolean := false;
  v_distinct_chapters integer;
begin
  v_chapters := array_remove(array[
    public.ai_positive_chapter_number(p_metadata_json->>'chapterNumber'),
    public.ai_positive_chapter_number(p_content_json->>'chapterNumber'),
    public.ai_positive_chapter_number(p_content_json->>'chapter')
  ], null);

  for v_unit in select value from jsonb_array_elements(
    case when jsonb_typeof(p_content_json->'outlineUnits') = 'array'
      then p_content_json->'outlineUnits' else '[]'::jsonb end
  ) loop
    v_chapter := public.ai_positive_chapter_number(
      coalesce(v_unit->>'chapterNumber', v_unit->>'chapter')
    );
    if v_chapter is not null then
      v_unit_bindings := true;
      if v_unit->>'stableId' = p_stable_id and v_chapter = p_chapter then
        v_unit_match := true;
      end if;
    end if;
  end loop;

  for v_row in
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'rows') = 'array'
        then p_content_json->'rows' else '[]'::jsonb end
    )
    union all
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'chapters') = 'array'
        then p_content_json->'chapters' else '[]'::jsonb end
    )
    union all
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'chapterMap') = 'array'
        then p_content_json->'chapterMap' else '[]'::jsonb end
    )
    union all
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'chapterMap'->'rows') = 'array'
        then p_content_json->'chapterMap'->'rows' else '[]'::jsonb end
    )
  loop
    v_chapter := public.ai_positive_chapter_number(
      coalesce(v_row->>'chapterNumber', v_row->>'chapter')
    );
    if v_chapter is not null then
      v_chapters := array_append(v_chapters, v_chapter);
    end if;
    v_row_ids := array_remove(array[
      nullif(btrim(v_row->>'stableId'), ''),
      nullif(btrim(v_row->>'outlineStableId'), ''),
      nullif(btrim(v_row->>'outlineUnitStableId'), '')
    ], null);
    if jsonb_typeof(v_row->'outlineUnitStableIds') = 'array' then
      for v_extra in select value from jsonb_array_elements_text(v_row->'outlineUnitStableIds')
      loop
        if btrim(v_extra) <> '' then v_row_ids := array_append(v_row_ids, btrim(v_extra)); end if;
      end loop;
    end if;
    if coalesce(array_length(v_row_ids, 1), 0) > 0 then
      v_row_bindings := true;
      if v_chapter = p_chapter and p_stable_id = any(v_row_ids) then
        v_row_match := true;
      end if;
    end if;
  end loop;

  if v_unit_bindings or v_row_bindings then
    return (not v_unit_bindings or v_unit_match)
      and (not v_row_bindings or v_row_match);
  end if;

  -- A one-chapter map may own all its units without individual bindings.
  -- Multi-chapter maps must bind every referenced unit explicitly.
  for v_match in select regexp_matches(
    coalesce(p_content_md, ''),
    '^#{2,5}[[:blank:]]+(chương|chapter)[[:blank:]]+0*([0-9]{1,5})([^0-9]|$)',
    'gim'
  ) loop
    v_chapter := public.ai_positive_chapter_number(v_match[2]);
    if v_chapter is not null then v_chapters := array_append(v_chapters, v_chapter); end if;
  end loop;
  v_source_path := lower(replace(coalesce(p_metadata_json->>'sourcePath', ''), chr(92), '/'));
  if v_source_path ~ '^canon/06-danh-sach-chuong/' then
    v_match := regexp_match(
      reverse(split_part(reverse(v_source_path), '/', 1)),
      '(^|[_-])0*([0-9]{1,5})([_-]|[.]md$)', 'i'
    );
    if v_match is not null then
      v_chapter := public.ai_positive_chapter_number(v_match[2]);
      if v_chapter is not null then v_chapters := array_append(v_chapters, v_chapter); end if;
    end if;
  end if;
  v_lines := regexp_split_to_array(coalesce(p_content_md, ''), E'\r?\n');
  if coalesce(array_length(v_lines, 1), 0) >= 2 then
    for v_line_index in 1..array_length(v_lines, 1) - 1 loop
      if v_lines[v_line_index] !~ '^[[:space:]]*[|]'
         or v_lines[v_line_index + 1] !~ '^[[:space:]]*[|]?[[:space:]]*[:]?-{3,}' then
        continue;
      end if;
      v_header_cells := string_to_array(trim(both '|' from btrim(v_lines[v_line_index])), '|');
      v_chapter_column := null;
      for v_cell_index in 1..coalesce(array_length(v_header_cells, 1), 0) loop
        v_header := lower(regexp_replace(btrim(v_header_cells[v_cell_index]),
          '[[:space:]*_]+', '', 'g'));
        if v_header in ('chương', 'chuong', 'chapter', 'stt') then
          v_chapter_column := v_cell_index;
          exit;
        end if;
      end loop;
      if v_chapter_column is null then continue; end if;
      for v_row_index in v_line_index + 2..array_length(v_lines, 1) loop
        exit when v_lines[v_row_index] !~ '^[[:space:]]*[|]';
        v_row_cells := string_to_array(trim(both '|' from btrim(v_lines[v_row_index])), '|');
        v_match := regexp_match(coalesce(v_row_cells[v_chapter_column], ''), '([0-9]{1,5})');
        if v_match is not null then
          v_chapter := public.ai_positive_chapter_number(v_match[1]);
          if v_chapter is not null then v_chapters := array_append(v_chapters, v_chapter); end if;
        end if;
      end loop;
    end loop;
  end if;
  select count(distinct chapter.value)::integer into v_distinct_chapters
  from unnest(v_chapters) chapter(value);
  return v_distinct_chapters = 1 and p_chapter = any(v_chapters);
end;
$$;

create or replace function public.guard_delegated_ai_chapter_lineage()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_target_chapter integer;
  v_level_key text;
  v_stable_ids jsonb;
  v_stable_id text;
  v_matches integer;
  v_has_chapter_map boolean := false;
  v_current_arc_version_id text;
  v_current_arc_level integer;
  v_current_arc_status text;
  v_current_arc_content jsonb;
  v_current_arc_md text;
  v_current_arc_units jsonb;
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
     or jsonb_typeof(v_raw.content_json->'outlineLineage') is distinct from 'object' then
    raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
  end if;
  if v_raw.content_json->'outlineLineage' = '{}'::jsonb then
    raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
  end if;

  -- The map must still follow the same CURRENT arc selected for AI prose.
  -- A current pointer on an older map alone does not make its arc source current.
  select outline_version.id::text,
    case when coalesce(outline_version.content_json->>'resolutionLevel',
      outline_document.metadata_json->>'resolutionLevel') ~ '^[1-7]$'
      then coalesce(outline_version.content_json->>'resolutionLevel',
        outline_document.metadata_json->>'resolutionLevel')::integer else 1 end,
    outline_version.status, outline_version.content_json, outline_version.content_md
    into v_current_arc_version_id, v_current_arc_level, v_current_arc_status,
      v_current_arc_content, v_current_arc_md
  from public.story_documents outline_document
  join public.story_document_versions outline_version
    on outline_version.id = outline_document.current_active_version_id
   and outline_version.document_id = outline_document.id
  where outline_document.project_id = new.project_id
    and outline_document.document_type = 'ARC_OUTLINE'
    and outline_document.sync_deleted_at is null
    and outline_version.status not in
      ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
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
  order by
    case when coalesce(outline_document.metadata_json->>'outlinePriority',
      outline_document.metadata_json->>'priority', '0') ~ '^-?[0-9]{1,12}([.][0-9]{1,6})?$'
      then coalesce(outline_document.metadata_json->>'outlinePriority',
        outline_document.metadata_json->>'priority', '0')::numeric else 0 end desc,
    case when coalesce(outline_version.content_json->>'resolutionLevel',
      outline_document.metadata_json->>'resolutionLevel') ~ '^[1-7]$'
      then coalesce(outline_version.content_json->>'resolutionLevel',
        outline_document.metadata_json->>'resolutionLevel')::integer else 1 end desc,
    outline_version.version_number desc
  limit 1;
  if v_current_arc_version_id is null or v_current_arc_status is distinct from 'APPROVED' then
    raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
  end if;
  v_current_arc_content := case when jsonb_typeof(v_current_arc_content) = 'object'
    then v_current_arc_content else '{}'::jsonb end;
  v_current_arc_units := case when jsonb_typeof(v_current_arc_content->'outlineUnits') = 'array'
    then v_current_arc_content->'outlineUnits' else '[]'::jsonb end;
  if exists (
    select 1 from jsonb_object_keys(v_current_arc_content) field(key)
    where lower(regexp_replace(field.key, '[^a-z0-9]', '', 'gi')) = any(array[
      'chapter', 'chapterid', 'chapternumber', 'chapterboundary',
      'chapters', 'chapterlist', 'chaptermap', 'chapteroutline'
    ])
  ) or exists (
    select 1 from jsonb_array_elements(v_current_arc_units) unit(value)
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
  ) or v_current_arc_md ~* ('(^|' || chr(10) || ')[[:blank:]]*#{1,6}[[:blank:]]*(chương|chuong|chapter)[[:blank:]]*0*[0-9]+') then
    raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
  end if;

  for v_level_key, v_stable_ids in
    select key, value from jsonb_each(v_raw.content_json->'outlineLineage')
  loop
    if v_level_key !~ '^level[1-7]$'
       or jsonb_typeof(v_stable_ids) is distinct from 'array' then
      raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
    end if;
    if jsonb_array_length(v_stable_ids) = 0 then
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
      loop
        v_matches := v_matches + 1;
        if v_candidate.document_type = 'CHAPTER_OUTLINE' then
          v_has_chapter_map := true;
          v_map_source_version_id := coalesce(
            nullif(btrim(v_candidate.content_json->>'sourceOutlineVersionId'), ''),
            nullif(btrim(v_candidate.metadata_json->>'sourceOutlineVersionId'), ''),
            nullif(btrim(v_candidate.content_json->>'outlineVersionId'), ''),
            nullif(btrim(v_candidate.metadata_json->>'outlineVersionId'), '')
          );
          if v_map_source_version_id is distinct from v_current_arc_version_id
             or coalesce(v_candidate.content_json->>'resolutionLevel', '') !~ '^[1-7]$' then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          if (v_candidate.content_json->>'resolutionLevel')::integer <= v_current_arc_level then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
          foreach v_source_reference in array array[
            v_candidate.content_json->>'sourceOutlineVersionId',
            v_candidate.metadata_json->>'sourceOutlineVersionId',
            v_candidate.content_json->>'outlineVersionId',
            v_candidate.metadata_json->>'outlineVersionId'
          ] loop
            if nullif(btrim(v_source_reference), '') is not null
               and btrim(v_source_reference) <> v_current_arc_version_id then
              raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
            end if;
          end loop;
          if not public.ai_chapter_map_unit_bound_to_chapter(
            v_candidate.content_json, v_candidate.metadata_json,
            v_candidate.content_md, v_stable_id, v_target_chapter
          ) then
            raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE';
          end if;
        end if;
      end loop;
      if v_matches <> 1 then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
    end loop;
  end loop;
  if not v_has_chapter_map then raise exception 'INVALID_CHAPTER_OUTLINE_LINEAGE'; end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_chapter_lineage on public.review_items;
create trigger guard_delegated_ai_chapter_lineage
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_chapter_lineage();

revoke execute on function public.ai_positive_chapter_number(text)
  from public, anon, authenticated;
revoke execute on function public.ai_chapter_map_unit_bound_to_chapter(jsonb, jsonb, text, text, integer)
  from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_lineage()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
