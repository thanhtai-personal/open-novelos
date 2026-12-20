import {
  StorySkillRoutingService,
  type SkillRoutingMetadata,
  type RequiredSkillCheck,
} from '@server/root/modules/story-workflow/story-skill-routing.service';

type Routed = {
  skillRouting: SkillRoutingMetadata[];
  aiWorkflow?: {
    requiredSkillChecks: RequiredSkillCheck[];
    requiredSteps: string[];
  };
  skillRoutingWarnings?: unknown[];
  warnings?: unknown[];
};

const SKILLS = {
  outline: [
    'd0ad992f-0699-5ca5-8576-82b777d32583',
    'novelos-outline-engineering',
    'outline-engineering',
  ],
  node: [
    'fcd857e9-5097-5b89-802e-e23bac131e63',
    'novelos-graph-node-modeling',
    'story-graph-node-modeling',
  ],
  edge: [
    '5f27eb67-8962-52ea-91cf-b424f556ed7e',
    'novelos-graph-edge-modeling',
    'story-graph-edge-modeling',
  ],
  audit: [
    '4a032d53-89a4-5368-bd6d-612be2340290',
    'novelos-graph-integrity-audit',
    'story-graph-integrity-audit',
  ],
  novel: [
    'e7c71278-af15-56f5-be62-a5756e84bd0d',
    'novelos-novel-writing',
    'novel-writing',
  ],
  selectiveDescription: [
    '011ccb0a-922a-5bcd-8bd4-11054169e60a',
    'description-atmosphere',
    'description-atmosphere',
  ],
  scene: [
    '60afebc5-7fe1-5ec4-a083-1192d5322c7c',
    'novelos-scene-beat-planning',
    'scene-beat-planning',
  ],
  critic: [
    'cfb73569-c505-51a4-83a6-ad89ff123bf7',
    'novelos-fiction-critic',
    'fiction-critic',
  ],
  reviser: [
    '3174ff61-b68c-5ed3-abb8-23c70adb4b52',
    'novelos-prose-editing-rewrite',
    'prose-editing-rewrite',
  ],
  eval: [
    'e107f7df-7c90-5cb3-96d2-da6490f4dcf7',
    'novelos-writing-evaluation-memory',
    'writing-evaluation-memory',
  ],
  living: [
    'ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9',
    'novelos-living-outline-generation',
    'living-outline-generation',
  ],
};
function globalSkill(info: string[], version = 3, status = 'ACTIVE') {
  return {
    id: info[0],
    name: info[1],
    source_ref: `@novelos/skills/${info[2]}/SKILL.md`,
    version,
    status,
    resource_scope: 'GLOBAL',
  };
}
const globalCatalog = Object.values(SKILLS).map((info) => globalSkill(info));
const pluginOnlyRow = {
  id: '54efe7aa-0ca9-54fe-bdb3-a00b18b1eb9e',
  name: 'novelos-outline-workflow',
  version: 7,
  status: 'ACTIVE',
  resource_scope: 'GLOBAL',
  source_ref: '@novelos/skills/author-outline-workflow/SKILL.md',
};

function createService(skills: unknown[] = globalCatalog) {
  const listSkillCatalog = jest.fn().mockResolvedValue(skills);
  return {
    service: new StorySkillRoutingService({
      listSkillCatalog,
      restoreMissingBuiltInGlobalChapterSkill: jest
        .fn()
        .mockResolvedValue(false),
    } as never),
    listSkillCatalog,
  };
}
const req = (
  service: StorySkillRoutingService,
  operation: string,
  payload: Record<string, unknown> = {},
  response: unknown = { ok: true },
) =>
  service.attachOperationRouting({
    projectId: 'project',
    ownerUserId: null,
    operation,
    payload,
    response,
  }) as Promise<Routed>;

