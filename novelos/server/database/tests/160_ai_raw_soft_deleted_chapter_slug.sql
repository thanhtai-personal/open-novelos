-- Integration regression. Apply migrations through 160 on an isolated DB first.
-- Creates a deleted Chapter 1 owner, then writes NEW RAW without reviving it.
-- All test data and chapter versions roll back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users (id,email) values
  ('cc8e9c26-98bd-57a8-bb12-36e79b5fc27b', 'author@example.com');
insert into public.app_users (id,email,role,status) values
  ('cc8e9c26-98bd-57a8-bb12-36e79b5fc27b',
    'author@example.com', 'editor', 'active');
insert into public.projects (id,slug,name,owner_user_id) values
  ('bc97ded1-f038-532e-af8c-8c71f6170ceb', 'soft-chapter-raw-test',
    'Soft Chapter Raw Regression', 'cc8e9c26-98bd-57a8-bb12-36e79b5fc27b');
insert into public.story_documents (
  id, project_id, document_type, slug, title, sync_deleted_at, metadata_json
) values (
  '241554ca-f502-5faf-937b-0743d9f15ccc',
  'bc97ded1-f038-532e-af8c-8c71f6170ceb',
  'CHAPTER', '1', 'Old deleted Ch 1', now(), '{}'::jsonb
);
insert into public.story_document_versions (
  id, document_id, version_number, version_kind, status,
  content_md, created_by_type, created_by_id
) values (
  '1b167670-0ec3-53f2-962b-205a7fefaabf',
  '241554ca-f502-5faf-937b-0743d9f15ccc',
  1, 'RAW', 'RAW', 'Preserved deleted manuscript.',
  'AUTHOR', 'cc8e9c26-98bd-57a8-bb12-36e79b5fc27b'
);
update public.story_documents set
  current_raw_version_id = '1b167670-0ec3-53f2-962b-205a7fefaabf',
  current_active_version_id = '1b167670-0ec3-53f2-962b-205a7fefaabf'
where id = '241554ca-f502-5faf-937b-0743d9f15ccc';

do $verify$
declare
  v_project uuid := 'bc97ded1-f038-532e-af8c-8c71f6170ceb';
  v_deleted uuid := '241554ca-f502-5faf-937b-0743d9f15ccc';
  v_old_version uuid := '1b167670-0ec3-53f2-962b-205a7fefaabf';
  v_tombstone uuid := '8470f619-2b72-5052-b099-85733b0bdfa9';
  v_result jsonb;
  v_owner uuid;
  v_new_version uuid;
  v_slug text;
  v_knowledge bigint;
  v_message text;
