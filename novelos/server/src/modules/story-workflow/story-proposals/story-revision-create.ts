import { normalizeChapterWorldDelta } from '@server/root/modules/story-workflow/ai-world-state.policy';
import {
  creativeWorkflowStatus,
  parseAuthorCreativeDirection,
} from '@server/root/modules/story-workflow/author-creative-direction.policy';
import { parseChapterOutlineLineage } from '@server/root/modules/story-workflow/chapter-outline-lineage.util';
import type { CreateRevisionDto } from '@server/root/modules/story-workflow/dto/create-revision.dto';
import { documentProposalOwnerRevision } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { storyChapterNumber } from '@server/root/modules/story-workflow/story-content-visibility.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import { createHash } from 'node:crypto';
import {
  assertApprovedChapterOutlineLineage,
  captureChapterProjections,
} from '@server/root/modules/story-workflow/story-proposals/story-chapter-lineage';
import { prepareOutlineCandidate } from '@server/root/modules/story-workflow/story-proposals/story-outline-prepare';
import type { StoryProposalDeps } from '@server/root/modules/story-workflow/story-proposals/story-proposal-deps';
import {
  assertCurrentBase,
  requireCurrentKnowledge,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-guards';
import {
  auditProposal,
  runIdempotent,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-idempotency';
import type { AiReadSession } from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';
import {
  assertWorldDeltaEvidence,
  outlineSkillValidationContext,
  outlineUnitStableIds,
  proseReviewFor,
  resultId,
} from '@server/root/modules/story-workflow/story-proposals/story-proposal-utils';

export function createRevision(
  deps: StoryProposalDeps,
  projectRef: string,
  idempotencyKey: string,
  dto: CreateRevisionDto,
  readSession?: AiReadSession,
) {
  return runIdempotent(
    deps.projects,
    projectRef,
    idempotencyKey,
    'createRevision',
    async (project) => {
      const knowledgeVersion = requireCurrentKnowledge(
        project.active_knowledge_version,
        dto.knowledgeVersion,
      );
      const approvedBranchRevision = dto.chapterBranch === 'APPROVED';
      const existing = await deps.records.getDocument(
        project.id,
        dto.targetDocumentId,
        !approvedBranchRevision,
      );
      if (!existing)
        throw storyError('NOT_FOUND', 'Revision target document was not found');
      if (
        approvedBranchRevision &&
        (existing.document.document_type !== 'CHAPTER' ||
          existing.version.version_kind !== 'APPROVED' ||
          existing.version.status !== 'APPROVED' ||
          existing.document.current_approved_version_id !== existing.version.id)
      ) {
        throw storyError(
          'VALIDATION_ERROR',
          'APPROVED chapterBranch requires the current Approved chapter manuscript',
        );
      }
      assertCurrentBase(
        existing.version.id,
        documentProposalOwnerRevision(existing.document, existing.version.id),
        dto.baseVersionId,
        dto.baseOwnerRevision,
      );
      if (
        ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(
          existing.document.document_type,
        )
      ) {
        if (dto.authorDirection) {
          throw storyError(
            'VALIDATION_ERROR',
            'authorDirection only applies to chapter revisions',
          );
        }
        const mergedContentJson = {
          ...(existing.version.content_json ?? {}),
          ...(dto.contentJson ?? {}),
        };
        const prepared = await prepareOutlineCandidate(
          deps,
          project,
          {
            outlineId: dto.targetDocumentId,
            outlineType: existing.document.document_type,
            resolutionLevel: Number(mergedContentJson.resolutionLevel),
            title: dto.title,
            contentMd: dto.contentMd,
            contentJson: mergedContentJson,
            outlineUnits: Array.isArray(mergedContentJson.outlineUnits)
              ? (mergedContentJson.outlineUnits as Record<string, unknown>[])
              : undefined,
            summary: dto.summary,
            baseVersionId: dto.baseVersionId,
            baseOwnerRevision: dto.baseOwnerRevision,
            knowledgeVersion: dto.knowledgeVersion,
            usedResources: dto.usedResources,
          },
          readSession,
        );
        const provenance = await deps.resources.planOutlineNodeSkillProvenance({
          projectId: project.id,
          ownerUserId: project.owner_user_id,
          unitIds: outlineUnitStableIds(prepared.contentJson),
          declarations: dto.nodeSkillProvenance,
          readSession,
          runId: createHash('sha256')
            .update(`${project.id}:createRevision:${idempotencyKey}`)
            .digest('hex'),
          validationContext: outlineSkillValidationContext(
            prepared.documentType,
            prepared.contentJson,
          ),
        });
        const result = await deps.records.createDocumentProposal({
          projectId: project.id,
          documentType: prepared.documentType,
          slug: prepared.slug,
          title: dto.title,
          contentMd: dto.contentMd,
          contentJson: prepared.contentJson,
          baseVersionId: dto.baseVersionId,
          baseOwnerRevision: dto.baseOwnerRevision,
          knowledgeVersion: prepared.knowledgeVersion,
          reviewType: 'OUTLINE_PROPOSAL',
          summary: dto.summary,
          metadata: {
            ...(prepared.existing?.document.metadata_json ?? {}),
            externalId: dto.targetDocumentId,
            sourcePath: prepared.sourcePath,
          },
        });
        await deps.resources.attachValidatedUsage(
          projectRef,
          'DOCUMENT_VERSION',
          resultId(result, 'versionId'),
          dto.usedResources,
        );
        await deps.resources.addOutlineNodeSkillProvenance(
          project.id,
          resultId(result, 'versionId'),
          provenance,
        );
        await auditProposal(
          deps.projects,
          project.id,
          'outline-proposal',
          result,
        );
        return result;
      }
      let contentJson = dto.contentJson;
      let chapterNumberForRevision: number | null = null;
      let chapterCreativeWorkflow: ReturnType<
        typeof creativeWorkflowStatus
      > | null = null;
      let chapterContinuity:
        | Awaited<ReturnType<StoryWorldStateService['assertAiCanWriteChapter']>>
        | {
            status: 'PROVISIONAL';
            provisional: true;
            targetChapter: number;
            predecessorReason: 'AUTHOR_SKIPPED_WORLD_STATE';
          }
        | null = null;
      if (existing.document.document_type === 'CHAPTER') {
        const authorDirection = parseAuthorCreativeDirection(
          dto.authorDirection,
        );
        const skipped = new Set(authorDirection?.skippedSteps ?? []);
        const metadata = existing.document.metadata_json ?? {};
        const explicitChapter = Number(metadata.chapterNumber);
        const targetChapter =
          Number.isInteger(explicitChapter) && explicitChapter > 0
            ? explicitChapter
            : ([
                metadata.sourcePath,
                metadata.externalId,
                existing.document.slug,
              ]
                .map((value) =>
                  typeof value === 'string' ? storyChapterNumber(value) : null,
                )
                .find((value) => value !== null) ?? null);
        if (targetChapter === null)
          throw storyError(
            'VALIDATION_ERROR',
            'AI chapter revision requires an exact chapter identity',
          );
        chapterNumberForRevision = targetChapter;
        chapterContinuity = skipped.has('WORLD_STATE')
          ? {
              status: 'PROVISIONAL',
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
            'AI chapter revision must include a world delta derived from the revised prose',
            { authorDirectWritingBlocked: false },
          );
        const proseReview = skipped.has('CRITIC_REVISER')
          ? null
          : proseReviewFor(dto.contentMd, dto.proseReview);
        const revisionContentJson = { ...(dto.contentJson ?? {}) };
        const suppliedLineage = Object.prototype.hasOwnProperty.call(
          revisionContentJson,
          'outlineLineage',
        )
          ? revisionContentJson.outlineLineage
          : skipped.has('OUTLINE')
            ? undefined
            : existing.version.content_json?.outlineLineage;
        const parsedLineage = parseChapterOutlineLineage(suppliedLineage);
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
          if (
            existing.version.version_kind === 'WORKING' &&
            existing.version.created_by_type === 'AUTHOR'
          ) {
            await deps.records.reconcileChapterGraphFromDraft(
              project.id,
              targetChapter,
              true,
            );
          } else if (existing.version.version_kind !== 'APPROVED') {
            await deps.records.reconcileChapterGraphFromDraft(
              project.id,
              targetChapter,
            );
          }
        }
        delete revisionContentJson.outlineLineage;
        if (parsedLineage.lineage) {
          revisionContentJson.outlineLineage = parsedLineage.lineage;
          revisionContentJson.chapterGraphNodeId = `CHAPTER-${String(targetChapter).padStart(4, '0')}`;
        }
        delete revisionContentJson.aiWorldDelta;
        delete revisionContentJson.aiProseReview;
        chapterCreativeWorkflow = creativeWorkflowStatus(authorDirection);
        contentJson = {
          ...revisionContentJson,
          ...(worldDelta ? { aiWorldDelta: worldDelta } : {}),
          ...(proseReview ? { aiProseReview: proseReview } : {}),
          aiContinuity: chapterContinuity,
          aiCreativeWorkflow: chapterCreativeWorkflow,
        };
      }
      const proposal = {
        projectId: project.id,
        documentType: existing.document.document_type,
        slug: existing.document.slug,
        title: dto.title,
        contentMd: dto.contentMd,
        contentJson,
        baseVersionId: dto.baseVersionId,
        baseOwnerRevision: dto.baseOwnerRevision,
        knowledgeVersion,
        reviewType: 'REVISION',
        summary: dto.summary,
        metadata: {
          ...(existing.document.metadata_json ?? {}),
          ...(chapterNumberForRevision !== null
            ? { chapterNumber: chapterNumberForRevision }
            : {}),
        },
      };
      const result =
        existing.document.document_type === 'CHAPTER'
          ? await deps.records.createChapterRaw(proposal)
          : await deps.records.createDocumentProposal(proposal);
      await deps.resources.attachValidatedUsage(
        projectRef,
        'DOCUMENT_VERSION',
        resultId(result, 'versionId'),
        dto.usedResources,
      );
      if (
        existing.document.document_type === 'CHAPTER' &&
        chapterNumberForRevision !== null
      ) {
        await captureChapterProjections(
          deps,
          project.id,
          project.owner_user_id,
          chapterNumberForRevision,
          resultId(result, 'versionId'),
        );
      }
      if (existing.document.document_type === 'CHAPTER') {
        await deps.projects.auditGpt(
          project.id,
          'story.gpt.chapter-raw.save',
          'DOCUMENT_VERSION',
          resultId(result, 'versionId'),
          result,
        );
      } else {
        await auditProposal(deps.projects, project.id, 'revision', result);
      }
      return chapterCreativeWorkflow
        ? {
            ...result,
            continuity: chapterContinuity,
            creativeWorkflow: chapterCreativeWorkflow,
          }
        : result;
    },
  );
}
