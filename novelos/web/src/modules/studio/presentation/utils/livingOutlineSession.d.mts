export type LivingOutlineEvaluation = {
  characterTruth: number;
  agency: number;
  worldAutonomy: number;
  causalDensity: number;
  readerPull: number;
  surpriseInevitability: number;
  progressionIntegrity: number;
  longTermGenerativity: number;
  residueQuality: number;
  canonSafety: number;
};

export type LivingOutlineVector = {
  id: string;
  label: string;
  actor: string;
  desire: string;
  pressure: string;
  capability: string;
  unresolvedConsequence: string;
  independentAction: string;
};

export type LivingOutlineCandidate = {
  id: string;
  title: string;
  causalGeometry: string;
  story: string;
  vectorIds: string[];
  independentInitiative: boolean;
  decisiveChoice: string;
  price: string;
  carryover: string;
  readerPull: string;
  residue: string;
  progressionPath: string;
  canonSafety: string;
  structuralDifference: string;
  evaluation: LivingOutlineEvaluation;
};

export type LivingOutlineSession = {
  schemaVersion: "living-outline/v1";
  sessionId: string;
  status: "CANDIDATES_READY" | "ROUTE_SELECTED" | "ENGINEERING_REVIEW" | "APPROVED_TO_SOURCE";
  canonStatus: "NON_CANON" | "SOURCE_PROPOSAL_APPROVED";
  anchorNodeId: string;
  targetHorizon: string;
  currentCausalState: string;
  liveVectors: LivingOutlineVector[];
  candidates: LivingOutlineCandidate[];
  recommendedCandidateId: string;
  selectionReason: string;
  intentionalResidues: string[];
  selectedCandidateId: string | null;
  createdAt: string;
  updatedAt: string;
};

export function latestLivingOutlineSession(jobs: Array<{ status?: string; createdAt?: string; result?: unknown }>): LivingOutlineSession | null;
export function candidateAverageScore(evaluation: LivingOutlineEvaluation): number;
