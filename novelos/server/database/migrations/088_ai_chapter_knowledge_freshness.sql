-- AI chapter prose may only become Raw from the current knowledge snapshot.
-- Delegated approval rechecks that snapshot before it can promote Raw.
-- Author-direct approval remains an author decision. No story data is changed
-- or backfilled when this migration is installed.

alter function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) rename to create_ai_chapter_raw_before_knowledge_freshness;

create or replace function public.create_ai_chapter_raw(
  p_project_id uuid, p_slug text, p_title text, p_content_md text,
  p_content_json jsonb, p_base_version_id uuid, p_knowledge_version bigint,
  p_created_by_id text, p_review_type text, p_summary text,
  p_metadata_json jsonb default '{}'::jsonb,
  p_base_owner_revision bigint default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_knowledge_version bigint;
begin
  -- Follow the existing chapter-owner lock order. Holding the project row
  -- through Raw creation serializes concurrent knowledge-version issuance.
  perform 1 from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
  for update;
  select active_knowledge_version into v_knowledge_version
  from public.projects where id = p_project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  if p_knowledge_version is distinct from v_knowledge_version then
    raise exception 'KNOWLEDGE_VERSION_MISMATCH';
  end if;

  return public.create_ai_chapter_raw_before_knowledge_freshness(
    p_project_id, p_slug, p_title, p_content_md, p_content_json,
    p_base_version_id, p_knowledge_version, p_created_by_id, p_review_type,
    p_summary, p_metadata_json, p_base_owner_revision
  );
end;
$$;

create or replace function public.guard_delegated_ai_chapter_knowledge()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_knowledge_version bigint;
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
  select active_knowledge_version into v_knowledge_version
  from public.projects where id = new.project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  if v_raw.knowledge_version is distinct from v_knowledge_version then
    raise exception 'KNOWLEDGE_VERSION_MISMATCH';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_chapter_knowledge on public.review_items;
create trigger guard_delegated_ai_chapter_knowledge
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_chapter_knowledge();

revoke execute on function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_ai_chapter_raw_before_knowledge_freshness(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_chapter_knowledge()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.create_ai_chapter_raw_before_knowledge_freshness(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) from service_role;
    grant execute on function public.create_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
