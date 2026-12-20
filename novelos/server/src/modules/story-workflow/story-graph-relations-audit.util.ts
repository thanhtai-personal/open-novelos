import { knowledgeVersionsMatch } from '@server/root/modules/story-workflow/knowledge-version.util';
import type {
  ActiveStoryGraph,
  ActiveStoryGraphNode,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import {
  auditOutlineGraphReferences,
  type StoryGraphIntegrityAudit,
} from '@server/root/modules/story-workflow/story-graph-integrity-audit.util';

type Unit = Record<string, unknown>;
export type OutlineAuditSource = {
  documentId: string;
  versionId: string;
  resolutionLevel: number;
  status?: string;
  units: Unit[];
};
export type ChapterAuditSource = {
  chapterNumber: number;
  documentId: string;
  proseVersionId: string;
  branch: 'RAW' | 'EDIT' | 'PUBLIC' | 'APPROVED';
  outlineNodeIds: string[];
  canonNodeIds?: string[];
  resourceNodeIds?: string[];
};
export type GraphAuditHandoff = {
  from: string;
  to: string;
  exitEvidence?: string;
  entryEvidence?: string;
};
export type GraphAuditProjection = {
  chapterNumber: number;
  chapterVersionId: string;
  characterId: string;
  sourceProseHash: string;
  expectedProseHash: string;
  status: 'PROVISIONAL' | 'SETTLED';
  branch: 'RAW' | 'EDIT' | 'PUBLIC' | 'APPROVED';
  evidence?: string;
};
export type GraphAuditForeshadow = {
  threadNodeId: string;
  state: string;
  placementChapterNodeIds: string[];
  payoffChapterNodeIds: string[];
  payoffEvidence?: string;
};
export type GraphAuditCheckpoint = {
  chapterNumber: number;
  branch: 'RAW' | 'EDIT' | 'PUBLIC' | 'APPROVED' | 'PLANNED';
  status: 'PROVISIONAL' | 'SETTLED';
  proseVersionId?: string;
  expectedVersionId?: string;
  proseHash?: string;
  expectedProseHash?: string;
};

export type GraphRelationAuditManifest = {
  /** Resolved from the project, not inferred from an active graph snapshot. */
  sourceKnowledgeVersion: string;
  /** Exact project identity for private resource ownership checks. */
  projectId?: string;
  /** All CURRENT outline owner versions needed for complete sequence checks. */
  outlines: OutlineAuditSource[];
  /** Omitted domains stay UNCHECKED, never silently passed. */
  chapters?: ChapterAuditSource[];
  handoffs?: GraphAuditHandoff[];
  projections?: GraphAuditProjection[];
  foreshadows?: GraphAuditForeshadow[];
  checkpoints?: GraphAuditCheckpoint[];
  /** Only a caller that independently reconciles every owner/domain may set this. */
  completeSourceInventory?: boolean;
};

const INVALID = new Set([
  'ARCHIVED',
  'DELETED',
  'DEPRECATED',
  'INACTIVE',
  'OBSOLETE',
  'REJECTED',
  'STALE',
  'SUPERSEDED',
]);
const edgeKey = (from: string, to: string, kind: string) =>
  JSON.stringify([from, to, kind]);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const obj = (v: unknown): Unit =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Unit) : {};
const list = (v: unknown): Unit[] =>
  Array.isArray(v)
    ? v.filter((x): x is Unit =>
        Boolean(x && typeof x === 'object' && !Array.isArray(x)),
      )
    : [];
const qualified = (source: OutlineAuditSource, unit: Unit) =>
  'outline:' + source.documentId + ':' + str(unit.stableId);
const activeNode = (node?: ActiveStoryGraphNode) =>
  Boolean(node && !INVALID.has(str(node.status).toUpperCase()));

