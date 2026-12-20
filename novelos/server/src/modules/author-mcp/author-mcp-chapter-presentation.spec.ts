import { deriveChapterPresentation } from '@server/root/modules/author-mcp/author-mcp-chapter-presentation';

describe('deriveChapterPresentation edge cases', () => {
  const currentChapter = {
    id: 'chapter-7',
    chapterNumber: 7,
    title: 'Chapter 7',
    versionKind: 'WORKING',
    baseVersionId: 'version-7',
    baseOwnerRevision: 12,
  };
  const chapterized = {
    chapterization: { level: 'CURRENT', status: 'CHAPTERIZED' },
  };
  const base = {
    items: [currentChapter],
    progress: chapterized,
    selectedChapter: currentChapter,
    selectionMissing: false,
    selectionRequested: false,
    pendingReview: null,
    activities: [],
  };

  it('does not invent a next chapter or title without backend facts', () => {
    const result = deriveChapterPresentation({
      ...base,
      items: [],
      selectedChapter: null,
      progress: chapterized,
    });
    expect(result.mode).toBe('registry');
    expect(result.selectedChapter).toBeNull();
    expect(result.primaryAction).toBeNull();
    expect(result).not.toHaveProperty('nextChapterNumber');
    expect(result).not.toHaveProperty('nextChapterTitle');
  });

  it('treats a removed selection and stale review base as refresh-only', () => {
    for (const input of [
      { ...base, selectionRequested: true, selectionMissing: true },
      {
        ...base,
        selectionRequested: true,
        pendingReview: { reviewId: 'review-7', stale: true },
      },
    ]) {
      expect(deriveChapterPresentation(input)).toMatchObject({
        mode: 'stale',
        primaryAction: { id: 'refresh' },
        canLaunchCreativeAction: false,
        pendingReviewId: null,
      });
    }
  });

  it('never revives a historical manuscript when progress is LV0', () => {
    const result = deriveChapterPresentation({
      ...base,
      items: [{ ...currentChapter, versionKind: 'APPROVED' }],
      selectedChapter: { ...currentChapter, versionKind: 'APPROVED' },
      selectionRequested: true,
      progress: {
        chapterization: { level: 'LV0', status: 'UNCHAPTERIZED' },
      },
    });
    expect(result.mode).toBe('unchapterized');
    expect(result.selectedChapter).toBeNull();
    expect(result.canLaunchCreativeAction).toBe(false);
  });
});
