import { validateOutlineUnits } from '@server/root/modules/story-workflow/outline-semantic-structure.util';

type GraphNodeRecord = Record<string, unknown>;

type AuthorOutlineWorkspaceUnit = Record<string, unknown> & {
  graphNodeId: string | null;
  stableId: string;
  title: string;
  type: string;
  status: string;
  resolutionLevel: number | null;
  documentId: string | null;
  versionId: string | null;
  sourceRef: string | null;
  ownerDocumentSyncId?: string;
  order?: unknown;
  selectionId?: string;
  statusGroup?: 'current' | 'pending' | 'superseded' | 'rejected';
  reviewId?: string;
  reviewStatus?: string;
  proposalVersionStatus?: string | null;
  targetDocumentId?: string | null;
  provenance?: Record<string, unknown>;
};

const RETIRED_STATUSES = new Set([
  'ARCHIVED',
  'DEPRECATED',
  'OBSOLETE',
  'REJECTED',
  'RETIRED',
  'STALE',
  'SUPERSEDED',
]);

const CURRENT_OUTLINE_RECORD_STATUSES = new Set([
  'ACTIVE',
  'APPROVED',
  'CURRENT',
  'PUBLISHED',
]);

function record(value: unknown): GraphNodeRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as GraphNodeRecord)
    : {};
}

function stringValue(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return null;
}

function scalarString(value: unknown): string {
  return typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
    ? String(value)
    : '';
}

function lifecycleTokens(node: GraphNodeRecord): Set<string> {
  const data = record(node.data_json ?? node.data);
  const values = [
    node.status,
    data.workflowStatus,
    data.artifactStatus,
    data.sourceLifecycle,
    data.lifecycleStatus,
  ];
  return new Set(
    values.flatMap((value) =>
      typeof value === 'string'
        ? value
            .toUpperCase()
            .split(/[^A-Z0-9_]+/u)
            .filter(Boolean)
        : [],
    ),
  );
}

function outlineStatusGroup(
  node: GraphNodeRecord,
): 'current' | 'pending' | 'superseded' | 'rejected' | null {
  const tokens = lifecycleTokens(node);
  const provenance = record(node.provenance_json ?? node.provenance);
  if (tokens.has('STALE')) return null;
  if (
    tokens.has('PENDING_REVIEW') ||
    (provenance.source === 'cloud-outline-review-proposal' &&
      tokens.has('PENDING'))
  )
    return 'pending';
  if (tokens.has('SUPERSEDED')) return 'superseded';
  if (tokens.has('REJECTED')) return 'rejected';

  const data = record(node.data_json ?? node.data);
  if (
    [
      data.archived,
      data.deprecated,
      data.obsolete,
      data.rejected,
      data.retired,
      data.stale,
      data.superseded,
    ].some((value) => value === true)
  ) {
    return null;
  }
  if ([...tokens].some((token) => RETIRED_STATUSES.has(token))) return null;
  return 'current';
}

function toWorkspaceUnit(node: GraphNodeRecord): AuthorOutlineWorkspaceUnit {
  const data = record(node.data_json ?? node.data);
  const provenance = record(node.provenance_json ?? node.provenance);
  const stableId =
    stringValue(
      data.stableId,
      provenance.outlineUnitStableId,
      node.node_id,
      node.id,
    ) ?? '';
  const graphNodeId = stringValue(node.node_id, node.id);
  const group = outlineStatusGroup(node) ?? 'current';
  return {
    ...data,
    graphNodeId,
    selectionId: graphNodeId ?? stableId,
    statusGroup: group,
    provenance,
    stableId,
    title: stringValue(node.label, data.title, stableId) ?? 'Outline node',
    type: stringValue(data.type, node.subtype) ?? 'outline',
    status: stringValue(node.status, data.status) ?? 'CURRENT',
    resolutionLevel: Number.isInteger(Number(data.resolutionLevel))
      ? Number(data.resolutionLevel)
      : null,
    documentId: stringValue(
      data.documentId,
      data.targetDocumentId,
      provenance.documentId,
    ),
    versionId: stringValue(data.versionId, provenance.versionId),
    sourceRef: stringValue(data.sourceRef),
  };
}

function isLiveCloudOutlineRecord(value: unknown): boolean {
  const row = record(value);
  if (
    row.deleted === true ||
    scalarString(row.subtype).toUpperCase() !== 'ARC_OUTLINE'
  ) {
    return false;
  }
  return CURRENT_OUTLINE_RECORD_STATUSES.has(
    scalarString(row.status).trim().toUpperCase(),
  );
}

