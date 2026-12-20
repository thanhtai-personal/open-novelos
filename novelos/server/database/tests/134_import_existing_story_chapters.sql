-- Run against an isolated database after the baseline and migrations 001-135.
-- All fixtures and imports are rolled back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('c38fd33c-0de9-5147-bc87-3a12873dbc4a', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('c38fd33c-0de9-5147-bc87-3a12873dbc4a', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('f1c02a58-38cc-5199-8dd8-d2b8764c60fd', 'isolated-import-check',
   'Isolated import check', 'c38fd33c-0de9-5147-bc87-3a12873dbc4a');

do $check$
declare
  v_project uuid := 'f1c02a58-38cc-5199-8dd8-d2b8764c60fd';
  v_author uuid := 'c38fd33c-0de9-5147-bc87-3a12873dbc4a';
  v_batch jsonb;
  v_first jsonb;
  v_again jsonb;
  v_conflict jsonb;
  v_document public.story_documents;
  v_original public.story_document_versions;
  v_approved public.story_document_versions;
  v_count integer;
  v_next jsonb;
  v_next_approved jsonb;
  v_knowledge bigint;
begin
  select jsonb_agg(jsonb_build_object('sourceId', 'original-' || n::text,
    'chapterNumber', n, 'title', 'Chapter ' || n::text,
    'contentMd', 'Original chapter ' || n::text || '.')) into v_batch
  from generate_series(1, 23) n;
  v_first := public.import_story_chapters_from_author(v_project, v_author, v_batch);
  if (v_first->>'importedCount')::integer <> 23 then
    raise exception 'Expected 23 imports: %', v_first;
  end if;
  perform public.rebuild_story_graph_from_cloud(v_project, v_author);
  select count(*) into v_count from public.story_graph_nodes node
  join public.story_graph_snapshots snapshot on snapshot.id = node.snapshot_id
  join public.projects project on project.active_story_graph_snapshot_id = snapshot.id
  where project.id = v_project and node.kind = 'chapter';
  if v_count <> 23 then raise exception 'Expected 23 imported chapter graph owners: %', v_count; end if;
  select * into v_document from public.story_documents
  where project_id = v_project and metadata_json->>'importSourceId' = 'original-1';
  select * into v_original from public.story_document_versions
  where id = (v_document.metadata_json->>'importOriginalVersionId')::uuid;
  select * into v_approved from public.story_document_versions
  where id = v_document.current_approved_version_id;
  if v_original.content_md <> 'Original chapter 1.'
    or v_original.version_kind <> 'RELEASE'
    or v_approved.content_md <> v_original.content_md
    or v_approved.version_kind <> 'APPROVED'
    or v_document.current_public_version_id is not null then
    raise exception 'Imported original/approved/public branches are wrong';
  end if;
  v_again := public.import_story_chapters_from_author(v_project, v_author, v_batch);
  if (v_again->>'importedCount')::integer <> 0 or exists (
    select 1 from jsonb_array_elements(v_again->'chapters') c
    where c->>'status' <> 'UNCHANGED') then
    raise exception 'Unchanged rerun created an import: %', v_again;
  end if;
  update public.story_document_versions set content_md = 'Author working edit'
  where id = v_document.current_active_version_id;
  v_conflict := public.import_story_chapters_from_author(v_project, v_author, v_batch);
  if v_conflict->'chapters'->0->>'status' <> 'CONFLICT' then
    raise exception 'Expected conflict after author edit: %', v_conflict;
  end if;
  select content_md into v_original.content_md from public.story_document_versions
  where id = v_original.id;
  if v_original.content_md <> 'Original chapter 1.' then
    raise exception 'Import changed the original prose';
  end if;
  select count(*) into v_count from public.story_documents
  where project_id = v_project and document_type = 'CHAPTER';
  if v_count <> 23 then raise exception 'Duplicate chapter owners: %', v_count; end if;
  if (public.novelos_mcp_page_current_chapters(
    v_project, array[1, 2], null, 1, 20, false)->>'total')::integer <> 23 then
    raise exception 'Partial chapter map hid imported manuscripts';
  end if;
  select active_knowledge_version into v_knowledge from public.projects where id = v_project;
  v_next := public.create_ai_chapter_raw(v_project, 'chapter-24', 'Chapter 24',
    'The story continues after the imported chapters.',
    jsonb_build_object('aiCreativeWorkflow', jsonb_build_object(
      'mode', 'AUTHOR_DIRECTED', 'authorInstruction', 'Continue with chapter 24 now.',
      'skippedSteps', jsonb_build_array('OUTLINE', 'WORLD_DELTA', 'CRITIC_REVISER'))),
    null, v_knowledge, 'test-ai', 'CHAPTER_DRAFT', 'Continue after import',
    jsonb_build_object('chapterNumber', 24));
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  v_next_approved := public.approve_story_review(v_project,
    (v_next->>'reviewId')::uuid, v_author, null, null);
  if v_next_approved->>'status' <> 'APPROVED' or not exists (
    select 1 from public.story_documents where id = (v_next->>'documentId')::uuid
      and current_approved_version_id = (v_next_approved->>'approvedVersionId')::uuid) then
    raise exception 'Chapter 24 could not continue after import: %', v_next_approved;
  end if;
  raise notice 'PASS: 23 originals preserved; rerun idempotent; author-directed chapter 24 approved';
end $check$;
rollback;
