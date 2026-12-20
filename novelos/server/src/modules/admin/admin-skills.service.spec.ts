import {
  AdminSkillsService,
  mapAdminSkill,
} from '@server/root/modules/admin/admin-skills.service';

describe('AdminSkillsService', () => {
  const actor = { id: 'admin-user' };
  const request = {} as never;

  it('exposes composition metadata and projects using a skill', () => {
    const mapped = mapAdminSkill(
      skillRow({
        retrieval_json: {
          indexing: {
            languages: ['vi'],
            genres: ['xianxia'],
            runtimeStages: ['writer'],
            requires: ['core'],
          },
        },
        projectsUsingCount: 3,
      }) as never,
    );

    expect(mapped.indexing).toMatchObject({
      languages: ['vi'],
      genres: ['xianxia'],
      runtimeStages: ['writer'],
    });
    expect(mapped.projectsUsingCount).toBe(3);
  });

  it('creates a system skill through the versioned admin mutation path', async () => {
    const data = {
      createVersion: jest
        .fn()
        .mockResolvedValue(skillRow({ project_id: null })),
      audit: jest.fn(),
    };
    const service = new AdminSkillsService(
      { requireAdmin: jest.fn().mockResolvedValue(actor) } as never,
      data as never,
    );

    await service.create(request, skillInput());

    expect(data.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: null,
        expectedVersion: 0,
        actorId: 'admin-user',
        slug: 'scene-tension',
      }),
    );
    expect(data.audit).toHaveBeenCalledWith(
      'admin-user',
      'admin_skill.create',
      expect.any(Object),
      { scope: 'SYSTEM' },
    );
  });

  it('versions an existing skill using its current scope and optimistic version', async () => {
    const current = skillRow({ version: 3, project_id: 'project-id' });
    const data = {
      getDetail: jest.fn().mockResolvedValue({
        skill: current,
        versions: [current],
        credential: null,
        systemCollision: null,
        promotionNotes: [],
      }),
      createVersion: jest
        .fn()
        .mockResolvedValue(skillRow({ id: 'skill-v4', version: 4 })),
      audit: jest.fn(),
    };
    const service = new AdminSkillsService(
      { requireAdmin: jest.fn().mockResolvedValue(actor) } as never,
      data as never,
    );

    await service.version(request, 'skill-id', {
      ...skillInput(),
      expectedVersion: 3,
    });

    expect(data.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        skillId: 'skill-id',
        projectId: 'project-id',
        expectedVersion: 3,
        actorId: 'admin-user',
      }),
    );
    expect(data.audit).toHaveBeenCalledWith(
      'admin-user',
      'admin_skill.version',
      expect.any(Object),
      expect.objectContaining({
        fromSkillId: 'skill-id',
        fromVersion: 3,
        scope: 'PROJECT',
      }),
    );
  });

  it('approves a project skill for repo review without creating a system skill', async () => {
    const data = {
      getDetail: jest.fn().mockResolvedValue({
        skill: skillRow(),
        versions: [],
        credential: null,
        systemCollision: null,
        promotionNotes: [],
      }),
      updatePromotion: jest
        .fn()
        .mockResolvedValue(
          skillRow({ promotion_status: 'APPROVED_FOR_SYSTEM' }),
        ),
      audit: jest.fn(),
    };
    const service = new AdminSkillsService(
      { requireAdmin: jest.fn().mockResolvedValue(actor) } as never,
      data as never,
    );

    await service.reviewPromotion(request, 'skill-id', {
      decision: 'APPROVED_FOR_SYSTEM',
      note: 'Strong reusable craft.',
    });

    expect(data.updatePromotion).toHaveBeenCalledWith(
      'skill-id',
      'APPROVED_FOR_SYSTEM',
      'admin-user',
    );
    expect(data).not.toHaveProperty('createSystemSkill');
  });

  it('clones an archived PROJECT skill into a separate ACTIVE identity', async () => {
    const archived = skillRow({
      id: 'archived-source',
      status: 'ARCHIVED',
      version: 4,
      slug: 'demo-story-living-outline-generation',
      category: 'CHAPTER_OUTLINE',
      instruction_md:
        '# Original project-only craft body\\nKeep branching narrative futures.',
      retrieval_json: {
        name: 'demo-story-living-outline-generation',
        indexing: {
          category: 'CHAPTER_OUTLINE',
          keywords: ['xianxia'],
          triggerPhrases: ['phân nhánh dàn ý'],
          negativeTriggers: [],
          taskTypes: ['outline_edit', 'outline_generation'],
          writingFacets: ['living-outline'],
        },
      },
    });
    const created = skillRow({
      id: 'independent-clone',
      slug: 'demo-story-living-outline-generation-project',
      status: 'ACTIVE',
      version: 1,
    });
    const data = {
      getDetail: jest.fn().mockResolvedValue({ skill: archived }),
      createVersion: jest.fn().mockResolvedValue(created),
      audit: jest.fn(),
    };
    const service = new AdminSkillsService(
      { requireAdmin: jest.fn().mockResolvedValue(actor) } as never,
      data as never,
    );
    const result = await service.cloneArchived(request, archived.id, {
      name: 'demo-story-living-outline-generation-project',
    });

    expect(data.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-id',
        expectedVersion: 0,
        actorId: actor.id,
        instructionMd: archived.instruction_md,
        slug: created.slug,
        sourceRef: `skills/${created.slug}/SKILL.md`,
        retrieval: expect.objectContaining({
          name: created.slug,
          indexing: expect.objectContaining({
            taskTypes: ['outline_edit', 'outline_generation'],
          }),
        }),
      }),
    );
    expect(data.audit).toHaveBeenCalledWith(
      actor.id,
      'admin_project_skill.clone_archived',
      created,
      expect.objectContaining({ sourceSkillId: archived.id, sourceVersion: 4 }),
    );
    expect(result.id).toBe('independent-clone');
    expect(archived.status).toBe('ARCHIVED');
  });

  it('rejects cloning GLOBAL or non-archived skill rows', async () => {
    const data = {
      getDetail: jest.fn().mockResolvedValue({
        skill: skillRow({ project_id: null, status: 'ARCHIVED' }),
      }),
      createVersion: jest.fn(),
      audit: jest.fn(),
    };
    const service = new AdminSkillsService(
      { requireAdmin: jest.fn().mockResolvedValue(actor) } as never,
      data as never,
    );
    await expect(
      service.cloneArchived(request, 'skill-id', {
        name: 'new-skill-project',
      }),
    ).rejects.toThrow('Only archived PROJECT skills can be cloned');
    expect(data.createVersion).not.toHaveBeenCalled();
  });

  it('surfaces a system slug collision in the promotion package', async () => {
    const data = {
      getDetail: jest.fn().mockResolvedValue({
        skill: skillRow(),
        versions: [skillRow()],
        credential: null,
        systemCollision: {
          id: 'system-skill',
          version: 3,
          source_ref: '@novelos/skills/scene-tension/SKILL.md',
        },
      }),
    };
    const service = new AdminSkillsService(
      { requireAdmin: jest.fn().mockResolvedValue(actor) } as never,
      data as never,
    );

    const result = await service.preparePromotionPackage(request, 'skill-id');

    expect(result.collision).toMatchObject({ id: 'system-skill', version: 3 });
    expect(result.suggestedDestination).toBe(
      'novelos/skills/scene-tension/SKILL.md',
    );
    expect(result.files['SKILL.md']).toContain('# Skill body');
  });
});

