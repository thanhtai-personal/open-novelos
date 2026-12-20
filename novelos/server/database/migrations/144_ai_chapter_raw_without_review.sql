-- AI RAW is an independent, append-only chapter draft branch. Saving prose
-- never creates a review item and never changes EDIT or PUBLIC pointers.

create or replace function public.save_ai_chapter_raw(
  p_project_id uuid,
  p_slug text,
  p_title text,
  p_content_md text,
  p_content_json jsonb,
  p_source_version_id uuid,
  p_knowledge_version bigint,
  p_created_by_id text,
  p_summary text,
  p_metadata_json jsonb default '{}'::jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_source public.story_document_versions;
  v_raw public.story_document_versions;
  v_knowledge_version bigint;
  v_chapter_number integer;
  v_next integer;
begin
  if nullif(btrim(p_slug), '') is null
     or nullif(btrim(p_title), '') is null
     or nullif(btrim(p_content_md), '') is null
     or nullif(btrim(p_created_by_id), '') is null
     or jsonb_typeof(coalesce(p_metadata_json, '{}'::jsonb)) <> 'object'
     or coalesce(p_metadata_json->>'chapterNumber', '') !~ '^[1-9][0-9]{0,5}$' then
    raise exception 'CHAPTER_RAW_INVALID';
  end if;
  v_chapter_number := (p_metadata_json->>'chapterNumber')::integer;

  insert into public.story_documents(
    project_id, document_type, slug, title, metadata_json
  ) values (
    p_project_id, 'CHAPTER', p_slug, p_title, p_metadata_json
  ) on conflict (project_id, document_type, slug) do nothing;

  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER'
    and slug = p_slug for update;
  if not found or v_document.sync_deleted_at is not null then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;
  if v_document.metadata_json->>'chapterNumber' is not null
     and v_document.metadata_json->>'chapterNumber' <> v_chapter_number::text then
    raise exception 'CHAPTER_NUMBER_MISMATCH';
  end if;

  -- Keep the existing document lock before the project lock, matching the
  -- older chapter RPCs. The project lock serializes concurrent RAW writes.
  select active_knowledge_version into v_knowledge_version
  from public.projects where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  if p_knowledge_version is distinct from v_knowledge_version then
    raise exception 'KNOWLEDGE_VERSION_MISMATCH';
  end if;
  if exists (
    select 1 from public.story_documents other
    where other.project_id = p_project_id
      and other.document_type = 'CHAPTER'
      and other.id <> v_document.id
      and other.sync_deleted_at is null
      and other.metadata_json->>'chapterNumber' = v_chapter_number::text
  ) then raise exception 'CHAPTER_OWNER_AMBIGUOUS'; end if;

  if p_source_version_id is not null then
    select * into v_source from public.story_document_versions
    where id = p_source_version_id and document_id = v_document.id;
    if not found then raise exception 'CHAPTER_SOURCE_VERSION_NOT_FOUND'; end if;
    if (v_document.current_public_version_id is not null
        and p_source_version_id is distinct from v_document.current_public_version_id)
       or (v_document.current_public_version_id is null
        and v_document.current_edit_version_id is not null
        and p_source_version_id is distinct from v_document.current_edit_version_id)
       or (v_source.version_kind = 'RAW'
        and p_source_version_id is distinct from v_document.current_raw_version_id)
       or (v_source.version_kind = 'EDIT'
        and p_source_version_id is distinct from v_document.current_edit_version_id)
       or (v_source.version_kind = 'PUBLIC'
        and p_source_version_id is distinct from v_document.current_public_version_id)
       or (v_source.version_kind = 'APPROVED'
        and p_source_version_id is distinct from v_document.current_approved_version_id)
       or (v_source.version_kind = 'WORKING'
        and p_source_version_id is distinct from v_document.current_active_version_id)
       or v_source.version_kind not in ('RAW', 'EDIT', 'PUBLIC', 'APPROVED', 'WORKING') then
      raise exception 'CHAPTER_SOURCE_VERSION_STALE';
    end if;
  elsif v_document.current_public_version_id is not null
     or v_document.current_edit_version_id is not null
     or v_document.current_raw_version_id is not null
     or v_document.current_approved_version_id is not null
     or v_document.current_active_version_id is not null then
    raise exception 'CHAPTER_SOURCE_VERSION_REQUIRED';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md,
    content_json, base_version_id, knowledge_version, created_by_type,
    created_by_id, change_summary
  ) values (
    v_document.id, v_next, 'RAW', 'RAW', p_content_md,
    p_content_json, p_source_version_id, v_knowledge_version, 'GPT',
    p_created_by_id, p_summary
  ) returning * into v_raw;

  update public.story_documents set
    current_raw_version_id = v_raw.id,
    raw_revision = raw_revision + 1,
    metadata_json = case
      when metadata_json->>'chapterNumber' is null then
        metadata_json || jsonb_build_object('chapterNumber', v_chapter_number)
      else metadata_json
    end
  where id = v_document.id;
  perform public.issue_story_knowledge_version(p_project_id, 'chapter-raw');

  return jsonb_build_object(
    'documentId', v_document.id,
    'versionId', v_raw.id,
    'versionNumber', v_raw.version_number,
    'versionKind', 'RAW',
    'status', 'RAW',
    'reviewId', null
  );
end;
$$;

revoke execute on function public.save_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, jsonb
) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.save_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, jsonb
    ) to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
