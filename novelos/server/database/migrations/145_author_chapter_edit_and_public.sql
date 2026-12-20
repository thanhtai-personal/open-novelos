-- Author-owned EDIT revisions are independent from AI RAW and review items.
-- The reader copy and active PUBLIC pointer change in the same transaction.

create or replace function public.create_author_chapter_edit(
  p_project_id uuid, p_document_id uuid, p_source_version_id uuid,
  p_author_id uuid, p_summary text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_source public.story_document_versions;
  v_edit public.story_document_versions;
  v_next integer;
begin
  select * into v_document from public.story_documents
  where id = p_document_id and project_id = p_project_id
    and document_type = 'CHAPTER' and sync_deleted_at is null for update;
  if not found then raise exception 'CHAPTER_DOCUMENT_NOT_FOUND'; end if;
  select * into v_source from public.story_document_versions
  where id = p_source_version_id and document_id = v_document.id;
  if not found then raise exception 'CHAPTER_SOURCE_VERSION_NOT_FOUND'; end if;
  if not (
    (v_source.version_kind = 'RAW' and v_source.status = 'RAW'
      and v_document.current_raw_version_id = v_source.id)
    or (v_source.version_kind = 'EDIT' and v_source.status = 'DRAFT')
    or (v_source.version_kind = 'APPROVED' and v_source.status = 'APPROVED'
      and v_document.current_approved_version_id = v_source.id)
    or (v_source.version_kind = 'WORKING'
      and v_source.created_by_type = 'AUTHOR'
      and v_document.current_active_version_id = v_source.id)
  ) then raise exception 'CHAPTER_EDIT_SOURCE_INVALID'; end if;

  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md,
    content_json, base_version_id, knowledge_version, created_by_type,
    created_by_id, change_summary, updated_at
  ) values (
    v_document.id, v_next, 'EDIT', 'DRAFT', v_source.content_md,
    v_source.content_json, v_source.id, v_source.knowledge_version, 'AUTHOR',
    p_author_id::text, p_summary, clock_timestamp()
  ) returning * into v_edit;
  update public.story_documents set current_edit_version_id = v_edit.id
  where id = v_document.id;
  perform public.issue_story_knowledge_version(p_project_id, 'chapter-edit-create');
  return jsonb_build_object(
    'documentId', v_document.id, 'versionId', v_edit.id,
    'versionNumber', v_edit.version_number, 'sourceVersionId', v_source.id,
    'updatedAt', v_edit.updated_at, 'status', v_edit.status
  );
end;
$$;

