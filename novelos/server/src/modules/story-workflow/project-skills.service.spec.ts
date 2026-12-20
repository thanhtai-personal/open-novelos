import { ForbiddenException } from '@nestjs/common';
import { ProjectSkillsService } from '@server/root/modules/story-workflow/project-skills.service';

const bundle = {
  name: 'scene-tension-project-override',
  description: 'Project-specific scene tension guidance.',
  instructionMd: '# Scene tension\n\nKeep pressure causal.',
  indexing: {
    category: 'SCENE_WRITING',
    keywords: ['tension'],
    triggerPhrases: ['increase tension'],
    negativeTriggers: [],
    taskTypes: ['write_chapter'],
    writingFacets: ['tension'],
  },
};

const principal = {
  credentialId: 'credential-a',
  openId: 'oid_a',
  projectId: 'project-a',
  userId: 'user-a',
  allowProjectSkillWrite: true,
};

describe('ProjectSkillsService', () => {
  const projects = () => ({
    claimIdempotency: jest
      .fn()
      .mockResolvedValue({ claimed: true, response: null }),
    completeIdempotency: jest.fn(),
    releaseIdempotency: jest.fn(),
  });

  it('denies mutation unless the credential explicitly opted in', async () => {
    const data = { createVersion: jest.fn(), audit: jest.fn() };
    const service = new ProjectSkillsService(
      data as never,
      projects() as never,
    );

    await expect(
      service.create(
        'project-a',
        {
          ...principal,
          allowProjectSkillWrite: false,
        },
        bundle,
        'request-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(data.createVersion).not.toHaveBeenCalled();
  });

  it('allows an authenticated author owner without pretending to have a GPT credential', async () => {
    const data = {
      createVersion: jest.fn().mockResolvedValue(skillRow()),
      audit: jest.fn(),
    };
    const service = new ProjectSkillsService(
      data as never,
      projects() as never,
    );

    await expect(
      service.create(
        'project-a',
        { ...principal, credentialId: null },
        bundle,
        'author-oauth-create',
      ),
    ).resolves.toMatchObject({ id: 'skill-v1', scope: 'PROJECT' });
    expect(data.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-a',
        userId: 'user-a',
        credentialId: null,
      }),
    );
    expect(data.audit).toHaveBeenCalledWith(
      'user-a',
      'gpt_project_skill.create',
      expect.objectContaining({ project_id: 'project-a' }),
      null,
    );
  });

  it('derives project scope and source ref instead of accepting caller paths', async () => {
    const row = skillRow();
    const data = {
      createVersion: jest.fn().mockResolvedValue(row),
      audit: jest.fn(),
    };
    const service = new ProjectSkillsService(
      data as never,
      projects() as never,
    );

    await expect(
      service.create('project-a', principal, bundle, 'request-1'),
    ).resolves.toMatchObject({ id: 'skill-v1', version: 1, scope: 'PROJECT' });
    expect(data.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-a',
        credentialId: 'credential-a',
        expectedVersion: 0,
        sourceRef: 'skills/scene-tension-project-override/SKILL.md',
      }),
    );
  });

  it('keeps author automation bound to its resolved project', async () => {
    const data = { createVersion: jest.fn(), audit: jest.fn() };
    const service = new ProjectSkillsService(
      data as never,
      projects() as never,
    );

    await expect(
      service.create('project-b', principal, bundle, 'request-2'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(data.createVersion).not.toHaveBeenCalled();
  });

  it('requires the caller expected version when creating a new version', async () => {
    const data = {
      createVersion: jest.fn().mockResolvedValue(skillRow({ version: 2 })),
      audit: jest.fn(),
    };
    const service = new ProjectSkillsService(
      data as never,
      projects() as never,
    );

    await service.version(
      'project-a',
      'skill-v1',
      principal,
      {
        ...bundle,
        expectedVersion: 1,
      },
      'request-3',
    );

    expect(data.createVersion).toHaveBeenCalledWith(
      expect.objectContaining({
        skillId: 'skill-v1',
        expectedVersion: 1,
      }),
    );
  });
});

function skillRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'skill-v1',
    project_id: 'project-a',
    slug: bundle.name,
    name: bundle.name,
    description: bundle.description,
    domain: 'STORY',
    category: 'SCENE_WRITING',
    status: 'ACTIVE',
    version: 1,
    retrieval_json: {},
    tags: ['tension'],
    priority: 0,
    source_ref: `skills/${bundle.name}/SKILL.md`,
    source_hash: 'hash',
    created_by_type: 'GPT',
    promotion_status: 'NOT_REQUESTED',
    updated_at: '2026-09-10T00:00:00.000Z',
    ...overrides,
  };
}
