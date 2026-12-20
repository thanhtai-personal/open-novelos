import { BadRequestException } from '@nestjs/common';
import { validateProjectSkillBundle } from '@server/root/modules/story-workflow/project-skill-bundle';

const validBundle = {
  name: 'scene-tension-project-override',
  description: 'Project-specific scene tension guidance.',
  instructionMd: '# Scene tension\n\nKeep pressure causal and visible.',
  indexing: {
    category: 'SCENE_WRITING',
    keywords: ['tension', 'scene'],
    triggerPhrases: ['increase scene tension'],
    negativeTriggers: ['database'],
    taskTypes: ['write_chapter', 'prose_revise'],
    writingFacets: ['tension', 'pacing'],
  },
};

describe('validateProjectSkillBundle', () => {
  it('normalizes bounded retrieval metadata and derives a safe source ref', () => {
    expect(validateProjectSkillBundle(validBundle)).toMatchObject({
      slug: 'scene-tension-project-override',
      sourceRef: 'skills/scene-tension-project-override/SKILL.md',
      retrieval: {
        schemaVersion: '1.0',
        name: 'scene-tension-project-override',
        indexing: validBundle.indexing,
      },
    });
  });

  it.each(['../system', 'skills/foo', '@novelos/skills/foo', 'foo\\bar'])(
    'rejects unsafe slug %s',
    (name) => {
      expect(() =>
        validateProjectSkillBundle({ ...validBundle, name }),
      ).toThrow(BadRequestException);
    },
  );

  it('rejects secret-bearing instruction bodies', () => {
    expect(() =>
      validateProjectSkillBundle({
        ...validBundle,
        instructionMd: 'SUPABASE_SERVICE_ROLE_KEY=secret-value',
      }),
    ).toThrow(BadRequestException);
  });

  it('rejects unsupported categories and task types', () => {
    expect(() =>
      validateProjectSkillBundle({
        ...validBundle,
        indexing: { ...validBundle.indexing, category: 'DATABASE_ADMIN' },
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateProjectSkillBundle({
        ...validBundle,
        indexing: { ...validBundle.indexing, taskTypes: ['deploy_prod'] },
      }),
    ).toThrow(BadRequestException);
  });
});
