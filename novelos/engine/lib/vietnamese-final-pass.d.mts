export type VietnameseFinalPassInput = {
  before: string;
  proposed?: string;
  language?: string;
  lockedTerms?: string[];
  sourceVersion?: string;
  expectedSourceVersion?: string;
  allowAuthorSkip?: boolean;
};

export type VietnameseFinalPassEvidence = {
  stage: string;
  mode: string;
  status: 'APPLIED' | 'NO_MATERIAL_CHANGE' | 'SKIPPED' | 'ROLLED_BACK';
  inputHash: string;
  outputHash: string;
  sourceVersion: string | null;
  no_material_change: boolean;
  changeSummary: string;
  semanticInvariantsChecked: string[];
  semanticEquivalence: string;
  changedSpans: Array<{ beforeHash: string; afterHash: string }>;
  rejectedCandidateHash?: string;
  rollbackReason?: string;
};

export function applyVietnameseFinalPass(input: VietnameseFinalPassInput): {
  prose: string;
  evidence: VietnameseFinalPassEvidence;
};

export function finalizeProseWithRollback(input: VietnameseFinalPassInput): {
  prose: string;
  evidence: VietnameseFinalPassEvidence;
  rolledBack: boolean;
  reason?: string;
};
