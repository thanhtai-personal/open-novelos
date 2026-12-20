-- A duplicate synced Draft source must not be resolved by revision order when
-- AI repairs the chapter graph. This changes the gate only, not story data.

alter function public.reconcile_ai_chapter_graph_from_draft(uuid, integer)
  rename to reconcile_ai_chapter_graph_from_draft_before_unique_owner;

create or replace function public.reconcile_ai_chapter_graph_from_draft(
  p_project_id uuid, p_target_chapter integer
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_draft_count integer;
begin
  -- The wrapped reconciliation uses the same project-first lock order.
  perform 1 from public.projects where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;

  select count(*)::integer into v_draft_count
  from public.story_documents
  where project_id = p_project_id
    and document_type = 'NOVEL_OS_DATA:CHAPTER_LIST_DRAFT'
    and metadata_json->>'sourcePath' = '.novelos/plans/chapter-list/draft.json'
    and sync_deleted_at is null;
  if v_draft_count > 1 then raise exception 'CHAPTER_GRAPH_DRAFT_AMBIGUOUS'; end if;

  return public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(
    p_project_id, p_target_chapter
  );
end;
$$;

revoke execute on function public.reconcile_ai_chapter_graph_from_draft(uuid, integer)
  from public, anon, authenticated;
revoke execute on function public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(uuid, integer)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.reconcile_ai_chapter_graph_from_draft_before_unique_owner(uuid, integer)
      from service_role;
    grant execute on function public.reconcile_ai_chapter_graph_from_draft(uuid, integer)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
