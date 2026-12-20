export type StoryReviewListItem = {
  id: string;
  targetType: string;
  targetId: string;
  targetVersionId: string | null;
  approvalSupported?: boolean;
  reviewType: string;
  status: string;
  priority: string;
  title: string;
  summary: string | null;
  createdBy: {
    type: string;
    id: string;
  };
  createdAt: string;
  reviewedAt: string | null;
  stale: boolean;
  proposalOutline?: {
    versionId: string | null;
    versionStatus?: string | null;
    resolutionLevel: number | null;
    resolutionName: string | null;
    resolutionPolicyVersion: number | null;
    refinesFrom: Record<string, unknown> | Array<Record<string, unknown>> | null;
    outlineUnits: Array<Record<string, unknown>>;
  };
};

export type OutlineRefinementChild = {
  id: string;
  review_id: string;
  parent_document_id: string;
  parent_version_id: string;
  parent_stable_id: string;
  child_document_id: string;
  child_version_id: string;
  child_stable_id: string;
  parent_resolution_level: number;
  child_resolution_level: number;
  status: string;
  title: string;
  summary: string | null;
  outlineUnit: Record<string, unknown> | null;
  reviewStatus: string | null;
  outlineSlug: string | null;
};

export type OutlineRefinementChildrenResult = {
  projectId: string;
  parent: { outlineId: string; versionId: string; stableId: string };
  children: OutlineRefinementChild[];
  truncated: boolean;
  limit: number;
};

export type StoryVersionView = {
  id: string;
  versionNumber: number;
  status: string;
  contentMd: string;
  contentJson: Record<string, unknown> | null;
  baseVersionId: string | null;
  knowledgeVersion: string | null;
  createdBy: {
    type: string;
    id: string;
  };
  createdAt: string;
  changeSummary: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
};

export type StoryResourceUsageView = {
  resource_type: "SKILL" | "IDEA" | "MOTIF" | "STYLE";
  resource_id: string;
  resource_version: number | null;
  usage_json: Record<string, unknown>;
  approved_at: string | null;
};

export const REJECT_REASON_CODES = [
  "CANON_CONFLICT",
  "VOICE_MISMATCH",
  "LOW_ATTRACTION",
  "OVERTECHNICAL",
  "PACING",
  "CHARACTER_OOC",
  "POV_ERROR",
  "REPETITION",
  "STRUCTURE_WEAK",
  "WRONG_DIRECTION",
  "RESOURCE_MISMATCH",
  "AUTHOR_DIRECTION_CHANGE",
  "OTHER",
] as const;

export type RejectReasonCode = (typeof REJECT_REASON_CODES)[number];
export type StoryResourceEffect = "POSITIVE" | "NEGATIVE" | "NEUTRAL" | "UNKNOWN";

export type ResourceFeedbackInput = {
  resourceType: StoryResourceUsageView["resource_type"];
  resourceId: string;
  effect: StoryResourceEffect;
  reasonCode?: string;
  note?: string;
};

export type RejectReviewInput = {
  reasonCode: RejectReasonCode;
  reasonText?: string;
  reviewNote?: string;
  resourceFeedback?: ResourceFeedbackInput[];
};

export type StoryReviewDetail = {
  id: string;
  targetType: string;
  targetId: string;
  targetVersionId: string | null;
  reviewType: string;
  status: string;
  priority: string;
  title: string;
  summary: string | null;
  createdBy: {
    type: string;
    id: string;
  };
  createdAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  current: StoryVersionView | null;
  proposed: StoryVersionView | Record<string, unknown>;
  diff: {
    currentContentMd: string;
    proposedContentMd: string;
  } | null;
  baseVersionId: string | null;
  knowledgeVersion: string | null;
  stale: boolean;
  affectedEntities: string[];
  usedResources: StoryResourceUsageView[];
};

export type StoryVersionHistory = {
  targetType: string;
  targetId: string;
  versions: StoryVersionView[];
};

export type ReviewEditInput = {
  contentMd?: string;
  contentJson?: Record<string, unknown>;
  changeSummary?: string;
};
