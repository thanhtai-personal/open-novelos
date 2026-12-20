-- The editor's ACTIVE copy is not the reader's PUBLIC copy.
alter table public.story_documents
  add column if not exists current_author_view_version_id uuid
    references public.story_document_versions(id) on delete set null;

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
   (v_version.version_kind='RAW' and v_version.status='RAW')
 ) then raise exception 'CHAPTER_AUTHOR_VIEW_VERSION_INVALID'; end if;
 update public.story_documents set current_author_view_version_id=v_version.id
   where id=v_owner.id;
 return jsonb_build_object('documentId',v_owner.id,'authorActiveVersionId',v_version.id,
   'versionKind',v_version.version_kind,'versionNumber',v_version.version_number);
end; $$;
revoke all on function public.select_author_chapter_view_version(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.select_author_chapter_view_version(uuid,uuid,uuid,uuid) to service_role;
