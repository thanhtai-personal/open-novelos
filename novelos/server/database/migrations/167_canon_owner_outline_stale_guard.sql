-- P0 #419: canon/entity edits must not silently invalidate approved outlines.
-- Owner changes are reported as advisory to the author, not converted to STALE.
-- Author-directed impact reviews determine whether a specific outline needs revision.
create or replace function public.mark_story_workflow_downstream_stale(
  p_project_id uuid,
  p_source_document_id uuid,
  p_source_kind text,
  p_source_depth integer default 1
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  -- An unrelated owner edit must never deactivate an already reviewed L1/L2.
  -- Even a related owner edit requires semantic impact review and author decision.
  if p_source_kind = 'OWNER' then
    return;
  end if;

  update public.story_document_versions v
  set status = 'STALE'
  from public.story_documents d
  where d.project_id = p_project_id
    and d.id = v.document_id
    and (p_source_document_id is null or d.id <> p_source_document_id)
    and d.current_active_version_id = v.id
    and v.status not in ('STALE', 'SUPERSEDED', 'REJECTED', 'APPROVED', 'PUBLIC')
    and (
      (p_source_kind = 'OUTLINE' and (
          (d.document_type in ('ARC_OUTLINE', 'CHAPTER_OUTLINE')
           and public.story_workflow_outline_depth(d.metadata_json, v.content_json) > greatest(p_source_depth, 1))
          or d.document_type like 'CHAPTER_LIST%'
          or d.document_type in ('SCENE_PLAN', 'PUBLICATION_PACKAGE')
          or (d.document_type = 'CHAPTER' and v.status in ('RAW','DRAFT','PENDING_REVIEW'))
      ))
      or (p_source_kind = 'CHAPTER_MAP' and (
          d.document_type in ('SCENE_PLAN','PUBLICATION_PACKAGE')
          or (d.document_type = 'CHAPTER' and v.status in ('RAW','DRAFT','PENDING_REVIEW'))
      ))
      or (p_source_kind = 'PROSE' and d.document_type = 'PUBLICATION_PACKAGE')
    );
end;
$$;

revoke all on function public.mark_story_workflow_downstream_stale(uuid,uuid,text,integer)
  from public, anon, authenticated;

notify pgrst, 'reload schema';
