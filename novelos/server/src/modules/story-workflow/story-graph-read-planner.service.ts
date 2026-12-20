import { Injectable } from '@nestjs/common';
import { auditOutlineGraphReferences } from '@server/root/modules/story-workflow/story-graph-integrity-audit.util';
import {
  auditStoryGraphRelations,
  type GraphRelationAuditManifest,
} from '@server/root/modules/story-workflow/story-graph-relations-audit.util';
import {
  StoryGraphReadDataAccess,
  type ActiveStoryGraphNode,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';

type DocumentOwner = {
  document: {
    id: string;
    sync_revision: number | null;
    metadata_json: Record<string, unknown> | null;
  };
  version: { id: string };
};

type EntityOwner = {
  entity: {
    id: string;
    sync_revision: number | null;
    metadata_json: Record<string, unknown> | null;
  };
  version: { id: string };
};

type GraphOwner = {
  ownerId: string;
  ownerType: 'DOCUMENT' | 'ENTITY';
  sourcePath: string;
  baseVersionId: string;
  baseOwnerRevision: number | null;
  nodeIds: string[];
};

export type ResolvedOutlineGraphReference = {
  type: string;
  id: string;
  graphNodeId: string;
  graphSnapshotId: string;
  targetKind: string;
  ownerId?: string;
  ownerType?: 'DOCUMENT' | 'ENTITY';
  ownerSourcePath?: string;
  ownerVersionId?: string;
  ownerRevision?: number | null;
  resourceId?: string;
  resourceSourcePath?: string;
};

export type OutlineGraphReferenceIssue = {
  code:
    | 'GRAPH_UNAVAILABLE'
    | 'GRAPH_REFERENCE_INVALID'
    | 'GRAPH_REFERENCE_NOT_FOUND'
    | 'GRAPH_REFERENCE_INACTIVE'
    | 'GRAPH_REFERENCE_OWNER_NOT_FOUND'
    | 'GRAPH_REFERENCE_OWNER_AMBIGUOUS';
  referenceIndex: number;
  message: string;
};

export type StoryGraphReadPlan = {
  policyVersion: 1;
  status: 'ACTIVE' | 'GRAPH_UNAVAILABLE' | 'ANCHOR_NOT_FOUND';
  graphSnapshotId: string | null;
  graphKnowledgeVersion: string | null;
  anchorNodeIds: string[];
  requiredEdgeIds: string[];
  primaryOwners: GraphOwner[];
  primaryResources: Array<{
    graphNodeId: string;
    kind: string;
    label: string;
    resourceId?: string;
    sourcePath?: string;
  }>;
  requiredOwners: GraphOwner[];
  requiredResources: Array<{
    graphNodeId: string;
    kind: string;
    label: string;
    resourceId?: string;
    sourcePath?: string;
  }>;
  recommendedOwners: GraphOwner[];
  unresolvedRequiredSourcePaths: string[];
  deferredNodeCount: number;
  coverageComplete: boolean;
};

const PRIMARY_LINK_EDGE_KINDS = new Set([
  'outline_links_canon',
  'outline_character_appears',
  'outline_uses_resource',
  'chapter_uses_canon',
  'references',
]);
const RECOMMENDED_EDGE_KINDS = new Set([
  'sequence_next',
  'outline_parent',
  'refines_to',
  'outline_refines_parent',
  'foreshadow_outline_placement',
  'foreshadow_outline_payoff',
]);
const OWNER_KINDS = new Set([
  'canon',
  'character',
  'world',
  'geography',
  'faction',
  'outline',
]);
const RESOURCE_NODE_KINDS = new Set([
  'idea',
  'motif',
  'research',
  'skill',
  'style',
]);
const CANON_OWNER_NODE_KINDS = new Set([
  ...OWNER_KINDS,
  'artifact',
  'artifact-collection',
  'character-collection',
]);
const MAX_CONTEXT_NODES = 32;
const MAX_REQUIRED_OWNER_PATHS = 16;
const MAX_RECOMMENDED_OWNERS = 8;
const INACTIVE_NODE_STATUSES = new Set([
  'ARCHIVED',
  'DELETED',
  'DEPRECATED',
  'INACTIVE',
  'OBSOLETE',
  'REJECTED',
  'STALE',
  'SUPERSEDED',
]);

@Injectable()
export class StoryGraphReadPlannerService {
  constructor(private readonly graph: StoryGraphReadDataAccess) {}

  searchNodes(
    projectId: string,
    options: {
      query: string;
      kinds?: string[];
      statuses?: string[];
      page?: number;
      pageSize?: number;
    },
  ) {
    return this.graph.searchActiveNodes(projectId, options);
  }

  /** Compatibility adapter: status ACTIVE means snapshot available, not audit PASS. */
  async auditOutlineReferences(
    projectId: string,
    documentId: string,
    versionId: string,
    units: Record<string, unknown>[],
    sourceKnowledgeVersion?: string,
  ) {
    const graph = await this.graph.readActive(projectId);
    return auditOutlineGraphReferences({
      graph,
      documentId,
      versionId,
      units,
      sourceKnowledgeVersion,
      projectId,
    });
  }

  /** Read-only reconciliation of supplied authoritative source manifests.
   * Omitting a domain returns PARTIAL; it never claims all-project Graph PASS.
   */
  async auditStoryGraphRelations(
    projectId: string,
    manifest: GraphRelationAuditManifest,
  ) {
    const active = await this.graph.readActive(projectId);
    return auditStoryGraphRelations(active, { ...manifest, projectId });
  }

  async resolveOutlineReferences(
    projectId: string,
    input: {
      references: Record<string, unknown>[];
      documents: DocumentOwner[];
      entities: EntityOwner[];
    },
  ): Promise<{
    status: 'ACTIVE' | 'GRAPH_UNAVAILABLE';
    graphSnapshotId: string | null;
    references: ResolvedOutlineGraphReference[];
    issues: OutlineGraphReferenceIssue[];
  }> {
    const active = await this.graph.readActive(projectId);
    if (!active) {
      return {
        status: 'GRAPH_UNAVAILABLE',
        graphSnapshotId: null,
        references: [],
        issues: input.references.map((_, referenceIndex) => ({
          code: 'GRAPH_UNAVAILABLE',
          referenceIndex,
          message: 'The active Story Graph is unavailable.',
        })),
      };
    }

    const nodeById = new Map(active.nodes.map((node) => [node.node_id, node]));
    const ownerByPath = buildOwnerIndex(input.documents, input.entities);
    const ownerById = new Map(
      [...ownerByPath.values()].map((owner) => [owner.ownerId, owner]),
    );
    const references: ResolvedOutlineGraphReference[] = [];
    const issues: OutlineGraphReferenceIssue[] = [];

    for (const [referenceIndex, raw] of input.references.entries()) {
      const type = stringValue(raw.type);
      const requestedNodeId =
        stringValue(raw.graphNodeId) || stringValue(raw.id);
      const requestedOwnerId = stringValue(raw.ownerId);
      const requestedResourceId = stringValue(raw.resourceId);
      const requestedSourcePath =
        stringValue(raw.sourcePath) || stringValue(raw.ownerSourcePath);
      if (
        !type ||
        (!requestedNodeId &&
          !requestedOwnerId &&
          !requestedResourceId &&
          !requestedSourcePath)
      ) {
        issues.push({
          code: 'GRAPH_REFERENCE_INVALID',
          referenceIndex,
          message:
            'An outline reference needs a type and a graph node, owner, or source path.',
        });
        continue;
      }

      let owner = requestedOwnerId
        ? ownerById.get(requestedOwnerId)
        : undefined;
      if (!owner && requestedSourcePath)
        owner = ownerByPath.get(normalizePath(requestedSourcePath));

      let node = requestedNodeId ? nodeById.get(requestedNodeId) : undefined;
      if (!node && owner) {
        // Canon owners can be re-routed or renamed while their stable Cloud ID
        // remains unchanged. Resolve by identity first, then by source path.
        const currentCandidates = active.nodes.filter(
          (candidate) =>
            !INACTIVE_NODE_STATUSES.has(candidate.status.trim().toUpperCase()),
        );
        const identityMatches = currentCandidates.filter((candidate) =>
          graphNodeIdentityValues(candidate).includes(owner!.ownerId),
        );
        const pathMatches = currentCandidates.filter((candidate) =>
          ownerSourcePaths(candidate).some(
            (path) => normalizePath(path) === normalizePath(owner!.sourcePath),
          ),
        );
        const matches = identityMatches.length ? identityMatches : pathMatches;
        if (matches.length > 1) {
          issues.push({
            code: 'GRAPH_REFERENCE_OWNER_AMBIGUOUS',
            referenceIndex,
            message: 'The owner resolves to more than one active graph node.',
          });
          continue;
        }
        node = matches[0];
      }
      if (!node && !owner && (requestedResourceId || requestedSourcePath)) {
        const matches = active.nodes.filter(
          (candidate) =>
            !INACTIVE_NODE_STATUSES.has(
              candidate.status.trim().toUpperCase(),
            ) &&
            RESOURCE_NODE_KINDS.has(candidate.kind) &&
            (!requestedResourceId ||
              graphNodeIdentityValues(candidate).includes(
                requestedResourceId,
              )) &&
            (!requestedSourcePath ||
              ownerSourcePaths(candidate)
                .map(normalizePath)
                .includes(normalizePath(requestedSourcePath))),
        );
        if (matches.length > 1) {
          issues.push({
            code: 'GRAPH_REFERENCE_OWNER_AMBIGUOUS',
            referenceIndex,
            message:
              'The resource or source path resolves to more than one active graph node.',
          });
          continue;
        }
        node = matches[0];
      }
      if (requestedOwnerId && !owner) {
        issues.push({
          code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND',
          referenceIndex,
          message:
            'The referenced owner is deleted, inactive, or no longer current.',
        });
        continue;
      }
      if (!node) {
        issues.push({
          code: 'GRAPH_REFERENCE_NOT_FOUND',
          referenceIndex,
          message:
            'The referenced graph node does not exist in the active snapshot.',
        });
        continue;
      }
      if (
        INACTIVE_NODE_STATUSES.has(node.status.trim().toUpperCase()) &&
        owner
      ) {
        const ownerSourcePath = owner.sourcePath;
        const currentMatches = active.nodes.filter(
          (candidate) =>
            candidate.node_id !== node?.node_id &&
            !INACTIVE_NODE_STATUSES.has(
              candidate.status.trim().toUpperCase(),
            ) &&
            ownerSourcePaths(candidate).some(
              (path) => normalizePath(path) === normalizePath(ownerSourcePath),
            ),
        );
        if (currentMatches.length === 1) node = currentMatches[0];
      }
      if (INACTIVE_NODE_STATUSES.has(node.status.trim().toUpperCase())) {
        issues.push({
          code: 'GRAPH_REFERENCE_INACTIVE',
          referenceIndex,
          message:
            'The referenced graph node is stale, deleted, or no longer effective.',
        });
        continue;
      }

      if (owner) {
        const nodeOwnerPaths = ownerSourcePaths(node).map(normalizePath);
        if (
          !nodeOwnerPaths.includes(normalizePath(owner.sourcePath)) &&
          !graphNodeIdentityValues(node).includes(owner.ownerId)
        ) {
          issues.push({
            code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND',
            referenceIndex,
            message:
              'The graph node does not belong to the requested current owner.',
          });
          continue;
        }
      }
      if (
        requestedResourceId &&
        (!RESOURCE_NODE_KINDS.has(node.kind) ||
          !graphNodeIdentityValues(node).includes(requestedResourceId))
      ) {
        issues.push({
          code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND',
          referenceIndex,
          message:
            'The graph node no longer represents the requested active resource.',
        });
        continue;
      }

      if (!owner) {
        const owners = unique(ownerSourcePaths(node))
          .map((path) => ownerByPath.get(normalizePath(path)))
          .filter((candidate): candidate is GraphOwner => Boolean(candidate));
        if (owners.length > 1) {
          issues.push({
            code: 'GRAPH_REFERENCE_OWNER_AMBIGUOUS',
            referenceIndex,
            message: 'The graph node resolves to more than one current owner.',
          });
          continue;
        }
        owner = owners[0];
      }
      if (!owner && CANON_OWNER_NODE_KINDS.has(node.kind)) {
        issues.push({
          code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND',
          referenceIndex,
          message: 'The canon-like graph node has no current project owner.',
        });
        continue;
      }
      if (requestedOwnerId && owner?.ownerId !== requestedOwnerId) {
        issues.push({
          code: 'GRAPH_REFERENCE_OWNER_NOT_FOUND',
          referenceIndex,
          message:
            'The graph node no longer belongs to the requested current owner.',
        });
        continue;
      }

      references.push({
        type,
        id: node.node_id,
        graphNodeId: node.node_id,
        graphSnapshotId: active.snapshot.id,
        targetKind: node.kind,
        ...(owner
          ? {
              ownerId: owner.ownerId,
              ownerType: owner.ownerType,
              ownerSourcePath: owner.sourcePath,
              ownerVersionId: owner.baseVersionId,
              ownerRevision: owner.baseOwnerRevision,
            }
          : RESOURCE_NODE_KINDS.has(node.kind)
            ? {
                ...(requestedResourceId || graphNodeIdentityValues(node)[0]
                  ? {
                      resourceId:
                        requestedResourceId || graphNodeIdentityValues(node)[0],
                    }
                  : {}),
                ownerSourcePath: ownerSourcePaths(node)[0],
                resourceSourcePath: ownerSourcePaths(node)[0],
              }
            : {}),
      });
    }

    return {
      status: 'ACTIVE',
      graphSnapshotId: active.snapshot.id,
      references,
      issues,
    };
  }

  async plan(
    projectId: string,
    input: {
      anchorNodeIds?: string[];
      anchorStableIds?: string[];
      documents: DocumentOwner[];
      entities: EntityOwner[];
    },
  ): Promise<StoryGraphReadPlan> {
    const active = await this.graph.readActive(projectId);
    if (!active) return emptyPlan('GRAPH_UNAVAILABLE');

    const byId = new Map(active.nodes.map((node) => [node.node_id, node]));
    const requestedIds = unique(input.anchorNodeIds).filter((id) =>
      byId.has(id),
    );
    const stableIds = new Set(unique(input.anchorStableIds));
    const resolvedStableIds = active.nodes
      .filter((node) =>
        stableIds.has(record(node.data_json).stableId as string),
      )
      .map((node) => node.node_id);
    const anchorNodeIds = unique([...requestedIds, ...resolvedStableIds]).slice(
      0,
      2,
    );
    if (!anchorNodeIds.length) {
      return {
        ...emptyPlan('ANCHOR_NOT_FOUND'),
        graphSnapshotId: active.snapshot.id,
        graphKnowledgeVersion: active.snapshot.source_knowledge_version,
      };
    }

    const selected = new Set(anchorNodeIds);
    const primaryNodeIds = new Set<string>();
    const requiredEdgeIds = new Set<string>();

    // A child outline can read canon linked by its semantic ancestors without
    // copying those links onto every descendant. Only canon is inherited;
    // parent characters and creative resources remain opt-in at the child.
    const ancestorOutlineIds = new Set<string>();
    let lineageFrontier = new Set(anchorNodeIds);
    for (let depth = 0; depth < 7 && lineageFrontier.size; depth += 1) {
      const nextFrontier = new Set<string>();
      for (const edge of active.edges) {
        let parentId = '';
        if (
          ['outline_parent', 'outline_refines_parent'].includes(edge.kind) &&
          lineageFrontier.has(edge.from_node_id)
        ) {
          parentId = edge.to_node_id;
        } else if (
          edge.kind === 'refines_to' &&
          lineageFrontier.has(edge.to_node_id)
        ) {
          // Compatibility with pre-v109 snapshots whose refinement edge was
          // stored parent -> child.
          parentId = edge.from_node_id;
        }
        if (
          !parentId ||
          ancestorOutlineIds.has(parentId) ||
          !byId.has(parentId)
        )
          continue;
        const parent = byId.get(parentId);
        if (parent?.kind !== 'outline') continue;
        ancestorOutlineIds.add(parentId);
        nextFrontier.add(parentId);
        requiredEdgeIds.add(edge.edge_id);
      }
      lineageFrontier = nextFrontier;
    }

    for (const edge of active.edges) {
      if (!PRIMARY_LINK_EDGE_KINDS.has(edge.kind)) continue;
      const fromAnchor = anchorNodeIds.includes(edge.from_node_id);
      const toAnchor = anchorNodeIds.includes(edge.to_node_id);
      if (!fromAnchor && !toAnchor) continue;
      const candidate = fromAnchor ? edge.to_node_id : edge.from_node_id;
      if (!byId.has(candidate)) continue;
      requiredEdgeIds.add(edge.edge_id);
      selected.add(candidate);
      primaryNodeIds.add(candidate);
    }

    for (const edge of active.edges) {
      if (
        edge.kind !== 'outline_links_canon' ||
        !ancestorOutlineIds.has(edge.from_node_id)
      )
        continue;
      const target = byId.get(edge.to_node_id);
      if (!target || target.kind === 'character') continue;
      requiredEdgeIds.add(edge.edge_id);
      selected.add(edge.to_node_id);
    }

    // Explicit context edges may add semantic facts around the selected parent,
    // but ordinary references owned by a linked canon file are not followed.
    // This keeps the default packet linked-first instead of crawling the canon
    // library transitively.
    for (
      let depth = 0;
      depth < 2 && selected.size < MAX_CONTEXT_NODES;
      depth += 1
    ) {
      let changed = false;
      for (const edge of active.edges) {
        if (record(edge.data_json).context !== true) continue;
        const fromSelected = selected.has(edge.from_node_id);
        const toSelected = selected.has(edge.to_node_id);
        if (!fromSelected && !toSelected) continue;
        requiredEdgeIds.add(edge.edge_id);
        const candidate = fromSelected ? edge.to_node_id : edge.from_node_id;
        if (!byId.has(candidate) || selected.has(candidate)) continue;
        selected.add(candidate);
        changed = true;
        if (selected.size >= MAX_CONTEXT_NODES) break;
      }
      if (!changed) break;
    }

    // Semantic nodes point to the real canon/character owner. Pull those edges
    // after the bounded context walk so editor JSON never substitutes for canon.
    for (const edge of active.edges) {
      if (
        edge.kind !== 'semantic_owner_source' ||
        !selected.has(edge.from_node_id)
      )
        continue;
      requiredEdgeIds.add(edge.edge_id);
      if (byId.has(edge.to_node_id)) selected.add(edge.to_node_id);
    }

    const requiredSourceNodes = [...selected]
      .filter((id) => !anchorNodeIds.includes(id))
      .map((id) => byId.get(id))
      .filter((node): node is ActiveStoryGraphNode =>
        Boolean(node && OWNER_KINDS.has(node.kind)),
      );
    const requiredResources = [...selected]
      .filter((id) => !anchorNodeIds.includes(id))
      .map((id) => byId.get(id))
      .filter((node): node is ActiveStoryGraphNode =>
        Boolean(node && RESOURCE_NODE_KINDS.has(node.kind)),
      )
      .map((node) => ({
        graphNodeId: node.node_id,
        kind: node.kind,
        label: node.label,
        ...(graphNodeIdentityValues(node)[0]
          ? { resourceId: graphNodeIdentityValues(node)[0] }
          : {}),
        ...(ownerSourcePaths(node)[0]
          ? { sourcePath: ownerSourcePaths(node)[0] }
          : {}),
      }));
    const primarySourceNodes = [...primaryNodeIds]
      .map((id) => byId.get(id))
      .filter((node): node is ActiveStoryGraphNode =>
        Boolean(node && OWNER_KINDS.has(node.kind)),
      );
    const primaryResourceNodes = [...primaryNodeIds]
      .map((id) => byId.get(id))
      .filter((node): node is ActiveStoryGraphNode =>
        Boolean(node && RESOURCE_NODE_KINDS.has(node.kind)),
      );
    const discoveredRequiredPaths = unique(
      requiredSourceNodes.flatMap(ownerSourcePaths),
    );
    const requiredPaths = discoveredRequiredPaths.slice(
      0,
      MAX_REQUIRED_OWNER_PATHS,
    );
    const deferredRequiredPathCount = Math.max(
      0,
      discoveredRequiredPaths.length - requiredPaths.length,
    );
    const ownerIndex = buildOwnerIndex(input.documents, input.entities);
    const requiredOwners = ownersForPaths(
      requiredPaths,
      ownerIndex,
      requiredSourceNodes,
    );
    const primaryOwners = ownersForPaths(
      unique(primarySourceNodes.flatMap(ownerSourcePaths)),
      ownerIndex,
      primarySourceNodes,
    );
    const primaryResources = requiredResources.filter((resource) =>
      primaryResourceNodes.some(
        (node) => node.node_id === resource.graphNodeId,
      ),
    );
    const resolvedRequiredPaths = new Set(
      requiredOwners.map((owner) => normalizePath(owner.sourcePath)),
    );
    const unresolvedRequiredSourcePaths = requiredPaths.filter(
      (path) => !resolvedRequiredPaths.has(normalizePath(path)),
    );

    const recommendedNodeIds = unique(
      active.edges.flatMap((edge) => {
        if (!RECOMMENDED_EDGE_KINDS.has(edge.kind)) return [];
        if (anchorNodeIds.includes(edge.from_node_id)) return [edge.to_node_id];
        if (anchorNodeIds.includes(edge.to_node_id)) return [edge.from_node_id];
        return [];
      }),
    ).filter((id) => !selected.has(id));
    const recommendedNodes = recommendedNodeIds
      .map((id) => byId.get(id))
      .filter((node): node is ActiveStoryGraphNode =>
        Boolean(node && OWNER_KINDS.has(node.kind)),
      );
    const recommendedOwners = ownersForPaths(
      unique(recommendedNodes.flatMap(ownerSourcePaths)),
      ownerIndex,
      recommendedNodes,
    ).slice(0, MAX_RECOMMENDED_OWNERS);

    return {
      policyVersion: 1,
      status: 'ACTIVE',
      graphSnapshotId: active.snapshot.id,
      graphKnowledgeVersion: active.snapshot.source_knowledge_version,
      anchorNodeIds,
      requiredEdgeIds: [...requiredEdgeIds].sort(),
      primaryOwners,
      primaryResources,
      requiredOwners,
      requiredResources,
      recommendedOwners,
      unresolvedRequiredSourcePaths,
      deferredNodeCount: Math.max(
        0,
        active.nodes.length -
          selected.size -
          recommendedNodeIds.length +
          deferredRequiredPathCount,
      ),
      coverageComplete: unresolvedRequiredSourcePaths.length === 0,
    };
  }
}

function ownerSourcePaths(node: ActiveStoryGraphNode): string[] {
  const data = record(node.data_json);
  const provenance = record(node.provenance_json);
  return unique([
    stringValue(data.ownerSource),
    ...stringArray(data.ownerSources),
    stringValue(data.sourceRef),
    stringValue(provenance.sourceFile),
  ]).filter((path) => !path.startsWith('story-graph/'));
}

function graphNodeIdentityValues(node: ActiveStoryGraphNode): string[] {
  const data = record(node.data_json);
  const provenance = record(node.provenance_json);
  return unique([
    stringValue(provenance.resourceId),
    stringValue(provenance.documentId),
    stringValue(provenance.cloudId),
    stringValue(provenance.syncId),
    stringValue(data.resourceId),
    stringValue(data.documentId),
    stringValue(data.cloudId),
    stringValue(data.syncId),
    stringValue(data.canonicalId),
  ]);
}

function buildOwnerIndex(documents: DocumentOwner[], entities: EntityOwner[]) {
  const index = new Map<string, GraphOwner>();
  for (const row of documents) {
    const sourcePath = stringValue(row.document.metadata_json?.sourcePath);
    if (!sourcePath) continue;
    index.set(normalizePath(sourcePath), {
      ownerId: row.document.id,
      ownerType: 'DOCUMENT',
      sourcePath,
      baseVersionId: row.version.id,
      baseOwnerRevision: row.document.sync_revision,
      nodeIds: [],
    });
  }
  for (const row of entities) {
    const sourcePath = stringValue(row.entity.metadata_json?.sourcePath);
    if (!sourcePath) continue;
    index.set(normalizePath(sourcePath), {
      ownerId: row.entity.id,
      ownerType: 'ENTITY',
      sourcePath,
      baseVersionId: row.version.id,
      baseOwnerRevision: row.entity.sync_revision,
      nodeIds: [],
    });
  }
  return index;
}

function ownersForPaths(
  paths: string[],
  index: Map<string, GraphOwner>,
  nodes: ActiveStoryGraphNode[],
): GraphOwner[] {
  const owners = new Map<string, GraphOwner>();
  for (const path of paths) {
    const owner = index.get(normalizePath(path));
    if (!owner) continue;
    const nodeIds = nodes
      .filter((node) =>
        ownerSourcePaths(node).some(
          (candidate) => normalizePath(candidate) === normalizePath(path),
        ),
      )
      .map((node) => node.node_id);
    owners.set(owner.ownerId, {
      ...owner,
      nodeIds: unique([
        ...(owners.get(owner.ownerId)?.nodeIds ?? []),
        ...nodeIds,
      ]),
    });
  }
  return [...owners.values()].sort((left, right) =>
    left.sourcePath.localeCompare(right.sourcePath),
  );
}

function emptyPlan(
  status: 'GRAPH_UNAVAILABLE' | 'ANCHOR_NOT_FOUND',
): StoryGraphReadPlan {
  return {
    policyVersion: 1,
    status,
    graphSnapshotId: null,
    graphKnowledgeVersion: null,
    anchorNodeIds: [],
    requiredEdgeIds: [],
    primaryOwners: [],
    primaryResources: [],
    requiredOwners: [],
    requiredResources: [],
    recommendedOwners: [],
    unresolvedRequiredSourcePaths: [],
    deferredNodeCount: 0,
    coverageComplete: false,
  };
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function unique(values: Array<string | undefined> = []): string[] {
  return [
    ...new Set(
      values
        .filter(
          (value): value is string =>
            typeof value === 'string' && Boolean(value.trim()),
        )
        .map((value) => value.trim()),
    ),
  ];
}

function normalizePath(value: string): string {
  return value
    .replaceAll('\\', '/')
    .replace(/^\/+|\/+$/gu, '')
    .toLocaleLowerCase('en-US');
}
