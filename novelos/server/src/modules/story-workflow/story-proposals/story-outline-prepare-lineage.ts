import { HttpException } from '@nestjs/common';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type {
  canonicalOutlineResolution,
  normalizeOutlineUnits,
} from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { normalizeOutlineRefinements } from '@server/root/modules/story-workflow/outline-semantic-structure.util';
import { chapterMapUnitsReachArcSource } from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import { resolveOutlineRefinements } from '@server/root/modules/story-workflow/story-proposals/story-outline-refinements';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import type {
  ActiveDocumentRows,
  OutlineProposalWarning,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function resolveOutlineUnitRefinements(
  deps: StoryProposalDeps,
  project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  outlineUnits: ReturnType<typeof normalizeOutlineUnits>,
  resolution: NonNullable<ReturnType<typeof canonicalOutlineResolution>>,
  expectedParentResolutionLevel: number,
  warnings: OutlineProposalWarning[],
) {
  let units = outlineUnits;
  if (units && resolution.resolutionLevel > 1) {
    units = await Promise.all(
      units.map(async (unit) => {
        if (unit.refinesFrom === undefined) {
          warnings.push({
            code: 'REFINEMENT_UNIT_LINEAGE_MISSING',
            severity: 'WARNING',
            message: `Outline unit ${unit.stableId} has no own refinesFrom declaration.`,
            requiredNextAction:
              'Link this unit to its exact current approved parent; document-level refinesFrom is only a scope hint.',
            details: { stableId: unit.stableId },
          });
          // The empty declaration prevents legacy document-level fallback from
          // projecting the same parent edge onto every unit in this proposal.
          return { ...unit, refinesFrom: [] };
        }
        const unitRefinements = normalizeOutlineRefinements(
          unit.refinesFrom,
          resolution.resolutionLevel,
          expectedParentResolutionLevel,
        );
        if (unitRefinements.error) {
          warnings.push({
            code: 'REFINEMENT_LINEAGE_MISSING',
            severity: 'WARNING',
            message: `Outline unit ${unit.stableId}: ${unitRefinements.error}`,
            requiredNextAction:
              'Link this unit to its exact current approved parent unit.',
            details: { stableId: unit.stableId },
          });
          return { ...unit, refinesFrom: [] };
        }
        try {
          return {
            ...unit,
            refinesFrom: await resolveOutlineRefinements(
              deps,
              project.id,
              unitRefinements.references,
            ),
          };
        } catch (error) {
          if (!(error instanceof HttpException)) throw error;
          warnings.push({
            code: 'REFINEMENT_PARENT_UNRESOLVED',
            severity: 'WARNING',
            message: `Outline unit ${unit.stableId}: ${error.message}`,
            requiredNextAction:
              'Resolve the exact current approved parent and retry this unit link.',
            details: { stableId: unit.stableId },
          });
          return { ...unit, refinesFrom: [] };
        }
      }),
    );
  }
  return units;
}

export async function resolveOutlineRefinementsAndAncestry(
  deps: StoryProposalDeps,
  project: Awaited<ReturnType<StoryProjectDataAccess['resolve']>>,
  refinements: ReturnType<typeof normalizeOutlineRefinements>,
  documentType: string,
  sourceOutlineVersionId: string | null,
  chapterMapDocuments: ActiveDocumentRows | null,
  resolution: NonNullable<ReturnType<typeof canonicalOutlineResolution>>,
  outlineUnits: ReturnType<typeof normalizeOutlineUnits>,
  warnings: OutlineProposalWarning[],
) {
  let resolvedRefinements: Awaited<
    ReturnType<typeof resolveOutlineRefinements>
  > = [];
  if (!refinements.error) {
    try {
      resolvedRefinements = await resolveOutlineRefinements(
        deps,
        project.id,
        refinements.references,
      );
    } catch (error) {
      if (!(error instanceof HttpException)) throw error;
      warnings.push({
        code: 'REFINEMENT_PARENT_UNRESOLVED',
        severity: 'WARNING',
        message: error.message,
        requiredNextAction:
          'Resolve the exact current approved parent and retry its refinesFrom link.',
      });
    }
  }
  if (
    documentType === 'CHAPTER_OUTLINE' &&
    sourceOutlineVersionId &&
    chapterMapDocuments &&
    outlineUnits &&
    !chapterMapUnitsReachArcSource(
      chapterMapDocuments,
      sourceOutlineVersionId,
      resolution.resolutionLevel,
      outlineUnits,
      resolvedRefinements,
    )
  ) {
    warnings.push({
      code: 'CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH',
      severity: 'WARNING',
      message:
        'Some chapter-map units lack an approved path to the selected arc source.',
      requiredNextAction:
        'Link each unit to the selected arc or its approved descendant chain.',
      details: { sourceOutlineVersionId },
    });
  }
  return resolvedRefinements;
}