begin
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  v_result := public.save_ai_chapter_raw(
    v_project, 'chuong-1-ban-tay-sau-man-hinh', 'New Ch 1',
    'New chapter 1 manuscript.', '{}'::jsonb, null, v_knowledge,
    'regression', 'Create after soft deletion',
    jsonb_build_object('chapterNumber',1));
  v_owner := (v_result->>'documentId')::uuid;
  v_new_version := (v_result->>'versionId')::uuid;

  if v_owner = v_deleted or v_result->>'status' <> 'RAW'
     or v_result->>'versionKind' <> 'RAW'
     or v_result->>'reviewId' is not null then
    raise exception 'Expected an independent RAW chapter owner: %', v_result;
  end if;
  select slug into v_slug from public.story_documents where id = v_owner;
  if v_slug <> 'chuong-1-ban-tay-sau-man-hinh' then
    raise exception 'Fresh chapter did not use numbered-title slug: %', v_slug;
  end if;
  if (select count(*) from public.story_documents
      where id = v_deleted and slug = '1' and sync_deleted_at is not null
        and current_raw_version_id = v_old_version) <> 1
     or (select content_md from public.story_document_versions
         where id = v_old_version) <> 'Preserved deleted manuscript.' then
    raise exception 'Deleted chapter history was modified';
  end if;
  if (select count(*) from public.story_documents
      where project_id = v_project and document_type = 'CHAPTER'
        and sync_deleted_at is null
        and metadata_json->>'chapterNumber' = '1') <> 1 then
    raise exception 'Chapter 1 must have exactly one live owner';
  end if;
  if (select current_raw_version_id from public.story_documents
      where id = v_owner) is distinct from v_new_version then
    raise exception 'New owner did not point to saved RAW version';
  end if;

  -- Subsequent saves reuse the live owner, not generate another alias.
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  v_result := public.save_ai_chapter_raw(
    v_project, v_slug, 'Revised Ch 1', 'Second chapter 1 manuscript.',
    '{}'::jsonb, v_new_version, v_knowledge, 'regression',
    'Append to fresh owner', jsonb_build_object('chapterNumber',1));
  if (v_result->>'documentId')::uuid <> v_owner
     or (v_result->>'versionNumber')::integer <> 2 then
    raise exception 'Follow-up RAW did not reuse owner: %', v_result;
  end if;

  -- First-time creation on a free slug remains unchanged.
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  v_result := public.save_ai_chapter_raw(
    v_project, 'chuong-2-khoi-dau', 'Chapter 2', 'Chapter 2 manuscript.',
    '{}'::jsonb, null, v_knowledge, 'regression',
    'Create normal chapter', jsonb_build_object('chapterNumber',2));
  select slug into v_slug from public.story_documents
  where id = (v_result->>'documentId')::uuid;
  if v_slug <> 'chuong-2-khoi-dau' then
    raise exception 'Fresh non-conflicting slug was unexpectedly changed';
  end if;

  -- A second live owner for the same number still fails closed.
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  begin
    perform public.save_ai_chapter_raw(
      v_project, 'chuong-2-khac', 'Duplicate Chapter 2',
      'Must never create two live chapter 2 owners.',
      '{}'::jsonb, null, v_knowledge, 'regression',
      'Duplicate owner attempt', jsonb_build_object('chapterNumber',2));
    raise exception 'Duplicate active chapter owner unexpectedly succeeded';
  exception when others then
    get stacked diagnostics v_message = message_text;
    if v_message <> 'CHAPTER_OWNER_AMBIGUOUS' then raise; end if;
  end;

  -- A canonical chapter-title slug reserved by a tombstone gets a new,
  -- uniquely suffixed owner; the deleted owner and version remain untouched.
  insert into public.story_documents(
    id, project_id, document_type, slug, title, sync_deleted_at, metadata_json
  ) values (
    v_tombstone, v_project, 'CHAPTER', 'chuong-3-nguoi-tro-ve',
    'Deleted chapter 3', now(), jsonb_build_object('chapterNumber',3)
  );
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  v_result := public.save_ai_chapter_raw(
    v_project, 'chuong-3-nguoi-tro-ve', 'New chapter 3',
    'Fresh chapter 3 manuscript.', '{}'::jsonb, null, v_knowledge,
    'regression', 'Fresh after canonical tombstone',
    jsonb_build_object('chapterNumber',3));
  v_owner := (v_result->>'documentId')::uuid;
  select slug into v_slug from public.story_documents where id = v_owner;
  if v_owner = v_tombstone
     or v_slug !~ '^chuong-3-nguoi-tro-ve-raw-[0-9a-f]{32}$' then
    raise exception 'Canonical deleted slug was not safely replaced: %', v_result;
  end if;
  if (select count(*) from public.story_documents
      where id = v_tombstone and slug = 'chuong-3-nguoi-tro-ve'
        and sync_deleted_at is not null) <> 1 then
    raise exception 'Deleted canonical chapter slug was modified';
  end if;

  if has_function_privilege(
       'authenticated',
       'public.save_ai_chapter_raw(uuid,text,text,text,jsonb,uuid,bigint,text,text,jsonb)',
       'EXECUTE')
     or has_function_privilege(
       'anon',
       'public.save_ai_chapter_raw(uuid,text,text,text,jsonb,uuid,bigint,text,text,jsonb)',
       'EXECUTE') then
    raise exception 'RAW RPC must remain unavailable to client roles';
  end if;
  raise notice 'PASS: tombstones preserved; fresh and repeated RAW; canonical collision; duplicate blocked; no client execute';
end;
$verify$;
rollback;