function cloudRecordOutlineUnits(value: unknown): AuthorOutlineWorkspaceUnit[] {
  const row = record(value);
  if (!isLiveCloudOutlineRecord(row)) return [];
  const contentJson = record(row.contentJson);
  const rawUnits = Array.isArray(contentJson.outlineUnits)
    ? contentJson.outlineUnits
    : [];
  const units = rawUnits.map(record);
  const syncId = stringValue(row.syncId) ?? 'unknown-owner';
  const documentId = stringValue(row.cloudId);
  const versionId = stringValue(row.versionId);
  const sourceRef = stringValue(row.sourceRef);
  const resolutionLevel = Number(contentJson.resolutionLevel);
  const structureIssue = validateOutlineUnits(rawUnits);
  if (structureIssue) {
    return [
      {
        graphNodeId: `cloud-arc-outline:${syncId}`,
        selectionId: `cloud-arc-outline:${syncId}`,
        statusGroup: 'current' as const,
        provenance: {
          source: 'cloud-current-record',
          syncId,
          documentId,
          versionId,
        },
        stableId: `unstructured:${syncId}`,
        title: stringValue(row.title) ?? 'Unstructured outline',
        type: 'ARC_OUTLINE_UNSTRUCTURED',
        status: 'NEEDS_STRUCTURE',
        resolutionLevel: Number.isInteger(resolutionLevel)
          ? resolutionLevel
          : null,
        documentId,
        versionId,
        sourceRef,
        ownerDocumentSyncId: syncId,
        requiresStructure: true,
        structureSource: 'MARKDOWN_ONLY',
        structureIssue,
      },
    ];
  }
  return units
    .filter((unit) => {
      const synthetic = {
        kind: 'outline',
        status: stringValue(unit.status, row.status),
        data: unit,
      };
      return outlineStatusGroup(synthetic) === 'current';
    })
    .map((unit) => {
      const stableId = stringValue(unit.stableId) ?? '';
      const graphNodeId = `cloud-outline-unit:${syncId}:${stableId}`;
      return {
        ...unit,
        graphNodeId,
        selectionId: graphNodeId,
        statusGroup: 'current' as const,
        provenance: {
          source: 'cloud-current-record',
          syncId,
          documentId,
          versionId,
        },
        stableId,
        title: stringValue(unit.title, row.title, stableId) ?? 'Outline node',
        type: stringValue(unit.type) ?? 'outline',
        status: stringValue(unit.status, row.status) ?? 'CURRENT',
        resolutionLevel: Number.isInteger(resolutionLevel)
          ? resolutionLevel
          : null,
        documentId,
        versionId,
        sourceRef,
        ownerDocumentSyncId: syncId,
      };
    })
    .filter((unit) => unit.stableId);
}

function unitMatchesOutlineReference(
  unit: AuthorOutlineWorkspaceUnit,
  outlineId: string,
): boolean {
  return [
    unit.ownerDocumentSyncId,
    unit.documentId,
    unit.targetDocumentId,
    unit.sourceRef,
    unit.outlineId,
  ].some((value) => typeof value === 'string' && value.trim() === outlineId);
}