describe('StorySkillRoutingService — GLOBAL skills, every AI client', () => {
  it('routes project reverse guidance before the optional GLOBAL capability', async () => {
    const project = {
      id: 'cc05dd5c-8f05-5dce-bdc7-186034e5dae4',
      name: 'project-reverse',
      version: 1,
      status: 'ACTIVE',
      resource_scope: 'PROJECT',
      project_id: 'project',
      source_ref: 'skills/project-reverse/SKILL.md',
      retrieval_json: { indexing: { taskTypes: ['reverse_engineering'] } },
    };
    const global = {
      id: '8a6ca12b-e7af-5958-aae8-18d9374004c7',
      name: 'novelos-reverse-story-engineering',
      version: 1,
      status: 'ACTIVE',
      resource_scope: 'GLOBAL',
      source_ref: '@novelos/skills/reverse-story-engineering/SKILL.md',
    };
    const { service } = createService([global, project]);
    const routed = await req(
      service,
      'prepareStoryContext',
      { taskType: 'reverse_engineering' },
      { aiWorkflow: { requiredSteps: [] } },
    );
    expect(routed.skillRouting.map((skill) => skill.skillId)).toEqual([
      project.id,
      global.id,
    ]);
    const missing = createService([project]);
    await expect(
      req(
        missing.service,
        'prepareStoryContext',
        { taskType: 'reverse_engineering' },
        { aiWorkflow: { requiredSteps: [] } },
      ),
    ).resolves.toMatchObject({
      skillRouting: [expect.objectContaining({ skillId: project.id })],
    });
  });

  it('returns empty routing without fetching catalog when none is needed', async () => {
    const { service, listSkillCatalog } = createService();
    const result = await req(
      service,
      'workflowPermission',
      {},
      { aiWorkflow: { requiredSteps: [] } },
    );
    expect(result.skillRouting).toEqual([]);
    expect(result.aiWorkflow?.requiredSkillChecks).toEqual([]);
    expect(listSkillCatalog).not.toHaveBeenCalled();
  });

  it('never routes GPT-only adapters even when obsolete rows exist in global catalog', async () => {
    const { service } = createService([pluginOnlyRow, ...globalCatalog]);
    const result = await req(service, 'createOutlineProposal');
    expect(result.skillRouting.map((s) => s.skillId)).toEqual([
      SKILLS.outline[0],
      SKILLS.node[0],
      SKILLS.edge[0],
      SKILLS.audit[0],
    ]);
    expect(
      result.skillRouting.every((row) => row.requirement === 'STORY_CRAFT'),
    ).toBe(true);
    expect(result.skillRoutingWarnings).toBeUndefined();
  });

  it('routes active project index and outline adapters before common skills for all AI clients', async () => {
    const project = (
      name: string,
      id: string,
      taskTypes: string[],
      status = 'ACTIVE',
    ) => ({
      id,
      name,
      slug: name,
      source_ref: `skills/${name}/SKILL.md`,
      version: 4,
      status,
      resource_scope: 'PROJECT',
      project_id: 'project',
      priority: 100,
      retrieval_json: { indexing: { taskTypes, negativeTriggers: [] } },
    });
    const index = project(
      'demo-story-skill-index',
      'cc05dd5c-8f05-5dce-bdc7-186034e5dae4',
      ['outline_edit', 'write_chapter'],
    );
    const living = project(
      'demo-story-living-outline-generation',
      '8a6ca12b-e7af-5958-aae8-18d9374004c7',
      ['outline_edit'],
    );
    const engineering = project(
      'demo-story-outline-engineering',
      'daaae7bf-e1d0-5e24-b05c-bf1f74532e73',
      ['outline_edit'],
    );
    const archived = project(
      'unrelated-archived-project',
      'b7f8b995-4074-5224-8527-445b4873cfbb',
      ['outline_edit'],
      'ARCHIVED',
    );
    const { service } = createService([
      ...globalCatalog,
      engineering,
      living,
      index,
      archived,
    ]);
    const outline = await req(service, 'getActiveOutline');
    expect(outline.skillRouting.map((row) => row.skillId)).toEqual([
      index.id,
      living.id,
      engineering.id,
      SKILLS.outline[0],
    ]);
    const chapter = await req(service, 'createChapterDraft');
    expect(chapter.skillRouting[0].skillId).toBe(index.id);
    expect(chapter.skillRouting).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ skillId: SKILLS.novel[0] }),
      ]),
    );
    expect(
      outline.skillRouting.every((row) => row.requirement === 'STORY_CRAFT'),
    ).toBe(true);
  });

  it('routes chapter drafts to the canonical creative-stage skills', async () => {
    const { service } = createService();
    const result = await req(service, 'createChapterDraft');
    expect(result.skillRouting.map((s) => s.skillId)).toEqual([
      SKILLS.scene[0],
      SKILLS.novel[0],
      SKILLS.selectiveDescription[0],
      SKILLS.critic[0],
      SKILLS.reviser[0],
      SKILLS.eval[0],
    ]);
  });

  it('resolves aliases for active GLOBAL skills, never unresolved plugin paths', async () => {
    const { service } = createService([
      {
        ...globalSkill(SKILLS.outline),
        source_ref: 'skills/novelos-outline-engineering/SKILL.md',
      },
      pluginOnlyRow,
    ]);
    const result = await req(service, 'getActiveOutline');
    expect(result.skillRouting).toEqual([
      {
        skillId: SKILLS.outline[0],
        version: 3,
        sourceRef: 'skills/novelos-outline-engineering/SKILL.md',
        requirement: 'STORY_CRAFT',
      },
    ]);
  });

  it('preserves step checks without duplicating operation skills', async () => {
    const { service } = createService();
    const result = await req(
      service,
      'prepareStoryContext',
      { taskType: 'outline_generation' },
      {
        aiWorkflow: {
          requiredSteps: [
            'LOAD_OUTLINE_ENGINEERING_SKILL',
            'LOAD_LIVING_OUTLINE_SKILL',
          ],
        },
      },
    );
    expect(
      result.aiWorkflow?.requiredSkillChecks.map((c) => [c.skillId, c.step]),
    ).toEqual([
      [SKILLS.outline[0], 'LOAD_OUTLINE_ENGINEERING_SKILL'],
      [SKILLS.living[0], 'LOAD_LIVING_OUTLINE_SKILL'],
    ]);
  });

  it('warns about missing GLOBAL skills without blocking the operation', async () => {
    const { service } = createService([globalSkill(SKILLS.outline)]);
    await expect(req(service, 'createOutlineProposal')).resolves.toMatchObject({
      ok: true,
      warnings: expect.arrayContaining([
        expect.objectContaining({
          code: 'SKILL_NOT_FOUND',
          severity: 'WARNING',
          details: expect.objectContaining({
            canonicalName: 'novelos-graph-node-modeling',
            requirement: 'STORY_CRAFT',
          }),
        }),
      ]),
    });
  });

  it('accepts historical monorepo-prefixed GLOBAL paths but never project skill shadowing', async () => {
    const { service } = createService([
      {
        ...globalSkill(SKILLS.outline),
        source_ref: 'novelos/skills/outline-engineering/SKILL.md',
      },
      { ...globalSkill(SKILLS.outline, 99), resource_scope: 'PROJECT' },
    ]);
    const result = await req(service, 'getActiveOutline');
    expect(result.skillRouting).toEqual([
      expect.objectContaining({
        skillId: SKILLS.outline[0],
        version: 3,
        sourceRef: 'novelos/skills/outline-engineering/SKILL.md',
      }),
    ]);
  });

  it('distinguishes unpublished, inactive and bad-source GLOBAL skills', async () => {
    const scenarios = [
      { skills: [], reason: 'GLOBAL_SKILL_NOT_SYNCED' },
      {
        skills: [globalSkill(SKILLS.novel, 1, 'DEPRECATED')],
        reason: 'GLOBAL_SKILL_INACTIVE',
      },
      {
        skills: [
          {
            ...globalSkill(SKILLS.novel),
            source_ref: 'project/skills/novel-writing/SKILL.md',
          },
        ],
        reason: 'GLOBAL_SKILL_SOURCE_MISMATCH',
      },
    ];
    for (const scenario of scenarios) {
      const { service } = createService(scenario.skills);
      const result = await req(service, 'getRecentManuscript');
      expect(result.warnings).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            code: 'SKILL_NOT_FOUND',
            severity: 'WARNING',
            details: expect.objectContaining({
              reason: scenario.reason,
              canonicalName: 'novelos-novel-writing',
              requiredNextAction: expect.any(String),
            }),
          }),
        ]),
      );
    }
  });

  it('separates read receipts from actual creative execution and avoids re-reading', async () => {
    const missing = [
      {
        skillId: SKILLS.novel[0],
        version: 3,
        sourceRef: '@novelos/skills/novel-writing/SKILL.md',
        requirement: 'STORY_CRAFT' as const,
      },
    ];
    const listRecentSkillReads = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ skill_id: SKILLS.novel[0], skill_version: 3 }]);
    const service = new StorySkillRoutingService({
      listRecentSkillReads,
    } as never);
    const session = {
      projectId: 'project',
      userId: 'author',
      oauthClientId: 'client',
      chatSessionHash: 'chat',
    };
    await expect(
      service.assertSkillsRead(session, missing),
    ).rejects.toMatchObject({
      response: {
        code: 'STORY_SKILL_READ_REQUIRED',
        details: {
          reason: 'SKILL_NOT_READ_IN_CONVERSATION',
          missingSkillIds: [SKILLS.novel[0]],
        },
      },
    });
    await expect(
      service.assertSkillsRead(session, missing),
    ).resolves.toBeUndefined();
  });

  it('skips deprecated global versions in favor of the highest active version', async () => {
    const { service } = createService([
      globalSkill(SKILLS.novel, 10, 'DEPRECATED'),
      globalSkill(SKILLS.novel, 4),
      globalSkill(SKILLS.novel, 2),
      globalSkill(SKILLS.scene),
      globalSkill(SKILLS.critic),
      globalSkill(SKILLS.reviser),
      globalSkill(SKILLS.eval),
    ]);
    const result = await req(service, 'createChapterDraft');
    expect(result.skillRouting).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ skillId: SKILLS.novel[0], version: 4 }),
      ]),
    );
  });
});

describe('Plan 02 S2 applied evidence and final skill order', () => {
  it('does not mistake skill routing/read receipts for output application', async () => {
    const native = {
      id: 'cc05dd5c-8f05-5dce-bdc7-186034e5dae4',
      name: 'novelos-vietnamese-native-prose',
      source_ref: '@novelos/skills/vietnamese-native-prose/SKILL.md',
      version: 4,
      status: 'ACTIVE',
      resource_scope: 'GLOBAL',
    };
    const { service } = createService([...globalCatalog, native]);
    const response = (await req(service, 'createChapterDraft', {
      outputLanguage: 'vi',
      contentMd: 'Lâm bước đi.',
    })) as Routed & { skillOrchestration?: Record<string, unknown> };
    expect(response.skillRouting.at(-1)?.skillId).toBe(native.id);
    expect(response.skillOrchestration).toMatchObject({
      selectedSkills: [],
      appliedSkills: [],
      lastContentMutatingStage: 'VIETNAMESE_FINAL',
    });
  });
});
