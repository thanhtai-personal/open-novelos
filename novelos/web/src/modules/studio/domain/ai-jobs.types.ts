import type { JsonValue } from "@/modules/studio/domain/studio.types";

export type AiChapterJobAction =
  | "chapter-seed"
  | "chapter-write-segment"
  | "chapter-approve"
  | "chapter-list-generate"
  | "outline-next-generate"
  | "outline-futures-generate"
  | "outline-future-select"
  | "outline-future-engineer"
  | "outline-next-approve"
  | "story-workflow-outline";
export type AiChapterJobStatus = "queued" | "running" | "completed" | "failed" | "cancelled" | "interrupted";

export type AiRequestUsage = {
  id: string;
  at: string;
  stage: string;
  provider: string;
  model: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  contextUsedTokens?: number | null;
  contextWindowTokens?: number | null;
  contextPercent?: number | null;
  totalDurationMs?: number | null;
  loadDurationMs?: number | null;
  languageRepaired?: boolean;
};

export type AiChapterJob = {
  id: string;
  projectId: string;
  action: AiChapterJobAction;
  chapter: number;
  toChapter?: number | null;
  anchorNodeId?: string | null;
  candidateId?: string | null;
  outlineSessionId?: string | null;
  ideaId?: string | null;
  instruction?: string | null;
  pid?: number | null;
  recoverable?: boolean;
  recoveryOf?: string | null;
  recoveredBy?: string | null;
  attempt?: number;
  status: AiChapterJobStatus;
  stage: string;
  message: string;
  model?: string | null;
  numCtx?: number | null;
  latestUsage?: AiRequestUsage | null;
  requests?: AiRequestUsage[];
  createdAt: string;
  startedAt?: string | null;
  updatedAt: string;
  completedAt?: string | null;
  rollbackAvailable?: boolean;
  rolledBackAt?: string | null;
  result?: JsonValue;
  error?: { code?: string; message: string; details?: JsonValue } | null;
};
