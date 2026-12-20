-- Regression for stale approved outline nodes in an immutable ACTIVE graph snapshot.
-- Only nodes from the document's current_active_version_id may appear in active reads.
begin;
alter table auth.users disable trigger on_auth_user_created;

insert into auth.users (id, email) values
  ('5495c8c7-358b-5966-b1b0-96c69daf08b0', 'author@example.com');
insert into public.app_users (id, email, role, status) values
  ('5495c8c7-358b-5966-b1b0-96c69daf08b0', 'author@example.com', 'editor', 'active');
insert into public.projects (id, slug, name, owner_user_id) values
  ('d5ff2ad2-9a54-5efb-9817-47728702129c', 'outline-version-liveness-test',
   'Outline Version Liveness Test', '5495c8c7-358b-5966-b1b0-96c69daf08b0');

insert into public.story_documents (
  id, project_id, sync_id, document_type, slug, title, sync_deleted_at, metadata_json
) values (
  '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
  'd5ff2ad2-9a54-5efb-9817-47728702129c',
  '70f624ea-aff8-5210-997a-b5b753549fae',
  'ARC_OUTLINE', 'active-outline', 'Active outline', null, '{}'::jsonb
);

insert into public.story_document_versions (
  id, document_id, version_number, status, content_md, content_json,
  knowledge_version, created_by_type, created_by_id, change_summary, version_kind
) values
  (
    '47d6fdc0-bb5f-546e-a3b4-e697054f9e3a',
    '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
    1, 'APPROVED', '', '{"outlineUnits":[]}'::jsonb,
    0, 'AUTHOR', '5495c8c7-358b-5966-b1b0-96c69daf08b0', 'Previous approved outline', 'SNAPSHOT'
  ),
  (
    '8e91b1a7-3ec6-5e76-ae8e-0678da971242',
    '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
    2, 'APPROVED', '', '{"outlineUnits":[]}'::jsonb,
    0, 'AUTHOR', '5495c8c7-358b-5966-b1b0-96c69daf08b0', 'Current approved outline', 'WORKING'
  );

update public.story_documents
set current_active_version_id = '8e91b1a7-3ec6-5e76-ae8e-0678da971242'
where id = '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6';

insert into public.story_graph_snapshots (
  id, project_id, status, version_kind, version_number, schema_version,
  content_hash, expected_node_count, expected_edge_count, view_metadata_json,
  created_by, generated_at, activated_at
) values (
  '7d998204-a9e6-55e9-9ab7-0fd9654cadec',
  'd5ff2ad2-9a54-5efb-9817-47728702129c',
  'ACTIVE', 'WORKING', 1, 'outline-version-liveness-test/v1',
  'outline-version-liveness-test-hash', 4, 0, '{}'::jsonb,
  '5495c8c7-358b-5966-b1b0-96c69daf08b0', now(), now()
);

insert into public.story_graph_nodes (
  snapshot_id, node_id, kind, subtype, label, status, provenance_json, data_json
) values
  (
    '7d998204-a9e6-55e9-9ab7-0fd9654cadec',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:old-root',
    'outline', 'L1', 'Old approved root', 'APPROVED',
    jsonb_build_object('source', 'cloud-outline-current',
      'documentId', '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
      'versionId', '47d6fdc0-bb5f-546e-a3b4-e697054f9e3a'),
    jsonb_build_object('documentId', '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
      'versionId', '47d6fdc0-bb5f-546e-a3b4-e697054f9e3a')
  ),
  (
    '7d998204-a9e6-55e9-9ab7-0fd9654cadec',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:current-root',
    'outline', 'L1', 'Current approved root', 'APPROVED',
    jsonb_build_object('source', 'cloud-outline-current',
      'documentId', '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
      'versionId', '8e91b1a7-3ec6-5e76-ae8e-0678da971242'),
    jsonb_build_object('documentId', '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6',
      'versionId', '8e91b1a7-3ec6-5e76-ae8e-0678da971242')
  ),
  (
    '7d998204-a9e6-55e9-9ab7-0fd9654cadec',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:legacy-root',
    'outline', 'L1', 'Legacy owner-level root', 'APPROVED',
    jsonb_build_object('source', 'cloud-outline-current',
      'documentId', '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6'),
    jsonb_build_object('documentId', '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6')
  ),
  (
    '7d998204-a9e6-55e9-9ab7-0fd9654cadec',
    'manual-outline-root',
    'outline', 'L1', 'Manually authored root', 'APPROVED',
    jsonb_build_object('source', 'author-manual'), '{}'::jsonb
  );

do $verify_current$
declare
  v_nodes text[];
begin
  select array_agg(node.node_id order by node.node_id)
  into v_nodes
  from public.novelos_current_story_graph_nodes(
    'd5ff2ad2-9a54-5efb-9817-47728702129c',
    '7d998204-a9e6-55e9-9ab7-0fd9654cadec'
  ) node;

  if v_nodes is distinct from array[
    'manual-outline-root',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:current-root',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:legacy-root'
  ]::text[] then
    raise exception 'Stale approved outline version leaked into active graph: %', v_nodes;
  end if;
end;
$verify_current$;

-- Repointing the owner must immediately change the visible version, even though
-- the immutable graph snapshot still contains both approved versions.
update public.story_documents
set current_active_version_id = '47d6fdc0-bb5f-546e-a3b4-e697054f9e3a'
where id = '4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6';

do $verify_repoint$
declare
  v_nodes text[];
begin
  select array_agg(node.node_id order by node.node_id)
  into v_nodes
  from public.novelos_current_story_graph_nodes(
    'd5ff2ad2-9a54-5efb-9817-47728702129c',
    '7d998204-a9e6-55e9-9ab7-0fd9654cadec'
  ) node;

  if v_nodes is distinct from array[
    'manual-outline-root',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:legacy-root',
    'outline:4a6a7631-9b54-59c8-ac2b-4a43dd2eaca6:old-root'
  ]::text[] then
    raise exception 'Graph did not follow the active outline version pointer: %', v_nodes;
  end if;
end;
$verify_repoint$;

rollback;
