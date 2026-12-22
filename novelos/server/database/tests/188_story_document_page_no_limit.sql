-- Regression: chapter reads request 24,000 characters per page.
-- All fixture rows are rolled back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('9e970126-0b1f-5d4b-baf9-b641f0c7ab59', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('9e970126-0b1f-5d4b-baf9-b641f0c7ab59', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('ecc7cea2-6918-5a96-b3b0-6b2a571a5835', 'chapter-page-limit-check',
   'Chapter page limit check', '9e970126-0b1f-5d4b-baf9-b641f0c7ab59');
insert into public.story_documents(id, project_id, document_type, slug, title)
values ('923af9f0-1e19-5c62-af9c-271dc68a170f',
  'ecc7cea2-6918-5a96-b3b0-6b2a571a5835', 'CHAPTER',
  'long-chapter', 'Long chapter');
insert into public.story_document_versions(id, document_id, version_number,
  version_kind, status, content_md, content_json, created_by_type, created_by_id)
values ('245674b7-ba73-54bf-9db3-cabfde50ac9a',
  '923af9f0-1e19-5c62-af9c-271dc68a170f', 1, 'EDIT', 'DRAFT',
  repeat('章', 150000), null, 'AUTHOR', '9e970126-0b1f-5d4b-baf9-b641f0c7ab59');
update public.story_documents set
  current_active_version_id = '245674b7-ba73-54bf-9db3-cabfde50ac9a'
where id = '923af9f0-1e19-5c62-af9c-271dc68a170f';

do $check$
declare
  v_page jsonb;
  v_error text;
begin
  v_page := public.novelos_mcp_read_story_document_page(
    'ecc7cea2-6918-5a96-b3b0-6b2a571a5835',
    '245674b7-ba73-54bf-9db3-cabfde50ac9a', 'MARKDOWN', 0, 64000);
  if char_length(v_page->>'contentPage') <> 64000
    or (v_page->>'totalChars')::integer <> 150000
    or (v_page->>'nextOffset')::integer <> 64000 then
    raise exception 'The uncapped chapter page was not returned correctly';
  end if;

  v_page := public.novelos_mcp_read_story_document_page(
    'ecc7cea2-6918-5a96-b3b0-6b2a571a5835',
    '245674b7-ba73-54bf-9db3-cabfde50ac9a', 'MARKDOWN', 64000, 64000);
  if char_length(v_page->>'contentPage') <> 1000
    or v_page->>'nextOffset' is not null then
    raise exception 'The final chapter page was not returned correctly';
  end if;

  begin
    perform public.novelos_mcp_read_story_document_page(
      'ecc7cea2-6918-5a96-b3b0-6b2a571a5835',
      '245674b7-ba73-54bf-9db3-cabfde50ac9a', 'MARKDOWN', 0, 200000);
    if char_length(v_page->>'contentPage') <> 150000 then raise exception 'Uncapped page was not returned in full'; end if; raise exception 'INVALID_DOCUMENT_PAGE';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error <> 'INVALID_DOCUMENT_PAGE' then raise; end if;
  end;
  raise notice 'PASS: uncapped chapter pages and bounded final page';
end $check$;
rollback;
