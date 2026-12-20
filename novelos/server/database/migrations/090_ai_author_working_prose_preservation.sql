-- AI chapter revisions and drafts must preserve the complete author Working
-- prefix. Recheck older Raw versions at delegated approval; direct author
-- approval remains an author override. Existing story data is not changed.

alter function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) rename to create_ai_chapter_raw_before_author_working_preservation;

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
  v_working public.story_document_versions;
begin
  select * into v_document from public.story_documents
  where project_id = p_project_id and document_type = 'CHAPTER' and slug = p_slug
  for update;
  if found and v_document.current_active_version_id is not null then
    select * into v_working from public.story_document_versions
    where id = v_document.current_active_version_id and document_id = v_document.id
    for update;
    if found and v_working.version_kind = 'WORKING'
       and v_working.created_by_type = 'AUTHOR'
       and left(coalesce(p_content_md, ''), char_length(coalesce(v_working.content_md, '')))
         is distinct from coalesce(v_working.content_md, '') then
      raise exception 'AUTHOR_WORKING_CONTENT_NOT_PRESERVED';
    end if;
  end if;

  return public.create_ai_chapter_raw_before_author_working_preservation(
    p_project_id, p_slug, p_title, p_content_md, p_content_json,
    p_base_version_id, p_knowledge_version, p_created_by_id, p_review_type,
    p_summary, p_metadata_json, p_base_owner_revision
  );
end;
$$;

create or replace function public.guard_delegated_ai_author_working_prose()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_raw public.story_document_versions;
  v_working public.story_document_versions;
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
  if v_raw.created_by_type <> 'GPT' or v_raw.base_version_id is null then return new; end if;
  select * into v_working from public.story_document_versions
  where id = v_raw.base_version_id and document_id = v_document.id;
  if found and v_working.version_kind = 'WORKING'
     and v_working.created_by_type = 'AUTHOR'
     and left(v_raw.content_md, char_length(coalesce(v_working.content_md, '')))
       is distinct from coalesce(v_working.content_md, '') then
    raise exception 'AUTHOR_WORKING_CONTENT_NOT_PRESERVED';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_delegated_ai_author_working_prose on public.review_items;
create trigger guard_delegated_ai_author_working_prose
before update of status on public.review_items
for each row execute function public.guard_delegated_ai_author_working_prose();

revoke execute on function public.create_ai_chapter_raw(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.create_ai_chapter_raw_before_author_working_preservation(
  uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
) from public, anon, authenticated;
revoke execute on function public.guard_delegated_ai_author_working_prose()
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke execute on function public.create_ai_chapter_raw_before_author_working_preservation(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) from service_role;
    grant execute on function public.create_ai_chapter_raw(
      uuid, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb, bigint
    ) to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
