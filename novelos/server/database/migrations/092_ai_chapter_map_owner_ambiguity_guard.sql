-- An AI must not pick one of two CURRENT approved chapter maps that both
-- claim the same chapter. Existing story rows and direct author approvals stay
-- untouched; this only rechecks delegated AI approval of a chapter Raw.

create or replace function public.ai_chapter_map_claims_chapter(
  p_content_json jsonb, p_metadata_json jsonb, p_content_md text,
  p_chapter integer
) returns boolean language plpgsql stable set search_path = public as $$
declare
  v_row jsonb;
  v_unit jsonb;
  v_match text[];
  v_lines text[];
  v_headers text[];
  v_cells text[];
  v_chapter_column integer;
  v_line integer;
  v_index integer;
  v_header text;
  v_source_path text;
begin
  if public.ai_positive_chapter_number(p_metadata_json->>'chapterNumber') = p_chapter
     or public.ai_positive_chapter_number(p_content_json->>'chapterNumber') = p_chapter
     or public.ai_positive_chapter_number(p_content_json->>'chapter') = p_chapter then
    return true;
  end if;

  for v_row in
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'rows') = 'array'
        then p_content_json->'rows' else '[]'::jsonb end)
    union all
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'chapters') = 'array'
        then p_content_json->'chapters' else '[]'::jsonb end)
    union all
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'chapterMap') = 'array'
        then p_content_json->'chapterMap' else '[]'::jsonb end)
    union all
    select value from jsonb_array_elements(
      case when jsonb_typeof(p_content_json->'chapterMap'->'rows') = 'array'
        then p_content_json->'chapterMap'->'rows' else '[]'::jsonb end)
  loop
    if public.ai_positive_chapter_number(
      coalesce(v_row->>'chapterNumber', v_row->>'chapter')
    ) = p_chapter then return true; end if;
  end loop;

  for v_unit in select value from jsonb_array_elements(
    case when jsonb_typeof(p_content_json->'outlineUnits') = 'array'
      then p_content_json->'outlineUnits' else '[]'::jsonb end)
  loop
    if nullif(btrim(v_unit->>'stableId'), '') is not null
       and public.ai_chapter_map_unit_bound_to_chapter(
         p_content_json, p_metadata_json, p_content_md,
         v_unit->>'stableId', p_chapter
       ) then return true; end if;
  end loop;

  for v_match in select regexp_matches(
    coalesce(p_content_md, ''),
    '^#{2,5}[[:blank:]]+(chương|chuong|chapter)[[:blank:]]+0*([0-9]{1,5})([^0-9]|$)',
    'gim')
  loop
    if public.ai_positive_chapter_number(v_match[2]) = p_chapter then return true; end if;
  end loop;

  v_source_path := lower(replace(coalesce(p_metadata_json->>'sourcePath', ''), chr(92), '/'));
  if v_source_path ~ '^canon/06-danh-sach-chuong/' then
    v_match := regexp_match(
      reverse(split_part(reverse(v_source_path), '/', 1)),
      '(^|[_-])0*([0-9]{1,5})([_-]|[.]md$)', 'i'
    );
    if v_match is not null
       and public.ai_positive_chapter_number(v_match[2]) = p_chapter then
      return true;
    end if;
  end if;

  -- Keep legacy Markdown chapter tables eligible for ambiguity detection.
  v_lines := regexp_split_to_array(coalesce(p_content_md, ''), E'\r?\n');
  if coalesce(array_length(v_lines, 1), 0) < 2 then return false; end if;
  for v_line in 1..array_length(v_lines, 1) - 1 loop
    if v_lines[v_line] !~ '^[[:space:]]*[|]'
       or v_lines[v_line + 1] !~ '^[[:space:]]*[|]?[[:space:]]*[:]?-{3,}' then
      continue;
    end if;
    v_headers := string_to_array(trim(both '|' from btrim(v_lines[v_line])), '|');
    v_chapter_column := null;
    for v_index in 1..coalesce(array_length(v_headers, 1), 0) loop
      v_header := lower(regexp_replace(btrim(v_headers[v_index]), '[[:space:]*_]+', '', 'g'));
      if v_header in ('chương', 'chuong', 'chapter', 'stt') then
        v_chapter_column := v_index;
        exit;
      end if;
    end loop;
    if v_chapter_column is null then continue; end if;
    for v_index in v_line + 2..array_length(v_lines, 1) loop
      exit when v_lines[v_index] !~ '^[[:space:]]*[|]';
      v_cells := string_to_array(trim(both '|' from btrim(v_lines[v_index])), '|');
      v_match := regexp_match(coalesce(v_cells[v_chapter_column], ''), '([0-9]{1,5})');
      if v_match is not null
         and public.ai_positive_chapter_number(v_match[1]) = p_chapter then
        return true;
      end if;
    end loop;
  end loop;
  return false;
end;
$$;

