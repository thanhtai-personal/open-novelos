export type ReviewPresentationMode =
  | 'queue'
  | 'evidence'
  | 'stale'
  | 'confirm-approve'
  | 'confirm-reject'
  | 'running'
  | 'success'
  | 'empty';

export type ReviewConflictReason =
  | 'SELECTION_MISSING'
  | 'SERVER_STALE'
  | 'BASE_CHANGED';

export type ReviewPresentationInput = {
  queue?: unknown;
  selectedReviewId?: unknown;
  selectedSummary?: unknown;
  evidence?: unknown;
  expectedBaseVersionId?: unknown;
  currentActiveVersionId?: unknown;
  stale?: boolean;
  selectionMissing?: boolean;
  confirmationKind?: unknown;
  decisionPhase?: unknown;
};

export type ReviewPresentation = {
  mode: ReviewPresentationMode;
  selectedSummary: Record<string, unknown> | null;
  canApprove: boolean;
  canReject: boolean;
  conflictReason: ReviewConflictReason | null;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function result(
  mode: ReviewPresentationMode,
  selectedSummary: Record<string, unknown> | null,
  conflictReason: ReviewConflictReason | null = null,
): ReviewPresentation {
  const decisionsEnabled = mode === 'evidence';
  return {
    mode,
    selectedSummary,
    canApprove: decisionsEnabled,
    canReject: decisionsEnabled,
    conflictReason,
  };
}

export function deriveReviewPresentation(
  input: ReviewPresentationInput,
): ReviewPresentation {
  const queue = Array.isArray(input.queue) ? input.queue : [];
  const summary = record(input.selectedSummary);
  const selectedSummary = Object.keys(summary).length ? summary : null;
  const selectedReviewId = text(input.selectedReviewId);
  const evidence = record(input.evidence);
  const hasExactEvidence =
    Boolean(selectedSummary && selectedReviewId) &&
    text(selectedSummary?.reviewId) === selectedReviewId &&
    text(evidence.reviewId) === selectedReviewId;

  if (text(input.decisionPhase).toLowerCase() === 'success') {
    return result('success', null);
  }
  if (text(input.decisionPhase).toLowerCase() === 'running') {
    return result('running', selectedSummary);
  }
  if (input.selectionMissing) {
    return result('stale', null, 'SELECTION_MISSING');
  }
  if (!queue.length) {
    return result('empty', null);
  }
  if (!selectedSummary || !hasExactEvidence) {
    return result('queue', selectedSummary);
  }

  const expected = input.expectedBaseVersionId;
  const current = input.currentActiveVersionId;
  if (expected !== undefined && current !== undefined && expected !== current) {
    return result('stale', selectedSummary, 'BASE_CHANGED');
  }
  if (input.stale === true) {
    return result('stale', selectedSummary, 'SERVER_STALE');
  }

  const confirmationKind = text(input.confirmationKind).toLowerCase();
  if (confirmationKind === 'approve') {
    return result('confirm-approve', selectedSummary);
  }
  if (confirmationKind === 'reject') {
    return result('confirm-reject', selectedSummary);
  }
  return result('evidence', selectedSummary);
}
