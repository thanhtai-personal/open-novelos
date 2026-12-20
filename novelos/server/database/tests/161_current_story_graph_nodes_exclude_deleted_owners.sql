-- Integration regression for read-time Story Graph owner liveness.
-- A stale immutable snapshot must not expose nodes owned by soft-deleted or purged records.
begin;
alter table auth.users disable trigger on_auth_user_created;

insert into auth.users (id, email) values
  ('8323b5d2-a9f0-5dd6-9fb4-20a232920bd7', 'author@example.com');
insert into public.app_users (id, email, role, status) values
  ('8323b5d2-a9f0-5dd6-9fb4-20a232920bd7', 'author@example.com', 'editor', 'active');
insert into public.projects (id, slug, name, owner_user_id) values
  ('01650f59-b0fa-5fe2-b72b-55debb938b28', 'graph-liveness-test',
   'Graph Liveness Test', '8323b5d2-a9f0-5dd6-9fb4-20a232920bd7');

insert into public.story_documents (
  id, project_id, sync_id, document_type, slug, title, sync_deleted_at, metadata_json
) values
  ('4c7018d4-11ed-5b79-a82c-c077bf0f7c46',
   '01650f59-b0fa-5fe2-b72b-55debb938b28',
   'e637a643-e0f7-513a-83b1-b8bb1c1adb55',
   'CANON', 'live-canon', 'Live canon', null, '{}'::jsonb),
  ('e15683b6-f7c1-558c-9440-e2ff7463c248',
   '01650f59-b0fa-5fe2-b72b-55debb938b28',
   '9bd7eb06-1d57-5d63-987e-cdbbff81eb2c',
   'ARC_OUTLINE', 'deleted-outline', 'Deleted outline', now(), '{}'::jsonb);

insert into public.story_graph_snapshots (
  id, project_id, status, version_kind, version_number, schema_version,
  content_hash, expected_node_count, expected_edge_count, view_metadata_json,
  created_by, generated_at, activated_at
) values (
  '7951e40a-9e78-5c30-a25b-59f1bbc22110',
  '01650f59-b0fa-5fe2-b72b-55debb938b28',
  'ACTIVE', 'WORKING', 1, 'graph-liveness-test/v1',
  'graph-liveness-test-hash', 11, 0, '{}'::jsonb,
  '8323b5d2-a9f0-5dd6-9fb4-20a232920bd7', now(), now()
);

insert into public.story_graph_nodes (
  snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
) values
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'owner:document:4c7018d4-11ed-5b79-a82c-c077bf0f7c46',
   'canon', 'CANON', 'Live canon', 'APPROVED', '{}'::jsonb, '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'owner:document:e15683b6-f7c1-558c-9440-e2ff7463c248',
   'outline-source', 'ARC_OUTLINE', 'Deleted outline owner', 'APPROVED', '{}'::jsonb, '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'outline:e15683b6-f7c1-558c-9440-e2ff7463c248:old-root',
   'outline', 'L1', 'Deleted outline unit', 'APPROVED',
   jsonb_build_object('source', 'cloud-outline-current', 'documentId', 'e15683b6-f7c1-558c-9440-e2ff7463c248'),
   jsonb_build_object('documentId', 'e15683b6-f7c1-558c-9440-e2ff7463c248', 'ownerId', 'e15683b6-f7c1-558c-9440-e2ff7463c248')),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'outline:4c7018d4-11ed-5b79-a82c-c077bf0f7c46:live-root',
   'outline', 'L1', 'Live outline unit', 'APPROVED',
   jsonb_build_object('source', 'cloud-outline-current', 'documentId', '4c7018d4-11ed-5b79-a82c-c077bf0f7c46'),
   jsonb_build_object('documentId', '4c7018d4-11ed-5b79-a82c-c077bf0f7c46', 'ownerId', '4c7018d4-11ed-5b79-a82c-c077bf0f7c46')),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'owner:document:e4dde4bc-758d-5f26-b3c6-45613e7a7169',
   'canon', 'CANON', 'Purged canon', 'APPROVED', '{}'::jsonb, '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'CHAPTER-0001', 'chapter', 'planned', 'Deleted chapter map', 'ACTIVE',
   jsonb_build_object('source', 'cloud-current-chapter-outline',
     'documentId', 'e15683b6-f7c1-558c-9440-e2ff7463c248'), '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'CHAPTER-0002', 'chapter', 'planned', 'Deleted draft', 'ACTIVE',
   jsonb_build_object('syncId', '9bd7eb06-1d57-5d63-987e-cdbbff81eb2c'), '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'CHAPTER-0003', 'chapter', 'planned', 'Live chapter map', 'ACTIVE',
   jsonb_build_object('source', 'cloud-current-chapter-outline',
     'documentId', '4c7018d4-11ed-5b79-a82c-c077bf0f7c46'), '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'owner:document:bad-id', 'canon', 'CANON', 'Malformed owner', 'ACTIVE',
   '{}'::jsonb, '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'cloud-resource:orphan', 'canon', 'CANON', 'Orphan resource', 'ACTIVE',
   '{}'::jsonb, '{}'::jsonb),
  ('7951e40a-9e78-5c30-a25b-59f1bbc22110',
   'semantic:runtime-node',
   'runtime', 'runtime', 'Runtime node', 'ACTIVE',
   jsonb_build_object('source', 'novelos'), '{}'::jsonb);

