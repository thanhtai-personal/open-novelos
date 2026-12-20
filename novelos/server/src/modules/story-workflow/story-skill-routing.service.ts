import { Injectable } from '@nestjs/common';
import {
  StoryResourcesDataAccess,
  type SkillCatalogRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  requiredSkillPoliciesForOperation,
  requiredSkillPoliciesForWorkflowSteps,
  type RequiredSkillPolicy,
  type SkillRoutingRequirement,
} from '@server/root/modules/story-workflow/skill-routing.policy';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import { builtInGlobalChapterSkill } from '@server/root/modules/story-workflow/builtin-chapter-skill-catalog';
import { NOVELOS_AI_USE_POLICY } from '@server/root/modules/story-workflow/ai-protected-internals.policy';

export type SkillRoutingMetadata = {
  skillId: string;
  version: number;
  sourceRef: string;
  requirement: SkillRoutingRequirement;
};

export type RequiredSkillCheck = SkillRoutingMetadata & {
  step: string;
  operation: 'getStorySkill';
};

type SkillReadSession = {
  projectId: string;
  userId: string;
  oauthClientId: string;
  chatSessionHash: string;
};

type AttachOperationRoutingInput = {
  projectId: string;
  ownerUserId: string | null;
  operation: string;
  payload: Record<string, unknown>;
  response: unknown;
};

@Injectable()
export class StorySkillRoutingService {
  constructor(private readonly resources: StoryResourcesDataAccess) {}

  async recordSkillRead(
    session: SkillReadSession,
    skill: { id: string; version: number },
  ) {
    await this.resources.recordSkillRead({
      ...session,
      skillId: skill.id,
      skillVersion: skill.version,
    });
  }

  async assertSkillsRead(
    session: SkillReadSession | null,
    required: SkillRoutingMetadata[],
  ) {
    if (!required.length) return;
    const reads = session
      ? await this.resources.listRecentSkillReads(session)
      : [];
    const readKeys = new Set(
      reads.map((row) => `${row.skill_id}:${row.skill_version}`),
    );
    const missing = required.filter(
      (skill) => !readKeys.has(`${skill.skillId}:${skill.version}`),
    );
    if (missing.length) {
      throw storyError(
        'STORY_SKILL_READ_REQUIRED',
        'The required ACTIVE skills are available, but their main instructions were not read in this MCP conversation.',
        {
          reason: 'SKILL_NOT_READ_IN_CONVERSATION',
          missingSkillIds: missing.map((skill) => skill.skillId),
          skillRouting: missing,
          requiredNextAction:
            'Call getStorySkill (without referencePath) for relevant later work. A read receipt does not prove the creative step was performed.',
        },
      );
    }
  }

