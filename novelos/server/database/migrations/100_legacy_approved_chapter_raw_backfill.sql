-- Older chapters can have an Approved manuscript without a Raw branch because
-- branch pointers were introduced without rewriting existing story data.
-- Clone only the current Approved content; never modify Approved, Public, or
-- an author's active Working version. The clone is not a pending AI review.
do $$
declare
  document_row public.story_documents;
  approved_row public.story_document_versions;
  raw_row public.story_document_versions;
  next_version integer;
begin
  for document_row in
    select owner_row.* from public.story_documents owner_row
    where owner_row.document_type = 'CHAPTER'
      and owner_row.current_approved_version_id is not null
      and owner_row.current_raw_version_id is null
      and owner_row.sync_deleted_at is null
    order by owner_row.id
    for update of owner_row
  loop
    select * into approved_row from public.story_document_versions approved_version
    where approved_version.id = document_row.current_approved_version_id
      and approved_version.document_id = document_row.id
      and approved_version.version_kind = 'APPROVED'
      and approved_version.status = 'APPROVED'
    for share;
    if not found then
      raise exception 'LEGACY_CHAPTER_APPROVED_POINTER_INVALID: %', document_row.id;
    end if;

    select coalesce(max(version_number), 0) + 1 into next_version
    from public.story_document_versions where document_id = document_row.id;
    insert into public.story_document_versions (
      document_id, version_number, version_kind, status, content_md, content_json,
      base_version_id, base_owner_revision, knowledge_version, created_by_type,
      created_by_id, change_summary, proposal_metadata_json
    ) values (
      document_row.id, next_version, 'RAW', 'RAW', approved_row.content_md, approved_row.content_json,
      approved_row.id, document_row.approved_revision, approved_row.knowledge_version,
      'SYSTEM', 'migration-100', 'Legacy Raw cloned from current Approved chapter',
      jsonb_build_object('legacyApprovedVersionId', approved_row.id)
    ) returning * into raw_row;

    update public.story_documents
    set current_raw_version_id = raw_row.id,
        raw_revision = raw_revision + 1
    where id = document_row.id and current_raw_version_id is null;
  end loop;
end;
$$;
