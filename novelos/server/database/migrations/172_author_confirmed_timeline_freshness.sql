-- A manuscript edit does not invalidate an author-confirmed chapter Timeline.
-- Only an explicit refresh may replace that checkpoint; owner replacement,
-- unresolved projection state, explicit stale flags, and missing checkpoints
-- remain visible as continuity gaps.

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
