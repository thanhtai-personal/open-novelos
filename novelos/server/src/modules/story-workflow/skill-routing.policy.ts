import type { AiStoryWorkflowStep } from '@server/root/modules/story-workflow/ai-story-workflow.policy';

// MCP skill checks are universal NovelOS capabilities, never GPT-only adapters.
export type SkillRoutingRequirement = 'STORY_CRAFT';

export type RequiredSkillPolicy = {
  canonicalName: string;
  sourceRef: string;
  requirement: SkillRoutingRequirement;
  step?: AiStoryWorkflowStep;
};

const SKILLS = {
  livingOutline: {
    canonicalName: 'novelos-living-outline-generation',
    sourceRef: '@novelos/skills/living-outline-generation/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  outlineEngineering: {
    canonicalName: 'novelos-outline-engineering',
    sourceRef: '@novelos/skills/outline-engineering/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  graphNodeModeling: {
    canonicalName: 'novelos-graph-node-modeling',
    sourceRef: '@novelos/skills/story-graph-node-modeling/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  graphEdgeModeling: {
    canonicalName: 'novelos-graph-edge-modeling',
    sourceRef: '@novelos/skills/story-graph-edge-modeling/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  graphIntegrityAudit: {
    canonicalName: 'novelos-graph-integrity-audit',
    sourceRef: '@novelos/skills/story-graph-integrity-audit/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  projectSourceManagement: {
    canonicalName: 'novelos-project-source-management',
    sourceRef: '@novelos/skills/project-source-management/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  readerChapterPackaging: {
    canonicalName: 'novelos-reader-chapter-packaging',
    sourceRef: '@novelos/skills/reader-chapter-packaging/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  vietnameseNativeProse: {
    canonicalName: 'novelos-vietnamese-native-prose',
    sourceRef: '@novelos/skills/vietnamese-native-prose/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  novelWriting: {
    canonicalName: 'novelos-novel-writing',
    sourceRef: '@novelos/skills/novel-writing/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  selectiveDescription: {
    canonicalName: 'description-atmosphere',
    sourceRef: '@novelos/skills/description-atmosphere/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  scenePlanning: {
    canonicalName: 'novelos-scene-beat-planning',
    sourceRef: '@novelos/skills/scene-beat-planning/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  fictionCritic: {
    canonicalName: 'novelos-fiction-critic',
    sourceRef: '@novelos/skills/fiction-critic/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  proseReviser: {
    canonicalName: 'novelos-prose-editing-rewrite',
    sourceRef: '@novelos/skills/prose-editing-rewrite/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
  writingEval: {
    canonicalName: 'novelos-writing-evaluation-memory',
    sourceRef: '@novelos/skills/writing-evaluation-memory/SKILL.md',
    requirement: 'STORY_CRAFT',
  },
} as const satisfies Record<string, RequiredSkillPolicy>;

const OUTLINE_OPERATION_SKILLS: RequiredSkillPolicy[] = [
  SKILLS.outlineEngineering,
];
// Only mutation/validation operations need graph authoring capabilities.
const OUTLINE_WRITE_SKILLS: RequiredSkillPolicy[] = [
  ...OUTLINE_OPERATION_SKILLS,
  SKILLS.graphNodeModeling,
  SKILLS.graphEdgeModeling,
  SKILLS.graphIntegrityAudit,
];
const CHAPTER_OPERATION_SKILLS: RequiredSkillPolicy[] = [
  SKILLS.novelWriting,
  SKILLS.selectiveDescription,
];

const OPERATION_SKILLS: Readonly<
  Record<string, readonly RequiredSkillPolicy[]>
> = {
  prepareOutlineContext: OUTLINE_OPERATION_SKILLS,
  getActiveOutline: OUTLINE_OPERATION_SKILLS,
  getOutlineRefinementChildren: OUTLINE_OPERATION_SKILLS,
  validateOutlineCandidate: OUTLINE_WRITE_SKILLS,
  createOutlineProposal: OUTLINE_WRITE_SKILLS,
  getRecentManuscript: CHAPTER_OPERATION_SKILLS,
  createChapterDraft: CHAPTER_OPERATION_SKILLS,
  settleChapterWorldState: [SKILLS.projectSourceManagement],
  // Permission and deletion are governed by MCP server policy, not a GPT skill.
  workflowPermission: [],
  softDeleteStoryRecord: [],
};

const WORKFLOW_STEP_SKILLS: Partial<
  Record<AiStoryWorkflowStep, RequiredSkillPolicy>
> = {
  LOAD_LIVING_OUTLINE_SKILL: SKILLS.livingOutline,
  LOAD_OUTLINE_ENGINEERING_SKILL: SKILLS.outlineEngineering,
  LOAD_NOVEL_WRITING_SKILL: SKILLS.novelWriting,
};

export function requiredSkillPoliciesForOperation(
  operation: string,
  payload: Record<string, unknown>,
  response?: unknown,
): RequiredSkillPolicy[] {
  const authorDirection = payload.authorDirection;
  if (
    (operation === 'createChapterDraft' ||
      operation === 'createRevision' ||
      operation === 'prepareStoryContext') &&
    !(
      operation === 'createRevision' &&
      stringValue(payload.targetDocumentType).toUpperCase().includes('OUTLINE')
    ) &&
    !(
      operation === 'prepareStoryContext' &&
      /outline|chapter_list|chapter_map/iu.test(stringValue(payload.taskType))
    ) &&
    isRecord(authorDirection) &&
    Array.isArray(authorDirection.skippedSteps) &&
    authorDirection.skippedSteps.includes('SKILLS')
  )
    return [];
  if (operation === 'createChapterDraft')
    return chapterWriteSkills(payload, response);
  if (operation === 'prepareStoryContext') {
    const task = normalize(
      `${stringValue(payload.taskType)} ${stringValue(payload.targetDocumentType)}`,
    );
    if (
      /(?:outline|chapter_list|chapter_map|concept|idea|l[1-7])/u.test(task)
    ) {
      return withVietnameseCraft(OUTLINE_OPERATION_SKILLS, payload, response);
    }
    if (/(?:write|chapter|scene|prose|continue|rewrite|revision)/u.test(task)) {
      return chapterWriteSkills(payload, response);
    }
  }
  if (operation === 'getStoryDocument' && isRecord(response)) {
    const documentType = stringValue(response.type).toUpperCase();
    if (documentType.includes('OUTLINE')) return [...OUTLINE_OPERATION_SKILLS];
    if (documentType === 'CHAPTER')
      return withVietnameseCraft(CHAPTER_OPERATION_SKILLS, payload, response);
  }
  if (operation === 'createRevision') {
    const target = stringValue(payload.targetDocumentType).toUpperCase();
    return target.includes('OUTLINE')
      ? withVietnameseCraft(OUTLINE_WRITE_SKILLS, payload, response)
      : chapterWriteSkills(payload, response);
  }
  if (
    operation === 'dispatchGptTask' &&
    stringValue(payload.type) === 'REVIEW_CHAPTER_CONCEPT_BANK'
  ) {
    return [SKILLS.readerChapterPackaging];
  }
  if (
    operation === 'prepareOutlineContext' ||
    operation === 'validateOutlineCandidate' ||
    operation === 'createOutlineProposal'
  ) {
    return withVietnameseCraft(
      OPERATION_SKILLS[operation] ?? [],
      payload,
      response,
    );
  }
  return [...(OPERATION_SKILLS[operation] ?? [])];
}

function chapterWriteSkills(
  payload: Record<string, unknown>,
  response?: unknown,
): RequiredSkillPolicy[] {
  const direction = isRecord(payload.authorDirection)
    ? payload.authorDirection
    : null;
  const skipped = new Set(
    Array.isArray(direction?.skippedSteps) ? direction.skippedSteps : [],
  );
  return withVietnameseCraft(
    [
      ...(!skipped.has('SCENE_PLAN') ? [SKILLS.scenePlanning] : []),
      SKILLS.novelWriting,
      SKILLS.selectiveDescription,
      ...(!skipped.has('CRITIC_REVISER')
        ? [SKILLS.fictionCritic, SKILLS.proseReviser]
        : []),
      ...(!skipped.has('WRITING_EVAL') ? [SKILLS.writingEval] : []),
    ],
    payload,
    response,
  );
}

export function requiredSkillPoliciesForWorkflowSteps(
  steps: readonly string[],
): RequiredSkillPolicy[] {
  return steps.flatMap((rawStep) => {
    const step = rawStep as AiStoryWorkflowStep;
    const policy = WORKFLOW_STEP_SKILLS[step];
    return policy ? [{ ...policy, step }] : [];
  });
}

/**
 * Vietnamese prose and human-facing outline work must load its language craft.
 * The optional UI composition hint alone is insufficient:
 * MCP clients may act on requiredSkillChecks without loading optional hints.
 * Keep unrelated English projects unchanged.
 */
function withVietnameseCraft(
  skills: readonly RequiredSkillPolicy[],
  payload: Record<string, unknown>,
  response?: unknown,
): RequiredSkillPolicy[] {
  const output = isRecord(response) ? response : {};
  const language = stringValue(
    payload.outputLanguage ||
      payload.conversationLanguage ||
      output.outputLanguage,
  )
    .trim()
    .toLowerCase();
  const text = [
    payload.contentMd,
    payload.title,
    payload.query,
    payload.scope,
    payload.proposedContentMd,
  ]
    .filter((value): value is string => typeof value === 'string')
    .join(' ');
  const isVietnamese = language
    ? /^(?:vi|vietnamese)(?:$|[-_])/u.test(language)
    : /[\u00c0-\u024f\u1e00-\u1eff]/u.test(text);
  // The last skill able to mutate Vietnamese content is never rehydrated
  // into Writer/Critic/Reviser; it is a final-stage capability only.
  const base = skills.filter(
    (row) => row.canonicalName !== SKILLS.vietnameseNativeProse.canonicalName,
  );
  return isVietnamese ? [...base, SKILLS.vietnameseNativeProse] : [...base];
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('en-US')
    .replace(/[^a-z0-9]+/gu, '_');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}
