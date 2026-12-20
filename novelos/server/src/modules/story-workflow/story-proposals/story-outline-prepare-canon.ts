import { HttpException } from '@nestjs/common';
import type { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import type { normalizeOutlineUnits } from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { unverifiedMajorNamedEvents } from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import { assertCanonCoverage } from '@server/root/modules/story-workflow/story-proposals/story-outline-coverage';
import { findMajorEventOwnerCandidates } from '@server/root/modules/story-workflow/story-proposals/story-outline-event-owners';
import type { resolveOutlineGraphLinks } from '@server/root/modules/story-workflow/story-proposals/story-outline-graph-links';
import type { resolveOutlineRefinements } from '@server/root/modules/story-workflow/story-proposals/story-outline-refinements';
import { verifiedReverseEvidence } from '@server/root/modules/story-workflow/story-proposals/story-outline-verify';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type {
  AiReadSession,
  OutlineProposalWarning,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import {
  objectRecord,
  stringOr,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function prepareOutlineCanonEvidence(
  deps: StoryProposalDeps,
  project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  dto: CreateOutlineProposalDto,
  contentWithInheritedManifest: Record<string, unknown>,
  resolvedRefinements: Awaited<ReturnType<typeof resolveOutlineRefinements>>,
  existing: Awaited<ReturnType<StoryRecordsDataAccess['getDocument']>> | null,
  outlineUnits: ReturnType<typeof normalizeOutlineUnits>,
  graphLinks: Awaited<ReturnType<typeof resolveOutlineGraphLinks>>,
  readSession: AiReadSession | undefined,
  warnings: OutlineProposalWarning[],
) {
  const reverseEvidence = await verifiedReverseEvidence(
    deps,
    project.id,
    dto.reverseEvidence,
  );
  const graphAnchorStableIds = [
    ...resolvedRefinements.map((reference) => reference.stableId),
    ...(existing
      ? (outlineUnits ?? []).slice(0, 2).map((unit) => unit.stableId)
      : []),
  ];
  let currentCanon: Awaited<ReturnType<typeof assertCanonCoverage>>;
  try {
    currentCanon = await assertCanonCoverage(
      deps,
      project.id,
      contentWithInheritedManifest.canonCoverage,
      contentWithInheritedManifest.majorEventVerification,
      contentWithInheritedManifest.majorEventVerifications,
      graphAnchorStableIds,
      {
        readSession,
        linkedGraphNodeIds: graphLinks.anchorNodeIds,
        linkedOwnerIds: graphLinks.ownerIds,
      },
    );
  } catch (error) {
    if (!(error instanceof HttpException)) throw error;
    const payload = objectRecord(error.getResponse());
    warnings.push({
      code: stringOr(payload?.code, 'CANON_COVERAGE_UNVERIFIED'),
      severity: 'WARNING',
      message: error.message,
      requiredNextAction: stringOr(
        objectRecord(payload?.details)?.requiredNextAction,
        'Read the relevant current canon owners and update the coverage evidence.',
      ),
    });
    const [documents, entities] = await Promise.all([
      deps.records.listActiveDocuments(project.id),
      deps.records.listActiveEntities(project.id),
    ]);
    currentCanon = {
      documents,
      entities,
      coverage: {
        ...(objectRecord(contentWithInheritedManifest.canonCoverage) ?? {}),
        coverageComplete: false,
        verified: false,
      },
    };
  }
  const missingEvents = unverifiedMajorNamedEvents(
    dto.contentMd,
    contentWithInheritedManifest,
  );
  if (missingEvents.length) {
    const candidateOwners = findMajorEventOwnerCandidates(
      missingEvents,
      currentCanon.documents,
      currentCanon.entities,
    );
    const suggestedOperations: Array<Record<string, unknown>> =
      candidateOwners.map((owner) => owner.operation);
    if (!suggestedOperations.length)
      suggestedOperations.push({
        type: 'searchStoryKnowledge',
        query: missingEvents.join(' '),
      });
    warnings.push({
      code: 'MAJOR_EVENT_OWNER_NOT_VERIFIED',
      severity: 'WARNING',
      message: 'Major named events have no verified current canon owner.',
      requiredNextAction:
        'Read a candidate owner and add evidence, or ask the author before proposing new canon.',
      details: {
        missing: missingEvents.map((event) => ({
          event,
          detectedFrom: 'contentMd',
          candidateOwners: candidateOwners
            .filter((owner) => owner.event === event)
            .map((owner) => owner.candidate),
        })),
        suggestedOperations,
      },
    });
  }
  return { currentCanon, reverseEvidence };
}
