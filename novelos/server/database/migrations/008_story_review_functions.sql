-- Transactional author review lifecycle and knowledge-version issuance.

create or replace function public.issue_story_knowledge_version(
  p_project_id uuid,
  p_reason text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next bigint;
begin
  select active_knowledge_version + 1
  into v_next
  from projects
  where id = p_project_id
  for update;

  if not found then
    raise exception 'PROJECT_NOT_FOUND';
  end if;

  insert into knowledge_versions (project_id, version, hash, reason)
  values (
    p_project_id,
    v_next,
    md5(p_project_id::text || ':' || v_next::text || ':' || clock_timestamp()::text),
    p_reason
  );

  update projects
  set active_knowledge_version = v_next
  where id = p_project_id;

  return v_next;
end;
$$;

create or replace function public.approve_story_review(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_expected_base_version_id uuid default null,
  p_review_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review review_items;
  v_document story_documents;
  v_doc_version story_document_versions;
  v_entity story_entities;
  v_entity_version story_entity_versions;
  v_knowledge bigint;
begin
  select * into v_review
  from review_items
  where id = p_review_id and project_id = p_project_id
  for update;

  if not found then
    raise exception 'REVIEW_NOT_FOUND';
  end if;
  if v_review.status <> 'PENDING_REVIEW' then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  if v_review.target_type = 'DOCUMENT' then
    select * into v_document
    from story_documents
    where id = v_review.target_id and project_id = p_project_id
    for update;

    select * into v_doc_version
    from story_document_versions
    where id = v_review.target_version_id
      and document_id = v_document.id
    for update;

    if p_expected_base_version_id is distinct from v_doc_version.base_version_id then
      raise exception 'VERSION_CONFLICT';
    end if;
    if v_document.current_active_version_id is distinct from v_doc_version.base_version_id then
      raise exception 'STALE_PROPOSAL';
    end if;

    if v_document.current_active_version_id is not null then
      update story_document_versions
      set status = 'SUPERSEDED'
      where id = v_document.current_active_version_id
        and status = 'APPROVED';
    end if;

    update story_document_versions
    set status = 'APPROVED',
        reviewed_by = p_reviewer_id,
        reviewed_at = now()
    where id = v_doc_version.id;

    update story_documents
    set current_active_version_id = v_doc_version.id
    where id = v_document.id;

  elsif v_review.target_type = 'ENTITY' then
    select * into v_entity
    from story_entities
    where id = v_review.target_id and project_id = p_project_id
    for update;

    select * into v_entity_version
    from story_entity_versions
    where id = v_review.target_version_id
      and entity_id = v_entity.id
    for update;

    if p_expected_base_version_id is distinct from v_entity_version.base_version_id then
      raise exception 'VERSION_CONFLICT';
    end if;
    if v_entity.active_version_id is distinct from v_entity_version.base_version_id then
      raise exception 'STALE_PROPOSAL';
    end if;

    if v_entity.active_version_id is not null then
      update story_entity_versions
      set status = 'SUPERSEDED'
      where id = v_entity.active_version_id
        and status = 'APPROVED';
    end if;

    update story_entity_versions
    set status = 'APPROVED',
        reviewed_by = p_reviewer_id,
        reviewed_at = now()
    where id = v_entity_version.id;

    update story_entities
    set active_version_id = v_entity_version.id
    where id = v_entity.id;

  elsif v_review.target_type = 'IDEA' then
    update story_ideas
    set status = 'ACTIVE'
    where id = v_review.target_id and project_id = p_project_id;

  elsif v_review.target_type = 'MOTIF' then
    update story_motifs
    set status = 'ACTIVE'
    where id = v_review.target_id
      and (project_id = p_project_id or project_id is null);

  else
    raise exception 'INVALID_REVIEW_TARGET';
  end if;

  update review_items
  set status = 'APPROVED',
      reviewed_by = p_reviewer_id,
      reviewed_at = now(),
      review_note = p_review_note
  where id = v_review.id;

  update story_resource_usage
  set approved_at = now()
  where project_id = p_project_id
    and approved_at is null
    and (
      (v_review.target_type = 'DOCUMENT'
        and artifact_type = 'DOCUMENT_VERSION'
        and artifact_id = v_review.target_version_id)
      or
      (v_review.target_type = 'ENTITY'
        and artifact_type = 'ENTITY_VERSION'
        and artifact_id = v_review.target_version_id)
      or
      (v_review.target_type = 'IDEA'
        and artifact_type = 'IDEA'
        and artifact_id = v_review.target_id)
    );

  update story_motifs motif
  set usage_count = motif.usage_count + 1,
      last_used_at = now()
  where motif.id in (
    select usage.resource_id
    from story_resource_usage usage
    where usage.project_id = p_project_id
      and usage.resource_type = 'MOTIF'
      and usage.approved_at is not null
      and (
        (v_review.target_type = 'DOCUMENT'
          and usage.artifact_type = 'DOCUMENT_VERSION'
          and usage.artifact_id = v_review.target_version_id)
        or
        (v_review.target_type = 'ENTITY'
          and usage.artifact_type = 'ENTITY_VERSION'
          and usage.artifact_id = v_review.target_version_id)
        or
        (v_review.target_type = 'IDEA'
          and usage.artifact_type = 'IDEA'
          and usage.artifact_id = v_review.target_id)
      )
  );

  v_knowledge := issue_story_knowledge_version(
    p_project_id,
    'review:' || v_review.id::text || ':approved'
  );

  insert into audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata,
    project_id,
    actor_type,
    actor_external_id,
    story_target_type,
    story_target_id,
    payload_json
  )
  values (
    p_reviewer_id,
    'story.review.approve',
    'story_review',
    v_review.id,
    jsonb_build_object('knowledgeVersion', v_knowledge),
    p_project_id,
    'AUTHOR',
    p_reviewer_id::text,
    v_review.target_type,
    v_review.target_id::text,
    jsonb_build_object(
      'reviewId', v_review.id,
      'targetVersionId', v_review.target_version_id,
      'knowledgeVersion', v_knowledge
    )
  );

  return jsonb_build_object(
    'reviewId', v_review.id,
    'status', 'APPROVED',
    'targetId', v_review.target_id,
    'targetVersionId', v_review.target_version_id,
    'knowledgeVersion', v_knowledge
  );
end;
$$;

create or replace function public.reject_story_review(
  p_project_id uuid,
  p_review_id uuid,
  p_reviewer_id uuid,
  p_review_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review review_items;
begin
  select * into v_review
  from review_items
  where id = p_review_id and project_id = p_project_id
  for update;

  if not found then
    raise exception 'REVIEW_NOT_FOUND';
  end if;
  if v_review.status <> 'PENDING_REVIEW' then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  if v_review.target_type = 'DOCUMENT' then
    update story_document_versions
    set status = 'REJECTED',
        reviewed_by = p_reviewer_id,
        reviewed_at = now()
    where id = v_review.target_version_id;
  elsif v_review.target_type = 'ENTITY' then
    update story_entity_versions
    set status = 'REJECTED',
        reviewed_by = p_reviewer_id,
        reviewed_at = now()
    where id = v_review.target_version_id;
  elsif v_review.target_type = 'IDEA' then
    update story_ideas
    set status = 'REJECTED'
    where id = v_review.target_id and project_id = p_project_id;
  elsif v_review.target_type = 'MOTIF' then
    update story_motifs
    set status = 'DRAFT'
    where id = v_review.target_id
      and (project_id = p_project_id or project_id is null);
  end if;

  update review_items
  set status = 'REJECTED',
      reviewed_by = p_reviewer_id,
      reviewed_at = now(),
      review_note = p_review_note
  where id = v_review.id;

  insert into audit_logs (
    actor_id,
    action,
    entity_type,
    entity_id,
    metadata,
    project_id,
    actor_type,
    actor_external_id,
    story_target_type,
    story_target_id,
    payload_json
  )
  values (
    p_reviewer_id,
    'story.review.reject',
    'story_review',
    v_review.id,
    jsonb_build_object('note', p_review_note),
    p_project_id,
    'AUTHOR',
    p_reviewer_id::text,
    v_review.target_type,
    v_review.target_id::text,
    jsonb_build_object('reviewId', v_review.id, 'note', p_review_note)
  );

  return jsonb_build_object(
    'reviewId', v_review.id,
    'status', 'REJECTED',
    'targetId', v_review.target_id,
    'targetVersionId', v_review.target_version_id
  );
end;
$$;
