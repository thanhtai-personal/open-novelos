import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type {
  RejectReasonCode,
  ResourceFeedbackInput,
  ReviewEditInput,
  StoryReviewDetail,
  StoryReviewListItem,
} from "@/modules/reviews/domain/review.types";
import {
  reviewDetailQuery,
  reviewHistoryQuery,
  reviewListQuery,
  reviewQueryKeys,
} from "@/modules/reviews/queries/reviews.queries";
import { reviewsService } from "@/modules/reviews/services/reviews.service";
import { cloudWorkspaceQueryKeys } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { studioQueryKeys } from "@/modules/studio/queries/studio.queries";
import { workspaceSyncQueryKeys } from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { loadLocalReviewSource } from "@/modules/workspace-sync/services/local-review-source.service";
import { isStaleProposalError } from "@/modules/workspace-sync/domain/cloud-api-error-policy.mjs";
import { isReviewEligible, reviewApprovalPreflightError } from "@/modules/reviews/domain/review-approval-policy.mjs";

function errorMessage(value: unknown) {
  return value instanceof Error ? value.message : "Tác vụ review thất bại.";
}

function historyTarget(detail: StoryReviewDetail | undefined) {
  if (!detail) return { type: null, id: null } as const;
  if (detail.targetType === "DOCUMENT" || detail.targetType === "ENTITY") {
    return { type: detail.targetType, id: detail.targetId } as const;
  }
  return { type: null, id: null } as const;
}

