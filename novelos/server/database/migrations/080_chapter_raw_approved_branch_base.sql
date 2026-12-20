-- Chapter Raw proposals use the Approved branch as their base. The legacy
-- proposal helper checks current_active_version_id/sync_revision, which can
-- change independently of an already approved chapter.
-- This replaces only future AI Raw creation; existing story rows are untouched.

create or replace function public.create_ai_chapter_raw(
  p_project_id uuid, p_slug text, p_title text, p_content_md text,
  p_content_json jsonb, p_base_version_id uuid, p_knowledge_version bigint,
  p_created_by_id text, p_review_type text, p_summary text,
  p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_review public.review_items;
  v_base_version_id uuid;
  v_base_owner_revision bigint;
  v_next integer;
begin
  insert into public.story_documents(project_id, document_type, slug, title, metadata_json)
  values (p_project_id, 'CHAPTER', p_slug, p_title, '{}'::jsonb)
  on conflict (project_id, document_type, slug) do nothing;

  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
  for update;
  if not found or v_document.sync_deleted_at is not null then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;

  v_base_version_id := coalesce(
    v_document.current_approved_version_id,
    v_document.current_active_version_id
  );
  v_base_owner_revision := case
    when v_document.current_approved_version_id is not null
      then v_document.approved_revision
    else v_document.sync_revision
  end;
  if p_base_version_id is distinct from v_base_version_id then
    raise exception 'STALE_PROPOSAL';
  end if;
  if p_base_version_id is not null
     and p_base_owner_revision is distinct from v_base_owner_revision then
    raise exception 'STALE_PROPOSAL';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, base_owner_revision, knowledge_version, created_by_type,
    created_by_id, change_summary, proposal_metadata_json
  ) values (
    v_document.id, v_next, 'RAW', 'RAW', coalesce(p_content_md, ''), p_content_json,
    v_base_version_id, v_document.approved_revision, p_knowledge_version, 'GPT',
    p_created_by_id, p_summary, coalesce(p_metadata_json, '{}'::jsonb)
  ) returning * into v_raw;

  insert into public.review_items(
    project_id, target_type, target_id, target_version_id, review_type, status,
    title, summary, created_by_type, created_by_id
  ) values (
    p_project_id, 'DOCUMENT', v_document.id, v_raw.id, p_review_type,
    'PENDING_REVIEW', p_title, p_summary, 'GPT', p_created_by_id
  ) returning * into v_review;

  update public.story_documents set current_raw_version_id = v_raw.id,
    raw_revision = raw_revision + 1 where id = v_document.id;

  return jsonb_build_object(
    'documentId', v_document.id, 'versionId', v_raw.id,
    'versionNumber', v_raw.version_number, 'versionKind', v_raw.version_kind,
    'reviewId', v_review.id, 'status', v_raw.status
  );
end;
$$;

revoke execute on function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
