-- Let authors version chapter Working copies and continue from a historical
-- chapter branch without changing the Raw, Approved, or Public pointers.
-- The owner row lock serializes version allocation across author and AI flows.

create or replace function public.create_story_document_version_from_author_before_chapter_branches(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_current public.story_document_versions;
  v_new public.story_document_versions;
  v_knowledge bigint;
  v_next integer;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_document from public.story_documents
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_document.id is null then raise exception 'DOCUMENT_NOT_FOUND'; end if;
  if p_expected_revision is not null and v_document.sync_revision <> p_expected_revision then raise exception 'SYNC_CONFLICT'; end if;
  select * into v_current from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id for update;
  if v_current.id is null or v_current.version_kind <> 'WORKING' then raise exception 'WORKING_VERSION_NOT_FOUND'; end if;

  update public.story_document_versions set
    content_md = coalesce(p_content_md, content_md),
    content_json = coalesce(p_content_json, content_json),
    knowledge_version = (select active_knowledge_version from public.projects where id = p_project_id),
    change_summary = 'Author-created release v' || v_current.version_number,
    reviewed_by = p_author_id, reviewed_at = now()
  where id = v_current.id returning * into v_current;
  update public.story_document_versions set version_kind = 'RELEASE',
    change_summary = coalesce(change_summary, 'Author-created release v' || v_current.version_number)
  where id = v_current.id;
  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_next, 'WORKING', 'APPROVED',
    coalesce(p_content_md, v_current.content_md), coalesce(p_content_json, v_current.content_json),
    v_current.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Working copy cloned from release v' || v_current.version_number,
    p_author_id, now()
  ) returning * into v_new;
  update public.story_documents set document_type = p_document_type, title = p_title,
    current_active_version_id = v_new.id,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object(
      'sourcePath', p_source_ref, 'sourceLifecycle', coalesce(p_source_status, 'APPROVED')),
    sync_deleted_at = null where id = v_document.id returning * into v_document;
  return jsonb_build_object('id', v_document.id, 'syncId', v_document.sync_id,
    'revision', v_document.sync_revision, 'versionId', v_new.id,
    'versionNumber', v_new.version_number, 'versionKind', v_new.version_kind);
end;
$$;

create or replace function public.activate_story_document_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_current public.story_document_versions;
  v_selected public.story_document_versions;
  v_new public.story_document_versions;
  v_next integer;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_document from public.story_documents
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if v_document.id is null then raise exception 'DOCUMENT_NOT_FOUND'; end if;
  select * into v_selected from public.story_document_versions
  where id = p_version_id and document_id = v_document.id for update;
  if v_document.document_type = 'CHAPTER' then
    if v_selected.id is null or v_selected.version_kind not in ('RAW', 'APPROVED', 'PUBLIC', 'RELEASE') then
      raise exception 'CHAPTER_VERSION_NOT_FOUND';
    end if;
  elsif v_selected.id is null or v_selected.version_kind <> 'RELEASE' then
    raise exception 'RELEASE_VERSION_NOT_FOUND';
  end if;
  select * into v_current from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id for update;
  if v_current.id is not null and v_current.version_kind = 'WORKING' then
    update public.story_document_versions set version_kind = 'RELEASE',
      change_summary = coalesce(change_summary, 'Author-created release v' || v_current.version_number)
    where id = v_current.id;
  elsif v_document.document_type <> 'CHAPTER' then
    raise exception 'WORKING_VERSION_NOT_FOUND';
  end if;
  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  select active_knowledge_version into v_knowledge from public.projects where id = p_project_id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_next, 'WORKING', 'APPROVED', v_selected.content_md,
    v_selected.content_json, v_selected.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Working copy forked from v' || v_selected.version_number, p_author_id, now()
  ) returning * into v_new;
  update public.story_documents set current_active_version_id = v_new.id, sync_deleted_at = null
  where id = v_document.id returning * into v_document;
  perform public.issue_story_knowledge_version(p_project_id, 'document-working-copy-fork');
  return jsonb_build_object(
    'id', v_document.id, 'syncId', v_document.sync_id, 'revision', v_document.sync_revision,
    'versionId', v_new.id, 'versionNumber', v_new.version_number, 'versionKind', v_new.version_kind,
    'contentMd', v_new.content_md, 'contentJson', v_new.content_json
  );
end;
$$;

revoke execute on function public.create_story_document_version_from_author_before_chapter_branches(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.activate_story_document_version_from_author(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.activate_story_document_version_from_author(uuid, uuid, uuid, uuid)
      to service_role;
  end if;
end $$;
