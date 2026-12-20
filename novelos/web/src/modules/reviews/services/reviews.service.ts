import { reviewsApi } from "@/modules/reviews/api/reviews.api";
import type { OutlineRefinementChildrenResult, RejectReviewInput, ReviewEditInput, ResourceFeedbackInput } from "@/modules/reviews/domain/review.types";

export const reviewsService = {
  list(projectId: string, status = "PENDING_REVIEW") {
    return reviewsApi.list(projectId, status);
  },

  outlineRefinementChildren(
    projectId: string,
    parentDocumentId: string,
    parentVersionId: string,
    parentStableId: string,
    includeStale = false,
  ): Promise<OutlineRefinementChildrenResult> {
    return reviewsApi.outlineRefinementChildren(
      projectId,
      parentDocumentId,
      parentVersionId,
      parentStableId,
      includeStale,
    );
  },

  detail(projectId: string, reviewId: string) {
    return reviewsApi.detail(projectId, reviewId);
  },

  approve(
    projectId: string,
    reviewId: string,
    expectedBaseVersionId: string | null,
    reviewNote?: string,
    resourceFeedback?: ResourceFeedbackInput[],
  ) {
    return reviewsApi.approve(
      projectId,
      reviewId,
      expectedBaseVersionId,
      reviewNote,
      resourceFeedback,
    );
  },

  reject(projectId: string, reviewId: string, input: RejectReviewInput) {
    return reviewsApi.reject(projectId, reviewId, input);
  },

  edit(projectId: string, reviewId: string, input: ReviewEditInput) {
    return reviewsApi.edit(projectId, reviewId, input);
  },

  history(
    projectId: string,
    targetType: "DOCUMENT" | "ENTITY",
    targetId: string,
  ) {
    return reviewsApi.history(projectId, targetType, targetId);
  },
} as const;
