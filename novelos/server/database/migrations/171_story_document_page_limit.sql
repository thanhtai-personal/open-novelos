-- Keep the SQL page bound aligned with StoryContextService's 24,000-character
-- chapter page. Older databases already applied migration 136, so this is an
-- append-only replacement rather than an edit to the historical migration.
create or replace function public.novelos_mcp_read_story_document_page(
  p_project_id uuid, p_version_id uuid, p_field text,
  p_offset integer, p_limit integer
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_document public.story_documents;
  v_version public.story_document_versions;
  v_text text;
  v_total integer;
  v_revision bigint;
begin
  if p_field is null or p_field not in ('MARKDOWN', 'JSON')
    or p_offset is null or p_offset < 0
    or p_limit is null or p_limit < 1 or p_limit > 24000 then
    raise exception 'INVALID_DOCUMENT_PAGE';
  end if;
  select * into v_version from public.story_document_versions
  where id = p_version_id;
  if not found then raise exception 'DOCUMENT_VERSION_NOT_FOUND'; end if;
  select * into v_document from public.story_documents
  where id = v_version.document_id and project_id = p_project_id
    and sync_deleted_at is null;
  if not found then raise exception 'DOCUMENT_VERSION_NOT_FOUND'; end if;
  v_revision := case when v_document.document_type = 'CHAPTER'
    and v_document.current_approved_version_id = p_version_id
    then v_document.approved_revision else v_document.sync_revision end;
  if p_field = 'MARKDOWN' and coalesce(v_version.content_md, '')
    ~* '<!--[[:space:]]*NOVELOS-CONTEXT:' then
    return jsonb_build_object('versionId', p_version_id,
      'ownerRevision', v_revision, 'requiresVisibilityFiltering', true);
  end if;
  v_text := case when p_field = 'JSON'
    then coalesce(v_version.content_json::text, 'null')
    else coalesce(v_version.content_md, '') end;
  v_total := char_length(v_text);
  if p_offset > v_total then raise exception 'INVALID_DOCUMENT_PAGE'; end if;
  return jsonb_build_object('versionId', p_version_id,
    'ownerRevision', v_revision, 'requiresVisibilityFiltering', false,
    'contentPage', substring(v_text from p_offset + 1 for p_limit),
    'totalChars', v_total,
    'nextOffset', case when p_offset + p_limit < v_total
      then p_offset + p_limit else null end);
end;
$$;

revoke execute on function public.novelos_mcp_read_story_document_page(
  uuid, uuid, text, integer, integer) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.novelos_mcp_read_story_document_page(
      uuid, uuid, text, integer, integer) to service_role;
  end if;
end $$;
notify pgrst, 'reload schema';
