-- Chapter inventory is an owner index, not a content-version selector.
-- The CHAPTER document owns a group of versions; getStoryDocument(CURRENT)
-- resolves editor Active -> current Public -> latest RAW within that group.
-- Keep p_status in the RPC signature for deployed-client compatibility, but
-- intentionally do not filter chapter owners by any one version's status.
create or replace function public.novelos_mcp_page_current_chapters(
  p_project_id uuid,
  p_chapter_numbers integer[],
  p_status text default null,
  p_page integer default 1,
  p_page_size integer default 20,
  p_desc boolean default false
)
returns jsonb language sql stable security invoker set search_path = public as $$
with candidates as (
  select d.id, d.slug, d.title, d.metadata_json,
    d.timeline_chapter_number as chapter_number
  from public.story_documents d
  where d.project_id = p_project_id and d.document_type = 'CHAPTER'
    and d.sync_deleted_at is null and d.timeline_chapter_number is not null
    and (d.timeline_chapter_number = any(coalesce(p_chapter_numbers, '{}'::integer[]))
      or d.metadata_json ? 'importSourceId')
), ordered as (
  select candidates.*,
    row_number() over (
      order by case when p_desc then -chapter_number else chapter_number end asc,
        title asc, id asc
    ) as result_rank
  from candidates
)
select jsonb_build_object(
  'rows', coalesce((
    select jsonb_agg(to_jsonb(item) - 'result_rank' order by item.result_rank)
    from ordered item
    where item.result_rank > (greatest(p_page, 1) - 1) * least(greatest(p_page_size, 1), 50)
      and item.result_rank <= greatest(p_page, 1) * least(greatest(p_page_size, 1), 50)
  ), '[]'::jsonb),
  'total', (select count(*) from candidates)
);
$$;

create or replace function public.novelos_mcp_page_imported_chapters(
  p_project_id uuid,
  p_status text default null,
  p_page integer default 1,
  p_page_size integer default 20,
  p_desc boolean default false
)
returns jsonb language sql stable security invoker set search_path = public as $$
with candidates as (
  select d.id, d.slug, d.title, d.metadata_json,
    d.timeline_chapter_number as chapter_number
  from public.story_documents d
  where d.project_id = p_project_id and d.document_type = 'CHAPTER'
    and d.sync_deleted_at is null and d.metadata_json ? 'importSourceId'
    and d.timeline_chapter_number is not null
), ordered as (
  select candidates.*,
    row_number() over (
      order by case when p_desc then -chapter_number else chapter_number end asc, id asc
    ) as result_rank
  from candidates
)
select jsonb_build_object(
  'rows', coalesce((
    select jsonb_agg(to_jsonb(item) - 'result_rank' order by item.result_rank)
    from ordered item
    where item.result_rank > (greatest(p_page, 1) - 1) * least(greatest(p_page_size, 1), 50)
      and item.result_rank <= greatest(p_page, 1) * least(greatest(p_page_size, 1), 50)
  ), '[]'::jsonb),
  'total', (select count(*) from candidates)
);
$$;

revoke all on function public.novelos_mcp_page_current_chapters(uuid,integer[],text,integer,integer,boolean)
  from public, anon, authenticated;
revoke all on function public.novelos_mcp_page_imported_chapters(uuid,text,integer,integer,boolean)
  from public, anon, authenticated;
grant execute on function public.novelos_mcp_page_current_chapters(uuid,integer[],text,integer,integer,boolean)
  to service_role;
grant execute on function public.novelos_mcp_page_imported_chapters(uuid,text,integer,integer,boolean)
  to service_role;

notify pgrst, 'reload schema';