  async attachOperationRouting(input: AttachOperationRoutingInput) {
    if (!isRecord(input.response)) return input.response;
    const protectedResponse: Record<string, unknown> = {
      ...input.response,
      aiUsePolicy: NOVELOS_AI_USE_POLICY,
    };

    const workflow = isRecord(protectedResponse.aiWorkflow)
      ? protectedResponse.aiWorkflow
      : null;
    const steps = Array.isArray(workflow?.requiredSteps)
      ? workflow.requiredSteps.filter(
          (step: unknown): step is string => typeof step === 'string',
        )
      : [];
    const operationPolicies = requiredSkillPoliciesForOperation(
      input.operation,
      input.payload,
      input.response,
    );
    const direction = isRecord(input.payload.authorDirection)
      ? input.payload.authorDirection
      : null;
    const skipSkills =
      direction &&
      Array.isArray(direction.skippedSteps) &&
      direction.skippedSteps.includes('SKILLS') &&
      (input.operation === 'createChapterDraft' ||
        input.operation === 'createRevision' ||
        input.operation === 'prepareStoryContext') &&
      !(
        input.operation === 'createRevision' &&
        typeof input.payload.targetDocumentType === 'string' &&
        input.payload.targetDocumentType.includes('OUTLINE')
      );
    const workflowPolicies = skipSkills
      ? []
      : requiredSkillPoliciesForWorkflowSteps(steps);
    const policies = finalCraftLast(
      deduplicatePolicies([...operationPolicies, ...workflowPolicies]),
    );
    if (!policies.length) {
      const catalog = projectTaskType(
        input.operation,
        input.payload,
        input.response,
      ).length
        ? await this.resources.listSkillCatalog(
            input.projectId,
            input.ownerUserId,
          )
        : [];
      const projectRouting = resolveProjectSkills(
        catalog,
        input.projectId,
        input.operation,
        input.payload,
        input.response,
      );
      const optionalReverse = optionalReverseSkills(catalog, input.payload);
      const skillRouting = [...projectRouting, ...optionalReverse];
      return {
        ...protectedResponse,
        skillRouting,
        skillOrchestration: routingEvidence(skillRouting),
        ...(workflow
          ? {
              aiWorkflow: {
                ...workflow,
                requiredSkillChecks: skillRouting.map((skill) => ({
                  ...skill,
                  step: 'BEFORE_USING_OPERATOR_RESPONSE',
                  operation: 'getStorySkill' as const,
                })),
              },
            }
          : {}),
      };
    }

    let catalog = await this.resources.listSkillCatalog(
      input.projectId,
      input.ownerUserId,
    );
    // Only recover the three known, checked-in GLOBAL chapter sources.
    // If a GLOBAL record already exists (including inactive or malformed),
    // preserve the explicit catalog state and its existing error diagnostics.
    // The API performs this recovery via its own normal connection: neither
    // the MCP caller nor a GitHub integration needs database credentials.
    const absentSlugs = [
      ...new Set(
        policies
          .filter((policy) => builtInGlobalChapterSkill(policy.canonicalName))
          .filter(
            (policy) =>
              !catalog.some(
                (row) =>
                  row.resource_scope === 'GLOBAL' &&
                  row.name === policy.canonicalName,
              ),
          )
          .map((policy) => policy.canonicalName),
      ),
    ];
    for (const slug of absentSlugs) {
      await this.resources.restoreMissingBuiltInGlobalChapterSkill(slug);
    }
    // Re-read even if another concurrent MCP request completed the insert.
    if (absentSlugs.length) {
      catalog = await this.resources.listSkillCatalog(
        input.projectId,
        input.ownerUserId,
      );
    }
    const skillWarnings: Array<Record<string, unknown>> = [];
    const resolved = policies.flatMap((policy) => {
      const routing = this.resolveActiveSkill(catalog, policy);
      if (!routing) {
        const missing = this.requiredSkillNotFound(policy, catalog);
        const payload = missing.getResponse();
        skillWarnings.push({
          code: 'SKILL_NOT_FOUND',
          severity: 'WARNING',
          message: missing.message,
          ...(isRecord(payload) ? { details: payload.details } : {}),
        });
        return [];
      }
      return [{ policy, routing }];
    });
    // PROJECT guidance is additive and loaded first; GLOBAL craft remains suggested.
    // This order applies to every MCP client, not only to the GPT plugin.
    const projectRouting = resolveProjectSkills(
      catalog,
      input.projectId,
      input.operation,
      input.payload,
      input.response,
    );
    const optionalReverse = optionalReverseSkills(catalog, input.payload);
    const requiredSkillChecks: RequiredSkillCheck[] = [
      ...projectRouting.map((routing) => ({
        step: 'BEFORE_USING_OPERATOR_RESPONSE',
        ...routing,
        operation: 'getStorySkill' as const,
      })),
      ...optionalReverse.map((routing) => ({
        step: 'BEFORE_USING_OPERATOR_RESPONSE',
        ...routing,
        operation: 'getStorySkill' as const,
      })),
      ...resolved.map(({ policy, routing }) => ({
        step: policy.step ?? 'BEFORE_USING_OPERATOR_RESPONSE',
        ...routing,
        operation: 'getStorySkill' as const,
      })),
    ];

    return {
      ...protectedResponse,
      ...(skillWarnings.length
        ? {
            warnings: [
              ...(Array.isArray(protectedResponse.warnings)
                ? protectedResponse.warnings
                : []),
              ...skillWarnings,
            ],
          }
        : {}),
      skillRouting: [
        ...projectRouting,
        ...optionalReverse,
        ...resolved.map(({ routing }) => routing),
      ],
      skillOrchestration: routingEvidence([
        ...projectRouting,
        ...optionalReverse,
        ...resolved.map(({ routing }) => routing),
      ]),
      ...(workflow
        ? {
            aiWorkflow: {
              ...workflow,
              requiredSkillChecks,
            },
          }
        : {}),
    };
  }

  private resolveActiveSkill(
    catalog: SkillCatalogRow[],
    policy: RequiredSkillPolicy,
  ): SkillRoutingMetadata | null {
    // GLOBAL craft must never be shadowed by a project-local skill
    // with the same name, nor confused with an installed ChatGPT adapter.
    const candidates = catalog
      .filter((row) => row.resource_scope === 'GLOBAL')
      .filter((row) => row.status === 'ACTIVE')
      .filter((row) => row.name === policy.canonicalName)
      .filter((row) => matchesCanonicalSourceRef(row.source_ref, policy))
      .filter(
        (row) =>
          isUuid(row.id) && Number.isInteger(row.version) && row.version > 0,
      )
      .sort((left, right) => right.version - left.version);
    const skill = candidates[0];
    if (!skill?.source_ref) return null;
    return {
      skillId: skill.id,
      version: skill.version,
      sourceRef: skill.source_ref,
      requirement: policy.requirement,
    };
  }

