-- Rebase a stale or pending review onto the exact current Cloud owner revision.
-- Proposals must remain PROPOSAL versions (not WORKING versions) and approval
-- checks both their active version pointer and the mutable owner's revision.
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
  v_review public.review_items;
  v_source_doc public.story_document_versions;
  v_new_doc public.story_document_versions;
  v_document public.story_documents;
  v_active_doc public.story_document_versions;
  v_source_entity public.story_entity_versions;
  v_new_entity public.story_entity_versions;
  v_entity public.story_entities;
  v_active_entity public.story_entity_versions;
  v_next integer;
  v_summary text;
begin
  select * into v_review
  from public.review_items
  where id = p_review_id and project_id = p_project_id
  for update;

  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.status not in ('PENDING_REVIEW', 'STALE') then
    raise exception 'INVALID_STATUS_TRANSITION';
  end if;

  if v_review.target_type = 'DOCUMENT' then
    select * into v_source_doc
    from public.story_document_versions
    where id = v_review.target_version_id
    for update;
    if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;

    select * into v_document
    from public.story_documents
    where id = v_review.target_id and project_id = p_project_id
    for update;
    if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;

    if v_document.current_active_version_id is not null then
      select * into v_active_doc
      from public.story_document_versions
      where id = v_document.current_active_version_id
        and document_id = v_document.id
      for update;
    end if;
    v_next := coalesce(v_active_doc.version_number, 1);
    v_summary := coalesce(p_change_summary, 'Author revision rebased onto current Cloud data');

    update public.story_document_versions
    set status = 'STALE'
    where id = v_source_doc.id and version_kind = 'PROPOSAL';

    insert into public.story_document_versions (
      document_id, version_number, version_kind, status, content_md, content_json,
      base_version_id, base_owner_revision, knowledge_version, created_by_type,
      created_by_id, change_summary, proposal_metadata_json
    ) values (
      v_document.id, v_next, 'PROPOSAL', 'PENDING_REVIEW',
      coalesce(p_content_md, v_source_doc.content_md),
      coalesce(p_content_json, v_source_doc.content_json),
      v_document.current_active_version_id, v_document.sync_revision,
      v_source_doc.knowledge_version, 'AUTHOR', p_author_id::text, v_summary,
      coalesce(v_source_doc.proposal_metadata_json, '{}'::jsonb)
    ) returning * into v_new_doc;

    insert into public.story_resource_usage (
      project_id, artifact_type, artifact_id, resource_type, resource_id,
      resource_version, usage_json
    )
    select project_id, 'DOCUMENT_VERSION', v_new_doc.id, resource_type,
      resource_id, resource_version, usage_json
    from public.story_resource_usage
    where artifact_type = 'DOCUMENT_VERSION' and artifact_id = v_source_doc.id
    on conflict do nothing;

    update public.review_items
    set target_version_id = v_new_doc.id, status = 'PENDING_REVIEW',
        summary = coalesce(p_change_summary, summary)
    where id = v_review.id;

    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, metadata, project_id,
      actor_type, actor_external_id, story_target_type, story_target_id, payload_json
    ) values (
      p_author_id, 'story.review.edit', 'story_review', v_review.id,
      jsonb_build_object('sourceVersionId', v_source_doc.id, 'newVersionId', v_new_doc.id,
        'rebasedOntoVersionId', v_document.current_active_version_id,
        'rebasedOntoOwnerRevision', v_document.sync_revision),
      p_project_id, 'AUTHOR', p_author_id::text, 'DOCUMENT', v_review.target_id::text,
      jsonb_build_object('sourceVersionId', v_source_doc.id, 'newVersionId', v_new_doc.id,
        'rebasedOntoVersionId', v_document.current_active_version_id,
        'rebasedOntoOwnerRevision', v_document.sync_revision)
    );

    return jsonb_build_object(
      'reviewId', v_review.id, 'targetVersionId', v_new_doc.id,
      'versionNumber', v_new_doc.version_number, 'versionKind', v_new_doc.version_kind,
      'status', v_new_doc.status, 'baseVersionId', v_new_doc.base_version_id,
      'baseOwnerRevision', v_new_doc.base_owner_revision
    );
  end if;

  if v_review.target_type = 'ENTITY' then
    select * into v_source_entity
    from public.story_entity_versions
    where id = v_review.target_version_id
    for update;
    if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;

    select * into v_entity
    from public.story_entities
    where id = v_review.target_id and project_id = p_project_id
    for update;
    if not found then raise exception 'REVIEW_TARGET_NOT_FOUND'; end if;

    if v_entity.active_version_id is not null then
      select * into v_active_entity
      from public.story_entity_versions
      where id = v_entity.active_version_id and entity_id = v_entity.id
      for update;
    end if;
    v_next := coalesce(v_active_entity.version_number, 1);
    v_summary := coalesce(p_change_summary, 'Author revision rebased onto current Cloud data');

    update public.story_entity_versions
    set status = 'STALE'
    where id = v_source_entity.id and version_kind = 'PROPOSAL';

    insert into public.story_entity_versions (
      entity_id, version_number, version_kind, status, data_json, content_md,
      base_version_id, base_owner_revision, knowledge_version, created_by_type,
      created_by_id, change_summary, proposal_metadata_json
    ) values (
      v_entity.id, v_next, 'PROPOSAL', 'PENDING_REVIEW',
      coalesce(p_content_json, v_source_entity.data_json),
      coalesce(p_content_md, v_source_entity.content_md),
      v_entity.active_version_id, v_entity.sync_revision,
      v_source_entity.knowledge_version, 'AUTHOR', p_author_id::text, v_summary,
      coalesce(v_source_entity.proposal_metadata_json, '{}'::jsonb)
    ) returning * into v_new_entity;

    insert into public.story_resource_usage (
      project_id, artifact_type, artifact_id, resource_type, resource_id,
      resource_version, usage_json
    )
    select project_id, 'ENTITY_VERSION', v_new_entity.id, resource_type,
      resource_id, resource_version, usage_json
    from public.story_resource_usage
    where artifact_type = 'ENTITY_VERSION' and artifact_id = v_source_entity.id
    on conflict do nothing;

    update public.review_items
    set target_version_id = v_new_entity.id, status = 'PENDING_REVIEW',
        summary = coalesce(p_change_summary, summary)
    where id = v_review.id;

    insert into public.audit_logs (
      actor_id, action, entity_type, entity_id, metadata, project_id,
      actor_type, actor_external_id, story_target_type, story_target_id, payload_json
    ) values (
      p_author_id, 'story.review.edit', 'story_review', v_review.id,
      jsonb_build_object('sourceVersionId', v_source_entity.id, 'newVersionId', v_new_entity.id,
        'rebasedOntoVersionId', v_entity.active_version_id,
        'rebasedOntoOwnerRevision', v_entity.sync_revision),
      p_project_id, 'AUTHOR', p_author_id::text, 'ENTITY', v_review.target_id::text,
      jsonb_build_object('sourceVersionId', v_source_entity.id, 'newVersionId', v_new_entity.id,
        'rebasedOntoVersionId', v_entity.active_version_id,
        'rebasedOntoOwnerRevision', v_entity.sync_revision)
    );

    return jsonb_build_object(
      'reviewId', v_review.id, 'targetVersionId', v_new_entity.id,
      'versionNumber', v_new_entity.version_number, 'versionKind', v_new_entity.version_kind,
      'status', v_new_entity.status, 'baseVersionId', v_new_entity.base_version_id,
      'baseOwnerRevision', v_new_entity.base_owner_revision
    );
  end if;

  raise exception 'INVALID_REVIEW_TARGET';
end;
$$;

revoke execute on function public.create_author_review_revision(
  uuid, uuid, uuid, text, jsonb, text
) from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_author_review_revision(
      uuid, uuid, uuid, text, jsonb, text
    ) to service_role;
  end if;
end;
$$;
