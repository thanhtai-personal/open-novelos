-- Local/Cloud workspace ownership and stable sync identity.
-- Append-only migration. Existing imported projects remain ownerless until explicitly claimed.

alter table public.projects
  add column if not exists owner_user_id uuid references public.app_users(id) on delete restrict,
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1;

update public.projects
set sync_id = gen_random_uuid()
where sync_id is null;

alter table public.projects
  alter column sync_id set not null;

alter table public.projects
  drop constraint if exists projects_slug_key;

create unique index if not exists idx_projects_owner_slug_unique
  on public.projects(owner_user_id, slug) nulls not distinct;

create unique index if not exists idx_projects_sync_id_unique
  on public.projects(sync_id);

alter table public.story_documents
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1,
  add column if not exists sync_deleted_at timestamptz;

update public.story_documents
set sync_id = gen_random_uuid()
where sync_id is null;

alter table public.story_documents
  alter column sync_id set not null;

create unique index if not exists idx_story_documents_project_sync_id
  on public.story_documents(project_id, sync_id);

alter table public.story_entities
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1,
  add column if not exists sync_deleted_at timestamptz;

update public.story_entities
set sync_id = gen_random_uuid()
where sync_id is null;

alter table public.story_entities
  alter column sync_id set not null;

create unique index if not exists idx_story_entities_project_sync_id
  on public.story_entities(project_id, sync_id);

alter table public.story_ideas
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1,
  add column if not exists sync_deleted_at timestamptz;

update public.story_ideas
set sync_id = gen_random_uuid()
where sync_id is null;

alter table public.story_ideas
  alter column sync_id set not null;

create unique index if not exists idx_story_ideas_project_sync_id
  on public.story_ideas(project_id, sync_id);

alter table public.story_motifs
  add column if not exists sync_id uuid default gen_random_uuid(),
  add column if not exists sync_revision bigint not null default 1,
  add column if not exists sync_deleted_at timestamptz;

update public.story_motifs
set sync_id = gen_random_uuid()
where sync_id is null;

alter table public.story_motifs
  alter column sync_id set not null;

create unique index if not exists idx_story_motifs_project_sync_id
  on public.story_motifs(project_id, sync_id) nulls not distinct;

create or replace function public.bump_story_sync_revision()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.sync_revision := old.sync_revision + 1;
  return new;
end;
$$;

drop trigger if exists bump_projects_sync_revision on public.projects;
create trigger bump_projects_sync_revision
before update on public.projects
for each row execute function public.bump_story_sync_revision();

drop trigger if exists bump_story_documents_sync_revision on public.story_documents;
create trigger bump_story_documents_sync_revision
before update on public.story_documents
for each row execute function public.bump_story_sync_revision();

drop trigger if exists bump_story_entities_sync_revision on public.story_entities;
create trigger bump_story_entities_sync_revision
before update on public.story_entities
for each row execute function public.bump_story_sync_revision();

drop trigger if exists bump_story_ideas_sync_revision on public.story_ideas;
create trigger bump_story_ideas_sync_revision
before update on public.story_ideas
for each row execute function public.bump_story_sync_revision();

drop trigger if exists bump_story_motifs_sync_revision on public.story_motifs;
create trigger bump_story_motifs_sync_revision
before update on public.story_motifs
for each row execute function public.bump_story_sync_revision();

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
  v_next integer;
  v_knowledge bigint;
begin
  if not exists (
    select 1
    from public.projects
    where id = p_project_id
      and owner_user_id = p_author_id
  ) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;

  select *
  into v_document
  from public.story_documents
  where project_id = p_project_id
    and sync_id = p_sync_id
  for update;

  if found then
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

  select coalesce(max(version_number), 0) + 1
  into v_next
  from public.story_document_versions
  where document_id = v_document.id;

  if v_document.current_active_version_id is not null then
    update public.story_document_versions
    set status = 'SUPERSEDED'
    where id = v_document.current_active_version_id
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
    v_document.current_active_version_id,
    v_knowledge,
    'AUTHOR',
    p_author_id::text,
    'Manual Local/Cloud workspace sync',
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

