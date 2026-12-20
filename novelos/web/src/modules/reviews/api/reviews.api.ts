import type { RejectReviewInput, ReviewEditInput, ResourceFeedbackInput } from "@/modules/reviews/domain/review.types";
import type {
  OutlineRefinementChildrenResult,
  StoryReviewDetail,
  StoryReviewListItem,
  StoryVersionHistory,
} from "@/modules/reviews/domain/review.types";
import { authenticatedCloudRequest } from "@/modules/workspace-sync/infrastructure/cloud-workspace.gateway";

function projectPath(projectId: string) {
  return `/projects/${encodeURIComponent(projectId)}`;
}

export const reviewsApi = {
  list(projectId: string, status: string) {
    return authenticatedCloudRequest<StoryReviewListItem[]>(
      `${projectPath(projectId)}/reviews?status=${encodeURIComponent(status)}`,
    );
  },

  outlineRefinementChildren(
    projectId: string,
    parentDocumentId: string,
    parentVersionId: string,
    parentStableId: string,
    includeStale = false,
  ) {
    const params = new URLSearchParams({ parentDocumentId, parentVersionId, parentStableId });
    if (includeStale) params.set("includeStale", "true");
    return authenticatedCloudRequest<OutlineRefinementChildrenResult>(
      `${projectPath(projectId)}/reviews/outline-refinement-children?${params.toString()}`,
    );
  },

  detail(projectId: string, reviewId: string) {
    return authenticatedCloudRequest<StoryReviewDetail>(
      `${projectPath(projectId)}/reviews/${encodeURIComponent(reviewId)}`,
    );
  },

  approve(
    projectId: string,
    reviewId: string,
    expectedBaseVersionId: string | null,
    reviewNote?: string,
    resourceFeedback?: ResourceFeedbackInput[],
  ) {
    return authenticatedCloudRequest<Record<string, unknown>>(
      `${projectPath(projectId)}/reviews/${encodeURIComponent(reviewId)}/approve`,
      {
        method: "POST",
        body: JSON.stringify({
          expectedBaseVersionId,
          reviewNote: reviewNote || undefined,
          resourceFeedback,
        }),
      },
    );
  },

  reject(projectId: string, reviewId: string, input: RejectReviewInput) {
    return authenticatedCloudRequest<Record<string, unknown>>(
      `${projectPath(projectId)}/reviews/${encodeURIComponent(reviewId)}/reject`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  edit(projectId: string, reviewId: string, input: ReviewEditInput) {
    return authenticatedCloudRequest<Record<string, unknown>>(
      `${projectPath(projectId)}/reviews/${encodeURIComponent(reviewId)}/edit`,
      {
        method: "POST",
        body: JSON.stringify(input),
      },
    );
  },

  history(
    projectId: string,
    targetType: "DOCUMENT" | "ENTITY",
    targetId: string,
  ) {
    return authenticatedCloudRequest<StoryVersionHistory>(
      `${projectPath(projectId)}/story/${encodeURIComponent(targetType)}/${encodeURIComponent(targetId)}/versions`,
    );
  },
} as const;