  private requiredSkillNotFound(
    policy: RequiredSkillPolicy,
    catalog: SkillCatalogRow[],
  ) {
    const candidates = catalog.filter(
      (row) =>
        row.resource_scope === 'GLOBAL' && row.name === policy.canonicalName,
    );
    const active = candidates.filter((row) => row.status === 'ACTIVE');
    const matchingSource = active.filter((row) =>
      matchesCanonicalSourceRef(row.source_ref, policy),
    );
    const reason = !candidates.length
      ? 'GLOBAL_SKILL_NOT_SYNCED'
      : !active.length
        ? 'GLOBAL_SKILL_INACTIVE'
        : !matchingSource.length
          ? 'GLOBAL_SKILL_SOURCE_MISMATCH'
          : 'GLOBAL_SKILL_CATALOG_INVALID';
    const action =
      !candidates.length || !active.length
        ? 'Synchronize/publish the named GLOBAL craft skill for future tasks. Keep the saved artifact and review its diagnostics.'
        : !matchingSource.length
          ? 'Repair the GLOBAL skill catalog source_ref via normal resource synchronization. Keep the saved artifact.'
          : 'Repair the GLOBAL skill catalog UUID/version metadata. Keep the saved artifact.';
    return storyError(
      'SKILL_NOT_FOUND',
      `Required GLOBAL STORY_CRAFT skill ${policy.canonicalName} cannot be routed (${reason}).`,
      {
        reason,
        canonicalName: policy.canonicalName,
        expectedSourceRef: policy.sourceRef,
        requirement: policy.requirement,
        observedStatuses: [...new Set(candidates.map((row) => row.status))],
        requiredNextAction: action,
      },
    );
  }
}

