export type PublishingProgressStatus =
  | "NEEDS_INITIAL_AUDIT"
  | "ACTIVE"
  | "PAUSED"
  | "NOT_CONFIGURED"
  | "ERROR"
  | "CONTRACT_HOLD"
  | string;

export type PublishingProgress = {
  platformKey: string;
  label: string;
  targetLag: string;
  lastPublishedChapter: number;
  queuedChapter: number;
  monetization: string;
  status: PublishingProgressStatus;
  lastPublishedAt: string;
  contentUrlOrId: string;
};

export type PublishingTracker = {
  file: string;
  releaseReadyChapter: number;
  paidHeadChapter: number;
  editedBuffer: number;
  lastAudit: string;
  rows: PublishingProgress[];
};
