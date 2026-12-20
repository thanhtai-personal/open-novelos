-- Indexed numeric ordinals allow true keyset paging without reading chapter prose.
-- This generated index does not mutate narrative sources or their active versions.
create or replace function public.novelos_timeline_chapter_number(p_metadata jsonb, p_title text)
returns integer language sql immutable set search_path = public as $$
  select case
    when (p_metadata->>'chapterNumber') ~ '^[1-9][0-9]{0,6}$'
      then (p_metadata->>'chapterNumber')::integer
    when (p_metadata->>'chapter') ~ '^[1-9][0-9]{0,6}$'
      then (p_metadata->>'chapter')::integer
    else nullif(coalesce(
      substring(coalesce(p_metadata->>'sourcePath', '') from '(?i)(?:chapter|chuong|chương)[-_[:space:]]*([0-9]{1,7})'),
      substring(coalesce(p_title, '') from '(?i)(?:chapter|chuong|chương)[-_[:space:]]*([0-9]{1,7})'),
      substring(coalesce(p_metadata->>'sourcePath', '') from '(?i)^manuscript/(?:raw|drafts|ready|approved)/(?:[^/]+/)*([0-9]{1,7})(?:[-_.][^/]*)?$')
    ), '')::integer
  end;
$$;

alter table public.story_documents
  add column if not exists timeline_chapter_number integer
  generated always as (
    case when document_type in ('CHAPTER', 'CHAPTER_OUTLINE')
      then public.novelos_timeline_chapter_number(metadata_json, title)
      else null end
  ) stored;

create index if not exists idx_story_documents_timeline_keyset
  on public.story_documents(project_id, timeline_chapter_number desc, id)
  where sync_deleted_at is null
    and document_type in ('CHAPTER', 'CHAPTER_OUTLINE')
    and timeline_chapter_number is not null;

-- Return a metadata-only navigation summary or a single chapter's full
-- checkpoint. The legacy JSON remains the sole source of truth.
create or replace function public.novelos_cloud_timeline_checkpoint(
  p_project_id uuid,
  p_chapter integer default null,
  p_numbers integer[] default null
) returns jsonb language sql stable security invoker
set search_path = public as $$
  select jsonb_build_object('chapters', coalesce(jsonb_agg(
    case when p_chapter is not null then chapter.value else jsonb_build_object(
      'chapter', chapter.value->'chapter',
      'chapterId', chapter.value->'chapterId',
      'chapterVersionId', chapter.value->'chapterVersionId',
      'sourceStatus', chapter.value->'sourceStatus',
      'projectionStatus', chapter.value->'projectionStatus',
      'hasStaleProjections', exists (
        select 1 from jsonb_array_elements(
          case when jsonb_typeof(chapter.value->'projections') = 'array'
            then chapter.value->'projections' else '[]'::jsonb end
        ) as projection(value)
        where projection.value->>'stale' = 'true'
      )
    ) end
  ), '[]'::jsonb))
  from public.story_documents owner
  join public.story_document_versions version
    on version.id = owner.current_active_version_id
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(version.content_json->'chapters') = 'array'
      then version.content_json->'chapters' else '[]'::jsonb end
  ) as chapter(value)
  where owner.project_id = p_project_id
    and owner.document_type = 'NOVEL_OS_DATA:CHAPTER_STATE_TIMELINE'
    and owner.sync_deleted_at is null
    and (p_chapter is null or chapter.value->>'chapter' = p_chapter::text)
    and (p_numbers is null or chapter.value->>'chapter' = any(p_numbers::text[]));
$$;

revoke execute on function public.novelos_cloud_timeline_checkpoint(uuid, integer, integer[])
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.novelos_cloud_timeline_checkpoint(uuid, integer, integer[])
      to service_role;
  end if;
end;
$$;

