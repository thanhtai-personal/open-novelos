import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { CanonCoverageOptions } from '@server/root/modules/story-workflow/story-proposals/story-outline-coverage';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import { metadataString } from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';
import type { OutlineOwnerSnapshot } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import { objectRecord } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function hasCanonCoverageReceipt(
  readReceipts: Awaited<
    ReturnType<StoryProjectDataAccess['listGptReadReceipts']>
  >,
  ownerType: 'DOCUMENT' | 'ENTITY',
  snapshot: OutlineOwnerSnapshot,
) {
  return readReceipts.some(
    (receipt) =>
      receipt.story_target_type === ownerType &&
      receipt.story_target_id === snapshot.ownerId &&
      receipt.payload_json?.baseVersionId === snapshot.baseVersionId &&
      Number(receipt.payload_json?.baseOwnerRevision) ===
        snapshot.baseOwnerRevision,
  );
}

export async function resolveCanonCoverageSession(
  deps: StoryProposalDeps,
  projectId: string,
  coverage: Record<string, unknown> | null,
  documents: Awaited<ReturnType<StoryRecordsDataAccess['listActiveDocuments']>>,
  entities: Awaited<ReturnType<StoryRecordsDataAccess['listActiveEntities']>>,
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
  graphAnchorStableIds: string[],
  majorEventVerification: unknown,
  majorEventVerifications: unknown,
  options: CanonCoverageOptions,
) {
  let nextCoverage = coverage;
  const readReceipts = options.readSession
    ? await deps.projects.listGptReadReceipts(projectId, options.readSession)
    : [];
  const currentOwnerById = new Map<
    string,
    { ownerId: string; baseVersionId: string; baseOwnerRevision: number }
  >();
  for (const row of documents) {
    currentOwnerById.set(row.document.id, {
      ownerId: row.document.id,
      baseVersionId: row.version.id,
      baseOwnerRevision: row.document.sync_revision,
    });
  }
  for (const row of entities) {
    currentOwnerById.set(row.entity.id, {
      ownerId: row.entity.id,
      baseVersionId: row.version.id,
      baseOwnerRevision: row.entity.sync_revision,
    });
  }
  const verifiedEventOwnerIds = [
    majorEventVerification,
    ...(Array.isArray(majorEventVerifications) ? majorEventVerifications : []),
  ].flatMap((item) => {
    const verification = objectRecord(item);
    const ownerId = [
      verification?.ownerId,
      verification?.ownerDocumentId,
      verification?.ownerEntityId,
    ].find((candidate): candidate is string => typeof candidate === 'string');
    return verification?.verified === true && ownerId ? [ownerId] : [];
  });
  if (options.readSession) {
    const routingSources = routingRequired
      ? currentRoutes.flatMap(({ document, version }) => {
          const snapshot = {
            ownerId: document.id,
            baseVersionId: version.id,
            baseOwnerRevision: document.sync_revision,
          };
          return hasCanonCoverageReceipt(readReceipts, 'DOCUMENT', snapshot)
            ? [
                {
                  id: document.id,
                  sourcePath:
                    metadataString(document.metadata_json, 'sourcePath') ?? '',
                  baseVersionId: version.id,
                  baseOwnerRevision: document.sync_revision,
                },
              ]
            : [];
        })
      : [];
    const requiredOwnerIds = [
      ...new Set([
        ...(options.linkedOwnerIds ?? []),
        ...verifiedEventOwnerIds,
        ...(graphPlan?.status === 'ACTIVE'
          ? graphPlan.requiredOwners.map((owner) => owner.ownerId)
          : []),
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
    nextCoverage = {
      ...(nextCoverage ?? {}),
      routingRequired,
      routingRead: routingRequired
        ? routingSources.length === currentRoutes.length
        : false,
      routingSources,
      requiredOwnerIds,
      retrievedOwnerIds,
      missingOwnerIds,
      ownerSnapshots,
      coverageComplete:
        (!routingRequired || routingSources.length === currentRoutes.length) &&
        missingOwnerIds.length === 0,
      readTracking: {
        sessionScoped: true,
        receiptCount: readReceipts.length,
      },
    };
  }
  if (
    !nextCoverage ||
    nextCoverage.coverageComplete !== true ||
    (nextCoverage.routingRequired !== false &&
      nextCoverage.routingRead !== true)
  ) {
    throw storyError(
      'CANON_COVERAGE_INCOMPLETE',
      'Read linked parent context first, or the fallback routing anchor when no links exist, plus every owner actually used by this outline batch.',
      {
        requiredNextAction:
          'prepareOutlineContext → read linked owners first, then any exact additional owner actually used by this batch',
      },
    );
  }

  return {
    coverage: nextCoverage,
    readReceipts,
    currentOwnerById,
    verifiedEventOwnerIds,
  };
}
