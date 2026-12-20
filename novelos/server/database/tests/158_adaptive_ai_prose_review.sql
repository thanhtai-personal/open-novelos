-- Run on isolated PostgreSQL after baseline + migrations through 158.
-- All author/AI chapter writes are rolled back.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id,email) values
  ('2fac1e90-be69-5f6a-b9df-77d4643000f5','author@example.com');
insert into public.app_users(id,email,role,status) values
  ('2fac1e90-be69-5f6a-b9df-77d4643000f5','author@example.com','editor','active');
insert into public.projects(id,slug,name,owner_user_id) values
  ('75f0642d-0976-5f36-acd7-111a7c12e8bd','adaptive-critic-test',
   'Adaptive Critic Test','2fac1e90-be69-5f6a-b9df-77d4643000f5');

do $verify$
declare
  v_project uuid := '75f0642d-0976-5f36-acd7-111a7c12e8bd';
  v_author uuid := '2fac1e90-be69-5f6a-b9df-77d4643000f5';
  v_result jsonb;
  v_payload jsonb;
  v_knowledge bigint;
  v_review uuid;
  v_error text;
  v_approved jsonb;
begin
  select active_knowledge_version into v_knowledge
  from public.projects where id=v_project;
  -- Skip ONLY outline and World Delta: Critic validation is NOT waived.
  v_payload:=jsonb_build_object(
    'aiCreativeWorkflow',jsonb_build_object(
      'mode','AUTHOR_DIRECTED',
      'authorInstruction','Write chapter with real diagnosis, no pointless rewriting.',
      'skippedSteps',jsonb_build_array('OUTLINE','WORLD_DELTA')),
    'aiProseReview',jsonb_build_object(
      'cycles','[]'::jsonb,
      'proseVersions',jsonb_build_array('A coherent chapter.'),
      'finalCritic',jsonb_build_object(
        'mode','DIAGNOSE','pass',true,'severity','none','issues','[]'::jsonb),
      'publicationReady',true,'criticalIssuesRemaining','[]'::jsonb,
      'proseMd5',md5('A coherent chapter.'))
  );
  v_result:=public.create_ai_chapter_raw(v_project,'chapter-1','First chapter',
    'A coherent chapter.',v_payload,null,v_knowledge,'test-ai',
    'CHAPTER_DRAFT','Clean single diagnosis',jsonb_build_object('chapterNumber',1));
  v_review:=(v_result->>'reviewId')::uuid;
  if public.ai_chapter_creative_step_skipped(v_project,
      (v_result->>'versionId')::uuid,'CRITIC_REVISER') then
    raise exception 'Adaptive critique was incorrectly marked skipped';
  end if;
  perform set_config('novelos.approval_actor','AI_DELEGATED',true);
  v_approved:=public.approve_story_review(v_project,v_review,v_author,null,null);
  if v_approved->>'status' <> 'APPROVED' then
    raise exception 'Clean zero-rewrite prose was not approved: %',v_approved;
  end if;

  -- A new zero-cycle submission without evidence MUST NOT bypass review.
  select active_knowledge_version into v_knowledge
  from public.projects where id=v_project;
  v_payload:=jsonb_set(v_payload,'{aiProseReview,finalCritic}',
    'null'::jsonb,true);
  v_result:=public.create_ai_chapter_raw(v_project,'chapter-2','Second chapter',
    'A coherent chapter.',v_payload,null,v_knowledge,'test-ai',
    'CHAPTER_DRAFT','Missing Critic diagnosis',jsonb_build_object('chapterNumber',2));
  begin
    perform public.approve_story_review(v_project,
      (v_result->>'reviewId')::uuid,v_author,null,null);
    raise exception 'Missing Critic evidence unexpectedly approved';
  exception when others then
    get stacked diagnostics v_error=message_text;
    if v_error not in ('AI_CHAPTER_PROSE_SNAPSHOTS_INVALID',
      'AI_CHAPTER_FINAL_PROSE_REVIEW_INVALID') then
      raise;
    end if;
  end;
  raise notice 'PASS: zero real rewrites allowed, missing Critic still rejected';
end $verify$;
rollback;
