import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import type { ApproveReviewDto } from '@server/root/modules/story-workflow/dto/approve-review.dto';
import type { EditReviewDto } from '@server/root/modules/story-workflow/dto/edit-review.dto';
import type { RejectReviewDto } from '@server/root/modules/story-workflow/dto/reject-review.dto';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import {
  OUTLINE_REFINEMENT_CHILD_LIMIT,
  StoryRecordsDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  type ActiveTargetPointer,
  StoryReviewsDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-reviews.data-access';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { metadataTags } from '@server/root/modules/story-workflow/story-tags.util';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';

function versionBase(version: Record<string, unknown> | null): string | null {
  const value = version?.base_version_id;
  return typeof value === 'string' ? value : null;
}

function versionBaseOwnerRevision(
  version: Record<string, unknown> | null,
): number | null {
  const value = version?.base_owner_revision;
  return typeof value === 'number' ? value : null;
}

function reviewBasePointer(
  pointer: ActiveTargetPointer | null,
  proposed: Record<string, unknown> | null,
) {
  const metadata = proposed?.proposal_metadata_json;
  const source =
    metadata && typeof metadata === 'object' && !Array.isArray(metadata)
      ? (metadata as Record<string, unknown>)
      : null;
  const rawOwnerRevision = Number(source?.aiRawOwnerRevision);
  const aiRawStale =
    proposed?.version_kind === 'RAW' &&
    proposed.created_by_type === 'GPT' &&
    (!Number.isSafeInteger(rawOwnerRevision) ||
      pointer?.syncRevision !== rawOwnerRevision ||
      pointer?.rawVersionId !== proposed.id);
  if (
    proposed?.version_kind === 'RAW' &&
    proposed.created_by_type === 'GPT' &&
    source?.aiChapterSource === 'AUTHOR_WORKING'
  ) {
    const versionId = pointer?.activeVersionId ?? null;
    const ownerRevision = pointer?.syncRevision ?? null;
    return {
      versionId,
      ownerRevision,
      stale:
        aiRawStale ||
        versionId !== versionBase(proposed) ||
        ownerRevision !== versionBaseOwnerRevision(proposed) ||
        pointer?.approvedVersionId !== source.approvedBaseVersionId ||
        pointer?.approvedRevision !== source.approvedBaseRevision ||
        pointer?.rawVersionId !== proposed?.id,
    };
  }
  const versionId = pointer?.versionId ?? null;
  const ownerRevision = pointer?.ownerRevision ?? null;
  return {
    versionId,
    ownerRevision,
    stale:
      aiRawStale ||
      versionId !== versionBase(proposed) ||
      ownerRevision !== versionBaseOwnerRevision(proposed),
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

@Injectable()
export class StoryReviewsService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: StoryProjectDataAccess,
    private readonly records: StoryRecordsDataAccess,
    private readonly reviews: StoryReviewsDataAccess,
    private readonly resources: StoryResourcesDataAccess,
    private readonly worldState: StoryWorldStateService,
  ) {}

  async list(request: Request, projectRef: string, status?: string) {
    const { project } = await this.resolveAuthorProject(request, projectRef);
    return this.listForProject(project.id, status);
  }

  async listForProject(projectId: string, status?: string) {
    const rows = await this.reviews.list(projectId, status);
    const documentIds = rows
      .filter((row) => row.target_type === 'DOCUMENT')
      .map((row) => row.target_id);
    const entityIds = rows
      .filter((row) => row.target_type === 'ENTITY')
      .map((row) => row.target_id);
    const [documentPointers, entityPointers] = await Promise.all([
      this.reviews.getActivePointers('DOCUMENT', documentIds),
      this.reviews.getActivePointers('ENTITY', entityIds),
    ]);

    // The outline graph is a current-state view. Preserve deleted-owner reviews
    // in review history, but never return them to the live outline projection.
    const visibleRows =
      status === 'OUTLINE_LIFECYCLE'
        ? rows.filter(
            (row) =>
              row.target_type !== 'DOCUMENT' ||
              (documentPointers.has(row.target_id) &&
                !documentPointers.get(row.target_id)?.softDeleted),
          )
        : rows;

    const pendingVersions = await Promise.all(
      visibleRows.map(async (row) => {
        if (!row.target_version_id) return null;
        if (row.target_type === 'DOCUMENT') {
          return this.reviews.getDocumentVersion(row.target_version_id);
        }
        if (row.target_type === 'ENTITY') {
          return this.reviews.getEntityVersion(row.target_version_id);
        }
        return null;
      }),
    );

    return visibleRows.map((row, index) => {
      const currentPointer =
        row.target_type === 'DOCUMENT'
          ? (documentPointers.get(row.target_id) ?? null)
          : row.target_type === 'ENTITY'
            ? (entityPointers.get(row.target_id) ?? null)
            : null;
      const base = reviewBasePointer(currentPointer, pendingVersions[index]);
      return {
        id: row.id,
        targetType: row.target_type,
        targetId: row.target_id,
        targetVersionId: row.target_version_id,
        // A new document proposal may have no active pointer; a valid
        // proposed version is sufficient for this review's UI eligibility.
        approvalSupported:
          row.target_type === 'IDEA' ||
          (row.target_type === 'STYLE' && row.base_target_revision !== null) ||
          (['DOCUMENT', 'ENTITY'].includes(row.target_type) &&
            Boolean(pendingVersions[index])),
        reviewType: row.review_type,
        status: row.status,
        priority: row.priority,
        title: row.title,
        summary: row.summary,
        ...(['DOCUMENT', 'ENTITY'].includes(row.target_type)
          ? {
              tags: metadataTags(
                pendingVersions[index]?.proposal_metadata_json,
              ),
            }
          : {}),
        ...(row.target_type === 'STYLE'
          ? {
              baseTargetRevision: row.base_target_revision,
              proposedStyle: row.proposal_json ?? {},
            }
          : {}),
        createdBy: {
          type: row.created_by_type,
          id: row.created_by_id,
        },
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at,
        ...(row.review_type === 'OUTLINE_PROPOSAL' &&
        row.target_type === 'DOCUMENT'
          ? {
              proposalOutline: {
                versionId: row.target_version_id,
                versionStatus:
                  typeof pendingVersions[index]?.status === 'string'
                    ? pendingVersions[index].status
                    : null,
                resolutionLevel:
                  pendingVersions[index]?.content_json &&
                  typeof pendingVersions[index].content_json === 'object'
                    ? ((
                        pendingVersions[index].content_json as Record<
                          string,
                          unknown
                        >
                      ).resolutionLevel ?? null)
                    : null,
                resolutionName:
                  pendingVersions[index]?.content_json &&
                  typeof pendingVersions[index].content_json === 'object'
                    ? ((
                        pendingVersions[index].content_json as Record<
                          string,
                          unknown
                        >
                      ).resolutionName ?? null)
                    : null,
                resolutionPolicyVersion:
                  pendingVersions[index]?.content_json &&
                  typeof pendingVersions[index].content_json === 'object'
                    ? ((
                        pendingVersions[index].content_json as Record<
                          string,
                          unknown
                        >
                      ).resolutionPolicyVersion ?? null)
                    : null,
                refinesFrom:
                  pendingVersions[index]?.content_json &&
                  typeof pendingVersions[index].content_json === 'object'
                    ? ((
                        pendingVersions[index].content_json as Record<
                          string,
                          unknown
                        >
                      ).refinesFrom ?? null)
                    : null,
                outlineUnits:
                  pendingVersions[index]?.content_json &&
                  typeof pendingVersions[index].content_json === 'object'
                    ? ((
                        pendingVersions[index].content_json as Record<
                          string,
                          unknown
                        >
                      ).outlineUnits ?? [])
                    : [],
              },
            }
          : {}),
        stale:
          ['PENDING_REVIEW', 'STALE'].includes(row.status) &&
          ['DOCUMENT', 'ENTITY'].includes(row.target_type) &&
          (row.status === 'STALE' || base.stale),
      };
    });
  }

  async outlineRefinementChildren(
    request: Request,
    projectRef: string,
    parentDocumentId: string,
    parentVersionId: string,
    parentStableId: string,
    includeStale = false,
  ) {
    const { project } = await this.resolveAuthorProject(request, projectRef);
    const stableId = parentStableId.trim();
    if (!stableId || stableId.length > 160) {
      throw storyError(
        'VALIDATION_ERROR',
        'parentStableId must be 1–160 characters',
      );
    }
    // Children are read by NODE identity: resolve the parent to its current
    // active version first. A caller-supplied parentVersionId is accepted
    // for backward compatibility but never trusted for the lookup — a
    // proposal-snapshot id (contentVersionId) matches no live edge.
    const current = await this.records.getDocument(
      project.id,
      parentDocumentId,
    );
    const effectiveVersionId = current?.version.id ?? parentVersionId;
    const children = await this.records.listOutlineRefinementChildren({
      projectId: project.id,
      parentDocumentId,
      parentVersionId: effectiveVersionId,
      parentStableId: stableId,
      includeStale,
    });
    return {
      projectId: project.id,
      parent: {
        outlineId: parentDocumentId,
        versionId: effectiveVersionId,
        stableId,
      },
      children: children.slice(0, OUTLINE_REFINEMENT_CHILD_LIMIT),
      truncated: children.length > OUTLINE_REFINEMENT_CHILD_LIMIT,
      limit: OUTLINE_REFINEMENT_CHILD_LIMIT,
    };
  }

  async detail(request: Request, projectRef: string, reviewId: string) {
    const { project } = await this.resolveAuthorProject(request, projectRef);
    const review = await this.reviews.get(project.id, reviewId);
    if (!review) throw storyError('NOT_FOUND', 'Review item was not found');

    if (review.target_type === 'DOCUMENT' && review.target_version_id) {
      const proposed = await this.reviews.getDocumentVersion(
        review.target_version_id,
      );
      if (!proposed)
        throw storyError('NOT_FOUND', 'Proposed version was not found');
      const [current, usage, pointers] = await Promise.all([
        this.records.getDocument(
          project.id,
          review.target_id,
          (proposed.proposal_metadata_json as Record<string, unknown> | null)
            ?.aiChapterSource === 'AUTHOR_WORKING',
        ),
        this.resources.listUsageForArtifact(
          'DOCUMENT_VERSION',
          review.target_version_id,
        ),
        this.reviews.getActivePointers('DOCUMENT', [review.target_id]),
      ]);
      const pointer = pointers.get(review.target_id) ?? null;
      return this.detailResponse(
        review,
        current?.version ?? null,
        proposed,
        usage,
        pointer,
      );
    }

    if (review.target_type === 'ENTITY' && review.target_version_id) {
      const proposed = await this.reviews.getEntityVersion(
        review.target_version_id,
      );
      if (!proposed)
        throw storyError('NOT_FOUND', 'Proposed version was not found');
      const [current, usage, pointers] = await Promise.all([
        this.records.getEntity(project.id, review.target_id),
        this.resources.listUsageForArtifact(
          'ENTITY_VERSION',
          review.target_version_id,
        ),
        this.reviews.getActivePointers('ENTITY', [review.target_id]),
      ]);
      const pointer = pointers.get(review.target_id) ?? null;
      return this.detailResponse(
        review,
        current?.version ?? null,
        proposed,
        usage,
        pointer,
      );
    }

    if (review.target_type === 'IDEA') {
      const idea = await this.resources.getIdea(project.id, review.target_id);
      if (!idea) throw storyError('NOT_FOUND', 'Proposed idea was not found');
      const usage = await this.resources.listUsageForArtifact(
        'IDEA',
        review.target_id,
      );
      return {
        ...this.baseReview(review),
        current: null,
        proposed: idea,
        diff: null,
        baseVersionId: null,
        knowledgeVersion: null,
        stale: false,
        affectedEntities: [],
        usedResources: usage,
      };
    }

    throw storyError('NOT_FOUND', 'Review target is unsupported or missing');
  }

  async approve(
    request: Request,
    projectRef: string,
    reviewId: string,
    dto: ApproveReviewDto,
  ) {
    const { author, project } = await this.resolveAuthorProject(
      request,
      projectRef,
    );
    const review = await this.reviews.get(project.id, reviewId);
    const approval = await this.reviews.approve({
      projectId: project.id,
      reviewId,
      reviewerId: author.id,
      expectedBaseVersionId: dto.expectedBaseVersionId,
      reviewNote: dto.reviewNote,
      resourceFeedback: dto.resourceFeedback,
    });

    return this.includeChapterSettlement(
      approval,
      review,
      project.id,
      author.id,
    );
  }

  async approveFromMcpSession(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionHash: string;
    reviewId: string;
    expectedBaseVersionId: string | null;
  }) {
    const review = await this.reviews.get(params.projectId, params.reviewId);
    if (
      review?.target_type === 'DOCUMENT' &&
      review.target_version_id &&
      review.created_by_type === 'GPT'
    ) {
      const proposed = await this.reviews.getDocumentVersion(
        review.target_version_id,
      );
      const workflow =
        proposed?.content_json && typeof proposed.content_json === 'object'
          ? (proposed.content_json as Record<string, unknown>)
              .aiCreativeWorkflow
          : null;
      if (
        workflow &&
        typeof workflow === 'object' &&
        (workflow as Record<string, unknown>).mode === 'AUTHOR_DIRECTED'
      ) {
        throw storyError(
          'AUTHOR_APPROVAL_REQUIRED',
          'This author-directed chapter RAW requires the author to approve it directly.',
        );
      }
    }
    const approval = await this.reviews.approveWithMcpSession({
      projectId: params.projectId,
      reviewId: params.reviewId,
      reviewerId: params.userId,
      oauthClientId: params.oauthClientId,
      chatSessionHash: params.chatSessionHash,
      expectedBaseVersionId: params.expectedBaseVersionId,
    });
    return this.includeChapterSettlement(
      approval,
      review,
      params.projectId,
      params.userId,
    );
  }

  async listPendingForMcp(projectId: string) {
    const project = await this.projects.resolve(projectId);
    const eligibleRows = (await this.reviews.list(projectId, 'PENDING_REVIEW'))
      .filter(
        (row) =>
          ((row.target_type === 'DOCUMENT' || row.target_type === 'ENTITY') &&
            row.target_version_id) ||
          (row.target_type === 'STYLE' && row.base_target_revision !== null),
      )
      .slice(0, 101);
    const truncated = eligibleRows.length > 100;
    const rows = eligibleRows.slice(0, 100);
    const [documentPointers, entityPointers] = await Promise.all([
      this.reviews.getActivePointers(
        'DOCUMENT',
        rows
          .filter((row) => row.target_type === 'DOCUMENT')
          .map((row) => row.target_id),
      ),
      this.reviews.getActivePointers(
        'ENTITY',
        rows
          .filter((row) => row.target_type === 'ENTITY')
          .map((row) => row.target_id),
      ),
    ]);
    const pending = await Promise.all(
      rows.map(async (row) => {
        if (row.target_type === 'STYLE') {
          const current = await this.resources.getStyle(
            projectId,
            row.target_id,
          );
          if (
            !current ||
            row.base_target_revision === null ||
            row.base_target_revision === undefined
          )
            return null;
          return {
            reviewId: row.id,
            targetType: row.target_type,
            targetId: row.target_id,
            targetVersionId: null,
            reviewType: row.review_type,
            title: row.title,
            summary: row.summary,
            expectedBaseTargetRevision: row.base_target_revision,
            currentTargetRevision: Number(current.sync_revision),
            proposedStyle: row.proposal_json ?? {},
            stale:
              Number(current.sync_revision) !==
              Number(row.base_target_revision),
            createdAt: row.created_at,
          };
        }
        const proposed =
          row.target_type === 'DOCUMENT'
            ? await this.reviews.getDocumentVersion(row.target_version_id!)
            : await this.reviews.getEntityVersion(row.target_version_id!);
        if (!proposed) return null;
        const baseVersionId =
          typeof proposed.base_version_id === 'string'
            ? proposed.base_version_id
            : null;
        const pointers =
          row.target_type === 'DOCUMENT' ? documentPointers : entityPointers;
        const base = reviewBasePointer(
          pointers.get(row.target_id) ?? null,
          proposed,
        );
        return {
          reviewId: row.id,
          targetType: row.target_type,
          targetId: row.target_id,
          targetVersionId: row.target_version_id,
          reviewType: row.review_type,
          title: row.title,
          summary: row.summary,
          tags: metadataTags(proposed.proposal_metadata_json),
          expectedBaseVersionId: baseVersionId,
          currentActiveVersionId: base.versionId,
          stale:
            base.stale ||
            (proposed.version_kind === 'RAW' &&
              proposed.knowledge_version !== project.active_knowledge_version),
          createdAt: row.created_at,
        };
      }),
    );
    return { reviews: pending.filter((row) => row !== null), truncated };
  }

  /** Backward-compatible adapter for MCP callers using the document-specific name. */
  async listPendingDocumentsForMcp(projectId: string) {
    return this.listPendingForMcp(projectId);
  }

  async getPendingForMcp(projectId: string, reviewId: string) {
    const review = await this.reviews.get(projectId, reviewId);
    if (!review || review.status !== 'PENDING_REVIEW') {
      throw storyError('NOT_FOUND', 'Pending review was not found');
    }
    if (review.target_type === 'STYLE') {
      if (
        review.review_type !== 'STYLE_PROFILE_UPDATE' ||
        review.target_version_id
      ) {
        throw storyError(
          'NOT_FOUND',
          'Pending Style Profile review was not found',
        );
      }
      const current = await this.resources.getStyle(
        projectId,
        review.target_id,
      );
      if (
        !current ||
        review.base_target_revision === null ||
        review.base_target_revision === undefined
      ) {
        throw storyError(
          'NOT_FOUND',
          'Pending Style Profile review was not found',
        );
      }
      return {
        reviewId: review.id,
        targetType: 'STYLE',
        targetId: review.target_id,
        targetVersionId: null,
        reviewType: review.review_type,
        title: review.title,
        summary: review.summary,
        status: review.status,
        expectedBaseTargetRevision: review.base_target_revision,
        currentTargetRevision: Number(current.sync_revision),
        stale:
          Number(current.sync_revision) !== Number(review.base_target_revision),
        currentStyle: {
          name: current.name,
          summary: current.summary,
          instructionMd: current.instruction_md,
          tags: current.tags,
        },
        proposedStyle: review.proposal_json ?? {},
      };
    }
    if (
      !['DOCUMENT', 'ENTITY'].includes(review.target_type) ||
      !review.target_version_id
    ) {
      throw storyError('NOT_FOUND', 'Pending review was not found');
    }
    const isDocument = review.target_type === 'DOCUMENT';
    const proposed = isDocument
      ? await this.reviews.getDocumentVersion(review.target_version_id)
      : await this.reviews.getEntityVersion(review.target_version_id);
    if (!proposed)
      throw storyError('NOT_FOUND', 'Proposed version was not found');
    const current = isDocument
      ? await this.records.getDocument(
          projectId,
          review.target_id,
          (proposed.proposal_metadata_json as Record<string, unknown> | null)
            ?.aiChapterSource === 'AUTHOR_WORKING',
        )
      : await this.records.getEntity(projectId, review.target_id);
    return {
      reviewId: review.id,
      targetType: review.target_type,
      targetId: review.target_id,
      targetVersionId: review.target_version_id,
      title: review.title,
      summary: review.summary,
      status: review.status,
      tags: metadataTags(proposed.proposal_metadata_json),
      expectedBaseVersionId:
        typeof proposed.base_version_id === 'string'
          ? proposed.base_version_id
          : null,
      currentActiveVersionId: current?.version.id ?? null,
      proposedContentMd: proposed.content_md,
      proposedContentJson: isDocument ? proposed.content_json : null,
      ...(isDocument ? {} : { proposedData: proposed.data_json }),
    };
  }

  private async includeChapterSettlement(
    approval: Record<string, unknown>,
    review: Awaited<ReturnType<StoryReviewsDataAccess['get']>>,
    projectId: string,
    authorId: string,
  ) {
    if (
      !review ||
      review.target_type !== 'DOCUMENT' ||
      !review.target_version_id
    ) {
      return approval;
    }

    const active = await this.records.getDocument(projectId, review.target_id);
    if (!active) return approval;

    if (
      review.review_type === 'OUTLINE_PROPOSAL' &&
      ['ARC_OUTLINE', 'CHAPTER_OUTLINE'].includes(
        active.document.document_type,
      ) &&
      active.version.status === 'APPROVED'
    ) {
      try {
        await this.reviews.rebuildOutlineGraph(projectId, authorId);
        approval = { ...approval, outlineGraphSync: { synced: true } };
      } catch (error) {
        // Approval is committed. Keep the review result and surface the repair path.
        approval = {
          ...approval,
          outlineGraphSync: {
            synced: false,
            code: 'OUTLINE_GRAPH_SYNC_PENDING',
            warning: errorMessage(error),
            nextAction: 'Retry the Story Graph Cloud rebuild.',
          },
        };
      }
    }

    // Both author-facing and MCP approvals land here. Materialize the exact
    // approved chapter map once; draft preflight retains its own repair guard.
    if (
      active.document.document_type === 'CHAPTER_OUTLINE' &&
      review.review_type === 'OUTLINE_PROPOSAL' &&
      active.version.status === 'APPROVED'
    ) {
      const chapters = [
        ...new Set(
          (Array.isArray(active.version.content_json?.outlineUnits)
            ? active.version.content_json.outlineUnits
            : []
          ).flatMap((entry) => {
            const unit =
              entry && typeof entry === 'object' && !Array.isArray(entry)
                ? (entry as Record<string, unknown>)
                : null;
            const number = Number(unit?.chapterNumber);
            return unit?.type === 'chapter' &&
              Number.isInteger(number) &&
              number > 0
              ? [number]
              : [];
          }),
        ),
      ].sort((a, b) => a - b);
      if (!chapters.length) {
        return {
          ...approval,
          chapterGraphSync: {
            synced: false,
            code: 'CHAPTER_GRAPH_CURRENT_MAP_INVALID',
            warning:
              'The approved chapter map contains no valid chapter units.',
          },
        };
      }
      try {
        await this.records.reconcileChapterGraphFromDraft(
          projectId,
          chapters[0],
        );
        return {
          ...approval,
          chapterGraphSync: {
            synced: true,
            chapterCount: chapters.length,
            sourceVersionId: active.version.id,
          },
        };
      } catch (error) {
        // Approval already committed: never pretend it was rolled back.
        return {
          ...approval,
          chapterGraphSync: {
            synced: false,
            code: 'CHAPTER_GRAPH_SYNC_PENDING',
            warning: errorMessage(error),
            nextAction:
              'Retry chapter graph reconciliation at prepareStoryContext or createChapterDraft.',
          },
        };
      }
    }

    if (active.document.document_type !== 'CHAPTER') return approval;

    const conceptBankFollowUp = {
      status: 'REQUIRED',
      operation: 'dispatchGptTask',
      taskType: 'REVIEW_CHAPTER_CONCEPT_BANK',
      chapterId: active.document.id,
      approvedVersionId: active.version.id,
      candidateSource: 'APPROVED_CHAPTER_PROSE',
      rule: 'Extract only reusable concept/terminology candidates from the approved prose, then send them to REVIEW_CHAPTER_CONCEPT_BANK. Read exact owner candidates before proposing a STYLE_GUIDE revision; prose occurrence alone is not authority.',
      nextAction: 'EXTRACT_CANDIDATES_THEN_REVIEW_CHAPTER_CONCEPT_BANK',
    };

    if (
      review.created_by_type !== 'GPT' ||
      active.version.created_by_type !== 'GPT'
    ) {
      return { ...approval, conceptBankFollowUp };
    }

    try {
      const settlement =
        await this.worldState.settleApprovedThroughChapterFromStoredDeltas({
          projectId,
          authorId,
          chapter: active,
        });
      return {
        ...approval,
        worldStateSettlement: settlement,
        conceptBankFollowUp,
      };
    } catch (error) {
      return {
        ...approval,
        worldStateSettlement: {
          settled: false,
          authorActionBlocked: false,
          warning: errorMessage(error),
          nextAction: 'settleChapterWorldState',
        },
        conceptBankFollowUp,
      };
    }
  }

  async reject(
    request: Request,
    projectRef: string,
    reviewId: string,
    dto: RejectReviewDto,
  ) {
    const { author, project } = await this.resolveAuthorProject(
      request,
      projectRef,
    );
    return this.reviews.reject({
      projectId: project.id,
      reviewId,
      reviewerId: author.id,
      reasonCode: dto.reasonCode,
      reasonText: dto.reasonText,
      reviewNote: dto.reviewNote,
      resourceFeedback: dto.resourceFeedback,
    });
  }

  async rejectFromMcpSession(params: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionHash: string;
    reviewId: string;
    reasonCode: string;
    reasonText?: string;
    reviewNote?: string;
  }) {
    return this.reviews.rejectWithMcpSession({
      projectId: params.projectId,
      reviewId: params.reviewId,
      reviewerId: params.userId,
      oauthClientId: params.oauthClientId,
      chatSessionHash: params.chatSessionHash,
      reasonCode: params.reasonCode,
      reasonText: params.reasonText,
      reviewNote: params.reviewNote,
    });
  }

  async edit(
    request: Request,
    projectRef: string,
    reviewId: string,
    dto: EditReviewDto,
  ) {
    const { author, project } = await this.resolveAuthorProject(
      request,
      projectRef,
    );
    return this.reviews.edit({
      projectId: project.id,
      reviewId,
      authorId: author.id,
      contentMd: dto.contentMd,
      contentJson: dto.contentJson,
      changeSummary: dto.changeSummary,
    });
  }

  async history(
    request: Request,
    projectRef: string,
    targetType: string,
    targetId: string,
  ) {
    const { project } = await this.resolveAuthorProject(request, projectRef);
    if (targetType === 'DOCUMENT') {
      const document = await this.records.getDocumentOwnerById(
        project.id,
        targetId,
      );
      if (!document) throw storyError('NOT_FOUND', 'Document was not found');
      const versions = await this.records.listDocumentVersions(document.id);
      return {
        targetType,
        targetId,
        versions: versions.map((version) => this.versionView(version)),
      };
    }
    if (targetType === 'ENTITY') {
      const entity = await this.records.getEntity(project.id, targetId);
      if (!entity) throw storyError('NOT_FOUND', 'Entity was not found');
      const versions = await this.records.listEntityVersions(entity.entity.id);
      return {
        targetType,
        targetId,
        versions: versions.map((version) => this.versionView(version)),
      };
    }
    throw storyError('VALIDATION_ERROR', 'Unsupported history target type');
  }

  private async resolveAuthorProject(request: Request, projectRef: string) {
    const author = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveForUser(
      author.id,
      projectRef,
      canAccessAllProjects(),
    );
    return { author, project };
  }

  private detailResponse(
    review: NonNullable<Awaited<ReturnType<StoryReviewsDataAccess['get']>>>,
    current: Record<string, unknown> | null,
    proposed: Record<string, unknown>,
    usage: unknown[],
    currentPointer: ActiveTargetPointer | null,
  ) {
    const baseVersionId = versionBase(proposed);
    const base = reviewBasePointer(currentPointer, proposed);
    const knowledgeVersion =
      typeof proposed.knowledge_version === 'number'
        ? `kv_${proposed.knowledge_version}`
        : null;
    return {
      ...this.baseReview(review),
      current: current ? this.versionView(current) : null,
      proposed: this.versionView(proposed),
      diff: {
        currentContentMd:
          typeof current?.content_md === 'string' ? current.content_md : '',
        proposedContentMd:
          typeof proposed.content_md === 'string' ? proposed.content_md : '',
      },
      baseVersionId,
      knowledgeVersion,
      stale:
        ['PENDING_REVIEW', 'STALE'].includes(review.status) &&
        (review.status === 'STALE' || base.stale),
      affectedEntities: [],
      usedResources: usage,
    };
  }

  private versionView(version: Record<string, unknown>) {
    return {
      id: version.id,
      versionNumber: version.version_number,
      versionKind: version.version_kind ?? null,
      status: version.status,
      contentMd: version.content_md ?? '',
      contentJson: version.content_json ?? version.data_json ?? null,
      baseVersionId: version.base_version_id ?? null,
      knowledgeVersion:
        typeof version.knowledge_version === 'number'
          ? `kv_${version.knowledge_version}`
          : null,
      createdBy: {
        type: version.created_by_type,
        id: version.created_by_id,
      },
      createdAt: version.created_at,
      changeSummary: version.change_summary ?? null,
      reviewedBy: version.reviewed_by ?? null,
      reviewedAt: version.reviewed_at ?? null,
    };
  }

  private baseReview(
    review: NonNullable<Awaited<ReturnType<StoryReviewsDataAccess['get']>>>,
  ) {
    return {
      id: review.id,
      targetType: review.target_type,
      targetId: review.target_id,
      targetVersionId: review.target_version_id,
      reviewType: review.review_type,
      status: review.status,
      priority: review.priority,
      title: review.title,
      summary: review.summary,
      createdBy: {
        type: review.created_by_type,
        id: review.created_by_id,
      },
      createdAt: review.created_at,
      reviewedBy: review.reviewed_by,
      reviewedAt: review.reviewed_at,
      reviewNote: review.review_note,
    };
  }
}
