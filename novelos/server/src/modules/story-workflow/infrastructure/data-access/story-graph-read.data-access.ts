import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';
import { deriveGraphRelations } from '@server/root/modules/workspace-sync/story-graph-node-links.util';

export type ActiveStoryGraphNode = {
  node_id: string;
  kind: string;
  subtype: string;
  label: string;
  status: string;
  provenance_json: Record<string, unknown>;
  data_json: Record<string, unknown> | null;
};

export type ActiveStoryGraphEdge = {
  edge_id: string;
  kind: string;
  from_node_id: string;
  to_node_id: string;
  scope: string | null;
  role: string | null;
  data_json: Record<string, unknown> | null;
};

export type ActiveStoryGraph = {
  snapshot: {
    id: string;
    source_knowledge_version: string | null;
  };
  nodes: ActiveStoryGraphNode[];
  edges: ActiveStoryGraphEdge[];
};

const PAGE_SIZE = 1000;

@Injectable()
export class StoryGraphReadDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  /** Targeted search of only the current ACTIVE graph snapshot. */
  async searchActiveNodes(
    projectId: string,
    options: {
      query: string;
      kinds?: string[];
      statuses?: string[];
      page?: number;
      pageSize?: number;
    },
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data: snapshot, error: snapshotError } = await client
      .from('story_graph_snapshots')
      .select('id,source_knowledge_version')
      .eq('project_id', projectId)
      .eq('status', 'ACTIVE')
      .order('activated_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string; source_knowledge_version: string | null }>();
    if (snapshotError) throw mapStoryDatabaseError(snapshotError);
    const page = options.page ?? 1;
    const pageSize = options.pageSize ?? 20;
    if (!snapshot) {
      return {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0, hasNext: false },
        graphSnapshotId: null,
        sourceKnowledgeVersion: null,
        searchStatus: 'GRAPH_NOT_SYNCHRONIZED' as const,
      };
    }
    let request = client
      .rpc(
        'novelos_current_story_graph_nodes',
        {
          p_project_id: projectId,
          p_snapshot_id: snapshot.id,
        },
        {
          count: 'exact',
        },
      )
      .select('node_id,kind,subtype,label,status,provenance_json,data_json')
      .eq('snapshot_id', snapshot.id);
    if (options.kinds?.length) request = request.in('kind', options.kinds);
    if (options.statuses?.length) {
      request = request.in('status', options.statuses);
    } else {
      request = request.not(
        'status',
        'in',
        '("ARCHIVED","DELETED","DEPRECATED","INACTIVE","OBSOLETE","REJECTED","STALE","SUPERSEDED")',
      );
    }
    const tokens =
      options.query
        .match(/[\p{L}\p{N}_-]+/gu)
        ?.filter((term) => term.length >= 2)
        .slice(0, 8) ?? [];
    if (options.query.trim() && !tokens.length) {
      return {
        items: [],
        pagination: { page, pageSize, total: 0, totalPages: 0, hasNext: false },
        graphSnapshotId: snapshot.id,
        sourceKnowledgeVersion: snapshot.source_knowledge_version,
        searchStatus: 'NO_MATCHES' as const,
      };
    }
    if (tokens.length) {
      request = request.or(
        tokens
          .flatMap((token) => [
            `label.ilike.%${token}%`,
            `node_id.ilike.%${token}%`,
            `data_json->>stableId.ilike.%${token}%`,
          ])
          .join(','),
      );
    }
    const from = (page - 1) * pageSize;
    const { data, error, count } = await request
      .order('label', { ascending: true })
      .order('node_id', { ascending: true })
      .range(from, from + pageSize - 1);
    if (error) throw mapStoryDatabaseError(error);
    const total = count ?? 0;
    const totalPages = Math.ceil(total / pageSize);
    return {
      items: ((data ?? []) as ActiveStoryGraphNode[]).map((node) => ({
        id: node.node_id,
        resourceType: 'STORY_GRAPH_NODE' as const,
        kind: node.kind,
        subtype: node.subtype,
        label: node.label,
        status: node.status,
        stableId:
          typeof node.data_json?.stableId === 'string'
            ? node.data_json.stableId
            : null,
        // Exact owner identity so callers never parse it from the node ID.
        documentId: firstString(
          node.data_json?.documentId,
          node.data_json?.targetDocumentId,
          node.provenance_json?.documentId,
        ),
        versionId: firstString(
          node.data_json?.versionId,
          node.provenance_json?.versionId,
        ),
        resolutionLevel: Number.isInteger(node.data_json?.resolutionLevel)
          ? (node.data_json?.resolutionLevel as number)
          : null,
        parentStableId: firstString(node.data_json?.parentId),
        nextNodeId:
          (node.kind === 'outline' || node.kind === 'chapter') &&
          typeof node.data_json?.next === 'string' &&
          // Current outline successor IDs must stay inside the same document.
          (node.kind !== 'outline' ||
            typeof node.data_json?.documentId !== 'string' ||
            node.data_json.next.startsWith(
              `outline:${node.data_json.documentId}:`,
            ))
            ? node.data_json.next
            : null,
        contentVersionId:
          typeof node.provenance_json?.contentVersionId === 'string'
            ? node.provenance_json.contentVersionId
            : null,
        skillProvenance: Array.isArray(node.data_json?.skillProvenance)
          ? node.data_json.skillProvenance
          : [],
        provenance: {
          ownerId:
            typeof node.provenance_json?.ownerId === 'string'
              ? node.provenance_json.ownerId
              : null,
          sourcePath:
            typeof node.provenance_json?.sourcePath === 'string'
              ? node.provenance_json.sourcePath
              : null,
        },
      })),
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
        hasNext: page < totalPages,
      },
      graphSnapshotId: snapshot.id,
      sourceKnowledgeVersion: snapshot.source_knowledge_version,
      searchStatus: total ? ('MATCHED' as const) : ('NO_MATCHES' as const),
    };
  }

  async readActive(projectId: string): Promise<ActiveStoryGraph | null> {
    const client = this.supabase.createServiceRoleClient();
    const snapshot = await client
      .from('story_graph_snapshots')
      .select('id,source_knowledge_version')
      .eq('project_id', projectId)
      .eq('status', 'ACTIVE')
      .order('activated_at', { ascending: false })
      .limit(1)
      .maybeSingle<{ id: string; source_knowledge_version: string | null }>();
    if (snapshot.error) throw mapStoryDatabaseError(snapshot.error);
    if (!snapshot.data) return null;

    const nodes = await this.readActiveNodePages(projectId, snapshot.data.id);
    return { snapshot: snapshot.data, ...deriveGraphRelations(nodes) };
  }

  private async readActiveNodePages(
    projectId: string,
    snapshotId: string,
  ): Promise<ActiveStoryGraphNode[]> {
    const client = this.supabase.createServiceRoleClient();
    const output: ActiveStoryGraphNode[] = [];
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
      if (error) throw mapStoryDatabaseError(error);
      const page = (data ?? []) as ActiveStoryGraphNode[];
      output.push(...page);
      if (page.length < PAGE_SIZE) break;
    }
    return output;
  }
}

function firstString(...values: unknown[]): string | null {
  const found = values.find(
    (value): value is string => typeof value === 'string' && !!value,
  );
  return found ?? null;
}