export function useReviewInbox(projectId: string | null, initialSelectedId?: string) {
  const queryClient = useQueryClient();
  const listQuery = useQuery(reviewListQuery(projectId));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const detailQuery = useQuery(reviewDetailQuery(projectId, selectedId));
  useEffect(() => {
    const detail = detailQuery.data;
    if (!projectId || !detail || (!detail.stale && detail.status === "PENDING_REVIEW")) return;

    const listKey = reviewQueryKeys.list(projectId, "PENDING_REVIEW");
    queryClient.setQueryData<StoryReviewListItem[]>(listKey, (current) => {
      if (!current) return current;
      return current.map((row) => row.id === detail.id ? { ...row, stale: true } : row);
    });
    void queryClient.invalidateQueries({ queryKey: listKey });
  }, [detailQuery.data, projectId, queryClient]);
  const pendingRows = useMemo(
    () => (listQuery.data ?? []).filter((row) => row.status === "PENDING_REVIEW"),
    [listQuery.data],
  );
  // Every pending proposal stays visible and openable, including stale or
  // not-yet-approvable ones: hiding them made the header count 0 while the
  // stale warning said 1/1, with no way to inspect the diff. Eligibility
  // only gates bulk approval (and the approve button via detail.stale).
  const rows = pendingRows;
  const eligibleRows = useMemo(
    () => pendingRows.filter((row) =>
      isReviewEligible(row) &&
      !(detailQuery.data?.id === row.id && (detailQuery.data.stale || detailQuery.data.status !== "PENDING_REVIEW")),
    ),
    [detailQuery.data, pendingRows],
  );
  const staleCount = pendingRows.filter((row) => row.stale).length;
  const unsupportedCount = pendingRows.filter((row) => !row.stale && !isReviewEligible(row)).length;
  const localSourceQuery = useQuery({
    queryKey: [...reviewQueryKeys.all, "local-source", projectId ?? "unlinked", detailQuery.data?.targetId ?? "none"],
    queryFn: () => loadLocalReviewSource(projectId!, detailQuery.data!.targetId),
    enabled: Boolean(projectId && detailQuery.data?.targetId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
  const [editContent, setEditContent] = useState("");
  const [reviewNote, setReviewNote] = useState("");
  const [rejectReason, setRejectReason] = useState<RejectReasonCode | "">("");
  const [reasonText, setReasonText] = useState("");
  const [resourceFeedback, setResourceFeedback] = useState<ResourceFeedbackInput[]>([]);
  const [resourceFeedbackExpanded, setResourceFeedbackExpanded] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [bulkResult, setBulkResult] = useState<{ approved: number; skippedStale: number; failed: number; firstError: string } | null>(null);
  const [bulkProgress, setBulkProgress] = useState<{ total: number; processed: number; approved: number; skippedStale: number; failed: number; currentTitle: string } | null>(null);

  useEffect(() => {
    if (!listQuery.data) return;
    setSelectedId((current) => {
      if (current && rows.some((row) => row.id === current)) return current;
      if (!current && initialSelectedId && rows.some((row) => row.id === initialSelectedId)) return initialSelectedId;
      if (!current) {
        // Do not auto-open the first proposal: detail payload loads on author click.
        return null;
      }
      // The open proposal left the queue. Advance only when it was decided
      // (approved/rejected); if it merely went stale or the list refetched,
      // keep it open so in-progress edits are not thrown away.
      const decided =
        detailQuery.data?.id === current && detailQuery.data.status !== "PENDING_REVIEW";
      return decided ? rows[0]?.id ?? null : current;
    });
  }, [detailQuery.data?.id, detailQuery.data?.status, initialSelectedId, listQuery.data, rows]);

  useEffect(() => {
    const proposed = detailQuery.data?.diff?.proposedContentMd;
    // Clear for JSON proposals too: never carry the previous proposal's text over.
    setEditContent(typeof proposed === "string" ? proposed : "");
    setRejectReason("");
    setReasonText("");
    setResourceFeedbackExpanded(false);
    setResourceFeedback(
      (detailQuery.data?.usedResources ?? []).map((resource) => ({
        resourceType: resource.resource_type,
        resourceId: resource.resource_id,
        effect: "UNKNOWN",
      })),
    );
    // Reset only when a different proposal opens. Keying on dataUpdatedAt
    // wiped in-progress author edits on every background refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailQuery.data?.id]);

  const explicitResourceFeedback = resourceFeedback.filter(
    (feedback) => feedback.effect !== "UNKNOWN" || Boolean(feedback.note?.trim()),
  );

  const target = historyTarget(detailQuery.data);
  const [historyRequestedForId, setHistoryRequestedForId] = useState<string | null>(null);
  const historyQuery = useQuery(
    reviewHistoryQuery(
      projectId,
      target.type,
      target.id,
      historyRequestedForId === detailQuery.data?.id,
    ),
  );

  async function invalidateReviewData() {
    // Review approval/edit changes the active Cloud version, so every surface that
    // can render that version must become stale in the same mutation turn. Without
    // this, the Versions tab keeps the pre-approval snapshot until a full reload.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: reviewQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: workspaceSyncQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: cloudWorkspaceQueryKeys.all }),
      queryClient.invalidateQueries({ queryKey: studioQueryKeys.all }),
    ]);
  }

  async function approveAllPending() {
    if (!projectId || bulkApproving) return;
    const eligible = eligibleRows;
    if (!eligible.length) {
      setBulkResult({ approved: 0, skippedStale: staleCount, failed: 0, firstError: "" });
      return;
    }
    setBulkApproving(true);
    setBulkResult(null);
    setBulkProgress({ total: eligible.length, processed: 0, approved: 0, skippedStale: staleCount, failed: 0, currentTitle: "" });
    let processed = 0;
    let approved = 0;
    let skippedStale = staleCount;
    let failed = 0;
    let firstError = "";
    try {
      for (const row of eligible) {
        setBulkProgress({ total: eligible.length, processed, approved, skippedStale, failed, currentTitle: row.title });
        try {
          const detail = await reviewsService.detail(projectId, row.id);
          if (detail.status !== "PENDING_REVIEW") {
            skippedStale += 1;
            continue;
          }

          if (detail.stale) {
            skippedStale += 1;
            continue;
          }

          const preflightError = reviewApprovalPreflightError(detail);
          if (preflightError) throw preflightError;

          await reviewsService.approve(projectId, row.id, detail.baseVersionId);
          approved += 1;
        } catch (caught) {
          failed += 1;
          if (!firstError) firstError = `${row.title}: ${errorMessage(caught)}`;
        } finally {
          processed += 1;
          setBulkProgress({ total: eligible.length, processed, approved, skippedStale, failed, currentTitle: row.title });
        }
      }
      setBulkResult({ approved, skippedStale, failed, firstError });
      await invalidateReviewData();
    } finally {
      setBulkApproving(false);
    }
  }

  const approveMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error("Hãy kết nối project với Cloud trước khi duyệt GPT.");
      if (!selectedId || !detailQuery.data) throw new Error("Chưa chọn proposal.");

      // Review detail is intentionally short-lived cached UI state. Fetch it
      // again before the state-changing call so an owner edit that landed since
      // the panel rendered becomes an actionable rebase state, not an avoidable
      // 409 from the approval RPC. The RPC remains the final concurrency guard.
      const latestDetail = await reviewsService.detail(projectId, selectedId);
      queryClient.setQueryData(
        reviewQueryKeys.detail(projectId, selectedId),
        latestDetail,
      );
      const preflightError = reviewApprovalPreflightError(latestDetail);
      if (preflightError) throw preflightError;

      return reviewsService.approve(
        projectId,
        selectedId,
        latestDetail.baseVersionId,
        reviewNote.trim() || undefined,
        explicitResourceFeedback,
      );
    },
    onSuccess: async () => {
      setReviewNote("");
      setResourceFeedback([]);
      await invalidateReviewData();
    },
    onError: async (caught) => {
      // The owner can edit the active working version between opening the review
      // and approving it. Keep the backend guard authoritative, then refresh so
      // the UI immediately shows the now-stale proposal instead of stale data.
      if (isStaleProposalError(caught)) {
        await invalidateReviewData();
        // The refreshed detail contains the actionable stale/rebase state. Clear
        // the transient mutation error so the page does not keep presenting the
        // failed request as the current state after that refresh has completed.
        approveMutation.reset();
      }
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async () => {
      if (!projectId) throw new Error("Hãy kết nối project với Cloud trước khi duyệt GPT.");
      if (!selectedId) throw new Error("Chưa chọn proposal.");
      if (!rejectReason) throw new Error("Hãy chọn lý do từ chối.");
      return reviewsService.reject(projectId, selectedId, {
        reasonCode: rejectReason,
        reasonText: reasonText.trim() || undefined,
        reviewNote: reviewNote.trim() || undefined,
        resourceFeedback: explicitResourceFeedback.map((feedback) => ({
          ...feedback,
          reasonCode: feedback.reasonCode ?? rejectReason,
        })),
      });
    },
    onSuccess: async () => {
      setReviewNote("");
      setRejectReason("");
      setReasonText("");
      setResourceFeedback([]);
      await invalidateReviewData();
    },
  });

  const editMutation = useMutation({
    mutationFn: async (input: ReviewEditInput) => {
      if (!projectId) throw new Error("Hãy kết nối project với Cloud trước khi duyệt GPT.");
      if (!selectedId) throw new Error("Chưa chọn proposal.");
      return reviewsService.edit(projectId, selectedId, input);
    },
    onSuccess: async () => {
      await invalidateReviewData();
    },
  });

  const busy = approveMutation.isPending || rejectMutation.isPending || editMutation.isPending || bulkApproving;
  const approvalConflict = isStaleProposalError(approveMutation.error);
  const mutationError = (approveMutation.error && !approvalConflict)
    || rejectMutation.error
    || editMutation.error;
  const error = listQuery.error || detailQuery.error || historyQuery.error || mutationError;
  const hasContentChange = Boolean(
    detailQuery.data?.diff && editContent !== detailQuery.data.diff.proposedContentMd,
  );

  const actions = useMemo(() => ({
    approve: () => approveMutation.mutateAsync(),
    reject: () => rejectMutation.mutateAsync(),
    saveEdit: () => editMutation.mutateAsync({
      contentMd: editContent,
      changeSummary: "Author edit before approval",
    }),
    refresh: () => invalidateReviewData(),
  }), [projectId, selectedId, reviewNote, rejectReason, reasonText, resourceFeedback, editContent, detailQuery.data]);

  return {
    rows,
    staleCount,
    pendingCount: pendingRows.length,
    unsupportedCount,
    selectedId,
    setSelectedId,
    // Stale/unsupported proposals must still open so the author can read
    // the diff and reject or request a fresh one; approval stays locked
    // in the detail panel while detail.stale is true.
    detail: detailQuery.data?.id === selectedId ? detailQuery.data : null,
    localSource: localSourceQuery.data ?? null,
    localSourceLoading: localSourceQuery.isLoading,
    history: historyQuery.data ?? null,
    requestHistory: () => setHistoryRequestedForId(detailQuery.data?.id ?? null),
    editContent,
    setEditContent,
    reviewNote,
    setReviewNote,
    rejectReason,
    setRejectReason,
    reasonText,
    setReasonText,
    resourceFeedback,
    setResourceFeedback,
    resourceFeedbackExpanded,
    toggleResourceFeedback: () => setResourceFeedbackExpanded((value) => !value),
    loading: listQuery.isLoading || detailQuery.isLoading,
    refreshing: listQuery.isFetching || detailQuery.isFetching,
    busy,
    bulkApproving,
    bulkProgress,
    bulkEligibleCount: eligibleRows.length,
    bulkResult,
    hasContentChange,
    error: error ? errorMessage(error) : "",
    actions,
    approveAllPending,
  };
}