create or replace function public.sync_story_entity_from_author(
  p_project_id uuid,
  p_author_id uuid,
  p_sync_id uuid,
  p_entity_type text,
  p_slug text,
  p_title text,
  p_source_ref text,
  p_source_status text,
  p_content_md text,
  p_data_json jsonb,
  p_expected_revision bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity public.story_entities;
  v_version public.story_entity_versions;
  v_next integer;
  v_knowledge bigint;
begin
  if not exists (
    select 1
    from public.projects
    where id = p_project_id
      and owner_user_id = p_author_id
  ) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;

  select *
  into v_entity
  from public.story_entities
  where project_id = p_project_id
    and sync_id = p_sync_id
  for update;

  if found then
    if p_expected_revision is not null
      and v_entity.sync_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;
  else
    insert into public.story_entities (
      project_id,
      sync_id,
      entity_type,
      canonical_name,
      slug,
      metadata_json
    )
    values (
      p_project_id,
      p_sync_id,
      p_entity_type,
      p_title,
      p_slug,
      jsonb_build_object(
        'sourcePath', p_source_ref,
        'sourceLifecycle', coalesce(p_source_status, 'APPROVED')
      )
    )
    returning * into v_entity;
  end if;

  select coalesce(max(version_number), 0) + 1
  into v_next
  from public.story_entity_versions
  where entity_id = v_entity.id;

  if v_entity.active_version_id is not null then
    update public.story_entity_versions
    set status = 'SUPERSEDED'
    where id = v_entity.active_version_id
      and status in ('APPROVED', 'PUBLISHED');
  end if;

  select active_knowledge_version
  into v_knowledge
  from public.projects
  where id = p_project_id;

  insert into public.story_entity_versions (
    entity_id,
    version_number,
    status,
    data_json,
    content_md,
    base_version_id,
    knowledge_version,
    created_by_type,
    created_by_id,
    change_summary,
    reviewed_by,
    reviewed_at
  )
  values (
    v_entity.id,
    v_next,
    'APPROVED',
    coalesce(p_data_json, '{}'::jsonb),
    coalesce(p_content_md, ''),
    v_entity.active_version_id,
    v_knowledge,
    'AUTHOR',
    p_author_id::text,
    'Manual Local/Cloud workspace sync',
    p_author_id,
    now()
  )
  returning * into v_version;

  update public.story_entities
  set entity_type = p_entity_type,
      canonical_name = p_title,
      active_version_id = v_version.id,
      metadata_json = coalesce(metadata_json, '{}'::jsonb) || jsonb_build_object(
        'sourcePath', p_source_ref,
        'sourceLifecycle', coalesce(p_source_status, 'APPROVED')
      ),
      sync_deleted_at = null
  where id = v_entity.id
  returning * into v_entity;

  return jsonb_build_object(
    'id', v_entity.id,
    'syncId', v_entity.sync_id,
    'revision', v_entity.sync_revision,
    'versionId', v_version.id,
    'versionNumber', v_version.version_number
  );
end;
$$;

create or replace function public.mark_story_sync_record_deleted(
  p_project_id uuid,
  p_author_id uuid,
  p_record_type text,
  p_sync_id uuid,
  p_expected_revision bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_revision bigint;
  v_active_version_id uuid;
begin
  if not exists (
    select 1
    from public.projects
    where id = p_project_id
      and owner_user_id = p_author_id
  ) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;

  if p_record_type = 'DOCUMENT' then
    select sync_revision, current_active_version_id
    into v_revision, v_active_version_id
    from public.story_documents
    where project_id = p_project_id and sync_id = p_sync_id
    for update;

    if not found then
      return jsonb_build_object('deleted', true, 'missing', true);
    end if;
    if p_expected_revision is not null and v_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;

    if v_active_version_id is not null then
      update public.story_document_versions
      set status = 'SUPERSEDED'
      where id = v_active_version_id
        and status in ('APPROVED', 'PUBLISHED');
    end if;

    update public.story_documents
    set current_active_version_id = null,
        sync_deleted_at = now()
    where project_id = p_project_id and sync_id = p_sync_id
    returning sync_revision into v_revision;

  elsif p_record_type = 'ENTITY' then
    select sync_revision, active_version_id
    into v_revision, v_active_version_id
    from public.story_entities
    where project_id = p_project_id and sync_id = p_sync_id
    for update;

    if not found then
      return jsonb_build_object('deleted', true, 'missing', true);
    end if;
    if p_expected_revision is not null and v_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;

    if v_active_version_id is not null then
      update public.story_entity_versions
      set status = 'SUPERSEDED'
      where id = v_active_version_id
        and status in ('APPROVED', 'PUBLISHED');
    end if;

    update public.story_entities
    set active_version_id = null,
        sync_deleted_at = now()
    where project_id = p_project_id and sync_id = p_sync_id
    returning sync_revision into v_revision;

  elsif p_record_type = 'IDEA' then
    select sync_revision
    into v_revision
    from public.story_ideas
    where project_id = p_project_id and sync_id = p_sync_id
    for update;

    if not found then
      return jsonb_build_object('deleted', true, 'missing', true);
    end if;
    if p_expected_revision is not null and v_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;

    update public.story_ideas
    set status = 'ARCHIVED',
        sync_deleted_at = now()
    where project_id = p_project_id and sync_id = p_sync_id
    returning sync_revision into v_revision;

  elsif p_record_type = 'MOTIF' then
    select sync_revision
    into v_revision
    from public.story_motifs
    where project_id = p_project_id and sync_id = p_sync_id
    for update;

    if not found then
      return jsonb_build_object('deleted', true, 'missing', true);
    end if;
    if p_expected_revision is not null and v_revision <> p_expected_revision then
      raise exception 'SYNC_CONFLICT';
    end if;

    update public.story_motifs
    set status = 'ARCHIVED',
        sync_deleted_at = now()
    where project_id = p_project_id and sync_id = p_sync_id
    returning sync_revision into v_revision;

  else
    raise exception 'INVALID_SYNC_RECORD_TYPE';
  end if;

  return jsonb_build_object(
    'deleted', true,
    'syncId', p_sync_id,
    'revision', v_revision
  );
end;
$$;

revoke execute on function public.sync_story_document_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;

revoke execute on function public.sync_story_entity_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;

revoke execute on function public.mark_story_sync_record_deleted(
  uuid, uuid, text, uuid, bigint
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.sync_story_document_from_author(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.sync_story_entity_from_author(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.mark_story_sync_record_deleted(
      uuid, uuid, text, uuid, bigint
    ) to service_role;
  end if;
end;
$$;
