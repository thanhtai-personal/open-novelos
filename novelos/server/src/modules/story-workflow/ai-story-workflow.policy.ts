import {
  isOutlineIntegrityBlocker,
  type OutlineSufficiencyResult,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import {
  isOutlineRelatedTask,
  resolveOutlineLanguageRouting,
} from '@server/root/modules/story-workflow/outline-language-routing.policy';
import {
  creativeWorkflowStatus,
  type AuthorCreativeDirection,
} from '@server/root/modules/story-workflow/author-creative-direction.policy';

export type AiStorySourceMode =
  | 'NEW_FROM_IDEA'
  | 'EXISTING_FREEFORM'
  | 'STRUCTURED_EXISTING';

export type AiStoryMissingLayer =
  | 'STORY_FOUNDATION'
  | 'CHARACTER_WORLD_STATE'
  | 'STORY_OUTLINE'
  | 'CHAPTER_LIST';

export type AiStoryWorkflowStep =
  | 'PREPARE_LIVE_CONTEXT'
  | 'VERIFY_REUSE_BEFORE_INVENT'
  | 'VERIFY_MAJOR_NAMED_EVENT_OWNERS'
  | 'CHECK_WORLD_STATE_CONVERGENCE'
  | 'SETTLE_APPROVED_WORLD_STATE'
  | 'RECONSTRUCT_FROM_EXISTING_PROSE'
  | 'LOAD_LIVING_OUTLINE_SKILL'
  | 'GENERATE_CAUSAL_ROUTES'
  | 'SELECT_BEST_ROUTE'
  | 'LOAD_OUTLINE_ENGINEERING_SKILL'
  | 'RECONSTRUCT_MISSING_LAYERS'
  | 'PROCESS_INCREMENTAL_OUTLINE_BATCH'
  | 'EVALUATE_OUTLINE_SUFFICIENCY'
  | 'DEEPEN_OUTLINE'
  | 'BUILD_CHAPTER_LIST'
  | 'WAIT_FOR_CHAPTER_MAP_APPROVAL'
  | 'LOAD_NOVEL_WRITING_SKILL'
  | 'WRITE_REQUESTED_ARTIFACT'
  | 'CRITIC_DIAGNOSE_FINAL'
  | 'REVISE_WHEN_MATERIAL_FINDINGS'
  | 'VERIFY_PROSE_PUBLICATION_READINESS'
  | 'EXTRACT_CHAPTER_WORLD_DELTA'
  | 'SAVE_THROUGH_NOVELOS';

type AiStoryWorkflowInput = {
  taskType: string;
  documentTypes: string[];
  entityTypes: string[];
  worldStateConverged?: boolean;
  outlineSufficiency?: OutlineSufficiencyResult | null;
  outputLanguage?: string;
  projectSlug?: string;
  projectName?: string;
  projectStyleProfile?: string;
  targetDocumentType?: string;
  query?: string;
  authorDirection?: AuthorCreativeDirection | null;
};

export type AiStoryWorkflowPlan = {
  aiWorkflowRequired: true;
  workflowAuthority: 'LIVE_REQUIRED_STEPS_PLUS_RUNTIME_POLICY';
  orchestrationSkillAuthority: 'CAPABILITY_AUDIT_ONLY';
  authorDirectWriteUngated: true;
  authorWorldStatePolicy: 'WARN_ONLY';
  worldStateGate: 'AI_ONLY';
  contextHygienePolicy: {
    mode: 'INDEX_FIRST_TASK_SCOPED';
    sourcePriority: 'LINKED_PARENT_CONTEXT_FIRST';
    additionalDiscovery: 'ON_DEMAND_PROJECT_KNOWLEDGE_OR_WEB';
    canonRole: 'CONSISTENCY_CONSTRAINT_NOT_SCRIPT';
    externalResearchRole: 'REFERENCE_ONLY_NOT_CANON';
    referencePersistence: 'ACTUALLY_USED_STRUCTURED_LINKS';
    longFileRead: 'FOCUSED_SECTION_OR_EXCERPT_FIRST';
    splitPolicy: 'SPLIT_STRUCTURED_OWNER_WHEN_SEMANTICALLY_SAFE';
    splitRequiresIndex: true;
    preserveStableReferences: true;
    fullReadOnlyWhen: 'CONTIGUOUS_CONTEXT_REQUIRED';
  };
  sourceMode: AiStorySourceMode;
  missingLayers: AiStoryMissingLayer[];
  requiredSteps: AiStoryWorkflowStep[];
  creativeDirection: ReturnType<typeof creativeWorkflowStatus>;
  outlineDepthPolicy: 'ADAPTIVE_1_TO_N';
  outlineDepthAuthority: 'AI_AFTER_CONTEXT_RETRIEVAL';
  outlineDepthDecisionPolicy: 'REEVALUATE_AFTER_EACH_LEVEL';
  plannedResolutionDepthPolicy: 'AI_FORECAST_NOT_QUOTA';
  outlineTraversalPolicy: 'INCREMENTAL_DEPTH_FIRST_BATCH';
  outlineBatchPolicy: {
    startResolutionLevel: number;
    minNodesPerBatch: 1;
    maxNodesPerBatch: 2;
    chapterizeReadyBranchImmediately: true;
  };
  outlineSufficiency: OutlineSufficiencyResult | null;
  capabilityComposition: ReturnType<typeof resolveOutlineLanguageRouting>;
  minimumCriticReviserCycles: 0;
  reviewPolicy:
    | 'APPROVED_PARENT_REQUIRED'
    | 'OUTLINE_WAIVED_FOR_AUTHOR_RAW_REVIEW';
  mustPauseForIntermediateReview: boolean;
  useProvisionalArtifactsWithinRun: false;
  intermediateArtifactsRemainProvisional: false;
  promotionAuthority: 'NOVELOS_ONLY';
  approvalPermissionPolicy: 'EXPLICIT_AUTHOR_GRANT_REQUIRED';
};

export function planAiStoryWorkflow(
  input: AiStoryWorkflowInput,
): AiStoryWorkflowPlan {
  const documents = normalizedSet(input.documentTypes);
  const entities = normalizedSet(input.entityTypes);
  const hasProse = documents.has('CHAPTER');
  const missingLayers = missingLayersFor(documents, entities);
  const sourceMode = sourceModeFor(
    input.taskType,
    hasProse,
    missingLayers.length === 0,
  );
  const outlineTask = isOutlineRelatedTask(input);
  const downstreamPlanningTask = isAiChapterOrScenePlanningTask(input.taskType);
  const requiresProseReview =
    !outlineTask && !downstreamPlanningTask && isAiProseTask(input.taskType);
  const requiresApprovedOutline = downstreamPlanningTask || requiresProseReview;
  const requiresWorldState = requiresApprovedOutline;
  const capabilityComposition = resolveOutlineLanguageRouting(input);
  const requiredSteps: AiStoryWorkflowStep[] = [
    'PREPARE_LIVE_CONTEXT',
    'VERIFY_REUSE_BEFORE_INVENT',
    'VERIFY_MAJOR_NAMED_EVENT_OWNERS',
  ];

  if (requiresWorldState) {
    requiredSteps.push('CHECK_WORLD_STATE_CONVERGENCE');
    if (input.worldStateConverged === false) {
      requiredSteps.push('SETTLE_APPROVED_WORLD_STATE');
    }
  }
  if (sourceMode === 'EXISTING_FREEFORM' && missingLayers.length > 0) {
    requiredSteps.push('RECONSTRUCT_FROM_EXISTING_PROSE');
  }
  if (outlineTask) {
    requiredSteps.push('LOAD_OUTLINE_ENGINEERING_SKILL');
  }
  if (missingLayers.includes('STORY_OUTLINE')) {
    requiredSteps.push(
      'LOAD_LIVING_OUTLINE_SKILL',
      'GENERATE_CAUSAL_ROUTES',
      'SELECT_BEST_ROUTE',
    );
  }
  if (missingLayers.length > 0) {
    requiredSteps.push('RECONSTRUCT_MISSING_LAYERS');
  }

  const chapterListMissing = missingLayers.includes('CHAPTER_LIST');
  const storyOutlineMissing = missingLayers.includes('STORY_OUTLINE');
  const outlineSufficiency = input.outlineSufficiency ?? null;
  const rawOutlineDepth = outlineSufficiency?.depth ?? 0;
  const currentOutlineDepth = Number.isFinite(rawOutlineDepth)
    ? Math.max(0, Math.min(7, Math.floor(rawOutlineDepth)))
    : 0;
  const incrementalOutlineBatch = outlineTask && currentOutlineDepth >= 1;
  const maxOutlineDepthReached = currentOutlineDepth >= 7;
  const missingOutlineResolution = outlineSufficiency?.missingResolution ?? [];
  const outlineIntegrityBlocked = missingOutlineResolution.some(
    isOutlineIntegrityBlocker,
  );
  const aiAssessmentRequired = missingOutlineResolution.includes(
    'ai_sufficiency_assessment_required',
  );
  const chapterizationEligible =
    currentOutlineDepth >= 1 &&
    !outlineIntegrityBlocked &&
    (outlineSufficiency?.readyForChapterMap === true || maxOutlineDepthReached);

  if (incrementalOutlineBatch) {
    requiredSteps.push('PROCESS_INCREMENTAL_OUTLINE_BATCH');
  }
  const proseOutlineEvaluationRequired =
    requiresApprovedOutline && (storyOutlineMissing || !chapterizationEligible);
  const buildChapterMapNow =
    !storyOutlineMissing &&
    chapterizationEligible &&
    (chapterListMissing || incrementalOutlineBatch);
  if (
    chapterListMissing ||
    incrementalOutlineBatch ||
    proseOutlineEvaluationRequired
  ) {
    requiredSteps.push('EVALUATE_OUTLINE_SUFFICIENCY');
    if (buildChapterMapNow) {
      requiredSteps.push(
        'BUILD_CHAPTER_LIST',
        'SAVE_THROUGH_NOVELOS',
        'WAIT_FOR_CHAPTER_MAP_APPROVAL',
      );
    } else if (
      !maxOutlineDepthReached &&
      !aiAssessmentRequired &&
      !outlineIntegrityBlocked
    ) {
      requiredSteps.push('DEEPEN_OUTLINE');
    }
  }

  const chapterMapBlocked =
    storyOutlineMissing ||
    buildChapterMapNow ||
    ((chapterListMissing || requiresApprovedOutline) &&
      !chapterizationEligible);
  if (!chapterMapBlocked) {
    requiredSteps.push('LOAD_NOVEL_WRITING_SKILL', 'WRITE_REQUESTED_ARTIFACT');
    if (requiresProseReview) {
      requiredSteps.push(
        'CRITIC_DIAGNOSE_FINAL',
        'REVISE_WHEN_MATERIAL_FINDINGS',
        'VERIFY_PROSE_PUBLICATION_READINESS',
        'EXTRACT_CHAPTER_WORLD_DELTA',
      );
    }
    requiredSteps.push('SAVE_THROUGH_NOVELOS');
  }

  const direction = requiresProseReview
    ? (input.authorDirection ?? null)
    : null;
  const skipped = new Set(direction?.skippedSteps ?? []);
  const waivedSteps = new Set<AiStoryWorkflowStep>();
  if (skipped.has('SKILLS')) waivedSteps.add('LOAD_NOVEL_WRITING_SKILL');
  if (skipped.has('CANON_CONTEXT')) {
    waivedSteps.add('VERIFY_REUSE_BEFORE_INVENT');
    waivedSteps.add('VERIFY_MAJOR_NAMED_EVENT_OWNERS');
    waivedSteps.add('RECONSTRUCT_FROM_EXISTING_PROSE');
    waivedSteps.add('RECONSTRUCT_MISSING_LAYERS');
  }
  if (skipped.has('WORLD_STATE')) {
    waivedSteps.add('CHECK_WORLD_STATE_CONVERGENCE');
    waivedSteps.add('SETTLE_APPROVED_WORLD_STATE');
  }
  if (skipped.has('OUTLINE')) {
    for (const step of [
      'LOAD_LIVING_OUTLINE_SKILL',
      'GENERATE_CAUSAL_ROUTES',
      'SELECT_BEST_ROUTE',
      'LOAD_OUTLINE_ENGINEERING_SKILL',
      'RECONSTRUCT_MISSING_LAYERS',
      'PROCESS_INCREMENTAL_OUTLINE_BATCH',
      'EVALUATE_OUTLINE_SUFFICIENCY',
      'DEEPEN_OUTLINE',
      'BUILD_CHAPTER_LIST',
      'WAIT_FOR_CHAPTER_MAP_APPROVAL',
    ] as const)
      waivedSteps.add(step);
  }
  if (skipped.has('CRITIC_REVISER')) {
    waivedSteps.add('CRITIC_DIAGNOSE_FINAL');
    waivedSteps.add('REVISE_WHEN_MATERIAL_FINDINGS');
  }
  if (skipped.has('WRITING_EVAL'))
    waivedSteps.add('VERIFY_PROSE_PUBLICATION_READINESS');
  if (skipped.has('WORLD_DELTA'))
    waivedSteps.add('EXTRACT_CHAPTER_WORLD_DELTA');
  const directedSteps = requiredSteps.filter(
    (step) =>
      !waivedSteps.has(step) &&
      !(
        direction &&
        skipped.has('OUTLINE') &&
        (step === 'WRITE_REQUESTED_ARTIFACT' || step === 'SAVE_THROUGH_NOVELOS')
      ),
  );
  if (direction && skipped.has('OUTLINE')) {
    directedSteps.push('WRITE_REQUESTED_ARTIFACT', 'SAVE_THROUGH_NOVELOS');
  }

  return {
    aiWorkflowRequired: true,
    workflowAuthority: 'LIVE_REQUIRED_STEPS_PLUS_RUNTIME_POLICY',
    orchestrationSkillAuthority: 'CAPABILITY_AUDIT_ONLY',
    authorDirectWriteUngated: true,
    authorWorldStatePolicy: 'WARN_ONLY',
    worldStateGate: 'AI_ONLY',
    contextHygienePolicy: {
      mode: 'INDEX_FIRST_TASK_SCOPED',
      sourcePriority: 'LINKED_PARENT_CONTEXT_FIRST',
      additionalDiscovery: 'ON_DEMAND_PROJECT_KNOWLEDGE_OR_WEB',
      canonRole: 'CONSISTENCY_CONSTRAINT_NOT_SCRIPT',
      externalResearchRole: 'REFERENCE_ONLY_NOT_CANON',
      referencePersistence: 'ACTUALLY_USED_STRUCTURED_LINKS',
      longFileRead: 'FOCUSED_SECTION_OR_EXCERPT_FIRST',
      splitPolicy: 'SPLIT_STRUCTURED_OWNER_WHEN_SEMANTICALLY_SAFE',
      splitRequiresIndex: true,
      preserveStableReferences: true,
      fullReadOnlyWhen: 'CONTIGUOUS_CONTEXT_REQUIRED',
    },
    sourceMode,
    missingLayers,
    requiredSteps: directedSteps,
    creativeDirection: creativeWorkflowStatus(direction),
    outlineDepthPolicy: 'ADAPTIVE_1_TO_N',
    outlineDepthAuthority: 'AI_AFTER_CONTEXT_RETRIEVAL',
    outlineDepthDecisionPolicy: 'REEVALUATE_AFTER_EACH_LEVEL',
    plannedResolutionDepthPolicy: 'AI_FORECAST_NOT_QUOTA',
    outlineTraversalPolicy: 'INCREMENTAL_DEPTH_FIRST_BATCH',
    outlineBatchPolicy: {
      startResolutionLevel: Math.max(1, currentOutlineDepth),
      minNodesPerBatch: 1,
      maxNodesPerBatch: 2,
      chapterizeReadyBranchImmediately: true,
    },
    outlineSufficiency,
    capabilityComposition,
    minimumCriticReviserCycles: 0,
    reviewPolicy: skipped.has('OUTLINE')
      ? 'OUTLINE_WAIVED_FOR_AUTHOR_RAW_REVIEW'
      : 'APPROVED_PARENT_REQUIRED',
    mustPauseForIntermediateReview: !skipped.has('OUTLINE'),
    useProvisionalArtifactsWithinRun: false,
    intermediateArtifactsRemainProvisional: false,
    promotionAuthority: 'NOVELOS_ONLY',
    approvalPermissionPolicy: 'EXPLICIT_AUTHOR_GRANT_REQUIRED',
  };
}

function normalizedSet(values: string[]): Set<string> {
  return new Set(values.map((value) => value.trim().toUpperCase()));
}

function isAiProseTask(taskType: string): boolean {
  const task = taskType.trim().toLowerCase();
  return ['write', 'chapter', 'prose', 'continue', 'rewrite', 'revision'].some(
    (token) => task.includes(token),
  );
}

function isAiChapterOrScenePlanningTask(taskType: string): boolean {
  const task = taskType.trim().toLowerCase();
  return (
    task.includes('chapter_list') ||
    task.includes('chapter_map') ||
    task.includes('chapterize') ||
    task.includes('chapterisation') ||
    task.includes('chapterization') ||
    task.includes('scene_plan') ||
    task.includes('beat_plan')
  );
}

function sourceModeFor(
  taskType: string,
  hasProse: boolean,
  isStructured: boolean,
): AiStorySourceMode {
  if (isStructured) return 'STRUCTURED_EXISTING';
  const task = taskType.trim().toLowerCase();
  if (!hasProse && task.includes('idea')) return 'NEW_FROM_IDEA';
  return hasProse ? 'EXISTING_FREEFORM' : 'NEW_FROM_IDEA';
}

function missingLayersFor(
  documents: Set<string>,
  entities: Set<string>,
): AiStoryMissingLayer[] {
  const missing: AiStoryMissingLayer[] = [];
  if (![...documents].some((type) => ['CANON', 'PROMPT_RULE'].includes(type))) {
    missing.push('STORY_FOUNDATION');
  }
  if (!entities.has('CHARACTER') || !entities.has('WORLD')) {
    missing.push('CHARACTER_WORLD_STATE');
  }
  if (!documents.has('ARC_OUTLINE')) {
    missing.push('STORY_OUTLINE');
  }
  if (!documents.has('CHAPTER_OUTLINE')) {
    missing.push('CHAPTER_LIST');
  }
  return missing;
}
