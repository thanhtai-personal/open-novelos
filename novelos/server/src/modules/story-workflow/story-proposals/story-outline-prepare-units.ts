import type { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { canonicalOutlineResolution } from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import {
  normalizeOutlineRefinements,
  normalizeOutlineUnits,
  validateOutlineDocumentRole,
  validateOutlineResolution,
  validateOutlineUnits,
} from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { resolveOutlineGraphLinks } from '@server/root/modules/story-workflow/story-proposals/story-outline-graph-links';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type {
  AiReadSession,
  OutlineProposalWarning,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import { stringOr } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function prepareOutlineUnits(
  deps: StoryProposalDeps,
  project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  dto: CreateOutlineProposalDto,
  documentType: string,
  resolution: NonNullable<ReturnType<typeof canonicalOutlineResolution>>,
  expectedParentResolutionLevel: number,
  readSession: AiReadSession | undefined,
  warnings: OutlineProposalWarning[],
) {
  const refinements = normalizeOutlineRefinements(
    dto.contentJson?.refinesFrom,
    resolution.resolutionLevel,
    expectedParentResolutionLevel,
  );
  if (refinements.error)
    warnings.push({
      code: 'REFINEMENT_LINEAGE_MISSING',
      severity: 'WARNING',
      message: refinements.error,
      requiredNextAction:
        "Find the exact current approved parent unit and add refinesFrom with its outline ID and stable ID. The server resolves the link to the parent's current approved version; never pin a version in the link.",
      details: {
        resolutionLevel: resolution.resolutionLevel,
        requiredParentLevel: expectedParentResolutionLevel,
      },
    });
  const unitsInput = dto.outlineUnits ?? dto.contentJson?.outlineUnits;
  if (documentType === 'ARC_OUTLINE' || resolution.resolutionLevel >= 2) {
    const error = validateOutlineUnits(unitsInput);
    if (error)
      throw storyError('VALIDATION_ERROR', error, {
        requiredContentJson:
          'outlineUnits[] with stableId, type, title, order, and optional parentId/summary/references; cross-level semantic outlines require graph units',
      });
  } else if (unitsInput !== undefined) {
    const error = validateOutlineUnits(unitsInput);
    if (error) throw storyError('VALIDATION_ERROR', error);
  }
  let outlineUnits = normalizeOutlineUnits(unitsInput);
  const documentRoleViolation = validateOutlineDocumentRole(
    documentType,
    outlineUnits ?? unitsInput ?? [],
    dto.contentJson,
    dto.contentMd,
  );
  if (documentRoleViolation)
    warnings.push({
      ...documentRoleViolation,
      severity: 'WARNING',
      requiredNextAction: stringOr(
        documentRoleViolation.details.requiredNextAction,
        'Review this outline document role.',
      ),
    });
  const resolutionViolation = validateOutlineResolution(
    resolution.resolutionLevel,
    outlineUnits ?? unitsInput ?? [],
    dto.contentMd,
  );
  if (resolutionViolation)
    warnings.push({
      ...resolutionViolation,
      severity: 'WARNING',
      requiredNextAction: stringOr(
        resolutionViolation.details.recoveryAction,
        'Review the selected resolution level.',
      ),
    });
  const graphLinks = outlineUnits
    ? await resolveOutlineGraphLinks(
        deps,
        project.id,
        outlineUnits,
        Boolean(readSession),
      )
    : {
        outlineUnits,
        anchorNodeIds: [] as string[],
        ownerIds: [] as string[],
        graphSnapshotId: null as string | null,
        warnings: [] as typeof warnings,
      };
  outlineUnits = graphLinks.outlineUnits;
  warnings.push(...graphLinks.warnings);
  return { refinements, outlineUnits, graphLinks };
}
