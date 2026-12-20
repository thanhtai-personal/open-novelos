export type CorrectionExperienceCaptureStatus =
  | "PENDING"
  | "CAPTURED"
  | "MISSING"
  | "INVALID"
  | "AI_FAILED";

export type CorrectionExperienceOutboxRecord = {
  requestId: string;
  taskType: string;
  documentKind: string;
  sourceRef: string | null;
  provider: string | null;
  model: string | null;
  authorPrompt: string;
  analysis: {
    summary: string;
    issueTypes: string[];
    lessons: string[];
  } | null;
  changeSet: Array<{
    type: string;
    location: string;
    before: string;
    after: string;
    reason: string;
  }> | null;
  status: CorrectionExperienceCaptureStatus;
  isTruncated: boolean;
  failureCode: string | null;
  createdAt: string;
  updatedAt: string;
  syncedAt: string | null;
};

export const CORRECTION_OUTBOX_RETENTION_MS: number;
export function compactOutboxRecords(
  records: Array<Partial<CorrectionExperienceOutboxRecord> & { requestId: string }>,
  now?: string,
): CorrectionExperienceOutboxRecord[];
export function upsertOutboxRecord(
  records: Array<Partial<CorrectionExperienceOutboxRecord> & { requestId: string }>,
  next: Partial<CorrectionExperienceOutboxRecord> & { requestId: string; status: CorrectionExperienceCaptureStatus },
  now?: string,
): CorrectionExperienceOutboxRecord[];
export function acknowledgeOutboxRecord(
  records: Array<Partial<CorrectionExperienceOutboxRecord> & { requestId: string }>,
  requestId: string,
  now?: string,
): CorrectionExperienceOutboxRecord[];
