import { planAiStoryWorkflow } from '@server/root/modules/story-workflow/ai-story-workflow.policy';

describe('planAiStoryWorkflow', () => {
  it('plans a direct RAW chapter when the author waives creative preparation', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'chapter_write',
      documentTypes: [],
      entityTypes: [],
      worldStateConverged: false,
      authorDirection: {
        mode: 'AUTHOR_DIRECTED',
        authorInstruction: 'Write chapter one now.',
        skippedSteps: [
          'SKILLS',
          'CANON_CONTEXT',
          'OUTLINE',
          'SCENE_PLAN',
          'WORLD_STATE',
          'CRITIC_REVISER',
          'WRITING_EVAL',
          'WORLD_DELTA',
        ],
      },
    });
    expect(plan.requiredSteps).toEqual([
      'PREPARE_LIVE_CONTEXT',
      'WRITE_REQUESTED_ARTIFACT',
      'SAVE_THROUGH_NOVELOS',
    ]);
    expect(plan.creativeDirection).toMatchObject({
      mode: 'AUTHOR_DIRECTED',
      authorInstructionSource: 'MODEL_REPORTED',
    });
    expect(plan.minimumCriticReviserCycles).toBe(0);
    expect(plan.mustPauseForIntermediateReview).toBe(false);
  });
  it('writes before saving when an outline waiver removes a pending chapter-map approval', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'chapter_write',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'arc',
        depth: 2,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'ready',
      },
      authorDirection: {
        mode: 'AUTHOR_DIRECTED',
        authorInstruction: 'Draft this chapter now.',
        skippedSteps: ['OUTLINE'],
      },
    });
    expect(plan.requiredSteps).not.toContain('WAIT_FOR_CHAPTER_MAP_APPROVAL');
    expect(plan.requiredSteps.indexOf('WRITE_REQUESTED_ARTIFACT')).toBeLessThan(
      plan.requiredSteps.indexOf('SAVE_THROUGH_NOVELOS'),
    );
  });
  it('blocks chapterization and prose while a new outline is not chapter-ready', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_story_from_idea',
      documentTypes: [],
      entityTypes: [],
      worldStateConverged: true,
      outlineSufficiency: null,
    });

    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
    expect(plan.outlineDepthPolicy).toBe('ADAPTIVE_1_TO_N');
    expect(plan.outlineDepthAuthority).toBe('AI_AFTER_CONTEXT_RETRIEVAL');
    expect(plan.outlineDepthDecisionPolicy).toBe('REEVALUATE_AFTER_EACH_LEVEL');
    expect(plan.plannedResolutionDepthPolicy).toBe('AI_FORECAST_NOT_QUOTA');
  });

  it('uses incremental depth-first batches from level 3 without changing approval semantics', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'arc-1',
        depth: 3,
        readyForChapterMap: false,
        missingResolution: ['semantic_refinement_required'],
        reasoningSummary: 'needs deeper resolution',
      },
    });

    expect(plan.outlineTraversalPolicy).toBe('INCREMENTAL_DEPTH_FIRST_BATCH');
    expect(plan.outlineBatchPolicy).toEqual({
      startResolutionLevel: 3,
      minNodesPerBatch: 1,
      maxNodesPerBatch: 2,
      chapterizeReadyBranchImmediately: true,
    });
    expect(plan.reviewPolicy).toBe('APPROVED_PARENT_REQUIRED');
    expect(plan.mustPauseForIntermediateReview).toBe(true);
    expect(plan.useProvisionalArtifactsWithinRun).toBe(false);
    expect(plan.intermediateArtifactsRemainProvisional).toBe(false);
    expect(plan.promotionAuthority).toBe('NOVELOS_ONLY');
    expect(plan.approvalPermissionPolicy).toBe(
      'EXPLICIT_AUTHOR_GRANT_REQUIRED',
    );
  });

  it('keeps processing unresolved L3+ backlog after an earlier batch already has a chapter list', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'l3-backlog',
        depth: 3,
        readyForChapterMap: false,
        missingResolution: ['semantic_refinement_required'],
        reasoningSummary: 'later L3 siblings are still unresolved',
      },
    });

    expect(plan.requiredSteps).toContain('PROCESS_INCREMENTAL_OUTLINE_BATCH');
    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).toContain('DEEPEN_OUTLINE');
  });

  it('materializes a newly ready L3+ batch even when an earlier chapter list already exists', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'current-batch',
        depth: 4,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'current incremental branch is ready',
      },
    });

    expect(plan.requiredSteps).toContain('PROCESS_INCREMENTAL_OUTLINE_BATCH');
    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).toContain('WAIT_FOR_CHAPTER_MAP_APPROVAL');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
  });

  it('processes each approved branch from its own current depth, including L1 and L2', () => {
    const readyL1 = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'cold-open',
        depth: 1,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary:
          'This branch is already sufficient for a chapter map.',
      },
    });

    expect(readyL1.outlineBatchPolicy.startResolutionLevel).toBe(1);
    expect(readyL1.requiredSteps).toContain(
      'PROCESS_INCREMENTAL_OUTLINE_BATCH',
    );
    expect(readyL1.requiredSteps).toContain('BUILD_CHAPTER_LIST');
    expect(readyL1.requiredSteps).not.toContain('DEEPEN_OUTLINE');

    const unresolvedL2 = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'second-branch',
        depth: 2,
        readyForChapterMap: false,
        missingResolution: ['semantic_refinement_required'],
        reasoningSummary: 'This branch still needs one more causal refinement.',
      },
    });

    expect(unresolvedL2.outlineBatchPolicy.startResolutionLevel).toBe(2);
    expect(unresolvedL2.requiredSteps).toContain(
      'PROCESS_INCREMENTAL_OUTLINE_BATCH',
    );
    expect(unresolvedL2.requiredSteps).toContain(
      'EVALUATE_OUTLINE_SUFFICIENCY',
    );
    expect(unresolvedL2.requiredSteps).toContain('DEEPEN_OUTLINE');
    expect(unresolvedL2.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
  });

  it('builds the chapter list only after the deepest outline is sufficient', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_chapter',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'arc-1',
        depth: 2,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'ready',
      },
    });

    expect(plan.missingLayers).toEqual(['CHAPTER_LIST']);
    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).toContain('SAVE_THROUGH_NOVELOS');
    expect(plan.requiredSteps).toContain('WAIT_FOR_CHAPTER_MAP_APPROVAL');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
  });

  it('does not let missing CHAPTER_LIST bypass an insufficient outline review', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'arc-1',
        depth: 1,
        readyForChapterMap: false,
        missingResolution: ['needs_more_semantic_detail'],
        reasoningSummary:
          'AI assessed the branch and found another semantic refinement necessary.',
      },
    });
    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
  });

  it('waits for AI semantic assessment instead of treating a missing assessment as a failed outline', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'legacy-l5',
        depth: 5,
        readyForChapterMap: false,
        missingResolution: ['ai_sufficiency_assessment_required'],
        reasoningSummary: 'AI must assess this branch before routing it.',
      },
    });

    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).not.toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
  });

  it('does not misroute objective integrity blockers as semantic depth gaps', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'branch-with-unverified-event',
        depth: 2,
        readyForChapterMap: true,
        missingResolution: ['major_named_event_owner_unverified'],
        reasoningSummary:
          'The named event still needs a verified current owner.',
      },
    });

    expect(plan.requiredSteps).toContain('PROCESS_INCREMENTAL_OUTLINE_BATCH');
    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('DEEPEN_OUTLINE');
  });

  it('never deepens beyond L7 and hands the branch to chapter mapping', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'max-depth-branch',
        depth: 7,
        readyForChapterMap: false,
        missingResolution: ['causal_turn_missing'],
        reasoningSummary:
          'Legacy semantic assessment still asks for another pass.',
      },
    });

    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).toContain('WAIT_FOR_CHAPTER_MAP_APPROVAL');
  });

  it('does not bypass objective integrity blockers at L7', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'max-depth-branch',
        depth: 7,
        readyForChapterMap: false,
        missingResolution: ['major_named_event_owner_unverified'],
        reasoningSummary: 'A named event still has no verified live owner.',
      },
    });

    expect(plan.requiredSteps).toContain('EVALUATE_OUTLINE_SUFFICIENCY');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('DEEPEN_OUTLINE');
  });

  it('requires Critic diagnosis but no mandatory rewrite quota for structured AI prose', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_chapter',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_OUTLINE', 'CHAPTER'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'arc-ready',
        depth: 4,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'ready',
      },
    });

    expect(plan.minimumCriticReviserCycles).toBe(0);
    expect(plan.requiredSteps).toEqual(
      expect.arrayContaining([
        'CRITIC_DIAGNOSE_FINAL',
        'REVISE_WHEN_MATERIAL_FINDINGS',
        'VERIFY_PROSE_PUBLICATION_READINESS',
      ]),
    );
    expect(plan.requiredSteps.indexOf('CRITIC_DIAGNOSE_FINAL')).toBeGreaterThan(
      plan.requiredSteps.indexOf('WRITE_REQUESTED_ARTIFACT'),
    );
    expect(
      plan.requiredSteps.indexOf('EXTRACT_CHAPTER_WORLD_DELTA'),
    ).toBeGreaterThan(
      plan.requiredSteps.indexOf('REVISE_WHEN_MATERIAL_FINDINGS'),
    );
  });

  it('recognizes the current approved Cloud CHAPTER_OUTLINE as an existing chapter map', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_chapter',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'arc-ready',
        depth: 2,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'ready',
      },
    });
    expect(plan.missingLayers).not.toContain('CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).toContain('WRITE_REQUESTED_ARTIFACT');
  });

  it('does not let a chapter map stand in for a missing story arc', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_chapter',
      documentTypes: ['CANON', 'CHAPTER_OUTLINE'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'chapter-map-only',
        depth: 4,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'map is detailed',
      },
    });

    expect(plan.missingLayers).toContain('STORY_OUTLINE');
    expect(plan.missingLayers).not.toContain('CHAPTER_LIST');
    expect(plan.requiredSteps).toContain('RECONSTRUCT_MISSING_LAYERS');
    expect(plan.requiredSteps).toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).not.toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
  });

  it('does not treat a legacy chapter-list document as the approved Cloud chapter map', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_chapter',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'arc-ready',
        depth: 2,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'ready',
      },
    });
    expect(plan.missingLayers).toContain('CHAPTER_LIST');
    expect(plan.requiredSteps).toContain('WAIT_FOR_CHAPTER_MAP_APPROVAL');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
  });

  it('does not let an old chapter list bypass an insufficient current outline for prose', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'write_chapter',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      worldStateConverged: true,
      outlineSufficiency: {
        scopeId: 'current-arc',
        depth: 2,
        readyForChapterMap: false,
        missingResolution: ['semantic_refinement_required'],
        reasoningSummary: 'current outline is not chapter-ready',
      },
    });

    expect(plan.requiredSteps).toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
    expect(plan.requiredSteps).not.toContain('SAVE_THROUGH_NOVELOS');
  });

  it('does not let scene or beat planning bypass an insufficient current outline', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'scene_plan',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'current-arc',
        depth: 2,
        readyForChapterMap: false,
        missingResolution: ['semantic_refinement_required'],
        reasoningSummary: 'current outline is not chapter-ready',
      },
    });

    expect(plan.requiredSteps).toContain('DEEPEN_OUTLINE');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
  });

  it('does not attach prose critic-reviser cycles to chapter-map generation', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'chapter_map',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
      outlineSufficiency: {
        scopeId: 'current-arc',
        depth: 3,
        readyForChapterMap: true,
        missingResolution: [],
        reasoningSummary: 'ready',
      },
    });

    expect(plan.requiredSteps).toContain('BUILD_CHAPTER_LIST');
    expect(plan.requiredSteps).toContain('WAIT_FOR_CHAPTER_MAP_APPROVAL');
    expect(plan.requiredSteps).not.toContain('WRITE_REQUESTED_ARTIFACT');
    expect(plan.requiredSteps).not.toContain('CRITIC_DIAGNOSE_FINAL');
    expect(plan.requiredSteps).not.toContain('EXTRACT_CHAPTER_WORLD_DELTA');
  });

  it('makes live runtime policy authoritative and the orchestration skill capability-only', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_edit',
      documentTypes: ['CANON', 'ARC_OUTLINE', 'CHAPTER_LIST_READY'],
      entityTypes: ['CHARACTER', 'WORLD'],
    });
    expect(plan.workflowAuthority).toBe(
      'LIVE_REQUIRED_STEPS_PLUS_RUNTIME_POLICY',
    );
    expect(plan.orchestrationSkillAuthority).toBe('CAPABILITY_AUDIT_ONLY');
    expect(plan.contextHygienePolicy).toEqual({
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
    });
    expect(plan.requiredSteps.slice(0, 3)).toEqual([
      'PREPARE_LIVE_CONTEXT',
      'VERIFY_REUSE_BEFORE_INVENT',
      'VERIFY_MAJOR_NAMED_EVENT_OWNERS',
    ]);
  });

  it('routes Vietnamese prose through the final polish stage', () => {
    const plan = planAiStoryWorkflow({
      taskType: 'outline_generation',
      documentTypes: ['ARC_OUTLINE'],
      entityTypes: [],
      projectSlug: 'demo-story',
      query: 'Làm L4 cho nhánh này',
    });

    expect(plan.requiredSteps).toContain('LOAD_OUTLINE_ENGINEERING_SKILL');
    expect(plan.capabilityComposition?.vietnameseNativeProse).toMatchObject({
      skillId: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
      version: 4,
      mode: 'POLISH',
      styleProfile: 'VI_CLASSICAL_XIANXIA',
      independentWorkflowStage: true,
    });
    expect(plan.requiredSteps).not.toContain(
      'LOAD_VIETNAMESE_NATIVE_PROSE_SKILL',
    );
  });
});
