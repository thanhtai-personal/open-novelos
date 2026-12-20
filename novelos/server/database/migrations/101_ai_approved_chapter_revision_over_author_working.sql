-- AI may explicitly revise the Approved manuscript while an independent author
-- Working copy exists. The default author-Working continuation path and its
-- Draft chapter-list requirement remain unchanged. No story rows are backfilled.

create or replace function public.create_ai_approved_chapter_revision(
  p_project_id uuid, p_slug text, p_title text, p_content_md text,
  p_content_json jsonb, p_base_version_id uuid, p_knowledge_version bigint,
  p_created_by_id text, p_review_type text, p_summary text,
  p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_approved public.story_document_versions;
  v_working public.story_document_versions;
  v_raw public.story_document_versions;
  v_review public.review_items;
  v_next integer;
  v_knowledge bigint;
begin
  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
  for update;
  if not found or v_document.sync_deleted_at is not null then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;
  if v_document.current_approved_version_id is distinct from p_base_version_id
     or v_document.approved_revision is distinct from p_base_owner_revision then
    raise exception 'STALE_PROPOSAL';
  end if;
  select * into v_approved from public.story_document_versions
  where id = p_base_version_id and document_id = v_document.id for share;
  if not found or v_approved.version_kind <> 'APPROVED'
     or v_approved.status <> 'APPROVED' then raise exception 'STALE_PROPOSAL'; end if;
  if p_review_type <> 'REVISION' then raise exception 'INVALID_REVIEW_TYPE'; end if;

  if v_document.current_active_version_id is null
     or v_document.current_active_version_id is not distinct from p_base_version_id then
    return public.create_ai_chapter_raw(
      p_project_id, p_slug, p_title, p_content_md, p_content_json,
      p_base_version_id, p_knowledge_version, p_created_by_id, p_review_type,
      p_summary, p_metadata_json, p_base_owner_revision
    );
  end if;
  select * into v_working from public.story_document_versions
  where id = v_document.current_active_version_id and document_id = v_document.id
  for update;
  if not found or v_working.version_kind <> 'WORKING'
     or v_working.created_by_type <> 'AUTHOR' then raise exception 'STALE_PROPOSAL'; end if;

  select active_knowledge_version into v_knowledge from public.projects
  where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  if p_knowledge_version is distinct from v_knowledge then
    raise exception 'KNOWLEDGE_VERSION_MISMATCH';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions (
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, base_owner_revision, knowledge_version, created_by_type,
    created_by_id, change_summary, proposal_metadata_json
  ) values (
    v_document.id, v_next, 'RAW', 'RAW', coalesce(p_content_md, ''), p_content_json,
    p_base_version_id, p_base_owner_revision, p_knowledge_version, 'GPT',
    p_created_by_id, p_summary, coalesce(p_metadata_json, '{}'::jsonb) ||
      jsonb_build_object('aiChapterSource', 'APPROVED',
        'approvedWorkingVersionId', v_working.id)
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
  set proposal_metadata_json = proposal_metadata_json ||
    jsonb_build_object('aiRawOwnerRevision', v_document.sync_revision)
  where id = v_raw.id;
  return jsonb_build_object(
    'documentId', v_document.id, 'versionId', v_raw.id,
    'versionNumber', v_raw.version_number, 'versionKind', 'RAW',
    'reviewId', v_review.id, 'status', 'RAW'
  );
end;
$$;

-- Author edits of this Raw retain its Approved source and Working freshness
-- receipt, so a delegated approval remains possible without losing Working.
create or replace function public.create_author_review_revision(
  p_project_id uuid, p_review_id uuid, p_author_id uuid,
  p_content_md text default null, p_content_json jsonb default null,
  p_change_summary text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_source public.story_document_versions;
  v_source_working public.story_document_versions;
  v_active public.story_document_versions;
  v_raw public.story_document_versions;
  v_working_source boolean := false;
  v_approved_source boolean := false;
  v_base_version_id uuid;
  v_base_owner_revision bigint;
  v_proposal_metadata jsonb;
  v_next integer;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.target_type <> 'DOCUMENT' then
    return public.create_author_review_revision_before_chapter_branches(
      p_project_id, p_review_id, p_author_id,
      p_content_md, p_content_json, p_change_summary
    );
  end if;
  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;
  if v_document.document_type <> 'CHAPTER' then
    return public.create_author_review_revision_before_chapter_branches(
      p_project_id, p_review_id, p_author_id,
      p_content_md, p_content_json, p_change_summary
    );
  end if;
  if v_review.status not in ('PENDING_REVIEW', 'STALE') then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;
  select * into v_source from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id for update;
  if not found or v_source.version_kind <> 'RAW' then
    raise exception 'INVALID_VERSION_KIND';
  end if;

  if v_source.base_version_id is not null then
    select * into v_source_working from public.story_document_versions
    where id = v_source.base_version_id and document_id = v_document.id;
    v_working_source := found and v_source_working.version_kind = 'WORKING'
      and v_source_working.created_by_type = 'AUTHOR';
  end if;
  if v_source.proposal_metadata_json->>'aiChapterSource' = 'APPROVED'
     and v_source.base_version_id = v_document.current_approved_version_id then
    select * into v_active from public.story_document_versions
    where id = v_document.current_active_version_id and document_id = v_document.id;
    v_approved_source := found and v_active.version_kind = 'WORKING'
      and v_active.created_by_type = 'AUTHOR'
      and v_active.id::text = v_source.proposal_metadata_json->>'approvedWorkingVersionId';
  end if;
  v_base_version_id := case when v_working_source then v_source.base_version_id
    else coalesce(v_document.current_approved_version_id, v_document.current_active_version_id) end;
  v_base_owner_revision := case when v_working_source then v_document.sync_revision
    else v_document.approved_revision end;
  v_proposal_metadata := coalesce(v_source.proposal_metadata_json, '{}'::jsonb)
    - 'aiRawOwnerRevision' - 'aiChapterSource'
    - 'approvedBaseVersionId' - 'approvedBaseRevision'
    - 'approvedWorkingVersionId';
  if v_working_source then
    v_proposal_metadata := v_proposal_metadata || jsonb_build_object(
      'aiChapterSource', 'AUTHOR_WORKING',
      'approvedBaseVersionId', case
        when v_source.proposal_metadata_json->>'aiChapterSource' = 'AUTHOR_WORKING'
          then v_source.proposal_metadata_json->'approvedBaseVersionId'
        else to_jsonb(v_document.current_approved_version_id) end,
      'approvedBaseRevision', case
        when v_source.proposal_metadata_json->>'aiChapterSource' = 'AUTHOR_WORKING'
          then v_source.proposal_metadata_json->'approvedBaseRevision'
        else to_jsonb(v_document.approved_revision) end
    );
  elsif v_approved_source then
    v_proposal_metadata := v_proposal_metadata || jsonb_build_object(
      'aiChapterSource', 'APPROVED', 'approvedWorkingVersionId', v_active.id
    );
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions (
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, base_owner_revision, knowledge_version, created_by_type,
    created_by_id, change_summary, proposal_metadata_json
  ) values (
    v_document.id, v_next, 'RAW', 'RAW', coalesce(p_content_md, v_source.content_md),
    coalesce(p_content_json, v_source.content_json), v_base_version_id,
    v_base_owner_revision, v_source.knowledge_version, 'AUTHOR', p_author_id::text,
    coalesce(p_change_summary, 'Author-edited chapter raw'), v_proposal_metadata
  ) returning * into v_raw;
  update public.story_documents
  set current_raw_version_id = v_raw.id, raw_revision = raw_revision + 1
  where id = v_document.id returning * into v_document;
  if v_working_source or v_approved_source then
    update public.story_document_versions
    set base_owner_revision = case when v_working_source
        then v_document.sync_revision else base_owner_revision end,
      proposal_metadata_json = proposal_metadata_json ||
        jsonb_build_object('aiRawOwnerRevision', v_document.sync_revision)
    where id = v_raw.id;
    if v_working_source then v_raw.base_owner_revision := v_document.sync_revision; end if;
  end if;
  update public.review_items
  set target_version_id = v_raw.id, status = 'PENDING_REVIEW',
    summary = coalesce(p_change_summary, summary)
  where id = v_review.id;
  insert into public.story_resource_usage (
    project_id, artifact_type, artifact_id, resource_type, resource_id,
    resource_version, usage_json
  ) select project_id, 'DOCUMENT_VERSION', v_raw.id, resource_type,
      resource_id, resource_version, usage_json
    from public.story_resource_usage
    where artifact_type = 'DOCUMENT_VERSION' and artifact_id = v_source.id
    on conflict do nothing;
  return jsonb_build_object(
    'reviewId', v_review.id, 'targetVersionId', v_raw.id,
    'versionNumber', v_raw.version_number, 'versionKind', v_raw.version_kind,
    'status', v_raw.status, 'baseVersionId', v_raw.base_version_id,
    'baseOwnerRevision', v_raw.base_owner_revision
  );
end;
$$;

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
  v_active public.story_document_versions;
  v_approved public.story_document_versions;
  v_previous_approved public.story_document_versions;
  v_result_active_version_id uuid;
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

  if v_raw.proposal_metadata_json->>'aiChapterSource' = 'AUTHOR_WORKING' then
    if current_setting('novelos.approval_actor', true) = 'AI_DELEGATED' then
      select * into v_working from public.story_document_versions
      where id = v_raw.base_version_id and document_id = v_document.id for update;
      if not found or v_working.version_kind <> 'WORKING'
         or v_working.created_by_type <> 'AUTHOR'
         or v_document.current_active_version_id is distinct from v_raw.base_version_id
         or v_document.current_approved_version_id is distinct from
           nullif(v_raw.proposal_metadata_json->>'approvedBaseVersionId', '')::uuid
         or v_document.approved_revision is distinct from
           nullif(v_raw.proposal_metadata_json->>'approvedBaseRevision', '')::bigint
         or v_document.sync_revision is distinct from v_raw.base_owner_revision then
        raise exception 'STALE_PROPOSAL';
      end if;
    end if;
  else
    if current_setting('novelos.approval_actor', true) = 'AI_DELEGATED'
       and v_document.current_active_version_id is not null then
      select * into v_active from public.story_document_versions
      where id = v_document.current_active_version_id and document_id = v_document.id;
      if found and v_active.version_kind = 'WORKING'
         and v_active.created_by_type = 'AUTHOR'
         and (v_raw.proposal_metadata_json->>'aiChapterSource' <> 'APPROVED'
           or v_raw.proposal_metadata_json->>'approvedWorkingVersionId' is distinct from v_active.id::text
           or v_document.sync_revision is distinct from
             nullif(v_raw.proposal_metadata_json->>'aiRawOwnerRevision', '')::bigint) then
        raise exception 'STALE_PROPOSAL';
      end if;
    end if;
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

  v_result_active_version_id := v_approved.id;
  if (current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
      and (v_document.current_active_version_id is distinct from v_raw.base_version_id
        or v_document.sync_revision is distinct from v_raw.base_owner_revision))
     or (v_raw.proposal_metadata_json->>'aiChapterSource' = 'APPROVED'
      and v_document.current_active_version_id is distinct from v_raw.base_version_id) then
    select * into v_active from public.story_document_versions
    where id = v_document.current_active_version_id and document_id = v_document.id
    for update;
    if found and v_active.version_kind = 'WORKING'
       and v_active.created_by_type = 'AUTHOR' then
      v_result_active_version_id := v_active.id;
    end if;
  end if;

  update public.story_documents set
    title = v_review.title,
    metadata_json = coalesce(metadata_json, '{}'::jsonb) ||
      (coalesce(v_raw.proposal_metadata_json, '{}'::jsonb)
        - 'aiRawOwnerRevision' - 'aiChapterSource'
        - 'approvedBaseVersionId' - 'approvedBaseRevision'
        - 'approvedWorkingVersionId'),
    current_approved_version_id = v_approved.id,
    current_active_version_id = v_result_active_version_id,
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
      'activeVersionId', v_result_active_version_id, 'knowledgeVersion', v_knowledge)
  );
  return jsonb_build_object(
    'reviewId', v_review.id, 'status', 'APPROVED', 'targetId', v_document.id,
    'targetVersionId', v_raw.id, 'activeVersionId', v_result_active_version_id,
    'approvedVersionId', v_approved.id, 'knowledgeVersion', v_knowledge
  );
end;
$$;

revoke execute on function public.create_ai_approved_chapter_revision(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_ai_approved_chapter_revision(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