function reviewOutlineUnits(
  value: unknown,
  currentUnits: AuthorOutlineWorkspaceUnit[],
  liveOutlineDocumentIds: Set<string>,
): AuthorOutlineWorkspaceUnit[] {
  const review = record(value);
  const proposal = record(review.proposalOutline);
  const reviewStatus = scalarString(review.status).trim().toUpperCase();
  const versionStatus = scalarString(proposal.versionStatus)
    .trim()
    .toUpperCase();
  if (
    reviewStatus === 'APPROVED' &&
    !liveOutlineDocumentIds.has(scalarString(review.targetId))
  ) {
    return [];
  }
  if (
    !Object.keys(proposal).length ||
    reviewStatus === 'STALE' ||
    !['APPROVED', 'PENDING_REVIEW', 'REJECTED', 'SUPERSEDED'].includes(
      reviewStatus,
    )
  )
    return [];

  const nodeStatus = [
    'PENDING_REVIEW',
    'STALE',
    'REJECTED',
    'SUPERSEDED',
  ].includes(versionStatus)
    ? versionStatus
    : reviewStatus;
  const rawUnits = Array.isArray(proposal.outlineUnits)
    ? proposal.outlineUnits
    : [];
  const units = rawUnits
    .map(record)
    .filter((unit) => Boolean(stringValue(unit.stableId)));
  if (!units.length) return [];

  const reviewId = stringValue(review.id) ?? 'unknown-review';
  const targetDocumentId = stringValue(review.targetId);
  const resolutionLevel = Number(proposal.resolutionLevel);
  const approvedLineage =
    reviewStatus === 'APPROVED' && nodeStatus === 'APPROVED';
  const source = approvedLineage
    ? 'cloud-outline-approved-lineage'
    : 'cloud-outline-review-proposal';
  const prefix = approvedLineage
    ? 'cloud-outline-approved'
    : 'cloud-outline-proposal';

  return units.flatMap((unit) => {
    const stableId = stringValue(unit.stableId) ?? '';
    if (!stableId) return [];
    if (
      approvedLineage &&
      targetDocumentId &&
      currentUnits.some(
        (candidate) =>
          candidate.provenance?.source === 'cloud-current-record' &&
          candidate.stableId === stableId &&
          Number(candidate.resolutionLevel) === resolutionLevel &&
          unitMatchesOutlineReference(candidate, targetDocumentId),
      )
    )
      return [];

    const graphNodeId = `${prefix}:${reviewId}:${stableId}`;
    const syntheticNode = {
      kind: 'outline',
      status: nodeStatus,
      provenance: { source, reviewId },
      data: unit,
    };
    const group = outlineStatusGroup(syntheticNode);
    if (!group) return [];

    return [
      {
        ...unit,
        graphNodeId,
        selectionId: graphNodeId,
        statusGroup: group,
        stableId,
        title:
          stringValue(unit.title, review.title, stableId) ?? 'Outline node',
        type: stringValue(unit.type) ?? 'outline',
        status: nodeStatus,
        resolutionLevel: Number.isInteger(resolutionLevel)
          ? resolutionLevel
          : null,
        documentId: targetDocumentId,
        targetDocumentId,
        versionId: stringValue(proposal.versionId),
        sourceRef: null,
        reviewId,
        reviewStatus,
        proposalVersionStatus: stringValue(proposal.versionStatus),
        refinesFrom: unit.refinesFrom ?? proposal.refinesFrom ?? null,
        provenance: {
          source,
          reviewId,
          sourceVersionId: stringValue(proposal.versionId),
        },
      },
    ];
  });
}

function outlineStatusCounts(units: AuthorOutlineWorkspaceUnit[]) {
  const counts = {
    current: 0,
    pending: 0,
    superseded: 0,
    rejected: 0,
  };
  const reviewIds = {
    pending: new Set<string>(),
    superseded: new Set<string>(),
    rejected: new Set<string>(),
  };
  for (const unit of units) {
    const group =
      unit.statusGroup ??
      outlineStatusGroup({
        kind: 'outline',
        status: unit.status,
        provenance: unit.provenance,
        data: unit,
      });
    if (!group) continue;
    if (group === 'current') {
      counts.current += 1;
      continue;
    }
    if (unit.reviewId) reviewIds[group].add(unit.reviewId);
    else counts[group] += 1;
  }
  counts.pending += reviewIds.pending.size;
  counts.superseded += reviewIds.superseded.size;
  counts.rejected += reviewIds.rejected.size;
  return counts;
}

function statusRank(group: AuthorOutlineWorkspaceUnit['statusGroup']): number {
  if (group === 'current') return 0;
  if (group === 'pending') return 1;
  if (group === 'superseded') return 2;
  if (group === 'rejected') return 3;
  return 4;
}

