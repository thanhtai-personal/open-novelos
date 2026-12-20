import { normalizeChapterWorldDelta } from '@server/root/modules/story-workflow/ai-world-state.policy';
import {
  creativeWorkflowStatus,
  parseAuthorCreativeDirection,
} from '@server/root/modules/story-workflow/author-creative-direction.policy';
import { parseChapterOutlineLineage } from '@server/root/modules/story-workflow/chapter-outline-lineage.util';
import type { CreateChapterDraftDto } from '@server/root/modules/story-workflow/dto/create-chapter-draft.dto';
import { documentProposalOwnerRevision } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  assertApprovedChapterOutlineLineage,
  captureChapterProjections,
} from '@server/root/modules/story-workflow/story-proposals/story-chapter-lineage';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import {
  assertCurrentBase,
  chapterNumber,
  requireCurrentKnowledge,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';
import { runIdempotent } from '@server/root/modules/story-workflow/story-proposals/story-proposal-idempotency';
import {
  assertWorldDeltaEvidence,
  chapterDraftSlug,
  proseReviewFor,
  resultId,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function createChapter(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateChapterDraftDto,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createChapterDraft',
    async (project) => {
      const authorDirection = parseAuthorCreativeDirection(dto.authorDirection);
      const skipped = new Set(authorDirection?.skippedSteps ?? []);
      const knowledgeVersion = requireCurrentKnowledge(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const targetChapter = chapterNumber(dto.chapterId);
      if (!targetChapter)
        throw storyError(
          'VALIDATION_ERROR',
          'AI chapter draft requires a chapter number in chapterId',
        );
      const continuity = skipped.has('WORLD_STATE')
        ? {
            status: 'PROVISIONAL' as const,
            provisional: true,
            targetChapter,
            predecessorReason: 'AUTHOR_SKIPPED_WORLD_STATE',
          }
        : await deps.worldState.assertAiCanWriteChapter(
            project.id,
            targetChapter,
          );
      const worldDelta = normalizeChapterWorldDelta(dto.worldDelta);
      assertWorldDeltaEvidence(dto.contentMd, worldDelta);
      if (!worldDelta && !skipped.has('WORLD_DELTA'))
        throw storyError(
          'AI_WORLD_DELTA_REQUIRED',
          'AI chapter prose must include a world delta derived from that prose',
          { authorDirectWritingBlocked: false },
        );
      const proseReview = skipped.has('CRITIC_REVISER')
        ? null
        : proseReviewFor(dto.contentMd, dto.proseReview);
      const parsedLineage = parseChapterOutlineLineage(dto.outlineLineage);
      if (parsedLineage.error)
        throw storyError(
          'INVALID_CHAPTER_OUTLINE_LINEAGE',
          parsedLineage.error,
        );
      if (!skipped.has('OUTLINE') || parsedLineage.lineage) {
        await assertApprovedChapterOutlineLineage(
          deps,
          project.id,
          targetChapter,
          parsedLineage.lineage,
        );
      }
      const owners = await deps.records.findChapterOwners(
        project.id,
        targetChapter,
      );
      if (owners.length > 1) {
        throw storyError(
          'VERSION_CONFLICT',
          'Multiple Cloud chapter owners match this chapter number; AI must not choose or merge them.',
          {
            targetChapter,
            ownerIds: owners.map((owner) => owner.id),
            authorDirectWritingBlocked: false,
          },
        );
      }
      const requested = await deps.records.getCreativeChapter(
        project.id,
        dto.chapterId,
      );
      const nonChapter = requested
        ? null
        : await deps.records.getDocument(project.id, dto.chapterId, true);
      if (
        (nonChapter && nonChapter.document.document_type !== 'CHAPTER') ||
        (requested &&
          owners.length > 0 &&
          requested.document.id !== owners[0].id)
      ) {
        throw storyError(
          'VERSION_CONFLICT',
          'The requested chapter reference does not match its current Cloud owner.',
          {
            targetChapter,
            authorDirectWritingBlocked: false,
          },
        );
      }
      const existing =
        requested ??
        (owners[0]
          ? await deps.records.getCreativeChapter(project.id, owners[0].id)
          : null);
      assertCurrentBase(
        existing?.version.id ?? null,
        existing
          ? documentProposalOwnerRevision(
              existing.document,
              existing.version.id,
            )
          : null,
        dto.baseVersionId,
        dto.baseOwnerRevision,
      );
      if (!skipped.has('OUTLINE') || parsedLineage.lineage) {
        if (
          existing?.version.version_kind === 'WORKING' &&
          existing.version.created_by_type === 'AUTHOR'
        ) {
          await deps.records.reconcileChapterGraphFromDraft(
            project.id,
            targetChapter,
            true,
          );
        } else {
          await deps.records.reconcileChapterGraphFromDraft(
            project.id,
            targetChapter,
          );
        }
      }
      const creativeWorkflow = creativeWorkflowStatus(authorDirection);
      const result = await deps.records.createChapterRaw({
        projectId: project.id,
        slug:
          existing?.document.slug ??
          owners[0]?.slug ??
          chapterDraftSlug(targetChapter, dto.title),
        title: dto.title,
        contentMd: dto.contentMd,
        contentJson: {
          ...(parsedLineage.lineage
            ? {
                outlineLineage: parsedLineage.lineage,
                chapterGraphNodeId: `CHAPTER-${String(targetChapter).padStart(4, '0')}`,
              }
            : {}),
          ...(worldDelta ? { aiWorldDelta: worldDelta } : {}),
          ...(proseReview ? { aiProseReview: proseReview } : {}),
          aiContinuity: continuity,
          aiCreativeWorkflow: creativeWorkflow,
        },
        baseVersionId: dto.baseVersionId ?? null,
        knowledgeVersion,
        summary: dto.summary,
        metadata: {
          externalId: dto.chapterId,
          relatedIds: dto.relatedIds ?? [],
          chapterNumber: targetChapter,
        },
      });
      const versionId = resultId(result, 'versionId');
      await captureChapterProjections(
        deps,
        project.id,
        project.owner_user_id,
        targetChapter,
        versionId,
      );
      await deps.resources.attachValidatedUsage(
        projectRef,
        'DOCUMENT_VERSION',
        versionId,
        dto.usedResources,
      );
      await deps.projects.auditGpt(
        project.id,
        'story.gpt.chapter-raw.save',
        'DOCUMENT_VERSION',
        versionId,
        result,
      );
      return {
        ...result,
        continuity,
        creativeWorkflow,
      };
    },
  );
}
