import { buildCreativeWorkflowContract } from '@server/root/modules/story-workflow/creative-workflow-contract';

describe('creative workflow contract', () => {
  it('gives every MCP client the same task-scoped chapter-first guidance', () => {
    const contract = buildCreativeWorkflowContract(
      {
        taskType: 'write_chapter',
        chapterId: 'chapter-001',
        authorDirection: { skippedSteps: ['OUTLINE', 'CANON_CONTEXT'] },
      },
      {
        project: { id: 'project-1' },
        activeOutline: null,
        aiWorkflow: {
          requiredSteps: ['WRITE_REQUESTED_ARTIFACT', 'SAVE_THROUGH_NOVELOS'],
        },
        skillRouting: [
          { skillId: 'project-skill', version: 2, sourceRef: 'project/voice' },
          {
            skillId: 'global-skill',
            version: 1,
            sourceRef: '@novelos/skills/novel-writing/SKILL.md',
          },
        ],
        warnings: [
          'No canon is indexed yet.',
          {
            code: 'MISSING_LINEAGE',
            severity: 'WARNING',
            message: 'Choose an exact parent later.',
          },
        ],
      },
    );

    expect(contract).toMatchObject({
      taskType: 'FREE_WRITING',
      target: { chapterId: 'chapter-001' },
      parent: null,
      skills: [
        { skillId: 'project-skill', scope: 'PROJECT' },
        { skillId: 'global-skill', scope: 'GLOBAL' },
      ],
      warnings: [
        'No canon is indexed yet.',
        {
          code: 'MISSING_LINEAGE',
          severity: 'WARNING',
          message: 'Choose an exact parent later.',
        },
      ],
      nextSteps: ['WRITE_REQUESTED_ARTIFACT', 'SAVE_THROUGH_NOVELOS'],
    });
  });

  it('selects an exact approved parent and records unverified refinement gaps', () => {
    const contract = buildCreativeWorkflowContract(
      { taskType: 'outline_refinement', parentStableId: 'l1-a' },
      {
        activeOutline: {
          id: 'outline-1',
          baseVersionId: 'version-1',
          status: 'APPROVED',
          outlineUnits: [
            { stableId: 'l1-a', title: 'First arc' },
            { stableId: 'l1-b' },
          ],
        },
        outlineSufficiency: {
          missingResolution: ['semantic_refinement_required'],
        },
        aiWorkflow: { requiredSteps: ['DEEPEN_OUTLINE'] },
      },
    );
    expect(contract).toMatchObject({
      taskType: 'OUTLINE_REFINEMENT',
      parent: {
        outlineId: 'outline-1',
        stableId: 'l1-a',
        sourceVersionId: 'version-1',
      },
      unverified: ['semantic_refinement_required'],
    });
  });
});
