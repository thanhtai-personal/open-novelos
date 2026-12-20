-- Activating an older Cloud document version changes the live owner state.
-- Issue a knowledge version in the same transaction so GPTs and caches cannot
-- keep treating the previously active owner as current.

create or replace function public.activate_story_document_version_from_author(
  p_project_id uuid,
  p_author_id uuid,
  p_sync_id uuid,
  p_version_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_document public.story_documents;
  v_current public.story_document_versions;
  v_selected public.story_document_versions;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;

  select *
  into v_document
  from public.story_documents
  where project_id = p_project_id
    and sync_id = p_sync_id
  for update;

  if v_document.id is null then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;

  select *
  into v_selected
  from public.story_document_versions
  where id = p_version_id
    and document_id = v_document.id
  for update;

  if v_selected.id is null then
    raise exception 'DOCUMENT_VERSION_NOT_FOUND';
  end if;

  if v_document.current_active_version_id is not null then
    select *
    into v_current
    from public.story_document_versions
    where id = v_document.current_active_version_id
      and document_id = v_document.id
    for update;
  end if;

  if v_current.id is not null and v_current.id <> v_selected.id then
    update public.story_document_versions
    set status = 'SUPERSEDED'
    where id = v_current.id
      and status in ('APPROVED', 'PUBLISHED');
  end if;

  update public.story_document_versions
  set status = 'APPROVED'
  where id = v_selected.id
  returning * into v_selected;

  update public.story_documents
  set current_active_version_id = v_selected.id,
      sync_deleted_at = null
  where id = v_document.id
  returning * into v_document;

  v_knowledge := public.issue_story_knowledge_version(
    p_project_id,
    'document-version-activation'
  );

  return jsonb_build_object(
    'id', v_document.id,
    'syncId', v_document.sync_id,
    'revision', v_document.sync_revision,
    'versionId', v_selected.id,
    'versionNumber', v_selected.version_number,
    'knowledgeVersion', v_knowledge,
    'contentMd', v_selected.content_md,
    'contentJson', v_selected.content_json
  );
end;
$$;

revoke execute on function public.activate_story_document_version_from_author(
  uuid, uuid, uuid, uuid
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.activate_story_document_version_from_author(
      uuid, uuid, uuid, uuid
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
