import { HttpException, PreconditionFailedException } from '@nestjs/common';

// Session rule waiver: rules NovelOS can check but the author may choose to
// skip. Without a live `workflow.rule_waiver` grant a violation is not saved;
// the AI must ask the author once, or satisfy the rule. Mandatory rules
// (permissions, versions, evidence integrity, security) never appear here.
// IDs refer to docs/technical/RULE_PLACEMENT_AUDIT.md.

export const RULE_WAIVER_PERMISSION = 'workflow.rule_waiver' as const;

const OUTLINE_RULES: Record<string, string> = {
  REFINEMENT_LINEAGE_MISSING: 'A19',
  REFINEMENT_PARENT_UNRESOLVED: 'A20',
  REFINEMENT_UNIT_LINEAGE_MISSING: 'A21',
  CHAPTER_MAP_SOURCE_OUTLINE_REQUIRED: 'A22',
  CHAPTER_MAP_SOURCE_AMBIGUOUS: 'A22',
  CHAPTER_MAP_SOURCE_STALE: 'A22',
  CHAPTER_MAP_SOURCE_ANCESTRY_MISMATCH: 'A22',
  OUTLINE_NOT_READY_FOR_CHAPTER_MAP: 'A22',
  INVALID_REFINEMENT_LEVEL: 'A22',
  OUTLINE_DOCUMENT_ROLE_MISMATCH: 'A23',
  OUTLINE_RESOLUTION_OVERFLOW: 'A23',
  MAJOR_EVENT_OWNER_NOT_VERIFIED: 'A24',
  CANON_COVERAGE_INCOMPLETE: 'A24',
  CANON_COVERAGE_STALE: 'A24',
  CANON_COVERAGE_UNVERIFIED: 'A24',
  CANON_ROUTING_SOURCE_NOT_FOUND: 'A24',
  CANON_ROUTING_NOT_READ: 'A24',
  GRAPH_REQUIRED_OWNER_NOT_READ: 'A24',
  GRAPH_REQUIRED_OWNER_NOT_INDEXED: 'A24',
  RETRIEVABLE_GAP: 'A24',
  GRAPH_REFERENCE_NOT_FOUND: 'A25',
  GRAPH_REFERENCE_INACTIVE: 'A25',
  GRAPH_REFERENCE_INVALID: 'A25',
  GRAPH_REFERENCE_OWNER_NOT_FOUND: 'A25',
  GRAPH_REFERENCE_OWNER_AMBIGUOUS: 'A25',
  OUTLINE_REFERENCE_UNVERIFIED: 'A25',
  REFERENCE_UNVERIFIED: 'A25',
};

export type CreativeStep =
  | 'SKILLS'
  | 'OUTLINE'
  | 'CRITIC_REVISER'
  | 'WORLD_DELTA';

export type RuleIssue = {
  ruleId: string;
  code: string;
  message: string;
  fix: string;
  skippedStep?: CreativeStep;
};

export type RuleWaiverStatus = {
  available: boolean;
  active: boolean;
  expiresAt?: string;
};

export function outlineRuleIssues(warnings: unknown): RuleIssue[] {
  if (!Array.isArray(warnings)) return [];
  return warnings.flatMap((warning) => {
    if (!isRecord(warning) || typeof warning.code !== 'string') return [];
    const ruleId = OUTLINE_RULES[warning.code];
    if (!ruleId) return [];
    return [
      {
        ruleId,
        code: warning.code,
        message: stringOr(warning.message, warning.code),
        fix: stringOr(
          warning.requiredNextAction,
          'Read the exact current owner and update the proposal.',
        ),
      },
    ];
  });
}

// Chapter rules already have a per-chapter waiver: authorDirection.skippedSteps.
export function chapterRuleIssue(error: unknown): RuleIssue | null {
  if (!(error instanceof HttpException)) return null;
  const response = error.getResponse();
  if (!isRecord(response) || typeof response.code !== 'string') return null;
  const message = stringOr(response.message, error.message);
  if (response.code === 'AI_WORLD_DELTA_REQUIRED')
    return {
      ruleId: 'A10',
      code: response.code,
      message,
      fix: 'Derive worldDelta from the final prose and include it.',
      skippedStep: 'WORLD_DELTA',
    };
  if (
    response.code === 'VALIDATION_ERROR' &&
    message.startsWith('AI prose requires Critic diagnosis evidence')
  )
    return {
      ruleId: 'A12',
      code: 'PROSE_REVIEW_REQUIRED',
      message,
      fix: 'Run a real Critic diagnosis and include proseReview with finalCritic.',
      skippedStep: 'CRITIC_REVISER',
    };
  if (
    response.code === 'INVALID_CHAPTER_OUTLINE_LINEAGE' ||
    response.code === 'OUTLINE_DOCUMENT_ROLE_MISMATCH'
  )
    return {
      ruleId: 'A13',
      code: response.code,
      message,
      fix: 'Use stableIds from the current approved chapter map, or create and approve the missing chapter-map branch first.',
      skippedStep: 'OUTLINE',
    };
  return null;
}

export function skillReadRuleIssue(details: unknown): RuleIssue {
  const missing =
    isRecord(details) && Array.isArray(details.missingSkillIds)
      ? details.missingSkillIds.filter(
          (id): id is string => typeof id === 'string',
        )
      : [];
  return {
    ruleId: 'A16',
    code: 'SKILL_NOT_LOADED',
    message: missing.length
      ? `Routed skills were not read with getStorySkill in this session: ${missing.join(', ')}.`
      : 'Routed skill reads cannot be verified without a chat session.',
    fix: 'Call getStorySkill for each routed skillId (see skillRouting) before saving.',
    skippedStep: 'SKILLS',
  };
}

export function authorConfirmationRequired(
  issues: RuleIssue[],
  waiver: RuleWaiverStatus,
): HttpException {
  const steps = [
    ...new Set(
      issues.flatMap((issue) => (issue.skippedStep ? [issue.skippedStep] : [])),
    ),
  ];
  const summary = issues
    .map((issue) => `${issue.ruleId} ${issue.code}: ${issue.fix}`)
    .join(' | ');
  return new PreconditionFailedException({
    code: 'AUTHOR_CONFIRMATION_REQUIRED',
    message: `Not saved. NovelOS rules are not satisfied: ${summary}. Fix each issue (find or create the missing data) and retry, or ask the author once whether to skip NovelOS rules for this session.`,
    details: {
      issues,
      ruleWaiver: {
        permission: RULE_WAIVER_PERMISSION,
        ...waiver,
        ifAuthorAgrees: waiver.available
          ? `Call grant_author_action_permission with permission ${RULE_WAIVER_PERMISSION}, then retry the same call.`
          : steps.length
            ? `No chat session is available for a session waiver; retry with authorDirection.skippedSteps ${JSON.stringify(steps)} and the author's instruction.`
            : 'No chat session is available for a session waiver; the rules must be satisfied.',
        ifAuthorDeclines:
          'Do not save yet. Resolve every issue: read or search the exact owners, or create the missing outline/canon proposal, then retry.',
      },
    },
  });
}

function stringOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value ? value : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
