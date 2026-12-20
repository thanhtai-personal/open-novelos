import { createHash } from 'node:crypto';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  validateOutlineDocumentRole,
  validateOutlineResolution,
} from '@server/root/modules/story-workflow/outline-semantic-structure.util';

export type NodeSkillDeclaration = {
  stableId: string;
  skillId: string;
  version: number;
  usageStage: 'GENERATION' | 'REVISION' | 'CRITIQUE' | 'VALIDATION';
  appliedReported?: boolean;
};

export type NodeSkillProvenance = {
  stableId: string;
  skillId: string;
  skillName: string;
  skillVersion: number;
  skillScope: string;
  usageStage: NodeSkillDeclaration['usageStage'];
  usageStatus: 'LOADED' | 'APPLIED_REPORTED' | 'EXECUTED';
  evidenceRef: string | null;
  runId: string;
  usedAt: string;
  evidence?: Record<string, unknown> | null;
};

export function planOutlineSkillProvenance(input: {
  unitIds: string[];
  declarations: NodeSkillDeclaration[];
  skills: Array<{
    id: string;
    name: string;
    version: number;
    resource_scope: string;
  }>;
  reads: Array<{ skill_id: string; skill_version: number; read_at: string }>;
  readScope?: {
    projectId: string;
    userId: string;
    oauthClientId: string;
    chatSessionHash: string;
  };
  runId: string;
  now?: string;
}): NodeSkillProvenance[] {
  const unitIds = new Set(input.unitIds);
  const skillByKey = new Map(
    input.skills.map((skill) => [`${skill.id}:${skill.version}`, skill]),
  );
  const readByKey = new Map(
    input.reads.map((read) => [`${read.skill_id}:${read.skill_version}`, read]),
  );
  const seen = new Set<string>();
  const rows: NodeSkillProvenance[] = [];
  for (const declaration of input.declarations) {
    const skillKey = `${declaration.skillId}:${declaration.version}`;
    const declarationKey = `${declaration.stableId}:${skillKey}:${declaration.usageStage}`;
    const skill = skillByKey.get(skillKey);
    if (
      !unitIds.has(declaration.stableId) ||
      !skill ||
      seen.has(declarationKey)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Node skill provenance must name one existing outline unit and an exact visible skill version without duplicates',
      );
    }
    seen.add(declarationKey);
    const common = {
      stableId: declaration.stableId,
      skillId: skill.id,
      skillName: skill.name,
      skillVersion: skill.version,
      skillScope: skill.resource_scope,
      usageStage: declaration.usageStage,
      runId: input.runId,
    };
    const read = readByKey.get(skillKey);
    if (read && input.readScope) {
      const receiptKey = createHash('sha256')
        .update(
          JSON.stringify({
            ...input.readScope,
            skillId: skill.id,
            skillVersion: skill.version,
          }),
        )
        .digest('hex');
      rows.push({
        ...common,
        usageStatus: 'LOADED',
        evidenceRef: `author_mcp_skill_reads:${receiptKey}`,
        evidence: {
          source: 'author_mcp_skill_reads',
          readAt: read.read_at,
          receiptKey,
        },
        usedAt: read.read_at,
      });
    }
    if (declaration.appliedReported)
      rows.push({
        ...common,
        usageStatus: 'APPLIED_REPORTED',
        evidenceRef: null,
        usedAt: input.now ?? new Date().toISOString(),
      });
  }
  return rows;
}

/** A narrow, server-run structural check for the versioned outline skill. */
export function executeOutlineEngineeringChecks(input: {
  declarations: NodeSkillDeclaration[];
  skills: Array<{
    id: string;
    name: string;
    version: number;
    resource_scope: string;
  }>;
  runId: string;
  documentType: string;
  resolutionLevel: number;
  units: Record<string, unknown>[];
}): NodeSkillProvenance[] {
  const skillByKey = new Map(
    input.skills.map((skill) => [`${skill.id}:${skill.version}`, skill]),
  );
  const unitById = new Map(input.units.map((unit) => [unit.stableId, unit]));
  return input.declarations.flatMap((declaration) => {
    if (declaration.usageStage !== 'VALIDATION') return [];
    const skill = skillByKey.get(
      `${declaration.skillId}:${declaration.version}`,
    );
    const unit = unitById.get(declaration.stableId);
    if (!skill || skill.name !== 'novelos-outline-engineering' || !unit)
      return [];
    const roleIssue = validateOutlineDocumentRole(input.documentType, [unit]);
    const resolutionIssue = validateOutlineResolution(input.resolutionLevel, [
      unit,
    ]);
    const evidence = {
      validator: 'outline-engineering-structure-v1',
      checkedUnitStableId: declaration.stableId,
      checks: ['validateOutlineDocumentRole', 'validateOutlineResolution'],
      issueCodes: [roleIssue?.code, resolutionIssue?.code].filter(Boolean),
      unitDigest: createHash('sha256')
        .update(JSON.stringify(unit))
        .digest('hex'),
    };
    return [
      {
        stableId: declaration.stableId,
        skillId: skill.id,
        skillName: skill.name,
        skillVersion: skill.version,
        skillScope: skill.resource_scope,
        usageStage: declaration.usageStage,
        usageStatus: 'EXECUTED' as const,
        evidenceRef: `outline-check:${createHash('sha256')
          .update(`${input.runId}:${JSON.stringify(evidence)}`)
          .digest('hex')}`,
        evidence,
        runId: input.runId,
        usedAt: new Date().toISOString(),
      },
    ];
  });
}
