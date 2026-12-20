export type CorrectionCaptureStatus =
  "PENDING" | "CAPTURED" | "MISSING" | "INVALID" | "AI_FAILED";

export type CorrectionExperienceSummary = {
  id: string;
  projectId: string;
  authorUserId: string;
  requestId: string;
  taskType: string;
  documentKind: string;
  sourceRef: string | null;
  provider: string | null;
  model: string | null;
  issueTypes: string[];
  captureStatus: CorrectionCaptureStatus;
  isTruncated: boolean;
  failureCode: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CorrectionLearningAnalysis = {
  summary: string;
  issueTypes: string[];
  lessons: string[];
};

export type CorrectionLearningChange = {
  type: string;
  location: string;
  before: string;
  after: string;
  reason: string;
};

export type CorrectionExperienceDetail = CorrectionExperienceSummary & {
  authorPrompt: string;
  analysis: CorrectionLearningAnalysis | null;
  changeSet: CorrectionLearningChange[] | null;
};

export type CorrectionExperienceFilters = {
  projectId: string;
  authorUserId: string;
  captureStatus: string;
  issueType: string;
  provider: string;
  model: string;
  createdFrom: string;
  createdTo: string;
  page: number;
  pageSize: number;
};

export type CorrectionExperiencePage = {
  items: CorrectionExperienceSummary[];
  page: number;
  pageSize: number;
  total: number;
};

export type SkillSynthesisApprovalPolicy = "MANUAL" | "AI_ALLOWED";
export type SkillSynthesisRunStatus =
  "PENDING" | "RUNNING" | "READY" | "COMPLETED" | "FAILED";
export type SkillSynthesisProposalType =
  "CREATE_SKILL" | "IMPROVE_SKILL" | "NO_CHANGE";
export type SkillSynthesisProposalStatus =
  | "DRAFT"
  | "APPROVED"
  | "REJECTED"
  | "AUTO_APPROVED"
  | "PUBLISHED"
  | "CONFLICT";

export type SkillSynthesisRun = {
  id: string;
  requestedByUserId: string;
  selection: { experienceIds?: string[] };
  provider: string;
  model: string;
  executionMode: "byok" | "platform_credits";
  billingProjectId: string | null;
  approvalPolicy: SkillSynthesisApprovalPolicy;
  status: SkillSynthesisRunStatus;
  aiAuthorityGrantedByUserId: string | null;
  aiAuthorityGrantedAt: string | null;
  failureCode: string | null;
  createdAt: string;
  updatedAt: string;
};

export type SkillBundle = {
  slug?: string;
  name: string;
  description: string;
  instructionMd: string;
  category?: string;
  tags?: string[];
  indexing?: Record<string, unknown>;
  retrieval?: Record<string, unknown>;
  sourceRef?: string;
  sourceHash?: string;
};

export type SkillSynthesisProposal = {
  id: string;
  runId: string;
  proposalType: SkillSynthesisProposalType;
  targetSkillId: string | null;
  expectedVersion: number | null;
  bundle: SkillBundle | null;
  evidenceIds: string[];
  rationale: string;
  publishRecommended: boolean;
  status: SkillSynthesisProposalStatus;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  aiDecision: Record<string, unknown> | null;
  publishedSkillId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateSkillSynthesisRunInput = {
  experienceIds: string[];
  approvalPolicy: SkillSynthesisApprovalPolicy;
  provider: "openai" | "anthropic" | "openai_compatible";
  mode: "byok" | "platform_credits";
  model: string;
  apiKey?: string;
  endpoint?: string;
  platformTermsAccepted: boolean;
  billingProjectId?: string;
};
