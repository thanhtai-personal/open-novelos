import { storyChapterNumber } from '@server/root/modules/story-workflow/story-content-visibility.util';

describe('storyChapterNumber', () => {
  it('reads the chapter label instead of a filename segment suffix', () => {
    expect(
      storyChapterNumber('manuscript/drafts/00004_Chuong-4-qua-mon--02.md'),
    ).toBe(4);
    expect(
      storyChapterNumber('manuscript/drafts/chapter-004-opening--03.md'),
    ).toBe(4);
    expect(storyChapterNumber('chapter-4')).toBe(4);
    expect(storyChapterNumber('4')).toBe(4);
  });

  it('does not guess a chapter from an unrelated identifier', () => {
    expect(storyChapterNumber('review-2026-04')).toBeNull();
    expect(storyChapterNumber('chapter-0')).toBeNull();
  });
});
