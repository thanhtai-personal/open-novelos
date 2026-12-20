-- Isolated regression for bounded Data API pages. All rows roll back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('245bece1-956c-5148-912e-8079b3502329', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('245bece1-956c-5148-912e-8079b3502329', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('c4a6bcf5-74a7-5b9a-8982-b3c7bebc7878', 'bounded-read-check',
   'Bounded read check', '245bece1-956c-5148-912e-8079b3502329');
insert into public.story_documents(id, project_id, document_type, slug, title)
values ('9f3cc8e8-f7e3-5472-9eda-0060201ba7f5',
  'c4a6bcf5-74a7-5b9a-8982-b3c7bebc7878', 'ARC_OUTLINE',
  'long-outline', 'Long outline');
insert into public.story_document_versions(id, document_id, version_number,
  version_kind, status, content_md, content_json, created_by_type, created_by_id)
values ('d48f1163-e21d-5a9b-9cbe-d848658c6b4d',
  '9f3cc8e8-f7e3-5472-9eda-0060201ba7f5', 1, 'APPROVED', 'APPROVED',
  repeat('truyện 😀 ', 3000), jsonb_build_object('units', repeat('sự kiện 😀 ', 3000)),
  'AUTHOR', '245bece1-956c-5148-912e-8079b3502329');
update public.story_documents set
  current_active_version_id = 'd48f1163-e21d-5a9b-9cbe-d848658c6b4d'
where id = '9f3cc8e8-f7e3-5472-9eda-0060201ba7f5';

do $check$
declare
  v_project uuid := 'c4a6bcf5-74a7-5b9a-8982-b3c7bebc7878';
  v_version uuid := 'd48f1163-e21d-5a9b-9cbe-d848658c6b4d';
  v_field text;
  v_page jsonb;
  v_offset integer;
  v_complete text;
  v_expected text;
  v_error text;
begin
  foreach v_field in array array['MARKDOWN', 'JSON'] loop
    v_offset := 0;
    v_complete := '';
    loop
      v_page := public.novelos_mcp_read_story_document_page(
        v_project, v_version, v_field, v_offset, 4000);
      if char_length(v_page->>'contentPage') > 4000 then
        raise exception 'Unbounded page returned';
      end if;
      v_complete := v_complete || (v_page->>'contentPage');
      exit when v_page->>'nextOffset' is null;
      v_offset := (v_page->>'nextOffset')::integer;
    end loop;
    select case when v_field = 'JSON' then content_json::text else content_md end
      into v_expected from public.story_document_versions where id = v_version;
    if v_complete <> v_expected then
      raise exception 'Paged % content was incomplete', v_field;
    end if;
  end loop;
  begin
    perform public.novelos_mcp_read_story_document_page(
      '910ab18a-2ec3-5ffe-84cc-2848cc0efde7', v_version, 'JSON', 0, 100);
    raise exception 'Cross-project version read unexpectedly succeeded';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error <> 'DOCUMENT_VERSION_NOT_FOUND' then raise; end if;
  end;
  update public.story_document_versions set content_md =
    'Visible <!-- NOVELOS-CONTEXT: {"authorOnly":true} --> hidden'
  where id = v_version;
  v_page := public.novelos_mcp_read_story_document_page(
    v_project, v_version, 'MARKDOWN', 0, 100);
  if v_page->>'requiresVisibilityFiltering' <> 'true'
    or v_page ? 'contentPage' then
    raise exception 'Protected marker was returned without visibility filtering';
  end if;
  if has_function_privilege('authenticated',
    'public.novelos_mcp_read_story_document_page(uuid,uuid,text,integer,integer)',
    'EXECUTE') then raise exception 'Authenticated role can bypass MCP project scope'; end if;
  raise notice 'PASS: bounded complete pages, project scope, protected marker fallback';
end $check$;
rollback;
