-- Regression: creating multiple project idea proposals must not collide on source_key.
-- Run after the baseline and all migrations on an isolated PostgreSQL database.
-- All test data rolls back.
begin;

alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('38007d76-42dc-5eda-a012-7ccca96c2fad', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('38007d76-42dc-5eda-a012-7ccca96c2fad', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('61ff4322-71df-5839-8e2b-0ad50a8b9db7', 'idea-source-key-check',
   'Idea source key check', '38007d76-42dc-5eda-a012-7ccca96c2fad');

do $test$
declare
  v_project_id constant uuid := '61ff4322-71df-5839-8e2b-0ad50a8b9db7';
  v_first jsonb;
  v_second jsonb;
  v_first_id uuid;
  v_second_id uuid;
  v_idea_count integer;
  v_distinct_key_count integer;
  v_review_count integer;
begin
  v_first := public.create_story_idea_proposal(
    v_project_id, 'First idea', 'First summary', '# First idea',
    'MEDIUM', array['regression']::text[], 'source-key-regression', 'TEST'
  );
  v_second := public.create_story_idea_proposal(
    v_project_id, 'Second idea', 'Second summary', '# Second idea',
    'MEDIUM', array['regression']::text[], 'source-key-regression', 'TEST'
  );

  v_first_id := (v_first->>'ideaId')::uuid;
  v_second_id := (v_second->>'ideaId')::uuid;
  if v_first_id is null or v_second_id is null or v_first_id = v_second_id then
    raise exception 'IDEA_PROPOSAL_IDS_INVALID: first %, second %', v_first, v_second;
  end if;
  if v_first->>'status' <> 'PENDING_REVIEW'
     or v_second->>'status' <> 'PENDING_REVIEW' then
    raise exception 'IDEA_PROPOSAL_REVIEW_STATUS_INVALID: first %, second %', v_first, v_second;
  end if;

  select count(*)::integer, count(distinct source_key)::integer
    into v_idea_count, v_distinct_key_count
  from public.story_ideas
  where project_id = v_project_id
    and id in (v_first_id, v_second_id)
    and status = 'INBOX'
    and source_key like 'idea-proposal:%';
  if v_idea_count <> 2 or v_distinct_key_count <> 2 then
    raise exception 'IDEA_PROPOSAL_SOURCE_KEYS_NOT_UNIQUE: rows %, distinct keys %',
      v_idea_count, v_distinct_key_count;
  end if;

  select count(*)::integer into v_review_count
  from public.review_items
  where project_id = v_project_id
    and target_type = 'IDEA'
    and target_id in (v_first_id, v_second_id)
    and review_type = 'IDEA'
    and status = 'PENDING_REVIEW';
  if v_review_count <> 2 then
    raise exception 'IDEA_PROPOSAL_REVIEW_ITEMS_MISSING: %', v_review_count;
  end if;

  raise notice 'PASS: repeated project idea proposals have unique source keys and pending review items';
end;
$test$;

rollback;
