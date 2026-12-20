-- Change document sync semantics: ordinary saves update the current version in place.
-- Creating a new story_document_versions row is now an explicit author action.
-- Also reconcile document identity by (project_id, document_type, slug) when sync_id
-- is stale/missing so world-state saves cannot create duplicate story_documents.

create or replace function public.sync_story_document_from_author(
  p_project_id uuid,
  p_author_id uuid,
  p_sync_id uuid,
  p_document_type text,
  p_slug text,
  p_title text,
  p_source_ref text,
  p_source_status text,
  p_content_md text,
  p_content_json jsonb,
  p_expected_revision bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_document public.story_documents;
  v_version public.story_document_versions;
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
    select *
    into v_document
    from public.story_documents
    where project_id = p_project_id
      and document_type = p_document_type
      and slug = p_slug
    for update;
  end if;

  if v_document.id is not null then
    if p_expected_revision is not null
      and v_document.sync_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;
  else
    insert into public.story_documents (
      project_id,
      sync_id,
      document_type,
      slug,
      title,
      metadata_json
    )
    values (
      p_project_id,
      p_sync_id,
      p_document_type,
      p_slug,
      p_title,
      jsonb_build_object(
        'sourcePath', p_source_ref,
        'sourceLifecycle', coalesce(p_source_status, 'APPROVED')
      )
    )
    returning * into v_document;
  end if;

  select active_knowledge_version
  into v_knowledge
  from public.projects
  where id = p_project_id;

  if v_document.current_active_version_id is not null then
    select *
    into v_version
    from public.story_document_versions
    where id = v_document.current_active_version_id
      and document_id = v_document.id
    for update;
  end if;

  -- A soft-deleted document keeps its historical rows but clears the active pointer.
  -- Reuse the latest version instead of manufacturing a new document/version.
  if v_version.id is null then
    select *
    into v_version
    from public.story_document_versions
    where document_id = v_document.id
    order by version_number desc, created_at desc, id desc
    limit 1
    for update;
  end if;

  if v_version.id is null then
    insert into public.story_document_versions (
      document_id,
      version_number,
      status,
      content_md,
      content_json,
      base_version_id,
      knowledge_version,
      created_by_type,
      created_by_id,
      change_summary,
      reviewed_by,
      reviewed_at
    )
    values (
      v_document.id,
      1,
      'APPROVED',
      coalesce(p_content_md, ''),
      p_content_json,
      null,
      v_knowledge,
      'AUTHOR',
      p_author_id::text,
      'Initial Local/Cloud workspace save',
      p_author_id,
      now()
    )
    returning * into v_version;
  else
    update public.story_document_versions
    set status = 'APPROVED',
        content_md = coalesce(p_content_md, ''),
        content_json = p_content_json,
        knowledge_version = v_knowledge,
        change_summary = 'Manual Local/Cloud workspace save',
        reviewed_by = p_author_id,
        reviewed_at = now()
    where id = v_version.id
    returning * into v_version;
  end if;

  update public.story_documents
  set document_type = p_document_type,
      title = p_title,
      current_active_version_id = v_version.id,
      metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object(
        'sourcePath', p_source_ref,
        'sourceLifecycle', coalesce(p_source_status, 'APPROVED')
      ),
      sync_deleted_at = null
  where id = v_document.id
  returning * into v_document;

  return jsonb_build_object(
    'id', v_document.id,
    'syncId', v_document.sync_id,
    'revision', v_document.sync_revision,
    'versionId', v_version.id,
    'versionNumber', v_version.version_number
  );
end;
$$;

create or replace function public.create_story_document_version_from_author(
  p_project_id uuid,
  p_author_id uuid,
  p_sync_id uuid,
  p_document_type text,
  p_slug text,
  p_title text,
  p_source_ref text,
  p_source_status text,
  p_content_md text,
  p_content_json jsonb,
  p_expected_revision bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_document public.story_documents;
  v_current_version public.story_document_versions;
  v_version public.story_document_versions;
  v_next integer;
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
    select *
    into v_document
    from public.story_documents
    where project_id = p_project_id
      and document_type = p_document_type
      and slug = p_slug
    for update;
  end if;

  if v_document.id is not null then
    if p_expected_revision is not null
      and v_document.sync_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;
  else
    insert into public.story_documents (
      project_id,
      sync_id,
      document_type,
      slug,
      title,
      metadata_json
    )
    values (
      p_project_id,
      p_sync_id,
      p_document_type,
      p_slug,
      p_title,
      jsonb_build_object(
        'sourcePath', p_source_ref,
        'sourceLifecycle', coalesce(p_source_status, 'APPROVED')
      )
    )
    returning * into v_document;
  end if;

  if v_document.current_active_version_id is not null then
    select *
    into v_current_version
    from public.story_document_versions
    where id = v_document.current_active_version_id
      and document_id = v_document.id
    for update;
  end if;

  if v_current_version.id is null then
    select *
    into v_current_version
    from public.story_document_versions
    where document_id = v_document.id
    order by version_number desc, created_at desc, id desc
    limit 1
    for update;
  end if;

  select coalesce(max(version_number), 0) + 1
  into v_next
  from public.story_document_versions
  where document_id = v_document.id;

  if v_current_version.id is not null then
    update public.story_document_versions
    set status = 'SUPERSEDED'
    where id = v_current_version.id
      and status in ('APPROVED', 'PUBLISHED');
  end if;

  select active_knowledge_version
  into v_knowledge
  from public.projects
  where id = p_project_id;

  insert into public.story_document_versions (
    document_id,
    version_number,
    status,
    content_md,
    content_json,
    base_version_id,
    knowledge_version,
    created_by_type,
    created_by_id,
    change_summary,
    reviewed_by,
    reviewed_at
  )
  values (
    v_document.id,
    v_next,
    'APPROVED',
    coalesce(p_content_md, ''),
    p_content_json,
    v_current_version.id,
    v_knowledge,
    'AUTHOR',
    p_author_id::text,
    'Explicit author version upgrade',
    p_author_id,
    now()
  )
  returning * into v_version;

  update public.story_documents
  set document_type = p_document_type,
      title = p_title,
      current_active_version_id = v_version.id,
      metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object(
        'sourcePath', p_source_ref,
        'sourceLifecycle', coalesce(p_source_status, 'APPROVED')
      ),
      sync_deleted_at = null
  where id = v_document.id
  returning * into v_document;

  return jsonb_build_object(
    'id', v_document.id,
    'syncId', v_document.sync_id,
    'revision', v_document.sync_revision,
    'versionId', v_version.id,
    'versionNumber', v_version.version_number
  );
end;
$$;

revoke execute on function public.create_story_document_version_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
)
from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_story_document_version_from_author(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
