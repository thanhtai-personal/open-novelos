-- Continue an author's newer Cloud Working chapter through an independent AI
-- Raw review, even when an older Approved branch exists. Approval rechecks
-- both the author Working source and the Approved snapshot. No story rows are
-- rewritten or backfilled when this migration is installed.

alter function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) rename to create_ai_chapter_raw_before_author_working;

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
  v_working public.story_document_versions;
  v_raw public.story_document_versions;
  v_review public.review_items;
  v_next integer;
begin
  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
  for update;
  if not found or v_document.current_approved_version_id is null
     or v_document.current_active_version_id is null
     or v_document.current_active_version_id = v_document.current_approved_version_id then
    return public.create_ai_chapter_raw_before_author_working(
      p_project_id, p_slug, p_title, p_content_md, p_content_json,
      p_base_version_id, p_knowledge_version, p_created_by_id, p_review_type,
      p_summary, p_metadata_json, p_base_owner_revision
    );
  end if;
  if v_document.sync_deleted_at is not null then raise exception 'DOCUMENT_NOT_FOUND'; end if;
  select * into v_working from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id
  for update;
  if not found or v_working.version_kind <> 'WORKING'
     or v_working.created_by_type <> 'AUTHOR' then
    raise exception 'STALE_PROPOSAL';
  end if;
  if p_base_version_id is distinct from v_working.id
     or p_base_owner_revision is distinct from v_document.sync_revision then
    raise exception 'STALE_PROPOSAL';
  end if;
  if p_review_type = 'CHAPTER_DRAFT'
     and left(coalesce(p_content_md, ''), char_length(coalesce(v_working.content_md, '')))
       is distinct from coalesce(v_working.content_md, '') then
    raise exception 'AUTHOR_WORKING_CONTENT_NOT_PRESERVED';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions (
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, base_owner_revision, knowledge_version, created_by_type,
    created_by_id, change_summary, proposal_metadata_json
  ) values (
    v_document.id, v_next, 'RAW', 'RAW', coalesce(p_content_md, ''), p_content_json,
    v_working.id, v_document.sync_revision, p_knowledge_version, 'GPT',
    p_created_by_id, p_summary, coalesce(p_metadata_json, '{}'::jsonb) ||
      jsonb_build_object('aiChapterSource', 'AUTHOR_WORKING',
        'approvedBaseVersionId', v_document.current_approved_version_id,
        'approvedBaseRevision', v_document.approved_revision)
  ) returning * into v_raw;
  insert into public.review_items (
    project_id, target_type, target_id, target_version_id, review_type, status,
    title, summary, created_by_type, created_by_id
  ) values (
    p_project_id, 'DOCUMENT', v_document.id, v_raw.id, p_review_type,
    'PENDING_REVIEW', p_title, p_summary, 'GPT', p_created_by_id
  ) returning * into v_review;
  update public.story_documents
  set current_raw_version_id = v_raw.id, raw_revision = raw_revision + 1
  where id = v_document.id returning * into v_document;
  update public.story_document_versions
  set base_owner_revision = v_document.sync_revision,
    proposal_metadata_json = proposal_metadata_json ||
      jsonb_build_object('aiRawOwnerRevision', v_document.sync_revision)
  where id = v_raw.id;
  return jsonb_build_object(
    'documentId', v_document.id, 'versionId', v_raw.id,
    'versionNumber', v_raw.version_number, 'versionKind', 'RAW',
    'reviewId', v_review.id, 'status', 'RAW'
  );
end;
$$;

alter function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  rename to approve_story_review_before_author_working;

