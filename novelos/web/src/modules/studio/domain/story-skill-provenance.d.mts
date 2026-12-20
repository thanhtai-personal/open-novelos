export type NodeSkillProvenance = {
  skillId: string;
  skillName: string;
  skillVersion: number;
  skillScope: string;
  usageStage: 'GENERATION' | 'REVISION' | 'CRITIQUE' | 'VALIDATION';
  usageStatus: 'LOADED' | 'APPLIED_REPORTED' | 'EXECUTED';
  evidenceRef: string | null;
  evidence?: Record<string, unknown> | null;
  runId: string;
  nodeId: string;
  contentVersionId: string;
  usedAt: string;
};

export function currentNodeSkillProvenance(node: unknown): NodeSkillProvenance[];
export function currentNodeSkillCount(node: unknown): number;
