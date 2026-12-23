-- Integration regression. Apply migrations through 189 on an isolated DB first.
-- A second AI RAW save with a new title must rename the CHAPTER owner, and
-- the chapter inventory list must return the new title. The slug stays put.
-- All test data and chapter versions roll back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users (id,email) values
  ('fbebcd08-6f41-4094-8dd7-c88875aa21c8', 'author@example.com');
insert into public.app_users (id,email,role,status) values
  ('fbebcd08-6f41-4094-8dd7-c88875aa21c8',
    'author@example.com', 'editor', 'active');
insert into public.projects (id,slug,name,owner_user_id) values
  ('81336e3f-a863-472a-af6e-2e3f9e2150b7', 'chapter-title-sync-test',
    'Chapter Title Sync Regression', 'fbebcd08-6f41-4094-8dd7-c88875aa21c8');

do $verify$
declare
  v_project uuid := '81336e3f-a863-472a-af6e-2e3f9e2150b7';
  v_result jsonb;
  v_owner uuid;
  v_first_version uuid;
  v_second_version uuid;
  v_knowledge bigint;
  v_title text;
  v_slug text;
  v_list jsonb;
begin
  -- First save creates the owner with the original title.
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  v_result := public.save_ai_chapter_raw(
    v_project, 'chuong-1-ten-cu', 'Old chapter title',
    'First chapter manuscript.', '{}'::jsonb, null, v_knowledge,
    'regression', 'Create chapter',
    jsonb_build_object('chapterNumber',1));
  v_owner := (v_result->>'documentId')::uuid;
  v_first_version := (v_result->>'versionId')::uuid;

  select title, slug into v_title, v_slug
  from public.story_documents where id = v_owner;
  if v_title <> 'Old chapter title' or v_slug <> 'chuong-1-ten-cu' then
    raise exception 'First save did not create owner as expected: % / %',
      v_title, v_slug;
  end if;

  -- Age the owner row so the rename save must visibly refresh updated_at.
  update public.story_documents
  set updated_at = now() - interval '1 day'
  where id = v_owner;

  -- Second save renames the chapter: same owner, new RAW version, new title.
  select active_knowledge_version into v_knowledge
  from public.projects where id = v_project;
  v_result := public.save_ai_chapter_raw(
    v_project, 'chuong-1-ten-cu', 'New chapter title',
    'Revised chapter manuscript.', '{}'::jsonb, v_first_version,
    v_knowledge, 'regression', 'Rename chapter',
    jsonb_build_object('chapterNumber',1));
  v_second_version := (v_result->>'versionId')::uuid;
  if (v_result->>'documentId')::uuid <> v_owner
     or (v_result->>'versionNumber')::integer <> 2 then
    raise exception 'Rename save did not reuse owner: %', v_result;
  end if;

  select title, slug into v_title, v_slug
  from public.story_documents where id = v_owner;
  if v_title <> 'New chapter title' then
    raise exception 'Owner title was not synced on second save: %', v_title;
  end if;
  if v_slug <> 'chuong-1-ten-cu' then
    raise exception 'Rename must not change the owner slug: %', v_slug;
  end if;
  if (select updated_at from public.story_documents where id = v_owner)
       <= now() - interval '1 hour' then
    raise exception 'Owner updated_at was not refreshed on rename save';
  end if;
  if (select current_raw_version_id from public.story_documents
      where id = v_owner) is distinct from v_second_version then
    raise exception 'Owner did not point to the renamed RAW version';
  end if;

  -- The chapter inventory list reads the owner title, so it must now
  -- return the new name for chapter 1.
  v_list := public.novelos_mcp_page_current_chapters(
    v_project, array[1], null, 1, 20, false);
  if (v_list->>'total')::integer <> 1
     or v_list->'rows'->0->>'title' <> 'New chapter title' then
    raise exception 'Chapter list did not return the new title: %', v_list;
  end if;
  v_list := public.novelos_mcp_page_imported_chapters(
    v_project, null, 1, 20, false);
  if (v_list->>'total')::integer <> 1
     or v_list->'rows'->0->>'title' <> 'New chapter title' then
    raise exception 'Imported chapter list did not return the new title: %',
      v_list;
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
  raise notice 'PASS: second RAW save syncs owner title; list returns new title; slug unchanged; no client execute';
end;
$verify$;
rollback;
