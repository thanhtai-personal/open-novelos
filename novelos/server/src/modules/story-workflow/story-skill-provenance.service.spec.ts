import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';

describe('StoryResourcesService outline node skill evidence', () => {
  const skillId = '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392';
  const declarations = [
    {
      stableId: 'l2-node',
      skillId,
      version: 2,
      usageStage: 'GENERATION' as const,
      appliedReported: true,
    },
  ];

  function createService() {
    const resources = {
      getSkill: jest.fn().mockResolvedValue({
        id: skillId,
        name: 'Outline craft',
        version: 2,
        domain: 'STORY',
        resource_scope: 'GLOBAL',
      }),
      listRecentSkillReads: jest.fn().mockResolvedValue([
        {
          skill_id: skillId,
          skill_version: 2,
          read_at: '2026-10-14T00:00:00Z',
        },
      ]),
      addNodeSkillProvenance: jest.fn().mockResolvedValue(undefined),
    };
    return {
      service: new StoryResourcesService({} as never, resources as never),
      resources,
    };
  }

  it('accepts only a matching scoped MCP read as LOADED', async () => {
    const { service, resources } = createService();
    const rows = await service.planOutlineNodeSkillProvenance({
      projectId: 'project-1',
      ownerUserId: 'author-1',
      unitIds: ['l2-node'],
      declarations,
      runId: 'run-1',
      readSession: {
        userId: 'author-1',
        oauthClientId: 'client-1',
        chatSessionHash: 'session-1',
      },
    });
    expect(resources.listRecentSkillReads).toHaveBeenCalledWith({
      projectId: 'project-1',
      userId: 'author-1',
      oauthClientId: 'client-1',
      chatSessionHash: 'session-1',
    });
    expect(rows.map((row) => row.usageStatus)).toEqual([
      'LOADED',
      'APPLIED_REPORTED',
    ]);
    await service.addOutlineNodeSkillProvenance(
      'project-1',
      'proposal-version',
      rows,
    );
    expect(resources.addNodeSkillProvenance).toHaveBeenCalledWith(
      'project-1',
      'proposal-version',
      rows,
    );
  });

  it('keeps the AI report while omitting LOADED without a session', async () => {
    const { service, resources } = createService();
    const rows = await service.planOutlineNodeSkillProvenance({
      projectId: 'project-1',
      ownerUserId: 'author-1',
      unitIds: ['l2-node'],
      declarations,
      runId: 'run-2',
    });
    expect(resources.listRecentSkillReads).not.toHaveBeenCalled();
    expect(rows.map((row) => row.usageStatus)).toEqual(['APPLIED_REPORTED']);
  });
});
