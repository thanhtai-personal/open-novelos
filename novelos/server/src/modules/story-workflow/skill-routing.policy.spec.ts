import {
  requiredSkillPoliciesForOperation,
  requiredSkillPoliciesForWorkflowSteps,
} from '@server/root/modules/story-workflow/skill-routing.policy';

describe('GLOBAL NovelOS skill routing for all MCP-connected AI clients', () => {
  const names = (
    op: string,
    payload: Record<string, unknown> = {},
    response?: unknown,
  ) =>
    requiredSkillPoliciesForOperation(op, payload, response).map(
      (p) => p.canonicalName,
    );

  it('exposes only universal global craft; never requires GPT plugin adapters', () => {
    for (const op of [
      'prepareOutlineContext',
      'getActiveOutline',
      'getOutlineRefinementChildren',
      'validateOutlineCandidate',
      'createOutlineProposal',
      'getRecentManuscript',
      'createChapterDraft',
      'settleChapterWorldState',
      'workflowPermission',
      'softDeleteStoryRecord',
    ]) {
      const required = requiredSkillPoliciesForOperation(op, {});
      expect(
        required.every((policy) => policy.requirement === 'STORY_CRAFT'),
      ).toBe(true);
      expect(
        required.every((policy) =>
          policy.sourceRef.startsWith('@novelos/skills/'),
        ),
      ).toBe(true);
      expect(required.map((p) => p.canonicalName)).not.toContain(
        'novelos-outline-workflow',
      );
      expect(required.map((p) => p.canonicalName)).not.toContain(
        'novelos-chapter-continuity',
      );
      expect(required.map((p) => p.canonicalName)).not.toContain(
        'novelos-review-actions',
      );
    }
  });

  it('routes graph work through independent GLOBAL modeling capabilities', () => {
    expect(names('createOutlineProposal')).toEqual([
      'novelos-outline-engineering',
      'novelos-graph-node-modeling',
      'novelos-graph-edge-modeling',
      'novelos-graph-integrity-audit',
    ]);
    expect(names('validateOutlineCandidate')).toEqual(
      names('createOutlineProposal'),
    );
    expect(names('getActiveOutline')).toEqual(['novelos-outline-engineering']);
    expect(names('createChapterDraft')).toEqual([
      'novelos-scene-beat-planning',
      'novelos-novel-writing',
      'description-atmosphere',
      'novelos-fiction-critic',
      'novelos-prose-editing-rewrite',
      'novelos-writing-evaluation-memory',
    ]);
  });

  it('routes neutral selective-description craft within Writer without forcing a project tone', () => {
    const stages = names('createChapterDraft', { outputLanguage: 'vi' });
    expect(stages.indexOf('description-atmosphere')).toBeGreaterThan(
      stages.indexOf('novelos-novel-writing'),
    );
    expect(stages.indexOf('description-atmosphere')).toBeLessThan(
      stages.indexOf('novelos-fiction-critic'),
    );
    expect(
      stages.filter((name) => name === 'description-atmosphere'),
    ).toHaveLength(1);
  });

  it('keeps permission gates in server-side policy, not an optional ChatGPT adapter', () => {
    expect(names('workflowPermission')).toEqual([]);
    expect(names('softDeleteStoryRecord')).toEqual([]);
    expect(names('settleChapterWorldState')).toEqual([
      'novelos-project-source-management',
    ]);
    expect(
      names('dispatchGptTask', { type: 'REVIEW_CHAPTER_CONCEPT_BANK' }),
    ).toEqual(['novelos-reader-chapter-packaging']);
  });

  it('dispatches by actual task/document type without GPT plugin dependency', () => {
    expect(
      names('prepareStoryContext', { taskType: 'outline_generation' }),
    ).toEqual(['novelos-outline-engineering']);
    expect(names('prepareStoryContext', { taskType: 'write_chapter' })).toEqual(
      names('createChapterDraft'),
    );
    expect(names('getStoryDocument', {}, { type: 'ARC_OUTLINE' })).toEqual([
      'novelos-outline-engineering',
    ]);
    expect(names('getStoryDocument', {}, { type: 'CHAPTER' })).toEqual([
      'novelos-novel-writing',
      'description-atmosphere',
    ]);
    expect(
      names('createRevision', { targetDocumentType: 'ARC_OUTLINE' }),
    ).toEqual(names('createOutlineProposal'));
    expect(names('createRevision', { targetDocumentType: 'CHAPTER' })).toEqual(
      names('createChapterDraft'),
    );
  });

  it('routes only the unskipped chapter stages when the author directs a shorter workflow', () => {
    expect(
      names('prepareStoryContext', {
        taskType: 'chapter_write',
        authorDirection: { skippedSteps: ['SKILLS', 'OUTLINE'] },
      }),
    ).toEqual([]);
    expect(
      names('createChapterDraft', {
        authorDirection: {
          skippedSteps: ['SCENE_PLAN', 'CRITIC_REVISER', 'WRITING_EVAL'],
        },
      }),
    ).toEqual(['novelos-novel-writing', 'description-atmosphere']);
    expect(
      names('createRevision', {
        targetDocumentType: 'CHAPTER',
        authorDirection: { skippedSteps: ['SKILLS'] },
      }),
    ).toEqual([]);
    expect(
      names('createRevision', {
        targetDocumentType: 'ARC_OUTLINE',
        authorDirection: { skippedSteps: ['SKILLS'] },
      }),
    ).toEqual(names('createOutlineProposal'));
  });

  it('exposes only GLOBAL skill loading steps', () => {
    expect(
      requiredSkillPoliciesForWorkflowSteps([
        'LOAD_LIVING_OUTLINE_SKILL',
        'LOAD_OUTLINE_ENGINEERING_SKILL',
        'LOAD_NOVEL_WRITING_SKILL',
      ]),
    ).toEqual([
      expect.objectContaining({
        canonicalName: 'novelos-living-outline-generation',
        requirement: 'STORY_CRAFT',
      }),
      expect.objectContaining({
        canonicalName: 'novelos-outline-engineering',
        requirement: 'STORY_CRAFT',
      }),
      expect.objectContaining({
        canonicalName: 'novelos-novel-writing',
        requirement: 'STORY_CRAFT',
      }),
    ]);
  });
  it('requires the GLOBAL Vietnamese-native skill for Vietnamese chapter-map work', () => {
    expect(
      names('prepareStoryContext', {
        taskType: 'chapter_map',
        outputLanguage: 'vi',
      }),
    ).toEqual([
      'novelos-outline-engineering',
      'novelos-vietnamese-native-prose',
    ]);
    expect(
      names('prepareOutlineContext', {
        outputLanguage: 'vi',
        scope: 'Danh sách chương Quỷ Long',
      }),
    ).toEqual([
      'novelos-outline-engineering',
      'novelos-vietnamese-native-prose',
    ]);
    const revision = names('createRevision', {
      targetDocumentType: 'CHAPTER_OUTLINE',
      contentMd: 'Chương 006 — Hơi thở phía sau vực',
    });
    expect(revision).toContain('novelos-vietnamese-native-prose');
    expect(revision).toContain('novelos-outline-engineering');
    expect(
      names('validateOutlineCandidate', {
        contentMd: 'Chương 003 — Một lời hứa dưới vực',
      }),
    ).toContain('novelos-vietnamese-native-prose');
    expect(
      names('createOutlineProposal', {
        outputLanguage: 'vi',
      }),
    ).toContain('novelos-vietnamese-native-prose');
  });

  it('loads Vietnamese-native prose for Vietnamese chapter drafting and context', () => {
    expect(
      names('createChapterDraft', {
        contentMd: 'Trời vừa sáng, nàng bước vào sân.',
      }),
    ).toContain('novelos-vietnamese-native-prose');
    expect(
      names('prepareStoryContext', {
        taskType: 'write_chapter',
        query: 'Viết chương tiếp theo',
      }),
    ).toContain('novelos-vietnamese-native-prose');
    expect(
      names('createChapterDraft', {
        contentMd: 'At dawn, she entered the courtyard.',
      }),
    ).not.toContain('novelos-vietnamese-native-prose');
  });

  it('does not impose Vietnamese-native prose on an English outline', () => {
    expect(
      names('prepareOutlineContext', {
        outputLanguage: 'en',
        scope: 'Create the next outline',
      }),
    ).toEqual(['novelos-outline-engineering']);
    expect(
      names('createRevision', {
        targetDocumentType: 'CHAPTER_OUTLINE',
        contentMd: 'Chapter 6: Lost at night',
      }),
    ).not.toContain('novelos-vietnamese-native-prose');
  });
});

describe('Plan 02 S2 stage-aware language precedence', () => {
  it('keeps explicit English authoritative despite Vietnamese source quotations', () => {
    expect(
      requiredSkillPoliciesForOperation('createChapterDraft', {
        outputLanguage: 'en',
        contentMd: 'Trời vừa sáng, nàng vào sân.',
      }).map((row) => row.canonicalName),
    ).not.toContain('novelos-vietnamese-native-prose');
  });
  it('places a unique Vietnamese final skill last when output is vi', () => {
    const policies = requiredSkillPoliciesForOperation('createChapterDraft', {
      outputLanguage: 'vi',
      contentMd: 'Lâm bước đi.',
    });
    expect(policies.at(-1)?.canonicalName).toBe(
      'novelos-vietnamese-native-prose',
    );
    expect(
      policies.filter(
        (row) => row.canonicalName === 'novelos-vietnamese-native-prose',
      ),
    ).toHaveLength(1);
  });
});
