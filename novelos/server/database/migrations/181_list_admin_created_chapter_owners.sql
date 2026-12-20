-- LV0 (no current chapter map) chapter inventory previously listed only
-- chapters created by importStoryChapters (metadata importSourceId). Chapters
-- created in the admin editor or pushed from a Local workspace were readable
-- in admin but invisible to the author MCP, so they could not be linked to the
-- Story Graph. Admit any live CHAPTER owner with a numbered identity and a
-- current version pointer. Signature and grants are unchanged.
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
    and d.sync_deleted_at is null
    and d.timeline_chapter_number is not null
    and (d.metadata_json ? 'importSourceId'
      or d.current_active_version_id is not null
      or d.current_raw_version_id is not null
      or d.current_public_version_id is not null
      or d.current_author_view_version_id is not null)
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

revoke all on function public.novelos_mcp_page_imported_chapters(uuid,text,integer,integer,boolean)
  from public, anon, authenticated;
grant execute on function public.novelos_mcp_page_imported_chapters(uuid,text,integer,integer,boolean)
  to service_role;

notify pgrst, 'reload schema';