create or replace function public.guard_delegated_ai_chapter_map_uniqueness()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_chapter integer;
  v_arc_source text;
  v_map_count integer;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' then return new; end if;

  select * into v_document from public.story_documents
  where id = new.target_id and project_id = new.project_id;
  if not found or v_document.document_type <> 'CHAPTER' then return new; end if;
  select * into v_raw from public.story_document_versions
  where id = new.target_version_id and document_id = v_document.id;
  if not found or jsonb_typeof(v_raw.content_json->'outlineLineage') is distinct from 'object' then
    return new; -- The existing lineage guard rejects malformed or absent lineage.
  end if;
  v_chapter := public.ai_positive_chapter_number(coalesce(
    v_raw.proposal_metadata_json->>'chapterNumber',
    v_document.metadata_json->>'chapterNumber'
  ));
  if v_chapter is null then return new; end if;

  -- Resolve the arc source from the exact chapter-map unit cited by this Raw.
  -- The existing delegated lineage guard checks this source is the CURRENT arc.
  select coalesce(
    nullif(btrim(map_version.content_json->>'sourceOutlineVersionId'), ''),
    nullif(btrim(map_document.metadata_json->>'sourceOutlineVersionId'), ''),
    nullif(btrim(map_version.content_json->>'outlineVersionId'), ''),
    nullif(btrim(map_document.metadata_json->>'outlineVersionId'), '')
  ) into v_arc_source
  from public.story_documents map_document
  join public.story_document_versions map_version
    on map_version.id = map_document.current_active_version_id
   and map_version.document_id = map_document.id
  cross join lateral jsonb_each(v_raw.content_json->'outlineLineage') lineage(level_key, stable_ids)
  cross join lateral jsonb_array_elements_text(
    case when jsonb_typeof(lineage.stable_ids) = 'array'
      then lineage.stable_ids else '[]'::jsonb end
  ) cited(stable_id)
  where map_document.project_id = new.project_id
    and map_document.document_type = 'CHAPTER_OUTLINE'
    and map_document.sync_deleted_at is null
    and map_version.status = 'APPROVED'
    and lineage.level_key = 'level' || (map_version.content_json->>'resolutionLevel')
    and exists (
      select 1 from jsonb_array_elements(
        case when jsonb_typeof(map_version.content_json->'outlineUnits') = 'array'
          then map_version.content_json->'outlineUnits' else '[]'::jsonb end
      ) unit(value)
      where unit.value->>'stableId' = cited.stable_id
    )
    and public.ai_chapter_map_unit_bound_to_chapter(
      map_version.content_json, map_document.metadata_json,
      map_version.content_md, cited.stable_id, v_chapter
    )
  limit 1;
  if v_arc_source is null then return new; end if;

  select count(*)::integer into v_map_count
  from public.story_documents map_document
  join public.story_document_versions map_version
    on map_version.id = map_document.current_active_version_id
   and map_version.document_id = map_document.id
  where map_document.project_id = new.project_id
    and map_document.document_type = 'CHAPTER_OUTLINE'
    and map_document.sync_deleted_at is null
    and map_version.status = 'APPROVED'
    and upper(coalesce(map_document.metadata_json->>'sourceAuthority', ''))
      not in ('ARCHIVE', 'REFERENCE')
    and upper(coalesce(map_document.metadata_json->>'workflowStatus',
      map_document.metadata_json->>'artifactStatus',
      map_document.metadata_json->>'status', ''))
      not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
    and upper(coalesce(map_document.metadata_json->>'sourceLifecycle',
      map_document.metadata_json->>'lifecycleStatus', ''))
      not in ('STALE', 'OBSOLETE', 'DEPRECATED', 'SUPERSEDED', 'REJECTED')
    and upper(coalesce(map_document.metadata_json->>'artifactRole',
      map_document.metadata_json->>'role',
      map_document.metadata_json->>'sourceKind', ''))
      not in ('BUG', 'TEST', 'BASE')
    and map_document.metadata_json->>'stale' is distinct from 'true'
    and map_document.metadata_json->>'deprecated' is distinct from 'true'
    and map_document.metadata_json->>'superseded' is distinct from 'true'
    and lower(replace(coalesce(map_document.metadata_json->>'sourcePath', ''), chr(92), '/'))
      !~ '^canon/06-danh-sach-chuong/(.*/)?readme[.]md$'
    and v_arc_source = any(array[
      map_version.content_json->>'sourceOutlineVersionId',
      map_document.metadata_json->>'sourceOutlineVersionId',
      map_version.content_json->>'outlineVersionId',
      map_document.metadata_json->>'outlineVersionId'
    ])
    and not exists (
      select 1 from unnest(array[
        map_version.content_json->>'sourceOutlineVersionId',
        map_document.metadata_json->>'sourceOutlineVersionId',
        map_version.content_json->>'outlineVersionId',
        map_document.metadata_json->>'outlineVersionId'
      ]) source(version_id)
      where nullif(btrim(source.version_id), '') is not null
        and btrim(source.version_id) <> v_arc_source
    )
    and public.ai_chapter_map_claims_chapter(
      map_version.content_json, map_document.metadata_json,
      map_version.content_md, v_chapter
    );
  if v_map_count > 1 then raise exception 'AI_CHAPTER_MAP_OWNER_AMBIGUOUS'; end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_chapter_map_uniqueness on public.review_items;
create trigger guard_delegated_ai_chapter_map_uniqueness
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_chapter_map_uniqueness();

revoke execute on function public.ai_chapter_map_claims_chapter(jsonb, jsonb, text, integer)
  from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_map_uniqueness()
  from public, anon, authenticated;

notify pgrst, 'reload schema';
