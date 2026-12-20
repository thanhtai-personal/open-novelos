-- Preserve legacy owner-level outline roots without a version pointer, while hiding stale versioned outline units.
-- The graph snapshot is immutable; the document's current_active_version_id is the
-- authority for deciding which source-backed outline units remain visible.
begin;

create or replace function public.novelos_current_story_graph_nodes(
  p_project_id uuid,
  p_snapshot_id uuid
) returns setof public.story_graph_nodes
language sql
stable
security definer
set search_path = ''
as $$
  select node.*
  from public.story_graph_nodes node
  join public.story_graph_snapshots snapshot
    on snapshot.id = node.snapshot_id
  join public.projects project_row
    on project_row.id = snapshot.project_id
  where snapshot.id = p_snapshot_id
    and snapshot.project_id = p_project_id
    and snapshot.status = 'ACTIVE'
    and public.novelos_story_graph_node_owner_is_live(
      p_project_id,
      project_row.owner_user_id,
      node.node_id,
      node.provenance_json,
      node.data_json
    )
    and (
      node.kind <> 'outline'
      or not (
        coalesce(node.provenance_json->>'source', '') in (
          'cloud-outline-current',
          'local-workspace-current-outline'
        )
        or node.node_id ~ '^outline:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:'
      )
      or coalesce(
        nullif(node.provenance_json->>'versionId', ''),
        nullif(node.data_json->>'versionId', '')
      ) is null
      or exists (
        select 1
        from public.story_documents owner_row
        join public.story_document_versions active_version
          on active_version.id = owner_row.current_active_version_id
         and active_version.document_id = owner_row.id
        where owner_row.id::text = coalesce(
            nullif(node.provenance_json->>'documentId', ''),
            nullif(node.data_json->>'documentId', ''),
            nullif(node.data_json->>'targetDocumentId', ''),
            nullif(node.data_json->>'ownerId', ''),
            case
              when node.node_id ~ '^outline:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:'
                then pg_catalog.split_part(node.node_id, ':', 2)
              else null
            end
          )
          and owner_row.project_id = p_project_id
          and owner_row.sync_deleted_at is null
          and active_version.id::text = coalesce(
            nullif(node.provenance_json->>'versionId', ''),
            nullif(node.data_json->>'versionId', '')
          )
      )
    );
$$;

revoke all on function public.novelos_current_story_graph_nodes(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.novelos_current_story_graph_nodes(uuid, uuid)
  to service_role;

comment on function public.novelos_current_story_graph_nodes(uuid, uuid) is
  'Reads only the active graph snapshot nodes whose source owners still exist and whose versioned outline units match current_active_version_id while legacy owner-level roots remain visible.';

commit;
