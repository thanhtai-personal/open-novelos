import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';

export async function resolveOutlineRefinements(
  deps: StoryProposalDeps,
  projectId: string,
  references: Array<{
    outlineId: string;
    stableId: string;
    resolutionLevel: number;
    sourceVersionId?: string;
  }>,
) {
  const resolved = [];
  for (const reference of references) {
    const candidates = await deps.records.listOutlineRefinementCandidates(
      projectId,
      reference.outlineId,
    );
    // A refinesFrom link names the parent NODE (outlineId + stableId).
    // A supplied sourceVersionId is ignored for resolution: the link always
    // resolves to the parent's current approved version. Pinning a version
    // in the link is a stale-data trap — the API surfaces proposal-snapshot
    // ids (contentVersionId) that can never match the live version row,
    // while the live row id is an internal detail no client should have to
    // know. The resolved version is recorded on the returned reference for
    // audit; it is never a resolution key.
    const matchingLevel = candidates.filter((candidate) => {
      if (
        Number(candidate.contentJson?.resolutionLevel) !==
        reference.resolutionLevel
      )
        return false;
      const units = candidate.contentJson?.outlineUnits;
      return (
        Array.isArray(units) &&
        units.some(
          (unit) =>
            unit &&
            typeof unit === 'object' &&
            (unit as Record<string, unknown>).stableId === reference.stableId,
        )
      );
    });
    const matching = matchingLevel.filter(
      (candidate) => candidate.status === 'APPROVED',
    );
    if (!matching.length && matchingLevel.length) {
      throw storyError(
        'REFINEMENT_PARENT_NOT_APPROVED',
        'AI may refine only the current approved node at the semantic parent level required by this proposal.',
        {
          outlineId: reference.outlineId,
          stableId: reference.stableId,
          requiredResolutionLevel: reference.resolutionLevel,
          candidateStatuses: matchingLevel.map((candidate) => candidate.status),
          requiredNextAction:
            'approve the parent level first, then create the next level as a new outline node',
          authorDirectWritingBlocked: false,
        },
      );
    }
    if (matching.length !== 1) {
      throw storyError(
        'REFINEMENT_PARENT_NOT_FOUND',
        matching.length > 1
          ? 'Refinement parent is ambiguous; the parent node must resolve to exactly one current approved version'
          : 'Refinement parent must exist in the exact previous resolution level',
        {
          outlineId: reference.outlineId,
          stableId: reference.stableId,
          requiredResolutionLevel: reference.resolutionLevel,
          candidateVersionIds: matching.map((candidate) => candidate.versionId),
        },
      );
    }
    resolved.push({
      ...reference,
      outlineId: matching[0].outlineId,
      sourceVersionId: matching[0].versionId,
    });
  }
  return resolved;
}