function stringField(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalReverseSkills(
  catalog: SkillCatalogRow[],
  payload: Record<string, unknown>,
): SkillRoutingMetadata[] {
  if (!/reverse|import/iu.test(stringField(payload.taskType))) return [];
  return catalog
    .filter(
      (row) =>
        row.resource_scope === 'GLOBAL' &&
        row.name === 'novelos-reverse-story-engineering' &&
        row.status === 'ACTIVE' &&
        isUuid(row.id) &&
        Number.isInteger(row.version) &&
        row.version > 0,
    )
    .sort((left, right) => right.version - left.version)
    .slice(0, 1)
    .map((row) => ({
      skillId: row.id,
      version: row.version,
      sourceRef:
        row.source_ref ?? '@novelos/skills/reverse-story-engineering/SKILL.md',
      requirement: 'STORY_CRAFT' as const,
    }));
}

/** Active, project-scoped skills are added before GLOBAL craft without replacing it. */
function resolveProjectSkills(
  catalog: SkillCatalogRow[],
  projectId: string,
  operation: string,
  payload: Record<string, unknown>,
  response: unknown,
): SkillRoutingMetadata[] {
  const taskTypes = projectTaskType(operation, payload, response);
  if (!taskTypes.length) return [];
  const contextText = [payload.query, payload.scope, payload.title]
    .filter((value): value is string => typeof value === 'string')
    .join(' ')
    .toLocaleLowerCase('vi-VN');
  const rows = catalog
    .filter(
      (row) =>
        row.resource_scope === 'PROJECT' &&
        row.project_id === projectId &&
        row.status === 'ACTIVE',
    )
    .filter(
      (row) =>
        isUuid(row.id) && Number.isInteger(row.version) && row.version > 0,
    )
    .filter((row) => {
      const index = row.retrieval_json?.indexing;
      if (!isRecord(index)) return false;
      const indexedTasks = index.taskTypes;
      if (
        !Array.isArray(indexedTasks) ||
        !taskTypes.some((taskType) => indexedTasks.includes(taskType))
      )
        return false;
      const blocked = Array.isArray(index.negativeTriggers)
        ? index.negativeTriggers
        : [];
      return !blocked.some(
        (phrase) =>
          typeof phrase === 'string' &&
          phrase.trim().length > 0 &&
          contextText.includes(phrase.trim().toLocaleLowerCase('vi-VN')),
      );
    })
    // Index router -> relevant project specialists -> common craft below.
    .sort(
      (left, right) =>
        Number(right.name.endsWith('-skill-index')) -
          Number(left.name.endsWith('-skill-index')) ||
        Number(right.priority ?? 0) - Number(left.priority ?? 0) ||
        left.name.localeCompare(right.name) ||
        right.version - left.version,
    );
  const selected = new Map<string, SkillCatalogRow>();
  for (const row of rows) {
    if (!selected.has(row.name)) selected.set(row.name, row);
  }
  return [...selected.values()].map((row) => ({
    skillId: row.id,
    version: row.version,
    sourceRef: row.source_ref ?? `skills/${row.slug}/SKILL.md`,
    requirement: 'STORY_CRAFT' as const,
  }));
}

function projectTaskType(
  operation: string,
  payload: Record<string, unknown>,
  response: unknown,
): string[] {
  if (operation === 'getStoryDocument' && isRecord(response)) {
    const type = stringField(response.type).toUpperCase();
    if (type.includes('OUTLINE')) return ['outline_edit', 'outline_generation'];
    if (type === 'CHAPTER') return ['write_chapter'];
  }
  if (operation === 'createChapterDraft' || operation === 'getRecentManuscript')
    return ['write_chapter'];
  if (operation === 'createOutlineProposal')
    return ['create_outline_proposal', 'outline_edit', 'outline_generation'];
  if (
    operation === 'validateOutlineCandidate' ||
    operation === 'prepareOutlineContext' ||
    operation === 'getActiveOutline' ||
    operation === 'getOutlineRefinementChildren'
  )
    return ['outline_edit', 'outline_generation'];
  if (operation === 'createRevision')
    return stringField(payload.targetDocumentType).includes('OUTLINE')
      ? ['outline_revision', 'outline_edit']
      : ['prose_revise'];
  if (operation === 'prepareStoryContext') {
    const task = stringField(payload.taskType);
    if (/reverse|import/iu.test(task))
      return ['reverse_engineering', 'import_story_chapters'];
    if (
      [
        'outline_edit',
        'outline_generation',
        'outline_revision',
        'outline_regeneration',
        'outline_rewrite',
        'chapter_list_edit',
        'chapter_map_generation',
      ].includes(task)
    )
      return [task, 'outline_edit', 'outline_generation'];
    if (task === 'write_chapter' || task === 'prose_revise') return [task];
  }
  return [];
}

function deduplicatePolicies(
  policies: RequiredSkillPolicy[],
): RequiredSkillPolicy[] {
  const unique = new Map<string, RequiredSkillPolicy>();
  for (const policy of policies) {
    const key = `${policy.requirement}:${normalizeSourceRef(policy.sourceRef)}`;
    const current = unique.get(key);
    if (!current || (!current.step && policy.step)) unique.set(key, policy);
  }
  return [...unique.values()];
}

function normalizeSourceRef(value: string | null): string {
  return (value ?? '')
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\.\//u, '')
    .replace(/^(?:@novelos\/|novelos\/)/iu, '')
    .toLocaleLowerCase('en-US');
}

function matchesCanonicalSourceRef(
  sourceRef: string | null,
  policy: RequiredSkillPolicy,
): boolean {
  const normalized = normalizeSourceRef(sourceRef);
  // Older sync clients stored paths rooted at the monorepo, rather than the
  // NovelOS app root. Accept only exact known roots and canonical skill names.
  return new Set([
    normalizeSourceRef(policy.sourceRef),
    `skills/${policy.canonicalName.toLocaleLowerCase('en-US')}/skill.md`,
  ]).has(normalized);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    value,
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Routing is NOT proof of hydration or application. Recorded skill reads are
 * only receipts. Runtime should populate the latter arrays with actual hashes.
 */
function routingEvidence(skills: SkillRoutingMetadata[]) {
  return {
    routedSkills: skills.map((row) => ({
      skillId: row.skillId,
      version: row.version,
      sourceRef: row.sourceRef,
      stage: /\/vietnamese-native-prose\/SKILL\.md$/u.test(row.sourceRef)
        ? 'VIETNAMESE_FINAL'
        : 'TASK_SKILL',
    })),
    selectedSkills: [] as string[],
    appliedSkills: [] as string[],
    lastContentMutatingStage: skills.some((row) =>
      /\/vietnamese-native-prose\/SKILL\.md$/u.test(row.sourceRef),
    )
      ? 'VIETNAMESE_FINAL'
      : null,
  };
}
function finalCraftLast(
  policies: RequiredSkillPolicy[],
): RequiredSkillPolicy[] {
  return [
    ...policies.filter(
      (row) => row.canonicalName !== 'novelos-vietnamese-native-prose',
    ),
    ...policies.filter(
      (row) => row.canonicalName === 'novelos-vietnamese-native-prose',
    ),
  ];
}