create or replace function public.approve_story_review(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_expected_base_version_id uuid default null, p_review_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_working public.story_document_versions;
  v_approved public.story_document_versions;
  v_previous_approved public.story_document_versions;
  v_next integer;
  v_knowledge bigint;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.target_type <> 'DOCUMENT' then
    return public.approve_story_review_before_author_working(
      p_project_id, p_review_id, p_reviewer_id,
      p_expected_base_version_id, p_review_note
    );
  end if;
  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;
  if v_document.document_type <> 'CHAPTER' then
    return public.approve_story_review_before_author_working(
      p_project_id, p_review_id, p_reviewer_id,
      p_expected_base_version_id, p_review_note
    );
  end if;
  if v_review.status <> 'PENDING_REVIEW' then raise exception 'INVALID_STATUS_TRANSITION'; end if;
  select * into v_raw from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id for update;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  if v_raw.version_kind <> 'RAW' or v_raw.status <> 'RAW' then
    raise exception 'INVALID_VERSION_KIND';
  end if;
  if v_document.current_raw_version_id is distinct from v_raw.id then
    raise exception 'CHAPTER_RAW_NOT_CURRENT';
  end if;
  if p_expected_base_version_id is distinct from v_raw.base_version_id then
    raise exception 'VERSION_CONFLICT';
  end if;

  if v_raw.created_by_type = 'GPT'
     and v_raw.proposal_metadata_json->>'aiChapterSource' = 'AUTHOR_WORKING' then
    select * into v_working from public.story_document_versions
    where id = v_raw.base_version_id and document_id = v_document.id for update;
    if not found or v_working.version_kind <> 'WORKING'
       or v_working.created_by_type <> 'AUTHOR' then
      raise exception 'STALE_PROPOSAL';
    end if;
    -- Only AI delegated approval is workflow-gated. An author can explicitly
    -- approve an older Raw after editing Working again.
    if current_setting('novelos.approval_actor', true) = 'AI_DELEGATED'
       and (v_document.current_active_version_id is distinct from v_raw.base_version_id
         or v_document.current_approved_version_id is distinct from
           nullif(v_raw.proposal_metadata_json->>'approvedBaseVersionId', '')::uuid
         or v_document.approved_revision is distinct from
           nullif(v_raw.proposal_metadata_json->>'approvedBaseRevision', '')::bigint
         or v_document.sync_revision is distinct from v_raw.base_owner_revision) then
      raise exception 'STALE_PROPOSAL';
    end if;
  else
    if coalesce(v_document.current_approved_version_id, v_document.current_active_version_id)
         is distinct from v_raw.base_version_id
       or v_raw.base_owner_revision is distinct from v_document.approved_revision then
      raise exception 'STALE_PROPOSAL';
    end if;
  end if;

  if v_document.current_approved_version_id is not null then
    select * into v_previous_approved from public.story_document_versions
    where id = v_document.current_approved_version_id and document_id = v_document.id
    for update;
    update public.story_document_versions set status = 'SUPERSEDED'
    where id = v_previous_approved.id and version_kind = 'APPROVED';
  end if;
  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions (
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, base_owner_revision, knowledge_version, created_by_type,
    created_by_id, change_summary, proposal_metadata_json, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_next, 'APPROVED', 'APPROVED', v_raw.content_md, v_raw.content_json,
    v_raw.id, v_document.approved_revision, v_raw.knowledge_version, v_raw.created_by_type,
    v_raw.created_by_id, coalesce(v_raw.change_summary, 'Author-approved chapter raw'),
    v_raw.proposal_metadata_json, p_reviewer_id, now()
  ) returning * into v_approved;
  update public.story_documents set
    title = v_review.title,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) ||
      (coalesce(v_raw.proposal_metadata_json, '{}'::jsonb)
        - 'aiRawOwnerRevision' - 'aiChapterSource'
        - 'approvedBaseVersionId' - 'approvedBaseRevision'),
    current_approved_version_id = v_approved.id,
    current_active_version_id = v_approved.id,
    approved_revision = approved_revision + 1
  where id = v_document.id;
  update public.review_items set status = 'APPROVED', reviewed_by = p_reviewer_id,
    reviewed_at = now(), review_note = p_review_note where id = v_review.id;
  update public.story_resource_usage set approved_at = now()
  where project_id = p_project_id and approved_at is null
    and artifact_type = 'DOCUMENT_VERSION' and artifact_id = v_raw.id;

  v_knowledge := public.issue_story_knowledge_version(
    p_project_id, 'review:' || v_review.id::text || ':approved'
  );
  insert into public.audit_logs (
    actor_id, action, entity_type, entity_id, metadata, project_id, actor_type,
    actor_external_id, story_target_type, story_target_id, payload_json
  ) values (
    p_reviewer_id, 'story.review.approve', 'story_review', v_review.id,
    jsonb_build_object('knowledgeVersion', v_knowledge, 'rawVersionId', v_raw.id,
      'approvedVersionId', v_approved.id),
    p_project_id, 'AUTHOR', p_reviewer_id::text, 'DOCUMENT', v_document.id::text,
    jsonb_build_object('reviewId', v_review.id, 'targetVersionId', v_raw.id,
      'activeVersionId', v_approved.id, 'knowledgeVersion', v_knowledge)
  );
  return jsonb_build_object(
    'reviewId', v_review.id, 'status', 'APPROVED', 'targetId', v_document.id,
    'targetVersionId', v_raw.id, 'activeVersionId', v_approved.id,
    'approvedVersionId', v_approved.id, 'knowledgeVersion', v_knowledge
  );
end;
$$;

revoke execute on function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_ai_chapter_raw_before_author_working(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.approve_story_review_before_author_working(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.create_ai_chapter_raw_before_author_working(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) from service_role;
    revoke execute on function public.approve_story_review_before_author_working(uuid, uuid, uuid, uuid, text)
      from service_role;
    grant execute on function public.create_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
