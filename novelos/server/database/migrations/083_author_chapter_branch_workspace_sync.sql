-- Author workspace saves must remain possible beside an AI Raw review or an
-- Approved chapter branch. This affects future saves only; no story rows are
-- rewritten or backfilled by the migration.

create or replace function public.ensure_author_chapter_working(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_slug text,
  p_expected_revision bigint
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_active public.story_document_versions;
  v_base public.story_document_versions;
  v_working public.story_document_versions;
  v_next integer;
  v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  select * into v_document from public.story_documents
  where project_id = p_project_id and sync_id = p_sync_id for update;
  if not found then
    select * into v_document from public.story_documents
    where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
    for update;
  end if;
  if not found or v_document.document_type <> 'CHAPTER'
     or (v_document.current_raw_version_id is null
       and v_document.current_approved_version_id is null) then
    return false;
  end if;
  if p_expected_revision is not null
     and v_document.sync_revision <> p_expected_revision then
    raise exception 'SYNC_CONFLICT';
  end if;
  select * into v_active from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id
  for update;
  if found and v_active.version_kind = 'WORKING' then return false; end if;

  select * into v_base from public.story_document_versions
  where id = coalesce(v_document.current_approved_version_id,
    v_document.current_active_version_id) and document_id = v_document.id;
  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  select active_knowledge_version into v_knowledge
  from public.projects where id = p_project_id;
  insert into public.story_document_versions (
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, knowledge_version, created_by_type, created_by_id,
    change_summary, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_next, 'WORKING', 'APPROVED',
    coalesce(v_base.content_md, ''), v_base.content_json,
    v_base.id, v_knowledge, 'AUTHOR', p_author_id::text,
    'Author working copy beside chapter review branches', p_author_id, now()
  ) returning * into v_working;
  update public.story_documents
  set current_active_version_id = v_working.id where id = v_document.id;
  return true;
end;
$$;

alter function public.sync_story_document_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) rename to sync_story_document_from_author_before_chapter_branches;

create or replace function public.sync_story_document_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_prepared boolean := false;
begin
  if p_document_type = 'CHAPTER' then
    v_prepared := public.ensure_author_chapter_working(
      p_project_id, p_author_id, p_sync_id, p_slug, p_expected_revision
    );
  end if;
  return public.sync_story_document_from_author_before_chapter_branches(
    p_project_id, p_author_id, p_sync_id, p_document_type, p_slug, p_title,
    p_source_ref, p_source_status, p_content_md, p_content_json,
    case when v_prepared then null else p_expected_revision end
  );
end;
$$;

alter function public.create_story_document_version_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) rename to create_story_document_version_from_author_before_chapter_branches;

create or replace function public.create_story_document_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_prepared boolean := false;
begin
  if p_document_type = 'CHAPTER' then
    v_prepared := public.ensure_author_chapter_working(
      p_project_id, p_author_id, p_sync_id, p_slug, p_expected_revision
    );
  end if;
  return public.create_story_document_version_from_author_before_chapter_branches(
    p_project_id, p_author_id, p_sync_id, p_document_type, p_slug, p_title,
    p_source_ref, p_source_status, p_content_md, p_content_json,
    case when v_prepared then null else p_expected_revision end
  );
end;
$$;

revoke execute on function public.ensure_author_chapter_working(uuid, uuid, uuid, text, bigint)
  from public, anon, authenticated;
revoke execute on function public.sync_story_document_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_story_document_version_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.sync_story_document_from_author_before_chapter_branches(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_story_document_version_from_author_before_chapter_branches(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.sync_story_document_from_author_before_chapter_branches(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) from service_role;
    revoke execute on function public.create_story_document_version_from_author_before_chapter_branches(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) from service_role;
    grant execute on function public.sync_story_document_from_author(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.create_story_document_version_from_author(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
