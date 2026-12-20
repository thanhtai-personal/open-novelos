-- A Local author draft can arrive after AI has opened a Raw-only Cloud chapter.
-- Bind the Local sync identity to that single exact chapter owner before the
-- ordinary author save creates its independent Working copy. No existing rows
-- are changed by applying this migration; adoption runs only on a later save.

create or replace function public.adopt_ai_raw_chapter_for_author_sync(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_slug text,
  p_source_ref text, p_expected_revision bigint
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  v_match text[];
  v_chapter integer;
  v_candidate_count integer;
  v_document public.story_documents;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then
    raise exception 'PROJECT_ACCESS_DENIED';
  end if;
  -- Ordinary already-linked documents retain their current sync identity.
  if exists (
    select 1 from public.story_documents
    where project_id = p_project_id and document_type = 'CHAPTER'
      and (sync_id = p_sync_id or slug = p_slug)
  ) then return false; end if;

  v_match := pg_catalog.regexp_match(
    p_source_ref,
    '(^|[/_-])(chuong|chapter)[-_ ]*0*([0-9]{1,6})($|[-_./])', 'i'
  );
  if v_match is null then return false; end if;
  v_chapter := v_match[3]::integer;
  if v_chapter < 1 then return false; end if;

  -- Serialize competing author sync/adoption attempts for the same project.
  perform 1 from public.projects where id = p_project_id for update;
  select count(*) into v_candidate_count
  from public.story_documents document_row
  join public.story_document_versions raw_version
    on raw_version.id = document_row.current_raw_version_id
   and raw_version.document_id = document_row.id
  where document_row.project_id = p_project_id
    and document_row.document_type = 'CHAPTER'
    and document_row.sync_deleted_at is null
    and document_row.current_active_version_id is null
    and document_row.current_approved_version_id is null
    and raw_version.version_kind = 'RAW'
    and raw_version.proposal_metadata_json->>'chapterNumber' = v_chapter::text;
  if v_candidate_count = 0 then return false; end if;
  if v_candidate_count <> 1 then raise exception 'CHAPTER_OWNER_AMBIGUOUS'; end if;

  select document_row.* into v_document
  from public.story_documents document_row
  join public.story_document_versions raw_version
    on raw_version.id = document_row.current_raw_version_id
   and raw_version.document_id = document_row.id
  where document_row.project_id = p_project_id
    and document_row.document_type = 'CHAPTER'
    and document_row.sync_deleted_at is null
    and document_row.current_active_version_id is null
    and document_row.current_approved_version_id is null
    and raw_version.version_kind = 'RAW'
    and raw_version.proposal_metadata_json->>'chapterNumber' = v_chapter::text
  for update of document_row;
  if not found then raise exception 'CHAPTER_OWNER_AMBIGUOUS'; end if;
  if p_expected_revision is not null
     and v_document.sync_revision <> p_expected_revision then
    raise exception 'SYNC_CONFLICT';
  end if;
  if exists (
    select 1 from public.story_documents other_document
    where other_document.project_id = p_project_id
      and other_document.document_type = 'CHAPTER'
      and other_document.sync_deleted_at is null
      and other_document.id <> v_document.id
      and (other_document.sync_id = p_sync_id
        or other_document.metadata_json->>'sourcePath' = p_source_ref
        or other_document.metadata_json->>'chapterNumber' = v_chapter::text
        or other_document.metadata_json->>'sourcePath' ~* (
          '(^|[/_-])(chuong|chapter)[-_ ]*0*' || v_chapter::text || '($|[-_./])'
        )
        or other_document.slug ~* (
          '(^|[/_-])(chuong|chapter)[-_ ]*0*' || v_chapter::text || '($|[-_./])'
        ))
  ) then raise exception 'CHAPTER_OWNER_AMBIGUOUS'; end if;

  update public.story_documents
  set sync_id = p_sync_id,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) ||
      jsonb_build_object('sourcePath', p_source_ref, 'chapterNumber', v_chapter)
  where id = v_document.id;
  return true;
end;
$$;

alter function public.sync_story_document_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) rename to sync_story_document_from_author_before_raw_adoption;

create or replace function public.sync_story_document_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_adopted boolean := false;
begin
  if p_document_type = 'CHAPTER' then
    v_adopted := public.adopt_ai_raw_chapter_for_author_sync(
      p_project_id, p_author_id, p_sync_id, p_slug, p_source_ref, p_expected_revision
    );
  end if;
  return public.sync_story_document_from_author_before_raw_adoption(
    p_project_id, p_author_id, p_sync_id, p_document_type, p_slug, p_title,
    p_source_ref, p_source_status, p_content_md, p_content_json,
    case when v_adopted then null else p_expected_revision end
  );
end;
$$;

alter function public.create_story_document_version_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) rename to create_story_document_version_from_author_before_raw_adoption;

create or replace function public.create_story_document_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_document_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_content_json jsonb, p_expected_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_adopted boolean := false;
begin
  if p_document_type = 'CHAPTER' then
    v_adopted := public.adopt_ai_raw_chapter_for_author_sync(
      p_project_id, p_author_id, p_sync_id, p_slug, p_source_ref, p_expected_revision
    );
  end if;
  return public.create_story_document_version_from_author_before_raw_adoption(
    p_project_id, p_author_id, p_sync_id, p_document_type, p_slug, p_title,
    p_source_ref, p_source_status, p_content_md, p_content_json,
    case when v_adopted then null else p_expected_revision end
  );
end;
$$;

revoke execute on function public.adopt_ai_raw_chapter_for_author_sync(uuid, uuid, uuid, text, text, bigint)
  from public, anon, authenticated;
revoke execute on function public.sync_story_document_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_story_document_version_from_author(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.sync_story_document_from_author_before_raw_adoption(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_story_document_version_from_author_before_raw_adoption(
  uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.sync_story_document_from_author_before_raw_adoption(
      uuid, uuid, uuid, text, text, text, text, text, text, jsonb, bigint
    ) from service_role;
    revoke execute on function public.create_story_document_version_from_author_before_raw_adoption(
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
