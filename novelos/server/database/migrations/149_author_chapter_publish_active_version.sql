-- ACTIVE is an editor choice. PUBLIC is an immutable reader snapshot.
create or replace function public.select_author_chapter_view_version(
 p_project_id uuid,p_document_id uuid,p_version_id uuid,p_author_id uuid
) returns jsonb language plpgsql security definer set search_path=public as $$
declare v_owner public.story_documents; v_version public.story_document_versions;
begin
 select * into v_owner from public.story_documents
  where id=p_document_id and project_id=p_project_id and document_type='CHAPTER'
    and sync_deleted_at is null for update;
 if not found then raise exception 'CHAPTER_DOCUMENT_NOT_FOUND'; end if;
 select * into v_version from public.story_document_versions
  where id=p_version_id and document_id=v_owner.id;
 if not found or not (
   (v_version.version_kind='EDIT' and v_version.status='DRAFT') or
   (v_version.version_kind='RAW' and v_version.status='RAW') or
   (v_version.version_kind='PUBLIC' and v_version.status in ('PUBLISHED','SUPERSEDED'))
 ) then raise exception 'CHAPTER_AUTHOR_VIEW_VERSION_INVALID'; end if;
 update public.story_documents set current_author_view_version_id=v_version.id
   where id=v_owner.id;
 return jsonb_build_object('documentId',v_owner.id,'authorActiveVersionId',v_version.id,
   'versionKind',v_version.version_kind,'versionNumber',v_version.version_number);
end; $$;

-- Keep the existing RPC signature for deployed callers. The supplied id is an
-- expected ACTIVE id; checking it under the owner lock prevents stale publishes.
create or replace function public.publish_author_chapter_edit(
  p_project_id uuid, p_document_id uuid, p_edit_version_id uuid,
  p_author_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_story public.stories;
  v_document public.story_documents;
  v_source public.story_document_versions;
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
  if v_document.current_author_view_version_id is distinct from p_edit_version_id then
    raise exception 'CHAPTER_ACTIVE_VERSION_CHANGED';
  end if;
  select * into v_source from public.story_document_versions
  where id = v_document.current_author_view_version_id and document_id = v_document.id for update;
  if not found or not (
    (v_source.version_kind = 'EDIT' and v_source.status = 'DRAFT') or
    (v_source.version_kind = 'RAW' and v_source.status = 'RAW') or
    (v_source.version_kind = 'PUBLIC' and v_source.status in ('PUBLISHED', 'SUPERSEDED'))
  ) then raise exception 'CHAPTER_ACTIVE_VERSION_INVALID'; end if;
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
    v_document.id, v_next, 'PUBLIC', 'PUBLISHED', v_source.content_md,
    v_source.content_json, v_source.id, v_document.public_revision,
    v_source.knowledge_version, 'AUTHOR', p_author_id::text,
    'Published from author ACTIVE', p_author_id, now()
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
    'documentId', v_document.id, 'activeVersionId', v_source.id,
    'editVersionId', case when v_source.version_kind = 'EDIT' then v_source.id else null end,
    'publicVersionId', v_public.id, 'chapterNumber', v_number,
    'publishedChapterCount', v_total,
    'downstreamContinuityReviewFromChapter',
      case when v_has_downstream then v_number + 1 else null end
  );
end;
$$;

revoke all on function public.select_author_chapter_view_version(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.select_author_chapter_view_version(uuid,uuid,uuid,uuid) to service_role;
revoke all on function public.publish_author_chapter_edit(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.publish_author_chapter_edit(uuid,uuid,uuid,uuid) to service_role;
notify pgrst, 'reload schema';
