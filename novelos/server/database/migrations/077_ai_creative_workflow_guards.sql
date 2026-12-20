-- AI-only workflow gates and independent chapter branches.
-- No existing story data is rewritten or backfilled by this migration.

alter table public.story_documents
  add column if not exists current_raw_version_id uuid,
  add column if not exists current_approved_version_id uuid,
  add column if not exists current_public_version_id uuid,
  add column if not exists raw_revision bigint not null default 0,
  add column if not exists approved_revision bigint not null default 0,
  add column if not exists public_revision bigint not null default 0;

alter table public.story_documents
  drop constraint if exists story_documents_current_raw_version_id_fkey,
  drop constraint if exists story_documents_current_approved_version_id_fkey,
  drop constraint if exists story_documents_current_public_version_id_fkey;
alter table public.story_documents
  add constraint story_documents_current_raw_version_id_fkey
    foreign key (current_raw_version_id) references public.story_document_versions(id) on delete set null,
  add constraint story_documents_current_approved_version_id_fkey
    foreign key (current_approved_version_id) references public.story_document_versions(id) on delete set null,
  add constraint story_documents_current_public_version_id_fkey
    foreign key (current_public_version_id) references public.story_document_versions(id) on delete set null;

alter table public.story_document_versions
  drop constraint if exists story_document_versions_version_kind_check;
alter table public.story_document_versions
  add constraint story_document_versions_version_kind_check
  check (version_kind in ('WORKING', 'RELEASE', 'PROPOSAL', 'SNAPSHOT', 'RAW', 'APPROVED', 'PUBLIC'));

create index if not exists idx_story_documents_current_raw_version
  on public.story_documents(current_raw_version_id)
  where current_raw_version_id is not null;
create index if not exists idx_story_documents_current_approved_version
  on public.story_documents(current_approved_version_id)
  where current_approved_version_id is not null;
create index if not exists idx_story_documents_current_public_version
  on public.story_documents(current_public_version_id)
  where current_public_version_id is not null;
create index if not exists idx_story_document_versions_chapter_branches
  on public.story_document_versions(document_id, version_kind, created_at desc)
  where version_kind in ('RAW', 'APPROVED', 'PUBLIC');

create or replace function public.guard_chapter_branch_pointers()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.document_type <> 'CHAPTER' and (
    new.current_raw_version_id is not null
    or new.current_approved_version_id is not null
    or new.current_public_version_id is not null
  ) then
    raise exception 'CHAPTER_BRANCH_POINTER_DOCUMENT_TYPE_MISMATCH';
  end if;
  if new.current_raw_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_raw_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'RAW'
  ) then raise exception 'CHAPTER_RAW_POINTER_INVALID'; end if;
  if new.current_approved_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_approved_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'APPROVED'
  ) then raise exception 'CHAPTER_APPROVED_POINTER_INVALID'; end if;
  if new.current_public_version_id is not null and not exists (
    select 1 from public.story_document_versions version_row
    where version_row.id = new.current_public_version_id
      and version_row.document_id = new.id and version_row.version_kind = 'PUBLIC'
  ) then raise exception 'CHAPTER_PUBLIC_POINTER_INVALID'; end if;
  return new;
end;
$$;

drop trigger if exists guard_chapter_branch_pointers on public.story_documents;
create trigger guard_chapter_branch_pointers
before insert or update on public.story_documents
for each row execute function public.guard_chapter_branch_pointers();