export function buildAuthorOutlineGraphProjection(
  activeGraph: unknown,
  cloudRecords: unknown[] = [],
  reviewRows: unknown[] = [],
) {
  const graph = record(activeGraph);
  const snapshot = record(graph.snapshot);
  const nodes = Array.isArray(graph.nodes) ? graph.nodes.map(record) : [];
  const outlineNodes = nodes.filter(
    (node) => scalarString(node.kind).toLowerCase() === 'outline',
  );

  const liveOutlineRecords = cloudRecords
    .map(record)
    .filter(
      (row) =>
        row.deleted !== true &&
        ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(scalarString(row.subtype)),
    );
  const liveOutlineDocumentIds = new Set(
    liveOutlineRecords
      .map((row) => stringValue(row.cloudId))
      .filter((id): id is string => Boolean(id)),
  );
  const liveOutlineSyncIds = new Set(
    liveOutlineRecords
      .map((row) => stringValue(row.syncId))
      .filter((id): id is string => Boolean(id)),
  );
  const liveCloudUnits = cloudRecords.flatMap(cloudRecordOutlineUnits);
  // A single CURRENT outline unit can be present as both a canonical Graph node
  // and a Cloud record. Use the current Cloud owner as the presentation source;
  // do not show the Graph projection a second time under a different node ID.
  const cloudCurrentUnitKeys = new Set(
    liveCloudUnits
      .filter(
        (unit) => unit.documentId && unit.stableId && unit.resolutionLevel,
      )
      .map((unit) =>
        [unit.documentId, unit.stableId, unit.resolutionLevel].join('\u0000'),
      ),
  );
  const projectedById = new Map<string, AuthorOutlineWorkspaceUnit>();

  for (const node of outlineNodes) {
    const group = outlineStatusGroup(node);
    if (!group) continue;
    const provenance = record(node.provenance_json ?? node.provenance);
    if (provenance.source === 'cloud-current-record') continue;
    const nodeData = record(node.data_json ?? node.data);
    const ownerDocumentId = stringValue(
      provenance.documentId,
      nodeData.documentId,
      nodeData.targetDocumentId,
    );
    const syncId = stringValue(
      provenance.syncId,
      nodeData.ownerDocumentSyncId,
      /^cloud-outline-unit:([^:]+):/u.exec(
        scalarString(node.node_id ?? node.id),
      )?.[1],
    );
    if (
      (ownerDocumentId || syncId) &&
      !(ownerDocumentId && liveOutlineDocumentIds.has(ownerDocumentId)) &&
      !(syncId && liveOutlineSyncIds.has(syncId))
    )
      continue;
    // Unified Cloud projection discards retired snapshot outline nodes.
    if (group === 'rejected' || group === 'superseded') continue;
    const unit = toWorkspaceUnit(node);
    if (
      provenance.source === 'cloud-outline-current' &&
      cloudCurrentUnitKeys.has(
        [unit.documentId, unit.stableId, unit.resolutionLevel].join('\u0000'),
      )
    )
      continue;
    const id = stringValue(unit.graphNodeId) ?? unit.stableId;
    if (id) projectedById.set(id, unit);
  }

  for (const unit of liveCloudUnits) {
    const id = stringValue(unit.graphNodeId) ?? unit.stableId;
    if (id) projectedById.set(id, unit);
  }

  const currentUnits = [...projectedById.values()].filter(
    (unit) => unit.statusGroup === 'current',
  );
  // A current outline unit may also appear in several APPROVED review
  // versions, each with a different review-derived graph ID. Its canonical
  // identity is the owner + stable ID + semantic resolution, never the label.
  const approvedIdentity = (unit: AuthorOutlineWorkspaceUnit): string | null =>
    unit.documentId && unit.stableId && unit.resolutionLevel !== null
      ? JSON.stringify([unit.documentId, unit.stableId, unit.resolutionLevel])
      : null;
  const canonicalKeys = new Set(
    currentUnits
      .filter((unit) =>
        ['cloud-current-record', 'cloud-outline-current'].includes(
          scalarString(unit.provenance?.source),
        ),
      )
      .map(approvedIdentity)
      .filter((key): key is string => key !== null),
  );
  const seenApproved = new Set<string>();
  const approvedReviews = reviewRows
    .filter((row) => record(row).status === 'APPROVED')
    .sort((left, right) => {
      const l = record(left),
        r = record(right);
      return scalarString(r.reviewedAt ?? r.createdAt).localeCompare(
        scalarString(l.reviewedAt ?? l.createdAt),
      );
    });
  const otherReviews = reviewRows.filter(
    (row) => record(row).status !== 'APPROVED',
  );
  for (const reviewUnit of [...approvedReviews, ...otherReviews].flatMap(
    (row) => reviewOutlineUnits(row, currentUnits, liveOutlineDocumentIds),
  )) {
    if (reviewUnit.provenance?.source === 'cloud-outline-approved-lineage') {
      const key = approvedIdentity(reviewUnit);
      if (key && (canonicalKeys.has(key) || seenApproved.has(key))) continue;
      if (key) seenApproved.add(key);
    }
    const id = stringValue(reviewUnit.graphNodeId) ?? reviewUnit.stableId;
    if (id) projectedById.set(id, reviewUnit);
  }

  const units = [...projectedById.values()];
  units.sort(
    (left, right) =>
      statusRank(left.statusGroup) - statusRank(right.statusGroup) ||
      Number(left.resolutionLevel ?? Number.MAX_SAFE_INTEGER) -
        Number(right.resolutionLevel ?? Number.MAX_SAFE_INTEGER) ||
      Number(left.order ?? Number.MAX_SAFE_INTEGER) -
        Number(right.order ?? Number.MAX_SAFE_INTEGER) ||
      left.title.localeCompare(right.title, 'vi'),
  );
  const counts = outlineStatusCounts(units);

  return {
    source: units.length || graph.snapshot ? 'ACTIVE_STORY_GRAPH' : 'NONE',
    snapshotId: stringValue(snapshot.id),
    knowledgeVersion: stringValue(snapshot.source_knowledge_version),
    counts,
    units,
  };
}