create or replace function public.save_author_chapter_edit(
  p_project_id uuid, p_edit_version_id uuid, p_content_md text,
  p_expected_updated_at timestamptz, p_author_id uuid,
  p_summary text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_edit public.story_document_versions;
begin
  if nullif(btrim(p_content_md), '') is null or p_expected_updated_at is null then
    raise exception 'CHAPTER_EDIT_INVALID';
  end if;
  select document.* into v_document from public.story_documents document
  join public.story_document_versions version_row
    on version_row.document_id = document.id
  where version_row.id = p_edit_version_id and document.project_id = p_project_id
    and document.document_type = 'CHAPTER'
    and document.sync_deleted_at is null for update of document;
  if not found then raise exception 'CHAPTER_DOCUMENT_NOT_FOUND'; end if;
  select * into v_edit from public.story_document_versions
  where id = p_edit_version_id and document_id = v_document.id for update;
  if v_edit.version_kind <> 'EDIT' or v_edit.status <> 'DRAFT' then
    raise exception 'CHAPTER_EDIT_VERSION_REQUIRED';
  end if;
  if v_edit.updated_at is distinct from p_expected_updated_at then
    raise exception 'CHAPTER_EDIT_STALE';
  end if;
  update public.story_document_versions set
    content_md = p_content_md,
    content_json = (coalesce(content_json, '{}'::jsonb)
      - 'aiWorldDelta' - 'aiProseReview' - 'aiContinuity')
      || jsonb_build_object('authorEdited', true),
    change_summary = coalesce(p_summary, change_summary),
    created_by_id = p_author_id::text
  where id = v_edit.id returning * into v_edit;
  perform public.issue_story_knowledge_version(p_project_id, 'chapter-edit-save');
  return jsonb_build_object(
    'documentId', v_document.id, 'versionId', v_edit.id,
    'versionNumber', v_edit.version_number, 'updatedAt', v_edit.updated_at,
    'status', v_edit.status
  );
end;
$$;

create or replace function public.publish_author_chapter_edit(
  p_project_id uuid, p_document_id uuid, p_edit_version_id uuid,
  p_author_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_story public.stories;
  v_document public.story_documents;
  v_edit public.story_document_versions;
  v_public public.story_document_versions;
  v_number integer;
  v_next integer;
  v_total integer;
  v_has_downstream boolean;
begin
  select * into v_story from public.stories
  where project_id = p_project_id for update;
  if not found or not v_story.is_public then raise exception 'PUBLIC_STORY_REQUIRED'; end if;
  select * into v_document from public.story_documents
  where id = p_document_id and project_id = p_project_id
    and document_type = 'CHAPTER' and sync_deleted_at is null for update;
  if not found then raise exception 'CHAPTER_DOCUMENT_NOT_FOUND'; end if;
  select * into v_edit from public.story_document_versions
  where id = p_edit_version_id and document_id = v_document.id for update;
  if not found or v_edit.version_kind <> 'EDIT' or v_edit.status <> 'DRAFT' then
    raise exception 'CHAPTER_EDIT_VERSION_REQUIRED';
  end if;
  v_number := nullif(v_document.metadata_json->>'chapterNumber', '')::integer;
  if v_number is null or v_number <= 0 then raise exception 'PUBLIC_CHAPTER_INVALID'; end if;

  update public.story_document_versions set status = 'SUPERSEDED'
  where id = v_document.current_public_version_id and version_kind = 'PUBLIC';
  select coalesce(max(version_number), 0) + 1 into v_next
  from public.story_document_versions where document_id = v_document.id;
  insert into public.story_document_versions(
    document_id, version_number, version_kind, status, content_md,
    content_json, base_version_id, base_owner_revision, knowledge_version,
    created_by_type, created_by_id, change_summary, reviewed_by, reviewed_at
  ) values (
    v_document.id, v_next, 'PUBLIC', 'PUBLISHED', v_edit.content_md,
    v_edit.content_json, v_edit.id, v_document.public_revision,
    v_edit.knowledge_version, 'AUTHOR', p_author_id::text,
    'Published from author EDIT', p_author_id, now()
  ) returning * into v_public;
  update public.story_documents set
    current_public_version_id = v_public.id,
    public_revision = public_revision + 1
  where id = v_document.id;
  insert into public.chapters(
    story_id, chapter_number, title, slug, content, excerpt, status,
    access_type, price_credit, published_at, updated_at
  ) values (
    v_story.id, v_number, v_document.title,
    v_story.slug || '-chuong-' || v_number::text, v_public.content_md,
    coalesce(nullif(v_public.content_json->>'publicExcerpt', ''),
      left(regexp_replace(v_public.content_md, E'\\s+', ' ', 'g'), 500)),
    'published', 'free', 0, now(), now()
  ) on conflict (story_id, chapter_number) do update set
    title = excluded.title, slug = excluded.slug, content = excluded.content,
    excerpt = excluded.excerpt, status = 'published',
    published_at = coalesce(chapters.published_at, excluded.published_at),
    updated_at = excluded.updated_at;
  select count(*)::integer into v_total from public.chapters
  where story_id = v_story.id and status = 'published';
  update public.stories set total_chapters = v_total, updated_at = now()
  where id = v_story.id;
  select exists (
    select 1 from public.story_documents later
    where later.project_id = p_project_id
      and later.document_type = 'CHAPTER'
      and later.sync_deleted_at is null
      and case
        when coalesce(later.metadata_json->>'chapterNumber', '') ~ '^[1-9][0-9]{0,5}$'
          then (later.metadata_json->>'chapterNumber')::integer > v_number
        else false end
  ) into v_has_downstream;
  perform public.issue_story_knowledge_version(p_project_id, 'chapter-public');
  return jsonb_build_object(
    'documentId', v_document.id, 'editVersionId', v_edit.id,
    'publicVersionId', v_public.id, 'chapterNumber', v_number,
    'publishedChapterCount', v_total,
    'downstreamContinuityReviewFromChapter',
      case when v_has_downstream then v_number + 1 else null end
  );
end;
$$;

create or replace function public.activate_author_chapter_public(
  p_project_id uuid, p_document_id uuid, p_public_version_id uuid,
  p_author_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_story public.stories;
  v_document public.story_documents;
  v_public public.story_document_versions;
  v_number integer;
  v_has_downstream boolean;
begin
  select * into v_story from public.stories
  where project_id = p_project_id for update;
  if not found or not v_story.is_public then raise exception 'PUBLIC_STORY_REQUIRED'; end if;
  select * into v_document from public.story_documents
  where id = p_document_id and project_id = p_project_id
    and document_type = 'CHAPTER' and sync_deleted_at is null for update;
  if not found then raise exception 'CHAPTER_DOCUMENT_NOT_FOUND'; end if;
  select * into v_public from public.story_document_versions
  where id = p_public_version_id and document_id = v_document.id for update;
  if not found or v_public.version_kind <> 'PUBLIC'
     or v_public.status not in ('PUBLISHED', 'SUPERSEDED') then
    raise exception 'CHAPTER_PUBLIC_VERSION_REQUIRED';
  end if;
  if v_document.current_public_version_id = v_public.id then
    return jsonb_build_object('documentId', v_document.id,
      'activePublicVersionId', v_public.id, 'alreadyActive', true);
  end if;
  v_number := nullif(v_document.metadata_json->>'chapterNumber', '')::integer;
  if v_number is null or v_number <= 0 then raise exception 'PUBLIC_CHAPTER_INVALID'; end if;
  update public.story_document_versions set status = 'SUPERSEDED'
  where id = v_document.current_public_version_id and version_kind = 'PUBLIC';
  update public.story_document_versions set status = 'PUBLISHED'
  where id = v_public.id;
  update public.story_documents set
    current_public_version_id = v_public.id,
    public_revision = public_revision + 1
  where id = v_document.id;
  insert into public.chapters(
    story_id, chapter_number, title, slug, content, excerpt, status,
    access_type, price_credit, published_at, updated_at
  ) values (
    v_story.id, v_number, v_document.title,
    v_story.slug || '-chuong-' || v_number::text, v_public.content_md,
    coalesce(nullif(v_public.content_json->>'publicExcerpt', ''),
      left(regexp_replace(v_public.content_md, E'\\s+', ' ', 'g'), 500)),
    'published', 'free', 0, now(), now()
  ) on conflict (story_id, chapter_number) do update set
    title = excluded.title, slug = excluded.slug, content = excluded.content,
    excerpt = excluded.excerpt, status = 'published',
    published_at = coalesce(chapters.published_at, excluded.published_at),
    updated_at = excluded.updated_at;
  select exists (
    select 1 from public.story_documents later
    where later.project_id = p_project_id
      and later.document_type = 'CHAPTER'
      and later.sync_deleted_at is null
      and case
        when coalesce(later.metadata_json->>'chapterNumber', '') ~ '^[1-9][0-9]{0,5}$'
          then (later.metadata_json->>'chapterNumber')::integer > v_number
        else false end
  ) into v_has_downstream;
  perform public.issue_story_knowledge_version(p_project_id, 'chapter-public-activate');
  return jsonb_build_object('documentId', v_document.id,
    'activePublicVersionId', v_public.id, 'alreadyActive', false,
    'authorId', p_author_id,
    'downstreamContinuityReviewFromChapter',
      case when v_has_downstream then v_number + 1 else null end);
end;
$$;

revoke execute on function public.create_author_chapter_edit(uuid, uuid, uuid, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.save_author_chapter_edit(uuid, uuid, text, timestamptz, uuid, text)
  from public, anon, authenticated;
revoke execute on function public.publish_author_chapter_edit(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
revoke execute on function public.activate_author_chapter_public(uuid, uuid, uuid, uuid)
  from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.create_author_chapter_edit(uuid, uuid, uuid, uuid, text)
      to service_role;
    grant execute on function public.save_author_chapter_edit(uuid, uuid, text, timestamptz, uuid, text)
      to service_role;
    grant execute on function public.publish_author_chapter_edit(uuid, uuid, uuid, uuid)
      to service_role;
    grant execute on function public.activate_author_chapter_public(uuid, uuid, uuid, uuid)
      to service_role;
  end if;
end $$;

notify pgrst, 'reload schema';