export function auditStoryGraphRelations(
  graph: ActiveStoryGraph | null,
  input: GraphRelationAuditManifest,
): StoryGraphIntegrityAudit {
  const result: StoryGraphIntegrityAudit = {
    scope: 'ALL_RELATIONS',
    status: 'PARTIAL',
    graphSnapshotId: graph?.snapshot.id ?? null,
    graphKnowledgeVersion: graph?.snapshot.source_knowledge_version ?? null,
    sourceKnowledgeVersion: input.sourceKnowledgeVersion,
    totalExpected: 0,
    totalProjected: 0,
    issuesByRelation: {},
    issues: [],
    complete: false,
  };
  const nodes = new Map(graph?.nodes.map((node) => [node.node_id, node]) ?? []);
  const edges = graph?.edges ?? [];
  const edgeSet = new Set(
    edges.map((edge) => edgeKey(edge.from_node_id, edge.to_node_id, edge.kind)),
  );
  const issues = result.issues;
  let unresolved = false;
  let unsupported = false;
  let definiteProblem = false;
  const add = (
    code: string,
    relation: string,
    from: string,
    to?: string,
    evidence?: string,
    sourceVersion?: string,
  ) => {
    issues.push({
      code,
      relation,
      from,
      ...(to ? { to } : {}),
      ...(evidence ? { evidence } : {}),
      ...(sourceVersion ? { sourceVersion } : {}),
    });
    if (code === 'SOURCE_UNVERIFIED') unresolved = true;
    else if (
      code === 'UNSUPPORTED_RELATION' ||
      code === 'SOURCE_INVENTORY_PARTIAL' ||
      code === 'GRAPH_STALE' ||
      code === 'SOURCE_KNOWLEDGE_VERSION_UNKNOWN'
    )
      unsupported = true;
    else definiteProblem = true;
  };
  const metric = (relation: string) =>
    (result.issuesByRelation[relation] ??= {
      expected: 0,
      projected: 0,
      issues: 0,
    });
  const requireEdge = (
    relation: string,
    from: string,
    to: string,
    alternatives: Array<{ from: string; to: string; kind: string }> = [],
  ) => {
    const m = metric(relation);
    m.expected++;
    result.totalExpected++;
    const matches =
      edgeSet.has(edgeKey(from, to, relation)) ||
      alternatives.some((candidate) =>
        edgeSet.has(edgeKey(candidate.from, candidate.to, candidate.kind)),
      );
    const fromNode = nodes.get(from);
    const toNode = nodes.get(to);
    const projectOf = (node?: ActiveStoryGraphNode) =>
      str(node?.provenance_json?.projectId) || str(node?.data_json?.projectId);
    const targetScope =
      str(toNode?.data_json?.resourceScope) ||
      str(toNode?.provenance_json?.resourceScope);
    if (
      input.projectId &&
      ((projectOf(fromNode) && projectOf(fromNode) !== input.projectId) ||
        (projectOf(toNode) &&
          projectOf(toNode) !== input.projectId &&
          targetScope !== 'GLOBAL'))
    ) {
      m.issues++;
      add(
        'CROSS_PROJECT_EDGE',
        relation,
        from,
        to,
        'Graph edge cannot resolve to a different private project',
      );
    } else if (matches && activeNode(fromNode) && activeNode(toNode)) {
      m.projected++;
      result.totalProjected++;
    } else {
      m.issues++;
      add('MISSING_PROJECTED_EDGE', relation, from, to);
    }
  };

  if (!graph) {
    add('GRAPH_UNAVAILABLE', 'snapshot', 'ACTIVE_GRAPH');
    result.status = 'GRAPH_UNAVAILABLE';
    return result;
  }
  if (
    !input.sourceKnowledgeVersion ||
    !knowledgeVersionsMatch(
      input.sourceKnowledgeVersion,
      graph.snapshot.source_knowledge_version,
    )
  ) {
    // Freshness is advisory; compare real, typed edges even when an unrelated
    // project change advanced the source knowledge counter.
    issues.push({
      code: 'GRAPH_STALE',
      relation: 'snapshot',
      from: graph.snapshot.id,
      evidence:
        'Snapshot source knowledge counter differs; edge coverage is checked independently.',
    });
    unsupported = true;
  }

  const outlineSources = new Map(
    input.outlines.map((source) => [source.documentId, source]),
  );
  const allOutlineIds = new Set<string>();
  const expectedNext = new Map<string, string>();
  const expectedRefines = new Map<string, Set<string>>();
  const checkedNodeIds = new Set<string>();
  for (const source of input.outlines) {
    const units = source.units.filter((unit) => Boolean(str(unit.stableId)));
    const byStableId = new Map(units.map((unit) => [str(unit.stableId), unit]));
    const groups = new Map<string, Array<{ unit: Unit; index: number }>>();
    for (const [index, unit] of units.entries()) {
      const from = qualified(source, unit);
      allOutlineIds.add(from);
      checkedNodeIds.add(from);
      const node = nodes.get(from);
      if (!activeNode(node)) {
        add('MISSING_PROJECTED_NODE', 'outline_node', from);
      } else if (
        str(node?.provenance_json?.documentId) !== source.documentId ||
        str(node?.provenance_json?.versionId) !== source.versionId
      ) {
        add(
          'OWNER_OR_VERSION_MISMATCH',
          'outline_node',
          from,
          undefined,
          undefined,
          source.versionId,
        );
      }

      const sibling = str(unit.parentId);
      const group = groups.get(sibling) ?? [];
      group.push({ unit, index });
      groups.set(sibling, group);
      if (sibling) {
        const parent = byStableId.get(sibling);
        if (!parent)
          add(
            'BROKEN_PARENT',
            'outline_parent',
            from,
            undefined,
            'outline_parent only connects units in one document',
          );
        else requireEdge('outline_parent', from, qualified(source, parent));
      }

      if (source.resolutionLevel <= 1) {
        if (list(unit.refinesFrom).length)
          add(
            'BROKEN_REFINEMENT',
            'outline_refines_parent',
            from,
            undefined,
            'L1 must not refine a previous semantic level',
          );
        continue;
      }
      const refs = list(unit.refinesFrom);
      if (!refs.length) {
        add(
          'BROKEN_REFINEMENT',
          'outline_refines_parent',
          from,
          undefined,
          'Child unit lacks immediate parent refinesFrom',
        );
        continue;
      }
      for (const ref of refs) {
        const parentDocumentId = str(ref.outlineId);
        const parentStableId = str(ref.stableId);
        const parentSource = outlineSources.get(parentDocumentId);
        const parentUnit = parentSource?.units.find(
          (candidate) => str(candidate.stableId) === parentStableId,
        );
        const to = 'outline:' + parentDocumentId + ':' + parentStableId;
        if (
          !parentDocumentId ||
          !parentStableId ||
          !parentSource ||
          !parentUnit
        ) {
          add(
            'SOURCE_UNVERIFIED',
            'outline_refines_parent',
            from,
            to,
            'Approved parent owner/version is not present in current source inventory',
          );
          continue;
        }
        // A stored sourceVersionId, when present, is audit-only and is
        // never compared here: the link resolves to the parent node's
        // current approved version, so a stale recorded version cannot break
        // an otherwise valid refinement.
        if (
          (parentSource.status && parentSource.status !== 'APPROVED') ||
          parentSource.resolutionLevel !== source.resolutionLevel - 1
        ) {
          add(
            'BROKEN_REFINEMENT',
            'outline_refines_parent',
            from,
            to,
            'Parent must be the current APPROVED L(k-1) node',
          );
          continue;
        }
        const expectedParents = expectedRefines.get(from) ?? new Set();
        expectedParents.add(to);
        expectedRefines.set(from, expectedParents);
        requireEdge('outline_refines_parent', from, to, [
          { from: to, to: from, kind: 'refines_to' },
        ]);
      }
    }
    for (const siblings of groups.values()) {
      siblings.sort((left, right) => {
        const a = Number(left.unit.order),
          b = Number(right.unit.order);
        return (
          (Number.isFinite(a) ? a : left.index) -
            (Number.isFinite(b) ? b : right.index) ||
          str(left.unit.stableId).localeCompare(str(right.unit.stableId))
        );
      });
      for (let i = 0; i < siblings.length; i++) {
        const from = qualified(source, siblings[i].unit);
        const next = siblings[i + 1]
          ? qualified(source, siblings[i + 1].unit)
          : '';
        if (next) {
          expectedNext.set(from, next);
          requireEdge('sequence_next', from, next);
          const leftRef = list(siblings[i].unit.refinesFrom)[0];
          const rightRef = list(siblings[i + 1].unit.refinesFrom)[0];
          const leftParent = leftRef
            ? str(leftRef.outlineId) + ':' + str(leftRef.stableId)
            : '';
          const rightParent = rightRef
            ? str(rightRef.outlineId) + ':' + str(rightRef.stableId)
            : '';
          if (
            source.resolutionLevel > 1 &&
            leftParent &&
            rightParent &&
            leftParent !== rightParent &&
            (!str(siblings[i].unit.continuityOut) ||
              !str(siblings[i + 1].unit.continuityIn))
          ) {
            add(
              'CROSS_BOUNDARY_HANDOFF_MISSING',
              'cross_boundary_handoff',
              from,
              next,
              'Adjacent sibling units refining different parents need exit/entry continuity evidence',
            );
          }
        }
        if (
          typeof siblings[i].unit.next === 'string' &&
          str(siblings[i].unit.next) !== next
        ) {
          add(
            'BROKEN_SEQUENCE',
            'sequence_next',
            from,
            str(siblings[i].unit.next),
            'Declared successor skips a sibling or crosses a legal sequence boundary',
          );
        }
      }
    }

    // Existing compatibility readers still expect the declared-reference audit.
    const referenceAudit = auditOutlineGraphReferences({
      graph,
      documentId: source.documentId,
      versionId: source.versionId,
      units,
      sourceKnowledgeVersion: input.sourceKnowledgeVersion,
      projectId: input.projectId,
    }).integrity;
    for (const [relation, stats] of Object.entries(
      referenceAudit.issuesByRelation,
    )) {
      const m = metric(relation);
      m.expected += stats.expected;
      m.projected += stats.projected;
      m.issues += stats.issues;
      result.totalExpected += stats.expected;
      result.totalProjected += stats.projected;
    }
    for (const issue of referenceAudit.issues) {
      if (
        issue.code === 'RELATIONS_NOT_AUDITED' ||
        issue.code === 'SOURCE_KNOWLEDGE_VERSION_UNKNOWN'
      )
        continue;
      add(
        issue.code,
        issue.relation,
        issue.from,
        issue.to,
        issue.evidence,
        issue.sourceVersion,
      );
    }
  }
  // Read the actual projected relations, including extras (source->graph diff).
  const outgoing = new Map<string, number>();
  const incoming = new Map<string, number>();
  for (const edge of edges) {
    if (!checkedNodeIds.has(edge.from_node_id)) continue;
    if (edge.kind === 'sequence_next' && edge.scope === 'outline') {
      const to = edge.to_node_id;
      outgoing.set(
        edge.from_node_id,
        (outgoing.get(edge.from_node_id) ?? 0) + 1,
      );
      incoming.set(to, (incoming.get(to) ?? 0) + 1);
      if (expectedNext.get(edge.from_node_id) !== to) {
        add(
          'BROKEN_SEQUENCE',
          'sequence_next',
          edge.from_node_id,
          to,
          'Projected next crosses a sibling/owner boundary or skips an expected node',
        );
      }
    }
    if (
      edge.kind === 'outline_refines_parent' &&
      !expectedRefines.get(edge.from_node_id)?.has(edge.to_node_id)
    ) {
      add('EXTRA_OR_STALE_EDGE', edge.kind, edge.from_node_id, edge.to_node_id);
    }
    if (edge.kind === 'outline_parent') {
      const ownerId = str(
        nodes.get(edge.from_node_id)?.provenance_json?.documentId,
      );
      const targetOwnerId = str(
        nodes.get(edge.to_node_id)?.provenance_json?.documentId,
      );
      if (
        !allOutlineIds.has(edge.to_node_id) ||
        !ownerId ||
        !targetOwnerId ||
        ownerId !== targetOwnerId
      ) {
        add(
          'BROKEN_PARENT',
          edge.kind,
          edge.from_node_id,
          edge.to_node_id,
          'Document-internal parent cannot point to another owner',
        );
      } else {
        const source = outlineSources.get(ownerId);
        const unit = source?.units.find(
          (candidate) => qualified(source, candidate) === edge.from_node_id,
        );
        const expectedParent = str(unit?.parentId);
        if (
          !expectedParent ||
          edge.to_node_id !== 'outline:' + ownerId + ':' + expectedParent
        ) {
          add(
            'EXTRA_OR_STALE_EDGE',
            edge.kind,
            edge.from_node_id,
            edge.to_node_id,
          );
        }
      }
    }
  }
  for (const [nodeId, count] of outgoing) {
    if (count > 1)
      add(
        'BROKEN_SEQUENCE',
        'sequence_next',
        nodeId,
        undefined,
        'More than one next',
      );
  }
  for (const [nodeId, count] of incoming) {
    if (count > 1)
      add(
        'BROKEN_SEQUENCE',
        'sequence_next',
        nodeId,
        undefined,
        'More than one previous',
      );
  }

  if (input.handoffs)
    for (const handoff of input.handoffs) {
      if (!str(handoff.exitEvidence) || !str(handoff.entryEvidence)) {
        add(
          'CROSS_BOUNDARY_HANDOFF_MISSING',
          'cross_boundary_handoff',
          handoff.from,
          handoff.to,
        );
      }
      const fromOwner = handoff.from.split(':')[1];
      const toOwner = handoff.to.split(':')[1];
      if (
        fromOwner !== toOwner &&
        edgeSet.has(edgeKey(handoff.from, handoff.to, 'sequence_next'))
      ) {
        add(
          'BROKEN_SEQUENCE',
          'sequence_next',
          handoff.from,
          handoff.to,
          'Do not invent cross-document sequence_next; use handoff evidence',
        );
      }
    }

  if (input.chapters) {
    const seenNumbers = new Set<number>();
    for (const chapter of input.chapters) {
      const from = 'CHAPTER-' + String(chapter.chapterNumber).padStart(4, '0');
      if (seenNumbers.has(chapter.chapterNumber))
        add('CHAPTER_POINT_DUPLICATE', 'chapter_point', from);
      seenNumbers.add(chapter.chapterNumber);
      const node = nodes.get(from);
      if (!activeNode(node) || node?.kind !== 'chapter') {
        add('MISSING_PROJECTED_NODE', 'chapter_point', from);
        continue;
      }
      const provenance = obj(node.provenance_json);
      const data = obj(node.data_json);
      const owner =
        str(provenance.manuscriptDocumentId) || str(data.manuscriptDocumentId);
      if (owner && owner !== chapter.documentId)
        add(
          'OWNER_OR_VERSION_MISMATCH',
          'chapter_point',
          from,
          undefined,
          'Chapter point was linked to a different manuscript owner',
        );
      const selectedVersion =
        str(provenance.proseVersionId) || str(data.proseVersionId);
      if (selectedVersion && selectedVersion !== chapter.proseVersionId)
        add(
          'PROJECTION_STALE',
          'chapter_point',
          from,
          undefined,
          'Selected chapter prose version changed',
        );
      if (!selectedVersion) {
        add(
          'UNSUPPORTED_RELATION',
          'chapter_prose_version',
          from,
          undefined,
          'Graph point has no canonical selected prose version field',
        );
      }
      const approved = ['PUBLIC', 'APPROVED'].includes(chapter.branch);
      const kind = approved
        ? 'chapter_uses_outline'
        : 'chapter_candidate_outline';
      for (const to of chapter.outlineNodeIds) requireEdge(kind, from, to);
      for (const to of chapter.canonNodeIds ?? [])
        requireEdge('chapter_uses_canon', from, to);
      for (const to of chapter.resourceNodeIds ?? [])
        requireEdge('chapter_uses_resource', from, to);
    }
  }

  if (input.foreshadows)
    for (const thread of input.foreshadows) {
      if (!activeNode(nodes.get(thread.threadNodeId))) {
        add('SOURCE_UNVERIFIED', 'foreshadow_thread', thread.threadNodeId);
        continue;
      }
      for (const to of thread.placementChapterNodeIds)
        requireEdge('foreshadow_chapter_placement', thread.threadNodeId, to);
      const paid = ['PAID', 'PAID_OFF', 'RESOLVED', 'CLOSED'].includes(
        thread.state,
      );
      if (
        paid &&
        (!str(thread.payoffEvidence) || !thread.payoffChapterNodeIds.length)
      ) {
        add(
          'FORESHADOW_STATE_MISMATCH',
          'foreshadow_payoff',
          thread.threadNodeId,
          undefined,
          'Planned payoff without actual prose evidence is not settled',
        );
      }
      for (const to of thread.payoffChapterNodeIds) {
        if (str(thread.payoffEvidence)) {
          requireEdge('foreshadow_chapter_payoff', thread.threadNodeId, to);
        } else
          add(
            'FORESHADOW_STATE_MISMATCH',
            'foreshadow_payoff',
            thread.threadNodeId,
            to,
          );
      }
    }

  if (input.projections)
    for (const p of input.projections) {
      const from = 'CHAPTER-' + String(p.chapterNumber).padStart(4, '0');
      if (
        !str(p.chapterVersionId) ||
        !str(p.evidence) ||
        p.sourceProseHash !== p.expectedProseHash ||
        (p.branch === 'RAW' && p.status === 'SETTLED')
      ) {
        add(
          'PROJECTION_STALE',
          'character_projection',
          from,
          p.characterId,
          'Projection is missing source evidence, has a changed prose hash, or incorrectly treats RAW prose as settled',
        );
      }
      // Character Projection is stored in its own authority, not a guaranteed
      // typed Story Graph edge. No synthetic links are credited as projected.
      add(
        'UNSUPPORTED_RELATION',
        'character_projection_graph',
        from,
        p.characterId,
        'Validate through Character Projection authority separately',
      );
    }

  if (input.checkpoints)
    for (const c of input.checkpoints) {
      const from = 'CHAPTER-' + String(c.chapterNumber).padStart(4, '0');
      if (c.branch === 'PLANNED' || !c.proseVersionId) {
        add(
          'WORLD_TIMELINE_SOURCE_MISMATCH',
          'world_checkpoint',
          from,
          undefined,
          'Checkpoint needs a written chapter source version; source-version drift is informational',
        );
      }
      add(
        'UNSUPPORTED_RELATION',
        'world_checkpoint_graph',
        from,
        undefined,
        'World State checkpoint authority must be checked separately',
      );
    }

  const allDomainsProvided =
    input.completeSourceInventory === true &&
    Boolean(
      input.chapters &&
      input.handoffs &&
      input.projections &&
      input.foreshadows &&
      input.checkpoints,
    );
  if (!allDomainsProvided) {
    add(
      'SOURCE_INVENTORY_PARTIAL',
      'audit_scope',
      'PROJECT',
      undefined,
      'Only supplied source domains are audited; missing domains are NOT PASS',
    );
  }
  result.complete =
    allDomainsProvided && !unsupported && !unresolved && !definiteProblem;
  result.status = definiteProblem
    ? 'ISSUES'
    : unresolved
      ? 'SOURCE_UNRESOLVED'
      : result.complete
        ? 'PASS'
        : 'PARTIAL';
  return result;
}
