import { selectCanonRoutingPlan } from '@server/root/modules/story-workflow/story-canon-read-budget.policy';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  isCanonRoutingDocument,
  isUsableCanonRoutingDocument,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import {
  finalizeCanonCoverage,
  verifyCanonCoverageGraph,
} from '@server/root/modules/story-workflow/story-proposals/story-outline-coverage-graph';
import { resolveCanonCoverageSession } from '@server/root/modules/story-workflow/story-proposals/story-outline-coverage-session';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type { AiReadSession } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import { objectRecord } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export interface CanonCoverageOptions {
  readSession?: AiReadSession;
  linkedGraphNodeIds?: string[];
  linkedOwnerIds?: string[];
}

export async function assertCanonCoverage(
  deps: StoryProposalDeps,
  projectId: string,
  rawCoverage: unknown,
  majorEventVerification: unknown,
  majorEventVerifications: unknown,
  graphAnchorStableIds: string[] = [],
  options: CanonCoverageOptions = {},
) {
  let coverage = objectRecord(rawCoverage);
  if (
    !options.readSession &&
    (!coverage ||
      coverage.coverageComplete !== true ||
      (coverage.routingRequired !== false && coverage.routingRead !== true))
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

  const [documents, entities] = await Promise.all([
    deps.records.listActiveDocuments(projectId),
    deps.records.listActiveEntities(projectId),
  ]);
  const currentRoutes = selectCanonRoutingPlan(
    documents.filter(
      (row) =>
        isCanonRoutingDocument(row.document.metadata_json) &&
        isUsableCanonRoutingDocument(row),
    ),
  ).required;
  const existingGraphEvidence = objectRecord(coverage?.graphEvidence);
  const graphAnchorNodeIds = graphAnchorStableIds.length
    ? []
    : options.readSession && options.linkedGraphNodeIds?.length
      ? options.linkedGraphNodeIds
      : Array.isArray(existingGraphEvidence?.anchorNodeIds)
        ? existingGraphEvidence.anchorNodeIds.filter(
            (id): id is string => typeof id === 'string',
          )
        : [];
  const graphPlan = deps.graphPlanner
    ? await deps.graphPlanner.plan(projectId, {
        anchorNodeIds: graphAnchorNodeIds,
        anchorStableIds: graphAnchorStableIds,
        documents,
        entities,
      })
    : null;
  const graphHasLinkedContext =
    graphPlan?.status === 'ACTIVE' &&
    ((graphPlan.primaryOwners?.length ??
      graphPlan.requiredOwners?.length ??
      0) > 0 ||
      (graphPlan.primaryResources?.length ??
        graphPlan.requiredResources?.length ??
        0) > 0);
  const routingRequired =
    !graphHasLinkedContext && !options.linkedOwnerIds?.length;
  if (routingRequired && !currentRoutes.length) {
    throw storyError(
      'CANON_ROUTING_SOURCE_NOT_FOUND',
      'No active canon routing source exists; create canon/README.md as the project routing source before proposing an outline.',
      {
        requiredNextAction:
          'searchStoryKnowledge for the routing index; if none exists, draft the routing-canon proposal at sourcePath canon/README.md (the only path recognized as routing besides index_tra_cuu_source.md), approve it when permitted, then retry. Do not ask the author for this technical step.',
        gapResolution: {
          type: 'RETRIEVABLE_GAP',
          canAutoRetrieve: true,
          requiresAuthorChoice: false,
          suggestedQuestion: null,
          suggestedOperations: [
            {
              type: 'searchStoryKnowledge',
              query: 'canon routing index README project outline sources',
            },
          ],
        },
      },
    );
  }

  const session = await resolveCanonCoverageSession(
    deps,
    projectId,
    coverage,
    documents,
    entities,
    currentRoutes,
    graphPlan,
    routingRequired,
    graphAnchorStableIds,
    majorEventVerification,
    majorEventVerifications,
    options,
  );
  coverage = verifyCanonCoverageGraph(
    session.coverage,
    currentRoutes,
    graphPlan,
    routingRequired,
    session.readReceipts,
    session.currentOwnerById,
    session.verifiedEventOwnerIds,
    documents,
    entities,
    options,
  );
  return finalizeCanonCoverage(
    coverage,
    documents,
    entities,
    majorEventVerification,
    majorEventVerifications,
  );
}
