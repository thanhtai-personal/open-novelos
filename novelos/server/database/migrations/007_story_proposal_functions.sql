-- Transactional creation helpers for GPT proposals.

create or replace function public.create_story_document_proposal(
  p_project_id uuid,
  p_document_type text,
  p_slug text,
  p_title text,
  p_content_md text,
  p_content_json jsonb,
  p_base_version_id uuid,
  p_knowledge_version bigint,
  p_created_by_id text,
  p_review_type text,
  p_summary text,
  p_metadata_json jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_document story_documents;
  v_version story_document_versions;
  v_review review_items;
  v_next integer;
begin
  insert into story_documents (
    project_id, document_type, slug, title, metadata_json
  )
  values (
    p_project_id, p_document_type, p_slug, p_title, coalesce(p_metadata_json, '{}'::jsonb)
  )
  on conflict (project_id, document_type, slug) do nothing;

  select * into v_document
  from story_documents
  where project_id = p_project_id
    and document_type = p_document_type
    and slug = p_slug
  for update;

  if not found then
    raise exception 'DOCUMENT_NOT_FOUND';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from story_document_versions
  where document_id = v_document.id;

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
    v_document.id,
    v_next,
    'PENDING_REVIEW',
    coalesce(p_content_md, ''),
    p_content_json,
    p_base_version_id,
    p_knowledge_version,
    'GPT',
    p_created_by_id,
    p_summary
  )
  returning * into v_version;

  insert into review_items (
    project_id,
    target_type,
    target_id,
    target_version_id,
    review_type,
    status,
    title,
    summary,
    created_by_type,
    created_by_id
  )
  values (
    p_project_id,
    'DOCUMENT',
    v_document.id,
    v_version.id,
    p_review_type,
    'PENDING_REVIEW',
    p_title,
    p_summary,
    'GPT',
    p_created_by_id
  )
  returning * into v_review;

  return jsonb_build_object(
    'documentId', v_document.id,
    'versionId', v_version.id,
    'versionNumber', v_version.version_number,
    'reviewId', v_review.id,
    'status', v_version.status
  );
end;
$$;

create or replace function public.create_story_entity_proposal(
  p_project_id uuid,
  p_entity_type text,
  p_slug text,
  p_canonical_name text,
  p_data_json jsonb,
  p_content_md text,
  p_base_version_id uuid,
  p_knowledge_version bigint,
  p_created_by_id text,
  p_review_type text,
  p_summary text,
  p_metadata_json jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity story_entities;
  v_version story_entity_versions;
  v_review review_items;
  v_next integer;
begin
  insert into story_entities (
    project_id, entity_type, canonical_name, slug, metadata_json
  )
  values (
    p_project_id, p_entity_type, p_canonical_name, p_slug, coalesce(p_metadata_json, '{}'::jsonb)
  )
  on conflict (project_id, entity_type, slug) do nothing;

  select * into v_entity
  from story_entities
  where project_id = p_project_id
    and entity_type = p_entity_type
    and slug = p_slug
  for update;

  if not found then
    raise exception 'ENTITY_NOT_FOUND';
  end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from story_entity_versions
  where entity_id = v_entity.id;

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
    v_entity.id,
    v_next,
    'PENDING_REVIEW',
    coalesce(p_data_json, '{}'::jsonb),
    coalesce(p_content_md, ''),
    p_base_version_id,
    p_knowledge_version,
    'GPT',
    p_created_by_id,
    p_summary
  )
  returning * into v_version;

  insert into review_items (
    project_id,
    target_type,
    target_id,
    target_version_id,
    review_type,
    status,
    title,
    summary,
    created_by_type,
    created_by_id
  )
  values (
    p_project_id,
    'ENTITY',
    v_entity.id,
    v_version.id,
    p_review_type,
    'PENDING_REVIEW',
    p_canonical_name,
    p_summary,
    'GPT',
    p_created_by_id
  )
  returning * into v_review;

  return jsonb_build_object(
    'entityId', v_entity.id,
    'versionId', v_version.id,
    'versionNumber', v_version.version_number,
    'reviewId', v_review.id,
    'status', v_version.status
  );
end;
$$;

create or replace function public.create_story_idea_proposal(
  p_project_id uuid,
  p_title text,
  p_summary text,
  p_content_md text,
  p_priority text,
  p_tags text[],
  p_created_by_id text,
  p_origin text default 'GPT'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_idea story_ideas;
  v_review review_items;
begin
  insert into story_ideas (
    project_id,
    title,
    summary,
    content_md,
    status,
    priority,
    tags,
    origin,
    created_by_type,
    created_by_id
  )
  values (
    p_project_id,
    p_title,
    coalesce(p_summary, ''),
    coalesce(p_content_md, ''),
    'INBOX',
    coalesce(p_priority, 'MEDIUM'),
    coalesce(p_tags, '{}'::text[]),
    p_origin,
    'GPT',
    p_created_by_id
  )
  returning * into v_idea;

  insert into review_items (
    project_id,
    target_type,
    target_id,
    review_type,
    status,
    title,
    summary,
    created_by_type,
    created_by_id
  )
  values (
    p_project_id,
    'IDEA',
    v_idea.id,
    'IDEA',
    'PENDING_REVIEW',
    p_title,
    p_summary,
    'GPT',
    p_created_by_id
  )
  returning * into v_review;

  return jsonb_build_object(
    'ideaId', v_idea.id,
    'reviewId', v_review.id,
    'status', 'PENDING_REVIEW'
  );
end;
$$;
