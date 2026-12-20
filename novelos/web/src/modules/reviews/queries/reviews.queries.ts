import { queryOptions } from "@tanstack/react-query";
import { reviewsService } from "@/modules/reviews/services/reviews.service";

export const reviewQueryKeys = {
  all: ["story-reviews"] as const,
  list: (projectId: string | null, status: string) =>
    [...reviewQueryKeys.all, "list", projectId ?? "unlinked", status] as const,
  detail: (projectId: string | null, reviewId: string | null) =>
    [...reviewQueryKeys.all, "detail", projectId ?? "unlinked", reviewId ?? "none"] as const,
  history: (projectId: string | null, targetType: string, targetId: string) =>
    [...reviewQueryKeys.all, "history", projectId ?? "unlinked", targetType, targetId] as const,
};

export function reviewListQuery(projectId: string | null, status = "PENDING_REVIEW") {
  return queryOptions({
    queryKey: reviewQueryKeys.list(projectId, status),
    queryFn: () => reviewsService.list(projectId!, status),
    enabled: Boolean(projectId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function reviewDetailQuery(projectId: string | null, reviewId: string | null) {
  return queryOptions({
    queryKey: reviewQueryKeys.detail(projectId, reviewId ?? "none"),
    queryFn: () => reviewsService.detail(projectId!, reviewId!),
    enabled: Boolean(projectId && reviewId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function reviewHistoryQuery(
  projectId: string | null,
  targetType: "DOCUMENT" | "ENTITY" | null,
  targetId: string | null,
  requested = true,
) {
  return queryOptions({
    queryKey: reviewQueryKeys.history(
      projectId,
      targetType ?? "none",
      targetId ?? "none",
    ),
    queryFn: () => reviewsService.history(projectId!, targetType!, targetId!),
    enabled: Boolean(requested && projectId && targetType && targetId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}
