-- Rebase author-created review revisions onto the target's current active version.
-- This lets bulk approval safely refresh a stale proposal before approving it, while
-- keeping the original GPT proposal immutable.

create or replace function public.create_author_review_revision(
  p_project_id uuid,
  p_review_id uuid,
  p_author_id uuid,
  p_content_md text default null,
  p_content_json jsonb default null,
  p_change_summary text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review review_items;
  v_source_doc story_document_versions;
  v_new_doc story_document_versions;
  v_source_entity story_entity_versions;
  v_new_entity story_entity_versions;
  v_current_base uuid;
  v_next integer;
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
    select * into v_source_doc
    from story_document_versions
    where id = v_review.target_version_id
    for update;

    select current_active_version_id into v_current_base
    from story_documents
    where id = v_source_doc.document_id
    for update;

    select coalesce(max(version_number), 0) + 1
    into v_next
    from story_document_versions
    where document_id = v_source_doc.document_id;

    insert into story_document_versions (
      document_id,
      version_number,
      status,
      content_md,
      content_json,
      base_version_id,
      knowledge_version,
      created_by_type,
      created_by_id,
      change_summary
    )
    values (
      v_source_doc.document_id,
      v_next,
      'PENDING_REVIEW',
      coalesce(p_content_md, v_source_doc.content_md),
      coalesce(p_content_json, v_source_doc.content_json),
      v_current_base,
      v_source_doc.knowledge_version,
      'AUTHOR',
      p_author_id::text,
      coalesce(p_change_summary, 'Author edit before approval')
    )
    returning * into v_new_doc;

    insert into story_resource_usage (
      project_id,
      artifact_type,
      artifact_id,
      resource_type,
      resource_id,
      resource_version,
      usage_json
    )
    select
      project_id,
      'DOCUMENT_VERSION',
      v_new_doc.id,
      resource_type,
      resource_id,
      resource_version,
      usage_json
    from story_resource_usage
    where artifact_type = 'DOCUMENT_VERSION'
      and artifact_id = v_source_doc.id
    on conflict do nothing;

    update review_items
    set target_version_id = v_new_doc.id,
        summary = coalesce(p_change_summary, summary)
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
      p_author_id,
      'story.review.edit',
      'story_review',
      v_review.id,
      jsonb_build_object('sourceVersionId', v_source_doc.id, 'newVersionId', v_new_doc.id, 'rebasedOntoVersionId', v_current_base),
      p_project_id,
      'AUTHOR',
      p_author_id::text,
      'DOCUMENT',
      v_review.target_id::text,
      jsonb_build_object('sourceVersionId', v_source_doc.id, 'newVersionId', v_new_doc.id, 'rebasedOntoVersionId', v_current_base)
    );

    return jsonb_build_object(
      'reviewId', v_review.id,
      'targetVersionId', v_new_doc.id,
      'versionNumber', v_new_doc.version_number,
      'status', v_new_doc.status,
      'baseVersionId', v_new_doc.base_version_id
    );
  end if;

  if v_review.target_type = 'ENTITY' then
    select * into v_source_entity
    from story_entity_versions
    where id = v_review.target_version_id
    for update;

    select active_version_id into v_current_base
    from story_entities
    where id = v_source_entity.entity_id
    for update;

    select coalesce(max(version_number), 0) + 1
    into v_next
    from story_entity_versions
    where entity_id = v_source_entity.entity_id;

    insert into story_entity_versions (
      entity_id,
      version_number,
      status,
      data_json,
      content_md,
      base_version_id,
      knowledge_version,
      created_by_type,
      created_by_id,
      change_summary
    )
    values (
      v_source_entity.entity_id,
      v_next,
      'PENDING_REVIEW',
      coalesce(p_content_json, v_source_entity.data_json),
      coalesce(p_content_md, v_source_entity.content_md),
      v_current_base,
      v_source_entity.knowledge_version,
      'AUTHOR',
      p_author_id::text,
      coalesce(p_change_summary, 'Author edit before approval')
    )
    returning * into v_new_entity;

    insert into story_resource_usage (
      project_id,
      artifact_type,
      artifact_id,
      resource_type,
      resource_id,
      resource_version,
      usage_json
    )
    select
      project_id,
      'ENTITY_VERSION',
      v_new_entity.id,
      resource_type,
      resource_id,
      resource_version,
      usage_json
    from story_resource_usage
    where artifact_type = 'ENTITY_VERSION'
      and artifact_id = v_source_entity.id
    on conflict do nothing;

    update review_items
    set target_version_id = v_new_entity.id,
        summary = coalesce(p_change_summary, summary)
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
      p_author_id,
      'story.review.edit',
      'story_review',
      v_review.id,
      jsonb_build_object('sourceVersionId', v_source_entity.id, 'newVersionId', v_new_entity.id, 'rebasedOntoVersionId', v_current_base),
      p_project_id,
      'AUTHOR',
      p_author_id::text,
      'ENTITY',
      v_review.target_id::text,
      jsonb_build_object('sourceVersionId', v_source_entity.id, 'newVersionId', v_new_entity.id, 'rebasedOntoVersionId', v_current_base)
    );

    return jsonb_build_object(
      'reviewId', v_review.id,
      'targetVersionId', v_new_entity.id,
      'versionNumber', v_new_entity.version_number,
      'status', v_new_entity.status,
      'baseVersionId', v_new_entity.base_version_id
    );
  end if;

  raise exception 'INVALID_REVIEW_TARGET';
end;
$$;
