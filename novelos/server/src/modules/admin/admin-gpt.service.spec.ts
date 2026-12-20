import { BadRequestException } from '@nestjs/common';
import { AdminGptService } from '@server/root/modules/admin/admin-gpt.service';

function createService() {
  const skills = {
    create: jest
      .fn()
      .mockResolvedValue({ id: 'global-skill', projectId: null }),
  };
  const service = new AdminGptService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    skills as never,
  );
  return { service, skills };
}

describe('AdminGptService protected internals boundary', () => {
  it.each(['read', 'content', 'finance', 'access', 'operations'] as const)(
    'rejects an unregistered %s action',
    (group) => {
      const { service } = createService();
      expect(() =>
        service[group]({} as never, { type: '__proto__', payload: {} }),
      ).toThrow(BadRequestException);
    },
  );

  it.each(['skills', 'skill-detail', 'internal-docs', 'internal-doc-detail'])(
    'does not expose %s through the AI-specific read surface',
    (type) => {
      const { service } = createService();

      expect(() =>
        service.read({} as never, {
          type,
          id: 'internal-id',
          payload: {},
        }),
      ).toThrow(BadRequestException);
    },
  );

  it('does not provide an AI skill-administration group', () => {
    const { service } = createService();
    expect(
      (service as unknown as Record<string, unknown>).skills,
    ).toBeUndefined();
  });

  it('creates a GLOBAL skill from supplied content without project scope', async () => {
    const { service, skills } = createService();
    const request = {} as never;
    const payload = {
      name: 'zero-dimensional-time',
      description: 'Research on zero-dimensional space and time.',
      instructionMd:
        '# Research\nDistinguish mathematical models from fiction.',
      indexing: {
        category: 'IDEATION',
        keywords: ['time'],
        triggerPhrases: ['zero-dimensional time'],
        negativeTriggers: [],
        taskTypes: ['research_lookup'],
        writingFacets: [],
      },
    };

    await expect(
      service.operations(request, { type: 'create-global-skill', payload }),
    ).resolves.toEqual({ id: 'global-skill', projectId: null });
    expect(skills.create).toHaveBeenCalledWith(request, {
      ...payload,
      projectId: null,
    });
  });

  it('rejects a project scope in the GLOBAL skill action', () => {
    const { service, skills } = createService();

    expect(() =>
      service.operations({} as never, {
        type: 'create-global-skill',
        payload: { projectId: 'project-id' },
      }),
    ).toThrow(BadRequestException);
    expect(skills.create).not.toHaveBeenCalled();
  });
});
