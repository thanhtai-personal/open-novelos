import type { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { canonicalOutlineResolution } from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import {
  currentApprovedArcOutlineByVersionId,
  currentApprovedArcOutlines,
  currentArcOutlineRoleViolation,
  evaluateOutlineSufficiency,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type {
  ActiveDocumentRows,
  OutlineProposalWarning,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import { stringOr } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function resolveChapterMapArcSource(
  deps: StoryProposalDeps,
  project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  dto: CreateOutlineProposalDto,
  resolution: NonNullable<ReturnType<typeof canonicalOutlineResolution>>,
  documentType: string,
  warnings: OutlineProposalWarning[],
) {
  let sourceOutlineVersionId: string | null = null;
  let chapterMapDocuments: ActiveDocumentRows | null = null;
  let expectedParentResolutionLevel = resolution.resolutionLevel - 1;
  if (documentType === 'CHAPTER_OUTLINE') {
    const documents = await deps.records.listActiveDocuments(project.id);
    chapterMapDocuments = documents;
    const currentArcs = currentApprovedArcOutlines(documents);
    const suppliedSourceVersionId = dto.contentJson?.sourceOutlineVersionId;
    if (
      suppliedSourceVersionId !== undefined &&
      (typeof suppliedSourceVersionId !== 'string' ||
        !suppliedSourceVersionId.trim())
    ) {
      warnings.push({
        code: 'CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED',
        severity: 'WARNING',
        message: 'The selected arc source version is empty or invalid.',
        requiredNextAction:
          'Select an exact current approved arc version when one exists.',
      });
    }
    if (!suppliedSourceVersionId && currentArcs.length > 1) {
      warnings.push({
        code: 'CHAPTER_MAP_SOURCE_AMBIGUOUS',
        severity: 'WARNING',
        message: 'Multiple current arcs exist; no source was selected.',
        requiredNextAction:
          'Choose the exact sourceOutlineVersionId before linking this map to an arc.',
      });
    }
    const activeOutline =
      typeof suppliedSourceVersionId === 'string' &&
      suppliedSourceVersionId.trim()
        ? currentApprovedArcOutlineByVersionId(
            documents,
            suppliedSourceVersionId.trim(),
          )
        : currentArcs.length === 1
          ? currentArcs[0]
          : null;
    if (suppliedSourceVersionId && !activeOutline) {
      warnings.push({
        code: 'CHAPTER_MAP_SOURCE_STALE',
        severity: 'WARNING',
        message:
          'The selected chapter-map source is not a current approved arc.',
        requiredNextAction:
          'Refresh the arc source before claiming a verified chapter-map lineage.',
        details: { suppliedSourceOutlineVersionId: suppliedSourceVersionId },
      });
    }
    const roleViolation = activeOutline
      ? currentArcOutlineRoleViolation(documents, activeOutline.version.id)
      : null;
    if (roleViolation)
      warnings.push({
        ...roleViolation,
        severity: 'WARNING',
        requiredNextAction: stringOr(
          roleViolation.details.requiredNextAction,
          'Review the selected arc source.',
        ),
      });
    if (
      activeOutline?.version.status !== 'APPROVED' ||
      !evaluateOutlineSufficiency(activeOutline).readyForChapterMap
    ) {
      warnings.push({
        code: 'OUTLINE_NOT_READY_FOR_CHAPTER_MAP',
        severity: 'WARNING',
        message:
          'No sufficiently resolved approved arc is available for this chapter map.',
        requiredNextAction:
          'Continue the map as a provisional outline and link a current arc later.',
      });
    }
    const currentArcLevel = Number(
      activeOutline?.version.content_json?.resolutionLevel,
    );
    const maxDepthPackaging =
      currentArcLevel === 7 && resolution.resolutionLevel === 7;
    if (
      !Number.isInteger(currentArcLevel) ||
      (!maxDepthPackaging && resolution.resolutionLevel <= currentArcLevel)
    ) {
      if (activeOutline)
        warnings.push({
          code: 'INVALID_REFINEMENT_LEVEL',
          severity: 'WARNING',
          message: 'The map does not refine below its selected arc source.',
          requiredNextAction:
            'Choose a deeper resolution or explicitly package an L7 arc at L7.',
          details: {
            currentArcLevel,
            requestedLevel: resolution.resolutionLevel,
          },
        });
    }
    expectedParentResolutionLevel = maxDepthPackaging
      ? 7
      : resolution.resolutionLevel - 1;
    sourceOutlineVersionId = activeOutline?.version.id ?? null;
  }
  return {
    sourceOutlineVersionId,
    chapterMapDocuments,
    expectedParentResolutionLevel,
  };
}
