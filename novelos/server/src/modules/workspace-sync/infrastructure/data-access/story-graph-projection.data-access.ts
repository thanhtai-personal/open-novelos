import { ConflictException, Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';
import { deriveGraphRelations } from '@server/root/modules/workspace-sync/story-graph-node-links.util';

export type StoryGraphSnapshotRow = {
  id: string;
  project_id: string;
  status: 'UPLOADING' | 'ACTIVE' | 'SUPERSEDED' | 'FAILED';
  version_kind: 'WORKING' | 'RELEASE' | 'SNAPSHOT';
  schema_version: string;
  generated_at: string | null;
  source_knowledge_version: string | null;
  content_hash: string;
  expected_node_count: number;
  expected_edge_count: number;
  view_metadata_json: Record<string, unknown> | null;
  activated_at: string | null;
  version_number: number;
};

export type StoryGraphNodeRow = {
  node_id: string;
  kind: string;
  subtype: string;
  label: string;
  status: string;
  provenance_json: Record<string, unknown>;
  data_json: unknown;
};

export type StoryGraphEdgeRow = {
  edge_id: string;
  kind: string;
  from_node_id: string;
  to_node_id: string;
  scope: string | null;
  role: string | null;
  data_json: Record<string, unknown> | null;
};

const PAGE_SIZE = 1000;

@Injectable()
export class StoryGraphProjectionDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async rebuildFromCloud(
    projectId: string,
    actorId: string,
  ): Promise<Record<string, unknown>> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('rebuild_story_graph_from_cloud', {
      p_project_id: projectId,
      p_actor_id: actorId,
    });
    if (error) throw workspaceSyncDatabaseError(error);
    return (data ?? {}) as Record<string, unknown>;
  }

  async reconcileActiveFromCloud(
    projectId: string,
    actorId: string,
  ): Promise<Record<string, unknown>> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('reconcile_story_graph_active', {
        p_project_id: projectId,
        p_actor_id: actorId,
      });
    if (error) throw workspaceSyncDatabaseError(error);
    return (data ?? {}) as Record<string, unknown>;
  }

  async completeExistingLinks(
    projectId: string,
    actorId: string,
    dryRun = false,
  ): Promise<{
    projectId: string;
    snapshotId: string;
    dryRun: boolean;
    added: number;
    alreadyPresent: number;
    byRelation: Record<string, number>;
    sample: Array<{ from: string; to: string; relation: string }>;
    sampleTruncated: boolean;
  }> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .rpc('complete_story_graph_links_incremental', {
        p_project_id: projectId,
        p_actor_id: actorId,
        p_dry_run: dryRun,
      });
    if (error) throw workspaceSyncDatabaseError(error);
    return data as {
      projectId: string;
      snapshotId: string;
      dryRun: boolean;
      added: number;
      alreadyPresent: number;
      byRelation: Record<string, number>;
      sample: Array<{ from: string; to: string; relation: string }>;
      sampleTruncated: boolean;
    };
  }

  async beginSnapshot(input: {
    projectId: string;
    actorId: string;
    schemaVersion: string;
    generatedAt?: string | null;
    knowledgeVersion?: string | null;
    contentHash: string;
    expectedNodeCount: number;
    expectedEdgeCount: number;
    viewMeta?: Record<string, unknown>;
  }): Promise<StoryGraphSnapshotRow> {
    const client = this.supabase.createServiceRoleClient();
    const existing = await client
      .from('story_graph_snapshots')
      .select('*')
      .eq('project_id', input.projectId)
      .eq('content_hash', input.contentHash)
      .eq('status', 'ACTIVE')
      .maybeSingle<StoryGraphSnapshotRow>();
    if (existing.error) throw workspaceSyncDatabaseError(existing.error);
    if (
      existing.data &&
      existing.data.expected_node_count === input.expectedNodeCount &&
      existing.data.expected_edge_count === input.expectedEdgeCount
    ) {
      return existing.data;
    }

    const active = await client
      .from('story_graph_snapshots')
      .select('*')
      .eq('project_id', input.projectId)
      .eq('status', 'ACTIVE')
      .maybeSingle<StoryGraphSnapshotRow>();
    if (active.error) throw workspaceSyncDatabaseError(active.error);

    const nextVersionNumber = active.data?.version_number ?? 1;
    const { data, error } = await client
      .from('story_graph_snapshots')
      .insert({
        project_id: input.projectId,
        status: 'UPLOADING',
        schema_version: input.schemaVersion,
        generated_at: input.generatedAt ?? null,
        source_knowledge_version: input.knowledgeVersion ?? null,
        content_hash: input.contentHash,
        expected_node_count: input.expectedNodeCount,
        expected_edge_count: input.expectedEdgeCount,
        view_metadata_json: input.viewMeta ?? {},
        created_by: input.actorId,
        version_number: nextVersionNumber,
        version_kind: 'WORKING',
      })
      .select('*')
      .single<StoryGraphSnapshotRow>();
    if (error) throw workspaceSyncDatabaseError(error);
    return data;
  }

  async upsertNodes(
    projectId: string,
    snapshotId: string,
    nodes: Array<{
      nodeId: string;
      kind: string;
      subtype: string;
      label: string;
      status: string;
      provenance: Record<string, unknown>;
      data: unknown;
    }>,
  ): Promise<void> {
    if (!nodes.length) return;
    await this.assertUploading(projectId, snapshotId);
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('story_graph_nodes').upsert(
      nodes.map((node) => ({
        snapshot_id: snapshotId,
        node_id: node.nodeId,
        kind: node.kind,
        subtype: node.subtype,
        label: node.label,
        status: node.status,
        provenance_json: node.provenance,
        data_json: node.data,
      })),
      { onConflict: 'snapshot_id,node_id' },
    );
    if (error) throw workspaceSyncDatabaseError(error);
  }

  async upsertEdges(
    projectId: string,
    snapshotId: string,
    edges: Array<{
      edgeId: string;
      kind: string;
      fromNodeId: string;
      toNodeId: string;
      scope?: string;
      role?: string;
      data?: Record<string, unknown>;
    }>,
  ): Promise<void> {
    if (!edges.length) return;
    await this.assertUploading(projectId, snapshotId);
    const client = this.supabase.createServiceRoleClient();
    const ids = [
      ...new Set(edges.flatMap((edge) => [edge.fromNodeId, edge.toNodeId])),
    ];
    const { data, error } = await client
      .from('story_graph_nodes')
      .select(
        'snapshot_id,node_id,kind,subtype,label,status,provenance_json,data_json',
      )
      .eq('snapshot_id', snapshotId)
      .in('node_id', ids);
    if (error) throw workspaceSyncDatabaseError(error);
    if ((data ?? []).length !== ids.length) {
      throw workspaceSyncDatabaseError({
        message: 'STORY_GRAPH_LINK_NODE_NOT_FOUND',
      });
    }
    const linked = deriveGraphRelations(
      data ?? [],
      edges.map((edge) => ({
        edge_id: edge.edgeId,
        kind: edge.kind,
        from_node_id: edge.fromNodeId,
        to_node_id: edge.toNodeId,
        scope: edge.scope ?? null,
        role: edge.role ?? null,
        data_json: edge.data ?? {},
      })),
      false,
    );
    const sources = new Set(edges.map((edge) => edge.fromNodeId));
    const { error: updateError } = await client
      .from('story_graph_nodes')
      .upsert(
        linked.nodes.filter((node) => sources.has(node.node_id)),
        { onConflict: 'snapshot_id,node_id' },
      );
    if (updateError) throw workspaceSyncDatabaseError(updateError);
  }

  async activateSnapshot(
    projectId: string,
    snapshotId: string,
    actorId: string,
    expectedActiveSnapshotId: string | null,
  ): Promise<Record<string, unknown>> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc('activate_story_graph_snapshot', {
      p_project_id: projectId,
      p_snapshot_id: snapshotId,
      p_actor_id: actorId,
      p_expected_active_snapshot_id: expectedActiveSnapshotId,
    });
    if (error) throw workspaceSyncDatabaseError(error);
    return (data ?? {}) as Record<string, unknown>;
  }

  /**
   * Cheap preflight for Local/Cloud sync. A hash comparison must never load
   * all story_graph_nodes.data_json.
   */
  async readActiveMetadata(projectId: string): Promise<{
    snapshotId: string;
    contentHash: string;
  } | null> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_graph_snapshots')
      .select('id,content_hash')
      .eq('project_id', projectId)
      .eq('status', 'ACTIVE')
      .order('activated_at', { ascending: false })
      .limit(1)
      .maybeSingle<Pick<StoryGraphSnapshotRow, 'id' | 'content_hash'>>();
    if (error) throw workspaceSyncDatabaseError(error);
    return data
      ? { snapshotId: data.id, contentHash: data.content_hash }
      : null;
  }

  async readActive(projectId: string): Promise<{
    snapshot: StoryGraphSnapshotRow;
    nodes: StoryGraphNodeRow[];
    edges: StoryGraphEdgeRow[];
  } | null> {
    const client = this.supabase.createServiceRoleClient();
    const snapshotResult = await client
      .from('story_graph_snapshots')
      .select('*')
      .eq('project_id', projectId)
      .eq('status', 'ACTIVE')
      .order('activated_at', { ascending: false })
      .limit(1)
      .maybeSingle<StoryGraphSnapshotRow>();
    if (snapshotResult.error) {
      throw workspaceSyncDatabaseError(snapshotResult.error);
    }
    if (!snapshotResult.data) return null;

    const nodes = await this.readActiveNodePages(
      projectId,
      snapshotResult.data.id,
    );
    return { snapshot: snapshotResult.data, ...deriveGraphRelations(nodes) };
  }

  /**
   * PERF-01: bounded, database-filtered graph roots/lists.
   * This deliberately never calls readActive() or enumerates all snapshot nodes.
   * Child outline branches are loaded by the existing refinement-child endpoint.
   */
  async readActivePage(
    projectId: string,
    kind: 'outline' | 'chapter' | 'foreshadow',
    limit: number,
    cursor: string | null,
    expectedSnapshotId: string | null,
  ) {
    const active = await this.readActiveMetadata(projectId);
    if (!active)
      return {
        snapshotId: null,
        contentHash: null,
        nodes: [],
        edges: [],
        nextCursor: null,
      };
    if (expectedSnapshotId && expectedSnapshotId !== active.snapshotId) {
      throw new ConflictException('STORY_GRAPH_SNAPSHOT_CHANGED');
    }
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .rpc('novelos_current_story_graph_nodes', {
        p_project_id: projectId,
        p_snapshot_id: active.snapshotId,
      })
      .select('node_id,kind,subtype,label,status,provenance_json,data_json')
      .eq('snapshot_id', active.snapshotId)
      .eq('kind', kind)
      .order('node_id', { ascending: true })
      .limit(limit + 1);
    // Cross-document L2+ refinements use refinesFrom, not parentId. Keep the
    // initial page at L1; the tree loads descendants from the parent endpoint.
    // Legacy unclassified roots remain visible until they gain semantic metadata.
    if (kind === 'outline') {
      query = query
        .is('data_json->>parentId', null)
        .or(
          'data_json->>resolutionLevel.eq.1,data_json->>resolutionLevel.eq.L1,data_json->>resolutionName.eq.macro_story_direction,and(data_json->>resolutionLevel.is.null,data_json->>resolutionName.is.null)',
        );
    }
    if (cursor) query = query.gt('node_id', cursor);
    const result = await query;
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    const rows = (result.data ?? []) as StoryGraphNodeRow[];
    const selected = rows.slice(0, limit);
    const relations = deriveGraphRelations(selected);
    return {
      snapshotId: active.snapshotId,
      contentHash: active.contentHash,
      nodes: relations.nodes.map((node) => ({
        id: node.node_id,
        kind: node.kind,
        subtype: node.subtype,
        label: node.label,
        status: node.status,
        provenance: node.provenance_json,
        data: node.data_json,
      })),
      edges: relations.edges.map((edge) => ({
        ...(edge.data_json ?? {}),
        id: edge.edge_id,
        kind: edge.kind,
        from: edge.from_node_id,
        to: edge.to_node_id,
        ...(edge.scope ? { scope: edge.scope } : {}),
        ...(edge.role ? { role: edge.role } : {}),
      })),
      nextCursor:
        rows.length > limit
          ? (selected[selected.length - 1]?.node_id ?? null)
          : null,
    };
  }

  private async assertUploading(projectId: string, snapshotId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('story_graph_snapshots')
      .select('id')
      .eq('id', snapshotId)
      .eq('project_id', projectId)
      .eq('status', 'UPLOADING')
      .maybeSingle();
    if (error) throw workspaceSyncDatabaseError(error);
    if (!data) {
      throw workspaceSyncDatabaseError({
        message: 'STORY_GRAPH_SNAPSHOT_NOT_FOUND',
      });
    }
  }

  private async readActiveNodePages(
    projectId: string,
    snapshotId: string,
  ): Promise<StoryGraphNodeRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const output: StoryGraphNodeRow[] = [];
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await client
        .rpc('novelos_current_story_graph_nodes', {
          p_project_id: projectId,
          p_snapshot_id: snapshotId,
        })
        .select('node_id,kind,subtype,label,status,provenance_json,data_json')
        .eq('snapshot_id', snapshotId)
        .order('node_id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1);
      if (error) throw workspaceSyncDatabaseError(error);
      const page = (data ?? []) as StoryGraphNodeRow[];
      output.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return output;
  }
}
