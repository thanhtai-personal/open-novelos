export const MINIMUM_AI_CRITIC_REVISER_CYCLES: number;
export const DEFAULT_AI_MAX_REVISION_PASSES: number;
export const MAX_AI_REVISION_PASSES: number;
export function maxAiCriticReviserPasses(configuredValue?: unknown): number;
export function requiredAiCriticReviserCycles(configuredValue?: unknown): number;
export function needsAiProseRevision(critic?: {
  pass?: boolean; severity?: string; issues?: unknown[];
} | null): boolean;

export type AiProseReviewCycleEvidence = {
  criticMode: "DIAGNOSE";
  reviserMode: "REWRITE";
  inputVersion: string;
  outputVersion: string;
  diagnosisSummary: string;
  rewriteApplied: true;
};

export function proseReviewCycleEvidence(input?: {
  cycle?: number;
  critic?: {
    pass?: boolean;
    issues?: unknown[];
    strengths?: unknown[];
  };
}): AiProseReviewCycleEvidence;
