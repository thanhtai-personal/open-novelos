-- Paginate only chapters belonging to CURRENT chapter-map numbers, never old
-- manuscript owners from earlier branches. Status filter applies before LIMIT.
create or replace function public.novelos_mcp_page_current_chapters(
  p_project_id uuid,
  p_chapter_numbers integer[],
  p_status text default null,
  p_page integer default 1,
  p_page_size integer default 20,
  p_desc boolean default false
)
returns jsonb
language sql stable security invoker
set search_path = public
as $$
with candidates as (
  select
    d.id, d.slug, d.title, d.metadata_json,
    v.version_number, v.status,
    case when jsonb_typeof(d.metadata_json->'chapterNumber') = 'number'
         then (d.metadata_json->>'chapterNumber')::integer else -1 end as chapter_number
  from public.story_documents d
  join public.story_document_versions v on v.id = d.current_active_version_id
  where d.project_id = p_project_id
    and d.document_type = 'CHAPTER'
    and d.sync_deleted_at is null
    and (p_status is null or upper(v.status) = upper(p_status))
),
filtered as (
  select * from candidates where chapter_number = any(p_chapter_numbers)
),
ordered as (
  select filtered.*,
    row_number() over (
      order by case when p_desc then -chapter_number else chapter_number end asc,
               title asc, id asc
    ) as result_rank
  from filtered
)
select jsonb_build_object(
  'rows', coalesce((
    select jsonb_agg(to_jsonb(chapter_row) - 'result_rank' order by chapter_row.result_rank)
    from ordered chapter_row
    where chapter_row.result_rank > (greatest(p_page,1) - 1) * least(greatest(p_page_size,1),50)
      and chapter_row.result_rank <= greatest(p_page,1) * least(greatest(p_page_size,1),50)
  ), '[]'::jsonb),
  'total', (select count(*) from filtered)
);
$$;

revoke all on function public.novelos_mcp_page_current_chapters(uuid,integer[],text,integer,integer,boolean)
  from public, anon, authenticated;
grant execute on function public.novelos_mcp_page_current_chapters(uuid,integer[],text,integer,integer,boolean)
  to service_role;
