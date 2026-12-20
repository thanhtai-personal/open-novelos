-- Future AI Raw proposals record the owner revision after the Raw pointer is
-- installed. Delegated approval must not promote one if author Working changed
-- meanwhile. Direct author approval remains an explicit author override.
-- No existing story rows are rewritten or backfilled by this migration.

alter function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) rename to create_ai_chapter_raw_before_source_freshness;

create or replace function public.create_ai_chapter_raw(
  p_project_id uuid, p_slug text, p_title text, p_content_md text,
  p_content_json jsonb, p_base_version_id uuid, p_knowledge_version bigint,
  p_created_by_id text, p_review_type text, p_summary text,
  p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_result jsonb;
  v_updated integer;
begin
  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
  for update;
  if found and v_document.current_approved_version_id is not null
     and v_document.current_active_version_id is not null
     and v_document.current_active_version_id is distinct from v_document.current_approved_version_id then
    raise exception 'STALE_PROPOSAL: author Working chapter is newer than Approved';
  end if;

  v_result := public.create_ai_chapter_raw_before_source_freshness(
    p_project_id, p_slug, p_title, p_content_md, p_content_json,
    p_base_version_id, p_knowledge_version, p_created_by_id, p_review_type,
    p_summary, p_metadata_json, p_base_owner_revision
  );
  select * into v_document from public.story_documents
  where id = (v_result->>'documentId')::uuid and project_id = p_project_id
  for update;
  if not found then raise exception 'DOCUMENT_NOT_FOUND'; end if;
  update public.story_document_versions
  set proposal_metadata_json = coalesce(proposal_metadata_json, '{}'::jsonb) ||
    jsonb_build_object('aiRawOwnerRevision', v_document.sync_revision)
  where id = (v_result->>'versionId')::uuid
    and document_id = v_document.id and version_kind = 'RAW';
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then raise exception 'CHAPTER_RAW_VERSION_REQUIRED'; end if;
  return v_result;
end;
$$;

create or replace function public.guard_delegated_ai_chapter_raw_source()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_marker text;
  v_raw_owner_revision bigint;
begin
  if current_setting('novelos.approval_actor', true) is distinct from 'AI_DELEGATED'
     or new.status <> 'APPROVED' or old.status = 'APPROVED'
     or new.target_type <> 'DOCUMENT' then return new; end if;
  select * into v_document from public.story_documents
  where id = new.target_id and project_id = new.project_id;
  if not found or v_document.document_type <> 'CHAPTER' then return new; end if;
  select * into v_raw from public.story_document_versions
  where id = new.target_version_id and document_id = v_document.id;
  if not found or v_raw.version_kind <> 'RAW' then
    raise exception 'CHAPTER_RAW_VERSION_REQUIRED';
  end if;
  if v_raw.created_by_type <> 'GPT' then return new; end if;

  v_marker := v_raw.proposal_metadata_json->>'aiRawOwnerRevision';
  if coalesce(v_marker, '') !~ '^[0-9]+$' then raise exception 'STALE_PROPOSAL'; end if;
  v_raw_owner_revision := v_marker::bigint;
  -- approve_story_review moves the active/Approved pointer once immediately
  -- before updating the review status. Any additional revision means the
  -- author changed the owner after this Raw was proposed.
  if v_document.sync_revision <> v_raw_owner_revision + 1 then
    raise exception 'STALE_PROPOSAL';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_chapter_raw_source on public.review_items;
create trigger guard_delegated_ai_chapter_raw_source
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_chapter_raw_source();

revoke execute on function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_ai_chapter_raw_before_source_freshness(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_raw_source()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.create_ai_chapter_raw_before_source_freshness(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) from service_role;
    grant execute on function public.create_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