create or replace function public.create_ai_chapter_raw(
  p_project_id uuid, p_slug text, p_title text, p_content_md text,
  p_content_json jsonb, p_base_version_id uuid, p_knowledge_version bigint,
  p_created_by_id text, p_review_type text, p_summary text,
  p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_result jsonb;
  v_document public.story_documents;
  v_raw public.story_document_versions;
begin
  v_result := public.create_story_document_proposal(
    p_project_id, 'CHAPTER', p_slug, p_title, p_content_md, p_content_json,
    p_base_version_id, p_knowledge_version, p_created_by_id, p_review_type,
    p_summary, p_metadata_json, p_base_owner_revision
  );

  select * into v_raw from public.story_document_versions
  where id = (v_result->>'versionId')::uuid for update;
  select * into v_document from public.story_documents
  where id = v_raw.document_id and project_id = p_project_id for update;

  if coalesce(v_document.current_approved_version_id, v_document.current_active_version_id)
       is distinct from p_base_version_id then
    raise exception 'STALE_PROPOSAL';
  end if;

  update public.story_document_versions
  set version_kind = 'RAW', status = 'RAW'
  where id = v_raw.id;
  update public.story_documents
  set current_raw_version_id = v_raw.id, raw_revision = raw_revision + 1
  where id = v_document.id
  returning * into v_document;
  update public.story_document_versions
  set base_owner_revision = v_document.approved_revision
  where id = v_raw.id;

  return v_result || jsonb_build_object('versionKind', 'RAW', 'status', 'RAW');
end;
$$;

-- The legacy function remains the implementation for non-chapter review targets.
alter function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  rename to approve_story_review_before_chapter_branches;

create or replace function public.approve_story_review(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_expected_base_version_id uuid default null, p_review_note text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_approved public.story_document_versions;
  v_previous_approved public.story_document_versions;
  v_next integer;
  v_knowledge bigint;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;

  if v_review.target_type <> 'DOCUMENT' then
    return public.approve_story_review_before_chapter_branches(
      p_project_id, p_review_id, p_reviewer_id,
      p_expected_base_version_id, p_review_note
    );
  end if;
  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id for update;
  if v_document.document_type <> 'CHAPTER' then
    return public.approve_story_review_before_chapter_branches(
      p_project_id, p_review_id, p_reviewer_id,
      p_expected_base_version_id, p_review_note
    );
  end if;

  if v_review.status <> 'PENDING_REVIEW' then raise exception 'INVALID_STATUS_TRANSITION'; end if;
  select * into v_raw from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id for update;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;
  if v_raw.version_kind <> 'RAW' or v_raw.status <> 'RAW' then raise exception 'INVALID_VERSION_KIND'; end if;
  if p_expected_base_version_id is distinct from v_raw.base_version_id then raise exception 'VERSION_CONFLICT'; end if;
  if coalesce(v_document.current_approved_version_id, v_document.current_active_version_id)
       is distinct from v_raw.base_version_id then raise exception 'STALE_PROPOSAL'; end if;
  if v_raw.base_owner_revision is distinct from v_document.approved_revision then
    raise exception 'STALE_PROPOSAL';
  end if;

  if v_document.current_approved_version_id is not null then
    select * into v_previous_approved from public.story_document_versions
    where id = v_document.current_approved_version_id and document_id = v_document.id for update;
    update public.story_document_versions set status = 'SUPERSEDED'
    where id = v_previous_approved.id and version_kind = 'APPROVED';
  end if;
  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions(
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
    metadata_json = coalesce(metadata_json, '{}'::jsonb) || coalesce(v_raw.proposal_metadata_json, '{}'::jsonb),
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
  insert into public.audit_logs(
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

alter function public.create_author_review_revision(uuid, uuid, uuid, text, jsonb, text)
  rename to create_author_review_revision_before_chapter_branches;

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
  v_raw public.story_document_versions;
  v_next integer;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id for update;
  if not found then raise exception 'REVIEW_NOT_FOUND'; end if;
  if v_review.target_type <> 'DOCUMENT' then
    return public.create_author_review_revision_before_chapter_branches(
      p_project_id, p_review_id, p_author_id, p_content_md, p_content_json, p_change_summary
    );
  end if;
  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id for update;
  if v_document.document_type <> 'CHAPTER' then
    return public.create_author_review_revision_before_chapter_branches(
      p_project_id, p_review_id, p_author_id, p_content_md, p_content_json, p_change_summary
    );
  end if;
  if v_review.status not in ('PENDING_REVIEW', 'STALE') then raise exception 'INVALID_STATUS_TRANSITION'; end if;
  select * into v_source from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id for update;
  if not found or v_source.version_kind <> 'RAW' then raise exception 'INVALID_VERSION_KIND'; end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md, content_json,
    base_version_id, base_owner_revision, knowledge_version, created_by_type,
    created_by_id, change_summary, proposal_metadata_json
  ) values (
    v_document.id, v_next, 'RAW', 'RAW', coalesce(p_content_md, v_source.content_md),
    coalesce(p_content_json, v_source.content_json),
    coalesce(v_document.current_approved_version_id, v_document.current_active_version_id),
    v_document.approved_revision, v_source.knowledge_version, 'AUTHOR', p_author_id::text,
    coalesce(p_change_summary, 'Author-edited chapter raw'), v_source.proposal_metadata_json
  ) returning * into v_raw;
  update public.story_documents
    set current_raw_version_id = v_raw.id, raw_revision = raw_revision + 1
    where id = v_document.id;
  update public.review_items set target_version_id = v_raw.id, status = 'PENDING_REVIEW',
    summary = coalesce(p_change_summary, summary) where id = v_review.id;
  insert into public.story_resource_usage(
    project_id, artifact_type, artifact_id, resource_type, resource_id,
    resource_version, usage_json
  ) select project_id, 'DOCUMENT_VERSION', v_raw.id, resource_type, resource_id,
      resource_version, usage_json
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

-- Mark only delegated AI approvals. Direct author approval intentionally remains
-- an author override and is not blocked by AI workflow gates.
alter function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid)
  rename to approve_story_review_with_mcp_session_before_ai_guards;
create or replace function public.approve_story_review_with_mcp_session(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_oauth_client_id text, p_chat_session_hash text,
  p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_story_review_with_mcp_session_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_oauth_client_id,
    p_chat_session_hash, p_expected_base_version_id
  );
end;
$$;

alter function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid)
  rename to approve_gpt_outline_proposal_before_ai_guards;
create or replace function public.approve_gpt_outline_proposal(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_credential_id uuid, p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_gpt_outline_proposal_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_credential_id,
    p_expected_base_version_id
  );
end;
$$;

create or replace function public.guard_ai_outline_approval()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_child public.story_document_versions;
  v_child_document public.story_documents;
  v_child_level integer;
  v_active_level integer;
  v_edge_count integer;
  edge record;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' or new.review_type <> 'OUTLINE_PROPOSAL'
     or new.created_by_type <> 'GPT' then
    return new;
  end if;
  select * into v_child from public.story_document_versions where id = new.target_version_id;
  select * into v_child_document from public.story_documents
    where id = new.target_id and project_id = new.project_id;
  if v_child_document.document_type not in ('ARC_OUTLINE', 'CHAPTER_OUTLINE') then return new; end if;
  v_child_level := nullif(v_child.content_json->>'resolutionLevel', '')::integer;
  if v_child_level = 1 then return new; end if;

  if v_child_document.current_active_version_id is not null then
    select nullif(content_json->>'resolutionLevel', '')::integer into v_active_level
    from public.story_document_versions where id = v_child_document.current_active_version_id;
    if v_active_level is not null and v_active_level <> v_child_level then
      raise exception 'OUTLINE_LEVEL_REQUIRES_NEW_NODE';
    end if;
  end if;
  select count(*) into v_edge_count from public.outline_refinement_edges
    where review_id = new.id and child_version_id = new.target_version_id;
  if v_edge_count = 0 then raise exception 'REFINEMENT_PARENT_NOT_APPROVED'; end if;

  for edge in select refinement.* from public.outline_refinement_edges refinement
    where refinement.review_id = new.id and refinement.child_version_id = new.target_version_id
  loop
    if edge.parent_resolution_level <> edge.child_resolution_level - 1
       or not exists (
         select 1 from public.story_documents parent_document
         join public.story_document_versions parent_version
           on parent_version.id = edge.parent_version_id
          and parent_version.document_id = parent_document.id
         where parent_document.id = edge.parent_document_id
           and parent_document.current_active_version_id = edge.parent_version_id
           and parent_document.sync_revision = edge.parent_owner_revision
           and parent_version.status = 'APPROVED'
       ) then
      raise exception 'REFINEMENT_PARENT_NOT_APPROVED';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists guard_ai_outline_approval on public.review_items;
create trigger guard_ai_outline_approval
before update of status on public.review_items
for each row execute function public.guard_ai_outline_approval();

create or replace function public.publish_story_chapter_versions(
  p_project_id uuid, p_chapters jsonb
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_story public.stories;
  v_item jsonb;
  v_document public.story_documents;
  v_approved public.story_document_versions;
  v_public public.story_document_versions;
  v_next integer;
  v_number integer;
  v_count integer := 0;
  v_total integer := 0;
begin
  if p_chapters is null or jsonb_typeof(p_chapters) <> 'array'
     or jsonb_array_length(p_chapters) = 0 then raise exception 'PUBLIC_STORY_CHAPTERS_INVALID'; end if;
  select * into v_story from public.stories where project_id = p_project_id for update;
  if not found or not v_story.is_public then raise exception 'PUBLIC_STORY_REQUIRED'; end if;

  for v_item in select value from jsonb_array_elements(p_chapters)
  loop
    select * into v_document from public.story_documents
      where id = (v_item->>'documentId')::uuid and project_id = p_project_id
        and document_type = 'CHAPTER' for update;
    if not found then raise exception 'PUBLIC_CHAPTER_DOCUMENT_NOT_FOUND'; end if;
    select * into v_approved from public.story_document_versions
      where id = (v_item->>'approvedVersionId')::uuid and document_id = v_document.id for update;
    if not found or v_approved.version_kind <> 'APPROVED' or v_approved.status <> 'APPROVED'
       or v_document.current_approved_version_id is distinct from v_approved.id then
      raise exception 'PUBLIC_CHAPTER_APPROVED_VERSION_REQUIRED';
    end if;
    v_number := nullif(v_document.metadata_json->>'chapterNumber', '')::integer;
    if v_number is null or v_number <= 0 then raise exception 'PUBLIC_CHAPTER_INVALID'; end if;

    update public.story_document_versions set status = 'SUPERSEDED'
      where id = v_document.current_public_version_id and version_kind = 'PUBLIC';
    select coalesce(max(version_number), 0) + 1 into v_next
      from public.story_document_versions where document_id = v_document.id;
    insert into public.story_document_versions(
      document_id, version_number, version_kind, status, content_md, content_json,
      base_version_id, base_owner_revision, knowledge_version, created_by_type,
      created_by_id, change_summary, proposal_metadata_json, reviewed_by, reviewed_at
    ) values (
      v_document.id, v_next, 'PUBLIC', 'PUBLISHED', v_approved.content_md,
      v_approved.content_json, v_approved.id, v_document.public_revision,
      v_approved.knowledge_version, 'AUTHOR', v_approved.created_by_id,
      'Published from approved chapter branch', v_approved.proposal_metadata_json,
      v_approved.reviewed_by, now()
    ) returning * into v_public;
    update public.story_documents set current_public_version_id = v_public.id,
      public_revision = public_revision + 1 where id = v_document.id;

    insert into public.chapters(
      story_id, chapter_number, title, slug, content, excerpt, status,
      access_type, price_credit, published_at, updated_at
    ) values (
      v_story.id, v_number, v_document.title,
      v_story.slug || '-chuong-' || v_number::text, v_public.content_md,
      left(regexp_replace(v_public.content_md, E'\\s+', ' ', 'g'), 500),
      'published', 'free', 0, now(), now()
    ) on conflict (story_id, chapter_number) do update set
      title = excluded.title, slug = excluded.slug, content = excluded.content,
      excerpt = excluded.excerpt, status = 'published',
      published_at = coalesce(chapters.published_at, excluded.published_at),
      updated_at = excluded.updated_at;
    v_count := v_count + 1;
  end loop;
  select count(*)::integer into v_total from public.chapters
    where story_id = v_story.id and status = 'published';
  update public.stories set total_chapters = v_total, updated_at = now() where id = v_story.id;
  return jsonb_build_object('published', v_count, 'publishedChapterCount', v_total);
end;
$$;

revoke execute on function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.publish_story_chapter_versions(uuid, jsonb)
  from public, anon, authenticated;
revoke execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.create_author_review_revision(uuid, uuid, uuid, text, jsonb, text)
  from public, anon, authenticated;
revoke execute on function public.approve_story_review_before_chapter_branches(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.create_author_review_revision_before_chapter_branches(uuid, uuid, uuid, text, jsonb, text)
  from public, anon, authenticated;
revoke execute on function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function public.approve_story_review_with_mcp_session_before_ai_guards(uuid, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.approve_gpt_outline_proposal_before_ai_guards(uuid, uuid, uuid, uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
    grant execute on function public.publish_story_chapter_versions(uuid, jsonb) to service_role;
    grant execute on function public.approve_story_review(uuid, uuid, uuid, uuid, text) to service_role;
    grant execute on function public.create_author_review_revision(uuid, uuid, uuid, text, jsonb, text) to service_role;
    grant execute on function public.approve_story_review_with_mcp_session(uuid, uuid, uuid, text, text, uuid) to service_role;
    grant execute on function public.approve_gpt_outline_proposal(uuid, uuid, uuid, uuid, uuid) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