-- Return only the earliest invalid dependency boundary. This preserves
-- downstream stale propagation without transmitting the full history.
create or replace function public.novelos_cloud_timeline_first_invalid(p_project_id uuid)
returns integer language sql stable security invoker
set search_path = public as $$
  with checkpoint as (
    select
      (point.value->>'chapter')::integer as chapter,
      point.value->>'chapterId' as chapter_id,
      point.value->>'chapterVersionId' as chapter_version_id,
      point.value->>'sourceStatus' as source_status,
      point.value->>'projectionStatus' as projection_status,
      point.value->>'sourceHash' as source_hash,
      point.value->'sourceFiles' as source_files,
      exists (
        select 1 from jsonb_array_elements(
          case when jsonb_typeof(point.value->'projections') = 'array'
            then point.value->'projections' else '[]'::jsonb end
        ) as projection(value)
        where projection.value->>'stale' = 'true'
      ) as has_stale_projection
    from public.story_documents owner
    join public.story_document_versions version
      on version.id = owner.current_active_version_id
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(version.content_json->'chapters') = 'array'
        then version.content_json->'chapters' else '[]'::jsonb end
    ) as point(value)
    where owner.project_id = p_project_id
      and owner.document_type = 'NOVEL_OS_DATA:CHAPTER_STATE_TIMELINE'
      and owner.sync_deleted_at is null
      and point.value->>'chapter' ~ '^[1-9][0-9]{0,6}$'
  ),
  written as (
    select distinct on (owner.timeline_chapter_number)
      owner.timeline_chapter_number as chapter,
      owner.id::text as chapter_id,
      active_version.id::text as chapter_version_id,
      active_version.content_json->>'timelineSourceHash' as source_hash,
      owner.metadata_json->>'sourcePath' as source_path,
      case when active_version.version_kind = 'RAW' then 'raw'
        else lower(coalesce(owner.metadata_json->>'sourceLifecycle', active_version.status)) end as source_status
    from public.story_documents owner
    join lateral (
      select version.*
      from public.story_document_versions version
      where version.id in (
        owner.current_active_version_id,
        owner.current_raw_version_id,
        owner.current_approved_version_id
      ) and (
        (version.id = owner.current_active_version_id
          and version.status in ('APPROVED', 'PUBLISHED'))
        or (version.id = owner.current_approved_version_id
          and version.status = 'APPROVED' and version.version_kind = 'APPROVED')
        or (version.id = owner.current_raw_version_id
          and version.status = 'RAW' and version.version_kind = 'RAW')
      )
      order by version.version_number desc,
        case version.status when 'PUBLISHED' then 5 when 'APPROVED' then 4 when 'RAW' then 1 else 0 end desc
      limit 1
    ) active_version on true
    where owner.project_id = p_project_id
      and owner.document_type = 'CHAPTER'
      and owner.sync_deleted_at is null
      and owner.timeline_chapter_number is not null
    order by owner.timeline_chapter_number, active_version.version_number desc,
      case active_version.status when 'PUBLISHED' then 5 when 'APPROVED' then 4 when 'RAW' then 1 else 0 end desc,
      owner.id
  ),
  invalid as (
    select checkpoint.chapter
    from checkpoint
    left join written on written.chapter = checkpoint.chapter
    where coalesce(checkpoint.source_status, '') <> 'planned'
      and (
        written.chapter_id is distinct from checkpoint.chapter_id
        or (
          written.chapter_version_id is distinct from checkpoint.chapter_version_id
          and not (
            checkpoint.chapter_version_id is null
            and coalesce(checkpoint.source_hash, '') <> ''
            and checkpoint.source_hash = written.source_hash
            and checkpoint.source_status = written.source_status
            and checkpoint.source_files = jsonb_build_array(written.source_path)
          )
        )
        or checkpoint.projection_status is distinct from 'current'
        or checkpoint.has_stale_projection
      )
    union all
    select written.chapter
    from written
    where not exists (select 1 from checkpoint where checkpoint.chapter = written.chapter)
  )
  select min(chapter) from invalid;
$$;

revoke execute on function public.novelos_cloud_timeline_first_invalid(uuid)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.novelos_cloud_timeline_first_invalid(uuid)
      to service_role;
  end if;
end;
$$;