do $verify$
declare
  v_nodes text[];
  v_page text[];
  v_total integer;
  v_expected text[] := array[
    'CHAPTER-0003',
    'outline:4c7018d4-11ed-5b79-a82c-c077bf0f7c46:live-root',
    'owner:document:4c7018d4-11ed-5b79-a82c-c077bf0f7c46',
    'semantic:runtime-node'
  ]::text[];
begin
  select array_agg(node.node_id order by node.node_id)
  into v_nodes
  from public.novelos_current_story_graph_nodes(
    '01650f59-b0fa-5fe2-b72b-55debb938b28',
    '7951e40a-9e78-5c30-a25b-59f1bbc22110'
  ) node;

  if v_nodes is distinct from v_expected then
    raise exception 'Deleted/missing graph owners leaked or live nodes were lost. expected %, got %',
      v_expected, v_nodes;
  end if;
  select count(*) into v_total
  from public.novelos_current_story_graph_nodes(
    '01650f59-b0fa-5fe2-b72b-55debb938b28',
    '7951e40a-9e78-5c30-a25b-59f1bbc22110'
  );
  select array_agg(page.node_id order by page.node_id) into v_page
  from (
    select node_id from public.novelos_current_story_graph_nodes(
      '01650f59-b0fa-5fe2-b72b-55debb938b28',
      '7951e40a-9e78-5c30-a25b-59f1bbc22110'
    ) order by node_id limit 2 offset 1
  ) page;
  if v_total <> 4 or v_page is distinct from array[
    'outline:4c7018d4-11ed-5b79-a82c-c077bf0f7c46:live-root',
    'owner:document:4c7018d4-11ed-5b79-a82c-c077bf0f7c46'
  ]::text[] then
    raise exception 'Filtered count or pagination is incorrect: count %, page %', v_total, v_page;
  end if;
  if has_function_privilege('authenticated',
    'public.novelos_current_story_graph_nodes(uuid,uuid)', 'EXECUTE') then
    raise exception 'Active graph RPC must remain service-role only';
  end if;
  raise notice 'PASS: soft-deleted and purged owners are hidden; live and semantic nodes remain';
end;
$verify$;

delete from public.story_documents
where id = '4c7018d4-11ed-5b79-a82c-c077bf0f7c46';
do $verify_purge$
declare v_nodes text[];
begin
  select array_agg(node_id order by node_id) into v_nodes
  from public.novelos_current_story_graph_nodes(
    '01650f59-b0fa-5fe2-b72b-55debb938b28',
    '7951e40a-9e78-5c30-a25b-59f1bbc22110'
  );
  if v_nodes is distinct from array['semantic:runtime-node']::text[] then
    raise exception 'Purged source content remains in graph snapshot: %', v_nodes;
  end if;
end;
$verify_purge$;

rollback;
