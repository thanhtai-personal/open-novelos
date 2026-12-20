import { resolveOutlineLanguageRouting } from '@server/root/modules/story-workflow/outline-language-routing.policy';

describe('resolveOutlineLanguageRouting', () => {
  it('composes the Vietnamese rewrite capability with outline engineering for Vietnamese L2 requests', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'outline_generation',
        query: 'Viết L2 cho node này',
        projectSlug: 'demo-story',
      }),
    ).toMatchObject({
      outputLanguage: 'vi',
      outlineEngineering: {
        skillName: 'novelos-outline-engineering',
        required: true,
      },
      vietnameseNativeProse: {
        skillId: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
        skillName: 'novelos-vietnamese-native-prose',
        version: 4,
        mode: 'POLISH',
        stage: 'VIETNAMESE_FINAL',
        styleProfile: 'VI_CLASSICAL_XIANXIA',
        independentWorkflowStage: true,
        pendingCloudSkillUpdate: true,
      },
    });
  });

  it('routes structure for English outlines without the Vietnamese prose capability', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'outline_generation',
        query: 'Generate L2 for this node',
        outputLanguage: 'en',
        projectSlug: 'english-project',
      })?.vietnameseNativeProse,
    ).toBeNull();
  });

  it('routes createRevision only when its target is an outline', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'createRevision',
        targetDocumentType: 'ARC_OUTLINE',
        outputLanguage: 'Vietnamese',
      })?.vietnameseNativeProse,
    ).toMatchObject({
      skillId: '37cc7e8d-93c2-5a1f-80fa-6a778ab4e392',
      version: 4,
    });
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'createRevision',
        targetDocumentType: 'CHAPTER',
        outputLanguage: 'vi',
      }),
    ).toBeNull();
  });

  it('recognizes direct L1-L7 task labels even when the task type omits the word outline', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'Làm L4',
        projectSlug: 'modern-project',
      })?.vietnameseNativeProse?.styleProfile,
    ).toBe('VI_MODERN_LITERARY');
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'rewrite_L7',
        outputLanguage: 'vi',
        projectSlug: 'modern-project',
      })?.vietnameseNativeProse?.styleProfile,
    ).toBe('VI_MODERN_LITERARY');
  });

  it('selects the modern Vietnamese profile when no project-specific profile overrides it', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'outline_edit',
        query: 'Sửa dàn ý này',
        projectSlug: 'modern-project',
      })?.vietnameseNativeProse?.styleProfile,
    ).toBe('VI_MODERN_LITERARY');
  });

  it('lets an explicit project writing profile override the default profile', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'chapter_list_edit',
        query: 'Viết tiếp chapter map L5',
        projectSlug: 'demo-story',
        projectStyleProfile: 'VI_MODERN_LITERARY',
      })?.vietnameseNativeProse?.styleProfile,
    ).toBe('VI_MODERN_LITERARY');
  });

  it('ignores non-outline Vietnamese tasks', () => {
    expect(
      resolveOutlineLanguageRouting({
        taskType: 'write_chapter',
        query: 'Viết chương tiếp theo',
      }),
    ).toBeNull();
  });
});
