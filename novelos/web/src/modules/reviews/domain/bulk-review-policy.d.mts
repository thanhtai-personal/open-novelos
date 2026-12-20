export function splitBulkReviewRows<T extends { status?: string; stale?: boolean }>(rows?: T[]): {
  eligible: T[];
  stale: T[];
  other: T[];
};
