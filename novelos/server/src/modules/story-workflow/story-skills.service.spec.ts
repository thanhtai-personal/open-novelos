import { StorySkillsService } from '@server/root/modules/story-workflow/story-skills.service';
import { skillRow } from '@server/root/modules/story-workflow/story-resources.service.spec-fixtures';

describe('StorySkillsService.get', () => {
  it('returns a long skill body without cutting off its ending', async () => {
    const instructionMd = `${'Craft guidance.\n'.repeat(1_200)}## Final instruction\nKeep this ending.`;
    const resources = {
      getSkill: jest
        .fn()
        .mockResolvedValue(skillRow({ instruction_md: instructionMd })),
      listUsage: jest.fn().mockResolvedValue([]),
      listFeedback: jest.fn().mockResolvedValue([]),
      loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
      recordEvents: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StorySkillsService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project', owner_user_id: null }),
      } as never,
      resources as never,
    );

    const result = await service.get('project', 'skill');

    expect(instructionMd.length).toBeGreaterThan(16_000);
    expect(result.instructionMd).toBe(instructionMd);
    expect(result.truncated).toBe(false);
  });

  it('lists reference paths and reads only the selected file from the same skill version', async () => {
    const resources = {
      getSkill: jest.fn().mockResolvedValue(
        skillRow({
          reference_files_json: {
            'lexicon.yml': 'terms:\n  - tu luyện',
            'examples.md': '# Genre contrast\nBetter prose.',
            'references/craft/scene.md': '# Scene craft\nFull guidance.',
            'references/rubrics/review.md': '# Review rubric\nFull rubric.',
          },
        }),
      ),
      listUsage: jest.fn().mockResolvedValue([]),
      listFeedback: jest.fn().mockResolvedValue([]),
      loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
      recordEvents: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StorySkillsService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project', owner_user_id: null }),
      } as never,
      resources as never,
    );
    const result = await service.get(
      'project',
      'skill',
      'references/craft/scene.md',
    );
    expect(result.referencePaths).toEqual([
      'examples.md',
      'lexicon.yml',
      'references/craft/scene.md',
      'references/rubrics/review.md',
    ]);
    expect(result.referenceMd).toBe('# Scene craft\nFull guidance.');
    expect(result).not.toHaveProperty('instructionMd');

    const rootReference = await service.get('project', 'skill', 'lexicon.yml');
    expect(rootReference.referencePath).toBe('lexicon.yml');
    expect(rootReference.referenceMd).toBe('terms:\n  - tu luyện');
    expect(rootReference).not.toHaveProperty('instructionMd');

    await expect(
      service.get('project', 'skill', 'references/../secret.md'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'NOT_FOUND' }),
    });
  });
});
