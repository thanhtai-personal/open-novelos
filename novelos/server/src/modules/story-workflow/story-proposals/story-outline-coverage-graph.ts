import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { CanonCoverageOptions } from '@server/root/modules/story-workflow/story-proposals/story-outline-coverage';
import { hasCanonCoverageReceipt } from '@server/root/modules/story-workflow/story-proposals/story-outline-coverage-session';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type { OutlineOwnerSnapshot } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import {
  normalizedSourcePath,
  objectRecord,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function verifyCanonCoverageGraph(
  coverage: Record<string, unknown>,
  // Route rows ARE the active-document rows: selectCanonRoutingPlan returns
  // a subset of its input rows unchanged. Do NOT type this as
  // ReturnType<typeof selectCanonRoutingPlan>['required']: without a type
  // argument the generic collapses to the RoutingRow constraint, whose
  // document has no `sync_revision` and which has no `version` at all.
  currentRoutes: Awaited<
    ReturnType<StoryRecordsDataAccess['listActiveDocuments']>
  >,
  graphPlan: Awaited<
    ReturnType<NonNullable<StoryProposalDeps['graphPlanner']>['plan']>
  > | null,
  routingRequired: boolean,
  readReceipts: Awaited<
    ReturnType<StoryProjectDataAccess['listGptReadReceipts']>
  >,
  currentOwnerById: Map<
    string,
    { ownerId: string; baseVersionId: string; baseOwnerRevision: number }
  >,
  verifiedEventOwnerIds: string[],
  documents: Awaited<ReturnType<StoryRecordsDataAccess['listActiveDocuments']>>,
  entities: Awaited<ReturnType<StoryRecordsDataAccess['listActiveEntities']>>,
  options: CanonCoverageOptions,
) {
  const routeSnapshots = Array.isArray(coverage.routingSources)
    ? coverage.routingSources.map(objectRecord)
    : [];
  const staleRoutes = routingRequired
    ? currentRoutes
        .filter(
          ({ document, version }) =>
            !routeSnapshots.some(
              (snapshot) =>
                snapshot?.id === document.id &&
                Boolean(normalizedSourcePath(snapshot.sourcePath)) &&
                normalizedSourcePath(snapshot.sourcePath) ===
                  normalizedSourcePath(document.metadata_json?.sourcePath) &&
                snapshot.baseVersionId === version.id &&
                snapshot.baseOwnerRevision === document.sync_revision,
            ),
        )
        .map(({ document }) => document.id)
    : [];
  if (staleRoutes.length) {
    throw storyError(
      'CANON_COVERAGE_STALE',
      'The selected canon routing anchor was omitted or changed after it was read; refresh it and rebuild the outline proposal.',
      {
        staleRoutingDocumentIds: staleRoutes,
        requiredNextAction:
          'reload the selected routing anchor and rebuild the dependent outline',
        gapResolution: {
          type: 'STALE_SOURCE_GAP',
          canAutoRetrieve: true,
          requiresAuthorChoice: false,
          suggestedQuestion: null,
          suggestedOperations: staleRoutes.map((ownerId) => ({
            type: 'getStoryDocument',
            ownerId,
          })),
        },
      },
    );
  }

  if (graphPlan?.status === 'ACTIVE') {
    if (options.readSession) {
      const requiredOwnerIds = [
        ...new Set([
          ...(options.linkedOwnerIds ?? []),
          ...verifiedEventOwnerIds,
          ...graphPlan.requiredOwners.map((owner) => owner.ownerId),
        ]),
      ];
      const ownerSnapshots = requiredOwnerIds.flatMap((ownerId) => {
        const snapshot = currentOwnerById.get(ownerId);
        if (!snapshot) return [];
        const ownerType = documents.some((row) => row.document.id === ownerId)
          ? 'DOCUMENT'
          : 'ENTITY';
        return hasCanonCoverageReceipt(readReceipts, ownerType, snapshot)
          ? [snapshot]
          : [];
      });
      const retrievedOwnerIds = ownerSnapshots.map(
        (snapshot) => snapshot.ownerId,
      );
      const missingOwnerIds = requiredOwnerIds.filter(
        (id) => !retrievedOwnerIds.includes(id),
      );
      coverage.requiredOwnerIds = requiredOwnerIds;
      coverage.retrievedOwnerIds = retrievedOwnerIds;
      coverage.missingOwnerIds = missingOwnerIds;
      coverage.ownerSnapshots = ownerSnapshots;
      coverage.routingRequired = routingRequired;
      coverage.coverageComplete =
        (!routingRequired || coverage.routingRead === true) &&
        missingOwnerIds.length === 0;
      coverage.graphEvidence = {
        policyVersion: graphPlan.policyVersion,
        snapshotId: graphPlan.graphSnapshotId,
        anchorNodeIds: graphPlan.anchorNodeIds,
        requiredEdgeIds: graphPlan.requiredEdgeIds,
        requiredOwnerIds: graphPlan.requiredOwners.map(
          (owner) => owner.ownerId,
        ),
        requiredResourceNodeIds: (graphPlan.requiredResources ?? []).map(
          (resource) => resource.graphNodeId,
        ),
      };
    }
    const currentGraphEvidence = objectRecord(coverage.graphEvidence);
    if (graphPlan.unresolvedRequiredSourcePaths.length) {
      throw storyError(
        'GRAPH_COVERAGE_INCOMPLETE',
        'A required Story Graph node does not resolve to a current canon owner.',
        {
          missingSourcePaths: graphPlan.unresolvedRequiredSourcePaths,
          requiredNextAction:
            'refresh the graph/source projection or restore the missing owner before proposing this outline batch',
        },
      );
    }
    if (
      !currentGraphEvidence ||
      currentGraphEvidence.snapshotId !== graphPlan.graphSnapshotId ||
      graphPlan.anchorNodeIds.length === 0
    ) {
      throw storyError(
        'GRAPH_COVERAGE_STALE',
        'Story Graph evidence is missing or belongs to a different active snapshot.',
        {
          activeSnapshotId: graphPlan.graphSnapshotId,
          requiredAnchorNodeIds: graphPlan.anchorNodeIds,
          requiredNextAction:
            'run prepareOutlineContext for the exact 1-2 graph anchors and rebuild the proposal manifest',
        },
      );
    }
    const requiredGraphOwnerIds = graphPlan.requiredOwners.map(
      (owner) => owner.ownerId,
    );
    const declaredGraphOwnerIds = Array.isArray(
      currentGraphEvidence.requiredOwnerIds,
    )
      ? currentGraphEvidence.requiredOwnerIds.filter(
          (id): id is string => typeof id === 'string',
        )
      : [];
    const declaredOwnerIds = Array.isArray(coverage.requiredOwnerIds)
      ? coverage.requiredOwnerIds.filter(
          (id): id is string => typeof id === 'string',
        )
      : [];
    const missingGraphOwnerIds = requiredGraphOwnerIds.filter(
      (id) =>
        !declaredGraphOwnerIds.includes(id) || !declaredOwnerIds.includes(id),
    );
    if (missingGraphOwnerIds.length) {
      throw storyError(
        'GRAPH_COVERAGE_INCOMPLETE',
        'The outline manifest omitted owners required by linked Story Graph nodes.',
        {
          missingOwnerIds: missingGraphOwnerIds,
          requiredEdgeIds: graphPlan.requiredEdgeIds,
          requiredNextAction:
            'read the exact graph-required owners and copy their current snapshots into canonCoverage',
        },
      );
    }
  }

  return coverage;
}

export function finalizeCanonCoverage(
  coverage: Record<string, unknown>,
  documents: Awaited<ReturnType<StoryRecordsDataAccess['listActiveDocuments']>>,
  entities: Awaited<ReturnType<StoryRecordsDataAccess['listActiveEntities']>>,
  majorEventVerification: unknown,
  majorEventVerifications: unknown,
) {
  const arraysPresent = [
    'requiredOwnerIds',
    'retrievedOwnerIds',
    'missingOwnerIds',
    'ownerSnapshots',
  ].every((key) => Array.isArray(coverage[key]));
  const requiredOwnerIds = Array.isArray(coverage.requiredOwnerIds)
    ? coverage.requiredOwnerIds.filter(
        (id): id is string => typeof id === 'string',
      )
    : [];
  const retrievedOwnerIds = Array.isArray(coverage.retrievedOwnerIds)
    ? coverage.retrievedOwnerIds.filter(
        (id): id is string => typeof id === 'string',
      )
    : [];
  const missingOwnerIds = Array.isArray(coverage.missingOwnerIds)
    ? coverage.missingOwnerIds.filter(
        (id): id is string => typeof id === 'string',
      )
    : [];
  const snapshots = Array.isArray(coverage.ownerSnapshots)
    ? coverage.ownerSnapshots.map((item): OutlineOwnerSnapshot | null => {
        const snapshot = objectRecord(item);
        if (
          !snapshot ||
          typeof snapshot.ownerId !== 'string' ||
          typeof snapshot.baseVersionId !== 'string' ||
          typeof snapshot.baseOwnerRevision !== 'number'
        )
          return null;
        return {
          ownerId: snapshot.ownerId,
          baseVersionId: snapshot.baseVersionId,
          baseOwnerRevision: snapshot.baseOwnerRevision,
        };
      })
    : [];
  const evidence = new Map(
    snapshots
      .filter((item): item is OutlineOwnerSnapshot => item !== null)
      .map((item) => [item.ownerId, item]),
  );
  const requiredIds = new Set(requiredOwnerIds);
  const verifications = [
    majorEventVerification,
    ...(Array.isArray(majorEventVerifications) ? majorEventVerifications : []),
  ];
  for (const item of verifications) {
    const verification = objectRecord(item);
    const eventOwnerId = [
      verification?.ownerId,
      verification?.ownerDocumentId,
      verification?.ownerEntityId,
    ].find((candidate) => typeof candidate === 'string');
    if (verification?.verified === true && typeof eventOwnerId === 'string') {
      requiredIds.add(eventOwnerId);
    }
  }
  const missingEvidence = [...requiredIds].filter(
    (id) => !retrievedOwnerIds.includes(id) || !evidence.has(id),
  );
  if (
    !arraysPresent ||
    missingOwnerIds.length ||
    requiredIds.size !== requiredOwnerIds.length ||
    missingEvidence.length ||
    retrievedOwnerIds.some((id) => !evidence.has(id))
  ) {
    throw storyError(
      'CANON_COVERAGE_INCOMPLETE',
      'The outline proposal does not include read evidence for every required canon owner.',
      {
        missingOwnerIds: [...new Set([...missingOwnerIds, ...missingEvidence])],
        requiredNextAction:
          'retrieve the exact missing owners, then rebuild the canon coverage manifest; do not ask the author before retrieval is exhausted',
        gapResolution: {
          type: 'RETRIEVABLE_GAP',
          canAutoRetrieve: true,
          requiresAuthorChoice: false,
          suggestedQuestion: null,
          suggestedOperations: [
            ...new Set([...missingOwnerIds, ...missingEvidence]),
          ].map((ownerId) => {
            const document = documents.find(
              (row) => row.document.id === ownerId,
            );
            if (document)
              return {
                type: 'getStoryDocument',
                ownerId,
                documentId:
                  document.document.metadata_json?.sourcePath || ownerId,
              };
            const entity = entities.find((row) => row.entity.id === ownerId);
            if (entity)
              return { type: 'getStoryEntity', ownerId, entityId: ownerId };
            return { type: 'searchStoryKnowledge', ownerId, query: ownerId };
          }),
        },
      },
    );
  }

  const currentOwners = new Map<
    string,
    { versionId: string; ownerRevision: number }
  >();
  for (const row of documents) {
    currentOwners.set(row.document.id, {
      versionId: row.version.id,
      ownerRevision: row.document.sync_revision,
    });
  }
  for (const row of entities) {
    currentOwners.set(row.entity.id, {
      versionId: row.version.id,
      ownerRevision: row.entity.sync_revision,
    });
  }
  const staleOwners = [...requiredIds].filter((id) => {
    const snapshot = evidence.get(id);
    const current = currentOwners.get(id);
    return (
      !snapshot ||
      !current ||
      snapshot.baseVersionId !== current.versionId ||
      snapshot.baseOwnerRevision !== current.ownerRevision
    );
  });
  if (staleOwners.length) {
    throw storyError(
      'CANON_COVERAGE_STALE',
      'A required canon owner changed after it was read; refresh it and rebuild the outline proposal.',
      {
        staleOwnerIds: staleOwners,
        requiredNextAction:
          'reload the exact required owners and rebuild the proposal',
        gapResolution: {
          type: 'STALE_SOURCE_GAP',
          canAutoRetrieve: true,
          requiresAuthorChoice: false,
          suggestedQuestion: null,
          suggestedOperations: staleOwners.map((ownerId) =>
            currentOwners.has(ownerId)
              ? { type: 'getStoryDocument', ownerId }
              : { type: 'getStoryEntity', ownerId },
          ),
        },
      },
    );
  }
  return { documents, entities, coverage };
}
