export function outlineCanonCoverageMissing(
  detail: { reviewType?: string; targetType?: string; proposed?: unknown } | null | undefined,
): boolean;
export function reviewApprovalPreflightError(
  detail: { status?: string; stale?: boolean; reviewType?: string; targetType?: string; proposed?: unknown } | null | undefined,
): (Error & { code: string; status: number }) | null;

export function isReviewEligible(
  row: {
    status?: string;
    stale?: boolean;
    approvalSupported?: boolean;
    targetType?: string;
    targetVersionId?: string | null;
  } | null | undefined,
): boolean;
