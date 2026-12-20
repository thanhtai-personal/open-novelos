import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import type { BeginStoryGraphSnapshotDto } from '@server/root/modules/workspace-sync/dto/begin-story-graph-snapshot.dto';
import type { FinalizeStoryGraphSnapshotDto } from '@server/root/modules/workspace-sync/dto/finalize-story-graph-snapshot.dto';
import type { UploadStoryGraphEdgesDto } from '@server/root/modules/workspace-sync/dto/upload-story-graph-edges.dto';
import type { UploadStoryGraphNodesDto } from '@server/root/modules/workspace-sync/dto/upload-story-graph-nodes.dto';
import { StoryGraphProjectionDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';
import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';

@Injectable()
export class StoryGraphSyncService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: WorkspaceProjectDataAccess,
    private readonly graph: StoryGraphProjectionDataAccess,
  ) {}

  async reconcileActive(request: Request, projectRef: string) {
    const { userId, projectId } = await this.resolve(request, projectRef);
    return this.graph.reconcileActiveFromCloud(projectId, userId);
  }

  async begin(
    request: Request,
    projectRef: string,
    dto: BeginStoryGraphSnapshotDto,
  ) {
    const { userId, projectId } = await this.resolve(request, projectRef);
    const snapshot = await this.graph.beginSnapshot({
      projectId,
      actorId: userId,
      schemaVersion: dto.schemaVersion,
      generatedAt: dto.generatedAt,
      knowledgeVersion: dto.knowledgeVersion,
      contentHash: dto.contentHash,
      expectedNodeCount: dto.expectedNodeCount,
      // Link IDs are persisted in story_graph_nodes.data_json.
      expectedEdgeCount: 0,
      viewMeta: dto.viewMeta,
    });
    return {
      snapshotId: snapshot.id,
      status: snapshot.status,
      contentHash: snapshot.content_hash,
      nodeCount: snapshot.expected_node_count,
      edgeCount: snapshot.expected_edge_count,
    };
  }

  async uploadNodes(
    request: Request,
    projectRef: string,
    snapshotId: string,
    dto: UploadStoryGraphNodesDto,
  ) {
    const { projectId } = await this.resolve(request, projectRef);
    await this.graph.upsertNodes(
      projectId,
      snapshotId,
      dto.nodes.map((node) => ({
        nodeId: node.id,
        kind: node.kind,
        subtype: node.subtype,
        label: node.label,
        status: node.status,
        provenance: node.provenance,
        data: node.data,
      })),
    );
    return { snapshotId, uploaded: dto.nodes.length };
  }

  async uploadEdges(
    request: Request,
    projectRef: string,
    snapshotId: string,
    dto: UploadStoryGraphEdgesDto,
  ) {
    const { projectId } = await this.resolve(request, projectRef);
    await this.graph.upsertEdges(
      projectId,
      snapshotId,
      dto.edges.map((edge) => ({
        edgeId: edge.id,
        kind: edge.kind,
        fromNodeId: edge.from,
        toNodeId: edge.to,
        ...(edge.scope ? { scope: edge.scope } : {}),
        ...(edge.role ? { role: edge.role } : {}),
        data: {
          ...(edge.context !== undefined ? { context: edge.context } : {}),
          ...(edge.asOfChapter !== undefined
            ? { asOfChapter: edge.asOfChapter }
            : {}),
          ...(edge.activeFromChapter !== undefined
            ? { activeFromChapter: edge.activeFromChapter }
            : {}),
          ...(edge.activeToChapter !== undefined
            ? { activeToChapter: edge.activeToChapter }
            : {}),
          ...(edge.availableFromChapter !== undefined
            ? { availableFromChapter: edge.availableFromChapter }
            : {}),
        },
      })),
    );
    return { snapshotId, uploaded: dto.edges.length };
  }

  async finalize(
    request: Request,
    projectRef: string,
    snapshotId: string,
    dto: FinalizeStoryGraphSnapshotDto,
  ) {
    if (
      !Object.prototype.hasOwnProperty.call(dto, 'expectedActiveSnapshotId')
    ) {
      throw new BadRequestException(
        'EXPECTED_ACTIVE_STORY_GRAPH_SNAPSHOT_REQUIRED',
      );
    }
    const { userId, projectId } = await this.resolve(request, projectRef);
    const activated = await this.graph.activateSnapshot(
      projectId,
      snapshotId,
      userId,
      dto.expectedActiveSnapshotId,
    );
    // A client upload may omit current approved Cloud outline references.
    // Restore Cloud-owned nodes and links before exposing the final snapshot.
    try {
      const reconciled = await this.graph.rebuildFromCloud(projectId, userId);
      return { ...reconciled, outlineGraphSync: { synced: true } };
    } catch (error) {
      return {
        ...activated,
        outlineGraphSync: {
          synced: false,
          code: 'OUTLINE_GRAPH_SYNC_PENDING',
          warning: error instanceof Error ? error.message : String(error),
          nextAction: 'Retry the Story Graph Cloud rebuild.',
        },
      };
    }
  }

  /**
   * Lightweight sync preflight; full graph is only needed for graph viewing.
   * Resolves project access exactly as the full read endpoint does.
   */
  async readActiveMetadata(request: Request, projectRef: string) {
    const { projectId } = await this.resolve(request, projectRef);
    return this.graph.readActiveMetadata(projectId);
  }

  async readActivePage(
    request: Request,
    projectRef: string,
    kind: string,
    cursor?: string,
    limitText?: string,
    expectedSnapshotId?: string,
  ) {
    if (!['outline', 'chapter', 'foreshadow'].includes(kind)) {
      throw new BadRequestException('STORY_GRAPH_PAGE_KIND_INVALID');
    }
    const limit = limitText === undefined ? 30 : Number(limitText);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException('STORY_GRAPH_PAGE_LIMIT_INVALID');
    }
    // eslint-disable-next-line no-control-regex -- intentional: cursors must not contain control characters
    if (cursor && (cursor.length > 400 || /[\x00-\x1f]/u.test(cursor))) {
      throw new BadRequestException('STORY_GRAPH_PAGE_CURSOR_INVALID');
    }
    if (
      expectedSnapshotId &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
        expectedSnapshotId,
      )
    ) {
      throw new BadRequestException('STORY_GRAPH_PAGE_SNAPSHOT_INVALID');
    }
    if (cursor && !expectedSnapshotId) {
      throw new BadRequestException('STORY_GRAPH_PAGE_SNAPSHOT_REQUIRED');
    }
    const { projectId } = await this.resolve(request, projectRef);
    return this.graph.readActivePage(
      projectId,
      kind as 'outline' | 'chapter' | 'foreshadow',
      limit,
      cursor ?? null,
      expectedSnapshotId ?? null,
    );
  }

  async readActive(request: Request, projectRef: string) {
    const { projectId } = await this.resolve(request, projectRef);
    const active = await this.graph.readActive(projectId);
    if (!active) return null;

    const meta = active.snapshot.view_metadata_json ?? {};
    return {
      ...meta,
      snapshotId: active.snapshot.id,
      contentHash: active.snapshot.content_hash,
      schemaVersion: active.snapshot.schema_version,
      generatedAt: active.snapshot.generated_at,
      status: 'ACTIVE',
      counts: isRecord(meta.counts)
        ? {
            ...meta.counts,
            nodes: active.nodes.length,
            edges: active.edges.length,
          }
        : {
            nodes: active.nodes.length,
            edges: active.edges.length,
            sourceNodes: 0,
            outlineNodes: active.nodes.filter((node) => node.kind === 'outline')
              .length,
            chapterNodes: active.nodes.filter((node) => node.kind === 'chapter')
              .length,
            foreshadowNodes: active.nodes.filter(
              (node) => node.kind === 'foreshadow',
            ).length,
            canonLikeNodes: 0,
            criticalIssues: 0,
            warnings: 0,
          },
      coverage: isRecord(meta.coverage)
        ? meta.coverage
        : {
            indexedSourceFiles: 0,
            sourceNodes: 0,
            ungraphedSourceFiles: [],
            pendingSemanticMigrations: [],
          },
      linkedLists: isRecord(meta.linkedLists)
        ? meta.linkedLists
        : {
            outline: [],
            chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] },
          },
      issues: Array.isArray(meta.issues) ? meta.issues : [],
      nodes: active.nodes.map((node) => ({
        id: node.node_id,
        kind: node.kind,
        subtype: node.subtype,
        label: node.label,
        status: node.status,
        provenance: node.provenance_json,
        data: node.data_json,
      })),
      edges: active.edges.map((edge) => ({
        ...record(edge.data_json),
        id: edge.edge_id,
        kind: edge.kind,
        from: edge.from_node_id,
        to: edge.to_node_id,
        ...(edge.scope ? { scope: edge.scope } : {}),
        ...(edge.role ? { role: edge.role } : {}),
      })),
    };
  }

  private async resolve(request: Request, projectRef: string) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveAccessible(
      user.id,
      projectRef,
      canAccessAllProjects(),
    );
    return { userId: user.id, projectId: project.id };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function record(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}
