-- Revalidate AI outline document roles at delegated approval time.
-- Existing story rows and author-direct approvals are not changed.

create or replace function public.assert_ai_outline_document_role(
  p_project_id uuid, p_review_id uuid
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_review public.review_items;
  v_document public.story_documents;
  v_version public.story_document_versions;
begin
  select * into v_review from public.review_items
  where id = p_review_id and project_id = p_project_id;
  if not found or v_review.status = 'APPROVED'
     or v_review.target_type <> 'DOCUMENT' then return; end if;

  select * into v_document from public.story_documents
  where id = v_review.target_id and project_id = p_project_id;
  if not found or v_document.document_type <> 'ARC_OUTLINE' then return; end if;

  select * into v_version from public.story_document_versions
  where id = v_review.target_version_id and document_id = v_document.id;
  if not found then raise exception 'REVIEW_VERSION_NOT_FOUND'; end if;

  if exists (
    select 1
    from jsonb_object_keys(coalesce(v_version.content_json, '{}'::jsonb)) field(key)
    where lower(regexp_replace(field.key, '[^a-z0-9]', '', 'gi')) = any(array[
      'chapter', 'chapterid', 'chapternumber', 'chapterboundary',
      'chapters', 'chapterlist', 'chaptermap', 'chapteroutline'
    ])
  ) or exists (
    select 1
    from jsonb_array_elements(v_version.content_json->'outlineUnits') unit(value)
    where lower(regexp_replace(coalesce(unit.value->>'type', ''), '[^a-z0-9]', '', 'gi')) = 'chapter'
      or coalesce(unit.value->>'stableId', '') ~* '(^|[-_.:])(ch|chapter|chuong)0*[0-9]+($|[-_.:])'
      or coalesce(unit.value->>'title', '') ~* '^(chương|chuong|chapter)[[:blank:]]*0*[0-9]+'
      or exists (
        select 1
        from jsonb_object_keys(
          case when jsonb_typeof(unit.value) = 'object' then unit.value else '{}'::jsonb end
        ) field(key)
        where lower(regexp_replace(field.key, '[^a-z0-9]', '', 'gi')) = any(array[
          'chapter', 'chapterid', 'chapternumber', 'chapterboundary',
          'chapters', 'chapterlist', 'chaptermap', 'chapteroutline'
        ])
      )
  ) or v_version.content_md ~* ('(^|' || chr(10) || ')[[:blank:]]*#{1,6}[[:blank:]]*(chương|chuong|chapter)[[:blank:]]*0*[0-9]+') then
    raise exception 'OUTLINE_DOCUMENT_ROLE_MISMATCH';
  end if;
end;
$$;

create or replace function public.approve_story_review_with_mcp_session(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_oauth_client_id text, p_chat_session_hash text,
  p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform public.assert_ai_outline_document_role(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_story_review_with_mcp_session_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_oauth_client_id,
    p_chat_session_hash, p_expected_base_version_id
  );
end;
$$;

create or replace function public.approve_gpt_outline_proposal(
  p_project_id uuid, p_review_id uuid, p_reviewer_id uuid,
  p_credential_id uuid, p_expected_base_version_id uuid
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_ai_outline_approval(p_project_id, p_review_id);
  perform public.assert_ai_outline_document_role(p_project_id, p_review_id);
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  return public.approve_gpt_outline_proposal_before_ai_guards(
    p_project_id, p_review_id, p_reviewer_id, p_credential_id,
    p_expected_base_version_id
  );
end;
$$;

revoke execute on function public.assert_ai_outline_document_role(uuid, uuid)
  from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.assert_ai_outline_document_role(uuid, uuid)
      to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
