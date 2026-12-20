import type { parseChapterOutlineLineage } from '@server/root/modules/story-workflow/chapter-outline-lineage.util';
import {
  chapterMapStableIdsForChapter,
  currentAiChapterMapRowsForChapter,
  currentAiChapterNumbers,
} from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  currentApprovedArcOutlines,
  currentArcOutlineRoleViolation,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import { objectRecord } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export async function assertApprovedChapterOutlineLineage(
  deps: StoryProposalDeps,
  projectId: string,
  targetChapter: number,
  lineage: ReturnType<typeof parseChapterOutlineLineage>['lineage'],
) {
  if (!lineage || !Object.keys(lineage).length) {
    throw storyError(
      'INVALID_CHAPTER_OUTLINE_LINEAGE',
      'AI chapter prose requires explicit lineage to current approved outline nodes.',
      {
        targetChapter,
        requiredNextAction:
          'read the current approved outline and chapter map, then provide outlineLineage',
        authorDirectWritingBlocked: false,
      },
    );
  }

  const documents = await deps.records.listActiveDocuments(projectId);
  const roleViolation =
    currentApprovedArcOutlines(documents).length <= 1
      ? currentArcOutlineRoleViolation(documents)
      : null;
  if (roleViolation)
    throw storyError(roleViolation.code, roleViolation.message, {
      ...roleViolation.details,
      authorDirectWritingBlocked: false,
    });
  if (!currentAiChapterNumbers(documents).has(targetChapter)) {
    throw storyError(
      'INVALID_CHAPTER_OUTLINE_LINEAGE',
      'AI may write only a chapter in an approved map bound to the exact CURRENT arc outline version.',
      {
        targetChapter,
        requiredNextAction:
          'approve a chapter map whose sourceOutlineVersionId matches the CURRENT approved arc outline before writing prose',
        authorDirectWritingBlocked: false,
      },
    );
  }

  const chapterMapRows = currentAiChapterMapRowsForChapter(
    documents,
    targetChapter,
  );
  if (chapterMapRows.length > 1) {
    throw storyError(
      'INVALID_CHAPTER_OUTLINE_LINEAGE',
      'AI cannot choose between multiple current approved chapter maps for the same chapter.',
      {
        targetChapter,
        mapOwnerIds: chapterMapRows.map((row) => row.document.id),
        requiredNextAction:
          'Have the author select one current chapter map owner before AI writes this chapter',
        authorDirectWritingBlocked: false,
      },
    );
  }
  const includesCurrentChapterMapOwner = chapterMapRows.some((row) => {
    const { version } = row;
    const levelKey =
      `level${Number(version.content_json?.resolutionLevel)}` as keyof NonNullable<
        typeof lineage
      >;
    const lineageIds = new Set(lineage[levelKey] ?? []);
    return chapterMapStableIdsForChapter(row, targetChapter).some((stableId) =>
      lineageIds.has(stableId),
    );
  });
  if (!includesCurrentChapterMapOwner) {
    throw storyError(
      'INVALID_CHAPTER_OUTLINE_LINEAGE',
      'AI chapter prose lineage must include a node bound to the target chapter in the current approved chapter map.',
      {
        targetChapter,
        requiredNextAction:
          'bind each chapterNumber to its outline unit stable ID in a multi-chapter map, then provide that exact approved lineage',
        authorDirectWritingBlocked: false,
      },
    );
  }

  for (const [levelKey, stableIds] of Object.entries(lineage)) {
    const resolutionLevel = Number(levelKey.replace('level', ''));
    for (const stableId of stableIds ?? []) {
      const matches = documents.filter(
        ({ document, version }) =>
          ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(document.document_type) &&
          version.status === 'APPROVED' &&
          Number(version.content_json?.resolutionLevel) === resolutionLevel &&
          Array.isArray(version.content_json?.outlineUnits) &&
          version.content_json.outlineUnits.some(
            (unit) => objectRecord(unit)?.stableId === stableId,
          ),
      );
      if (matches.length !== 1) {
        throw storyError(
          'INVALID_CHAPTER_OUTLINE_LINEAGE',
          'Every chapter lineage reference must resolve to exactly one current approved outline node.',
          {
            targetChapter,
            resolutionLevel,
            stableId,
            matches: matches.length,
            requiredNextAction:
              'refresh current outline context and use exact stable IDs from approved nodes',
            authorDirectWritingBlocked: false,
          },
        );
      }
      if (
        matches[0].document.document_type === 'CHAPTER_OUTLINE' &&
        !chapterMapStableIdsForChapter(matches[0], targetChapter).includes(
          stableId,
        )
      ) {
        throw storyError(
          'INVALID_CHAPTER_OUTLINE_LINEAGE',
          'AI chapter prose cannot cite a chapter-map node belonging to another chapter.',
          {
            targetChapter,
            resolutionLevel,
            stableId,
            requiredNextAction:
              'use only approved chapter-map nodes explicitly bound to the target chapter',
            authorDirectWritingBlocked: false,
          },
        );
      }
    }
  }
}

export async function captureChapterProjections(
  deps: StoryProposalDeps,
  projectId: string,
  authorId: string | null,
  chapter: number,
  versionId: string,
) {
  if (!authorId) return { status: 'missing' as const };
  try {
    const result = await deps.worldState.captureProvisionalChapter({
      projectId,
      authorId,
      chapter,
      versionId,
    });
    if (result.unresolvedCharacters?.length)
      deps.projectionLogger.warn(
        `Provisional projection chapter ${chapter}, version ${versionId}: ${result.status}; unresolved: ${result.unresolvedCharacters.join(', ')}`,
      );
    return result;
  } catch (error) {
    deps.projectionLogger.warn(
      `Provisional chapter projection pending for chapter ${chapter}, version ${versionId}: ${error instanceof Error ? error.message : String(error)}`,
    );
    return { status: 'missing' as const };
  }
}
