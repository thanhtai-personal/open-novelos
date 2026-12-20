-- Continuing an author's unfinished Working chapter requires the synced Draft
-- chapter list. A pre-existing target node alone cannot prove that the other
-- chapter nodes and links have been restored. Cloud-only AI drafts retain the
-- existing graph preflight. This migration does not change story data.
create or replace function public.reconcile_ai_author_chapter_graph_from_draft(
  p_project_id uuid, p_target_chapter integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  -- Match the project-first lock order of the graph reconciliation function.
  perform 1 from public.projects where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;

  perform 1 from public.story_documents draft
  join public.story_document_versions version_row
    on version_row.id = draft.current_active_version_id
   and version_row.document_id = draft.id
  where draft.project_id = p_project_id
    and draft.document_type = 'NOVEL_OS_DATA:CHAPTER_LIST_DRAFT'
    and draft.metadata_json->>'sourcePath' = '.novelos/plans/chapter-list/draft.json'
    and draft.sync_deleted_at is null
    and version_row.status in ('APPROVED', 'PUBLISHED')
    and pg_catalog.jsonb_typeof(version_row.content_json->'rows') = 'array'
  for share of draft, version_row;
  if not found then raise exception 'CHAPTER_GRAPH_DRAFT_REQUIRED'; end if;

  return public.reconcile_ai_chapter_graph_from_draft(p_project_id, p_target_chapter);
end;
$$;

revoke execute on function public.reconcile_ai_author_chapter_graph_from_draft(uuid, integer)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.reconcile_ai_author_chapter_graph_from_draft(uuid, integer)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
