import type { ActiveStoryGraph } from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import { knowledgeVersionsMatch } from '@server/root/modules/story-workflow/knowledge-version.util';

/**
 * Full-relation reconciliation is deliberately NOT implied by this contract.
 * The outline adapter checks declared references only; downstream callers must
 * use status + complete rather than interpreting 0 issues as global Graph PASS.
 */
export type StoryGraphIntegrityAudit = {
  scope: 'OUTLINE_REFERENCES_ONLY' | 'ALL_RELATIONS';
  status:
    | 'PASS'
    | 'ISSUES'
    | 'GRAPH_UNAVAILABLE'
    | 'GRAPH_STALE'
    | 'PARTIAL'
    | 'SOURCE_UNRESOLVED';
  graphSnapshotId: string | null;
  graphKnowledgeVersion: string | null;
  sourceKnowledgeVersion: string | null;
  totalExpected: number;
  totalProjected: number;
  issuesByRelation: Record<
    string,
    { expected: number; projected: number; issues: number }
  >;
  issues: Array<{
    code: string;
    relation: string;
    from: string;
    to?: string;
    sourceVersion?: string;
    evidence?: string;
  }>;
  complete: boolean;
};

type LegacyIssue = {
  code: string;
  stableId: string;
  referenceIndex: number;
  targetId: string | null;
};

export type OutlineReferenceAuditResult = {
  /** Legacy status indicates snapshot availability, NOT an integrity PASS. */
  status: 'ACTIVE' | 'GRAPH_UNAVAILABLE';
  graphSnapshotId: string | null;
  expectedCount: number;
  projectedCount: number;
  issueCount: number;
  issues: LegacyIssue[];
  integrity: StoryGraphIntegrityAudit;
};

type ExpectedReference = {
  stableId: string;
  referenceIndex: number;
  from: string;
  to: string | null;
  relation: string;
  sourceVersion?: string;
  unverified: boolean;
};

const RESOURCE_TYPES = new Set(['IDEA', 'MOTIF', 'RESEARCH', 'SKILL', 'STYLE']);
const INACTIVE = new Set([
  'ARCHIVED',
  'DELETED',
  'DEPRECATED',
  'INACTIVE',
  'OBSOLETE',
  'REJECTED',
  'STALE',
  'SUPERSEDED',
]);

function expectedTarget(type: string, ref: Record<string, unknown>) {
  const ownerId = typeof ref.ownerId === 'string' ? ref.ownerId : null;
  const resourceId =
    typeof ref.resourceId === 'string' ? ref.resourceId : ownerId;
  if (type === 'CANON' || type === 'CHAPTER_SOURCE')
    return ownerId ? 'owner:document:' + ownerId : null;
  if (type === 'CHARACTER' || type === 'CHARACTER_APPEARS')
    return ownerId ? 'owner:entity:' + ownerId : null;
  return RESOURCE_TYPES.has(type) && resourceId
    ? 'owner:' + type.toLowerCase() + ':' + resourceId
    : null;
}

function edgeKind(type: string): string | null {
  if (type === 'CANON') return 'outline_links_canon';
  if (type === 'CHARACTER' || type === 'CHARACTER_APPEARS')
    return 'outline_character_appears';
  if (type === 'CHAPTER_SOURCE') return 'references';
  if (RESOURCE_TYPES.has(type)) return 'outline_uses_resource';
  return null;
}

function expectedReferences(
  documentId: string,
  units: Record<string, unknown>[],
): ExpectedReference[] {
  const result: ExpectedReference[] = [];
  for (const unit of units) {
    const stableId = typeof unit.stableId === 'string' ? unit.stableId : '';
    if (!stableId) continue;
    const refs = Array.isArray(unit.references) ? unit.references : [];
    for (const [referenceIndex, raw] of refs.entries()) {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
      const ref = raw as Record<string, unknown>;
      const type = typeof ref.type === 'string' ? ref.type.toUpperCase() : '';
      const relation = edgeKind(type);
      const to =
        typeof ref.graphNodeId === 'string' && ref.graphNodeId.trim()
          ? ref.graphNodeId
          : expectedTarget(type, ref);
      result.push({
        stableId,
        referenceIndex,
        from: 'outline:' + documentId + ':' + stableId,
        to,
        relation: relation ?? 'unknown_reference',
        ...(typeof ref.ownerVersionId === 'string'
          ? { sourceVersion: ref.ownerVersionId }
          : {}),
        unverified:
          ref.resolutionState === 'UNVERIFIED' || !to || !relation,
      });
    }
  }
  return result;
}