function skillInput() {
  return {
    name: 'scene-tension',
    description: 'Scene tension guidance.',
    instructionMd: '# Skill body',
    indexing: {
      category: 'SCENE_WRITING',
      keywords: ['tension'],
      triggerPhrases: ['increase scene tension'],
      negativeTriggers: [],
      taskTypes: ['write_chapter'],
      writingFacets: ['tension'],
    },
  };
}

function skillRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'skill-id',
    project_id: 'project-id',
    slug: 'scene-tension',
    name: 'scene-tension',
    description: 'Scene tension guidance.',
    category: 'SCENE_WRITING',
    status: 'ACTIVE',
    version: 1,
    instruction_md: '# Skill body',
    retrieval_json: {
      schemaVersion: '1.0',
      name: 'scene-tension',
      indexing: {},
    },
    tags: ['tension'],
    priority: 0,
    source_ref: 'skills/scene-tension/SKILL.md',
    source_hash: 'hash',
    created_by_type: 'GPT',
    created_by_gpt_credential_id: 'credential-id',
    promotion_status: 'CANDIDATE',
    created_at: '2026-09-10T00:00:00.000Z',
    updated_at: '2026-09-10T00:00:00.000Z',
    project: { id: 'project-id', name: 'Project', slug: 'project' },
    usageCount: 0,
    approvalCount: 0,
    rejectionCount: 0,
    ...overrides,
  };
}
