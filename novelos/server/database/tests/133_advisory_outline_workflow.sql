-- Run against an isolated database after the baseline and migrations 001-135.
begin;
alter table auth.users disable trigger on_auth_user_created;
insert into auth.users(id, email) values
  ('2cbf6f85-3385-57a6-99d0-3cb72ae02bad', 'author@example.com');
insert into public.app_users(id, email, role, status) values
  ('2cbf6f85-3385-57a6-99d0-3cb72ae02bad', 'author@example.com', 'editor', 'active');
insert into public.projects(id, slug, name, owner_user_id) values
  ('7043130f-1fa1-5e5e-ad1c-53eff27573cb', 'isolated-outline-check',
   'Isolated outline check', '2cbf6f85-3385-57a6-99d0-3cb72ae02bad');
insert into public.story_documents(id, project_id, document_type, slug, title)
values ('22a0b5a4-a84c-586a-8692-b1f86fd0552d',
  '7043130f-1fa1-5e5e-ad1c-53eff27573cb', 'ARC_OUTLINE',
  'provisional-l2', 'Provisional L2');
insert into public.story_document_versions(
  id, document_id, version_number, version_kind, status, content_md,
  content_json, created_by_type, created_by_id
) values ('fe50ce11-54be-51e0-b45a-b9c59a534043',
  '22a0b5a4-a84c-586a-8692-b1f86fd0552d', 1, 'PROPOSAL',
  'PENDING_REVIEW', 'A new pressure and choice.',
  '{"resolutionLevel":2,"outlineUnits":[{"stableId":"new-choice","type":"arc","title":"New choice","order":1,"refinesFrom":[],"references":[{"type":"CANON","ownerId":"8be8c0c0-a41c-58be-ab7a-7a956e22ccf8","resolutionState":"UNVERIFIED"}]}],"canonCoverage":{"coverageComplete":false}}'::jsonb,
  'GPT', 'mcp');
insert into public.review_items(
  id, project_id, target_type, target_id, target_version_id, review_type,
  status, title, created_by_type, created_by_id
) values ('c925fc15-f5bf-58b0-85c8-7215ea34faec',
  '7043130f-1fa1-5e5e-ad1c-53eff27573cb', 'DOCUMENT',
  '22a0b5a4-a84c-586a-8692-b1f86fd0552d',
  'fe50ce11-54be-51e0-b45a-b9c59a534043',
  'OUTLINE_PROPOSAL', 'PENDING_REVIEW', 'Provisional L2', 'GPT', 'mcp');
select set_config('novelos.approval_actor', 'AI_DELEGATED', true);
update public.review_items set status = 'APPROVED'
where id = 'c925fc15-f5bf-58b0-85c8-7215ea34faec';
do $check$ begin
  if (select status from public.review_items
    where id = 'c925fc15-f5bf-58b0-85c8-7215ea34faec') <> 'APPROVED' then
    raise exception 'Provisional outline review was blocked';
  end if;
  if exists (select 1 from public.outline_graph_links
    where review_id = 'c925fc15-f5bf-58b0-85c8-7215ea34faec') then
    raise exception 'An unresolved reference became a graph link';
  end if;
  raise notice 'PASS: provisional L2 remains reviewable; unresolved reference creates no link';
end $check$;
rollback;
