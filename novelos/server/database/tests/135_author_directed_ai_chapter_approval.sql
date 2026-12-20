-- Run against an isolated database after the baseline and migrations 001-135.
-- All fixtures and approvals are rolled back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('20c38908-7e79-53aa-b417-045bdb282e19', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('20c38908-7e79-53aa-b417-045bdb282e19', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('209bae88-6adb-587c-8036-307943692c4d', 'author-directed-check',
   'Author directed check', '20c38908-7e79-53aa-b417-045bdb282e19');

do $check$
declare
  v_project uuid := '209bae88-6adb-587c-8036-307943692c4d';
  v_author uuid := '20c38908-7e79-53aa-b417-045bdb282e19';
  v_result jsonb;
  v_plain jsonb;
  v_approved jsonb;
  v_version uuid;
  v_review uuid;
  v_error text;
  v_knowledge bigint;
begin
  select active_knowledge_version into v_knowledge from public.projects where id = v_project;
  v_result := public.create_ai_chapter_raw(v_project, 'chapter-1', 'Chapter 1',
    'The first chapter begins.',
    jsonb_build_object('aiCreativeWorkflow', jsonb_build_object(
      'mode', 'AUTHOR_DIRECTED', 'authorInstruction', 'Write chapter one now.',
      'skippedSteps', jsonb_build_array('OUTLINE', 'WORLD_DELTA', 'CRITIC_REVISER'))),
    null, v_knowledge, 'test-ai', 'CHAPTER_DRAFT', 'Author requested chapter one',
    jsonb_build_object('chapterNumber', 1));
  v_version := (v_result->>'versionId')::uuid;
  v_review := (v_result->>'reviewId')::uuid;
  if not public.ai_chapter_creative_step_skipped(v_project, v_version, 'OUTLINE')
    or public.ai_chapter_creative_step_skipped(v_project, v_version, 'WORLD_STATE') then
    raise exception 'Step selection was not scoped to the author direction';
  end if;
  perform set_config('novelos.approval_actor', 'AI_DELEGATED', true);
  v_approved := public.approve_story_review(v_project, v_review, v_author, null, null);
  if v_approved->>'status' <> 'APPROVED' then
    raise exception 'Author directed RAW was not approved: %', v_approved;
  end if;
  if not exists (select 1 from public.story_documents
    where id = (v_result->>'documentId')::uuid
      and current_approved_version_id = (v_approved->>'approvedVersionId')::uuid) then
    raise exception 'Approved branch was not created';
  end if;

  select active_knowledge_version into v_knowledge from public.projects where id = v_project;
  v_plain := public.create_ai_chapter_raw(v_project, 'chapter-2', 'Chapter 2',
    'Another chapter begins.', '{}'::jsonb, null, v_knowledge, 'test-ai',
    'CHAPTER_DRAFT', 'Ordinary AI chapter', jsonb_build_object('chapterNumber', 2));
  begin
    perform public.approve_story_review(v_project,
      (v_plain->>'reviewId')::uuid, v_author, null, null);
    raise exception 'Ordinary AI chapter unexpectedly passed creative guard';
  exception when others then
    get stacked diagnostics v_error = message_text;
    if v_error not in ('INVALID_CHAPTER_OUTLINE_LINEAGE',
      'AI_CHAPTER_FINAL_WORLD_DELTA_INVALID', 'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID') then
      raise;
    end if;
  end;
  raise notice 'PASS: directed chapter approved without outline/delta/review; ordinary AI gates retained';
end $check$;
rollback;