/** Read-only, reference-scoped source-to-ACTIVE-Graph comparison. */
export function auditOutlineGraphReferences(input: {
  graph: ActiveStoryGraph | null;
  documentId: string;
  versionId: string;
  units: Record<string, unknown>[];
  /** Known source knowledge version; omitted means freshness is unverified. */
  sourceKnowledgeVersion?: string;
  projectId?: string;
}): OutlineReferenceAuditResult {
  const { graph, documentId, versionId, units } = input;
  const expected = expectedReferences(documentId, units);
  const stats: StoryGraphIntegrityAudit['issuesByRelation'] = {};
  const issues: StoryGraphIntegrityAudit['issues'] = [];
  const legacyIssues: LegacyIssue[] = [];
  const sourceKnowledgeVersion = input.sourceKnowledgeVersion ?? null;
  const graphKnowledgeVersion = graph?.snapshot.source_knowledge_version ?? null;
  const graphStale =
    graph !== null &&
    sourceKnowledgeVersion !== null &&
    !knowledgeVersionsMatch(sourceKnowledgeVersion, graphKnowledgeVersion);
  const nodes = new Map(graph?.nodes.map((node) => [node.node_id, node]) ?? []);
  const edges = new Set(
    graph?.edges.map(
      (edge) => edge.from_node_id + '|' + edge.to_node_id + '|' + edge.kind,
    ) ?? [],
  );
  let projectedCount = 0;

  for (const ref of expected) {
    const metric = (stats[ref.relation] ??= {
      expected: 0,
      projected: 0,
      issues: 0,
    });
    metric.expected++;
    if (ref.unverified) {
      metric.issues++;
      legacyIssues.push({
        code: 'REFERENCE_UNVERIFIED',
        stableId: ref.stableId,
        referenceIndex: ref.referenceIndex,
        targetId: ref.to,
      });
      issues.push({
        code: 'SOURCE_UNVERIFIED',
        relation: ref.relation,
        from: ref.from,
        ...(ref.to ? { to: ref.to } : {}),
        ...(ref.sourceVersion ? { sourceVersion: ref.sourceVersion } : {}),
      });
      continue;
    }
    if (!graph) {
      metric.issues++;
      continue;
    }
    const from = nodes.get(ref.from);
    const to = nodes.get(ref.to!);
    let code: string | null = null;
    const targetProject = to && (
      typeof to.data_json?.projectId === 'string'
        ? to.data_json.projectId
        : to.provenance_json?.projectId
    );
    const targetScope = to && (
      typeof to.data_json?.resourceScope === 'string'
        ? to.data_json.resourceScope
        : to.provenance_json?.resourceScope
    );
    if (
      input.projectId &&
      typeof targetProject === 'string' &&
      targetProject !== input.projectId &&
      targetScope !== 'GLOBAL'
    ) code = 'CROSS_PROJECT_EDGE';
    else if (from?.provenance_json?.versionId !== versionId)
      code = 'OWNER_OR_VERSION_MISMATCH';
    else if (
      ref.sourceVersion &&
      typeof to?.provenance_json?.versionId === 'string' &&
      ref.sourceVersion !== to.provenance_json.versionId
    ) code = 'OWNER_OR_VERSION_MISMATCH';
    else if (
      !to ||
      INACTIVE.has(to.status?.trim().toUpperCase()) ||
      !edges.has(ref.from + '|' + ref.to + '|' + ref.relation)
    )
      code = 'MISSING_PROJECTED_EDGE';
    if (code) {
      metric.issues++;
      legacyIssues.push({
        code:
          code === 'OWNER_OR_VERSION_MISMATCH'
            ? 'OUTLINE_GRAPH_STALE'
            : code,
        stableId: ref.stableId,
        referenceIndex: ref.referenceIndex,
        targetId: ref.to,
      });
      issues.push({
        code,
        relation: ref.relation,
        from: ref.from,
        ...(ref.to ? { to: ref.to } : {}),
        sourceVersion: versionId,
      });
    } else {
      projectedCount++;
      metric.projected++;
    }
  }

  if (!graph || graphStale) {
    const code = graphStale ? 'GRAPH_STALE' : 'GRAPH_UNAVAILABLE';
    issues.unshift({
      code,
      relation: 'snapshot',
      from: documentId,
      ...(graphStale
        ? {
            evidence:
              'Graph knowledge version does not match source knowledge version.',
          }
        : {}),
    });
    legacyIssues.unshift({
      code,
      stableId: '',
      referenceIndex: -1,
      targetId: null,
    });
  }
  if (graph && !graphStale && sourceKnowledgeVersion === null) {
    issues.push({
      code: 'SOURCE_KNOWLEDGE_VERSION_UNKNOWN',
      relation: 'snapshot',
      from: documentId,
      evidence: 'Snapshot freshness cannot be proven without a source knowledge version.',
    });
  }
  if (graph) {
    issues.push({
      code: 'RELATIONS_NOT_AUDITED',
      relation: 'audit_scope',
      from: documentId,
      evidence:
        'Outline references checked; refinement, sequence, chapter, foreshadow and projection relations are not yet audited.',
    });
  }

  const hasReferenceIssue = issues.some(
    (issue) =>
      issue.code === 'MISSING_PROJECTED_EDGE' ||
      issue.code === 'OWNER_OR_VERSION_MISMATCH' ||
      issue.code === 'CROSS_PROJECT_EDGE',
  );
  const hasUnverified = expected.some((ref) => ref.unverified);
  const status: StoryGraphIntegrityAudit['status'] = !graph
    ? 'GRAPH_UNAVAILABLE'
    : hasReferenceIssue
      ? 'ISSUES'
      : hasUnverified
        ? 'SOURCE_UNRESOLVED'
        : 'PARTIAL';

  return {
    status: graph ? 'ACTIVE' : 'GRAPH_UNAVAILABLE',
    graphSnapshotId: graph?.snapshot.id ?? null,
    expectedCount: expected.filter((ref) => !ref.unverified).length,
    projectedCount,
    issueCount: legacyIssues.length,
    issues: legacyIssues.slice(0, 30),
    integrity: {
      scope: 'OUTLINE_REFERENCES_ONLY',
      status,
      graphSnapshotId: graph?.snapshot.id ?? null,
      graphKnowledgeVersion,
      sourceKnowledgeVersion,
      totalExpected: expected.length,
      totalProjected: projectedCount,
      issuesByRelation: stats,
      issues,
      complete: false,
    },
  };
}
