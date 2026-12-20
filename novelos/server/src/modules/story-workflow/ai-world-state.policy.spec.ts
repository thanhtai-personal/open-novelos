import {
  chapterWorldDeltaEvidenceIssues,
  deriveAiWorldStateConvergence,
  normalizeChapterWorldDelta,
  type ApprovedChapterProgress,
} from '@server/root/modules/story-workflow/ai-world-state.policy';

function chapter(chapterNumber: number, version = 1): ApprovedChapterProgress {
  return {
    chapter: chapterNumber,
    documentId: `chapter-${chapterNumber}`,
    versionId: `chapter-${chapterNumber}-v${version}`,
    title: `Chapter ${chapterNumber}`,
    status: 'APPROVED',
  };
}

describe('AI world-state policy', () => {
  it('treats approved chapters as unsettled when there is no checkpoint', () => {
    expect(
      deriveAiWorldStateConvergence([chapter(1), chapter(2)], null),
    ).toEqual({
      latestApprovedChapter: 2,
      settledThroughChapter: 0,
      converged: false,
      firstUnsettledChapter: 1,
      unsettledApprovedChapters: [1, 2],
    });
  });

  it('accepts version-matched chapter projections as converged', () => {
    expect(
      deriveAiWorldStateConvergence([chapter(1), chapter(2)], {
        settledThroughChapter: 2,
        chapters: [
          {
            chapter: 1,
            chapterVersionId: 'chapter-1-v1',
            projectionStatus: 'current',
          },
          {
            chapter: 2,
            chapterVersionId: 'chapter-2-v1',
            projectionStatus: 'current',
          },
        ],
      }),
    ).toMatchObject({
      settledThroughChapter: 2,
      converged: true,
      firstUnsettledChapter: null,
      unsettledApprovedChapters: [],
    });
  });

  it('marks a revised chapter version unsettled even when the chapter number was settled before', () => {
    expect(
      deriveAiWorldStateConvergence([chapter(1), chapter(2, 2), chapter(3)], {
        settledThroughChapter: 3,
        chapters: [
          {
            chapter: 1,
            chapterVersionId: 'chapter-1-v1',
            projectionStatus: 'current',
          },
          {
            chapter: 2,
            chapterVersionId: 'chapter-2-v1',
            projectionStatus: 'current',
          },
          {
            chapter: 3,
            chapterVersionId: 'chapter-3-v1',
            projectionStatus: 'current',
          },
        ],
      }),
    ).toMatchObject({
      settledThroughChapter: 1,
      converged: false,
      firstUnsettledChapter: 2,
      unsettledApprovedChapters: [2],
    });
  });

  it('treats version-matched downstream points as unsettled when their projections are stale', () => {
    const result = deriveAiWorldStateConvergence(
      [chapter(1), chapter(2), chapter(3)],
      {
        chapters: [
          {
            chapter: 1,
            chapterVersionId: 'chapter-1-v1',
            projectionStatus: 'current',
          },
          {
            chapter: 2,
            chapterVersionId: 'chapter-2-v1',
            projectionStatus: 'current',
          },
          {
            chapter: 3,
            chapterVersionId: 'chapter-3-v1',
            projectionStatus: 'stale',
          },
        ],
      },
    );
    expect(result.unsettledApprovedChapters).toEqual([3]);
  });

  it('keeps legacy unversioned checkpoints readable but requires versioned backfill before AI use', () => {
    expect(
      deriveAiWorldStateConvergence([chapter(1), chapter(2), chapter(3)], {
        settledThroughChapter: 2,
        chapters: [{ chapter: 1 }, { chapter: 2 }],
      }),
    ).toMatchObject({
      settledThroughChapter: 0,
      converged: false,
      firstUnsettledChapter: 1,
      unsettledApprovedChapters: [1, 2, 3],
    });
  });

  it('normalizes a prose-derived world delta and rejects an empty one', () => {
    expect(normalizeChapterWorldDelta({})).toBeNull();
    const normalized = normalizeChapterWorldDelta({
        summary: 'Nhân vật rời sơn môn.',
        timelineEvents: [{ label: 'legacy event must be ignored' }],
        characters: [
          {
            name: 'A',
            relevance: 'appears',
            evidence: ['A rời sơn môn.'],
            location: 'Sơn đạo',
            condition: 'Bình thường',
            currentActivity: 'đi về phía bắc',
            goal: 'tìm sư phụ',
          },
        ],
        worldChanges: [{ kind: 'LOCATION_STATE', location: 'Sơn môn' }],
        threads: [{ id: 'thread-1', state: 'OPEN' }],
    });
    expect(normalized).toMatchObject({
      summary: 'Nhân vật rời sơn môn.',
      characters: [
        {
          name: 'A',
          relevance: 'appears',
          evidence: ['A rời sơn môn.'],
          location: 'Sơn đạo',
          currentActivity: 'đi về phía bắc',
          goal: 'tìm sư phụ',
        },
      ],
    });
    expect(normalized).not.toHaveProperty('timelineEvents');
  });
  it('accepts character state with optional relevance/evidence without dropping continuity', () => {
    const delta = normalizeChapterWorldDelta({
      summary: 'Chương mở đầu.',
      characters: [{ name: 'Lâm', location: 'Sơn môn' }],
      worldChanges: [],
      threads: [],
    });
    expect(delta?.characters).toEqual([{ name: 'Lâm', location: 'Sơn môn' }]);
    expect(chapterWorldDeltaEvidenceIssues(delta!, 'Lâm rời sơn môn.')).toEqual(
      [],
    );
  });

  it('returns actionable field paths for hallucinated character evidence', () => {
    const delta = normalizeChapterWorldDelta({
      summary: 'Chương mở đầu.',
      characters: [
        { name: 'Lâm', relevance: 'appears', evidence: ['Lâm rời sơn môn.'] },
        {
          name: 'Vân',
          relevance: 'plot_relevant_reference',
          evidence: ['Trích dẫn không có thật'],
        },
      ],
      worldChanges: [],
      threads: [],
    })!;
    expect(chapterWorldDeltaEvidenceIssues(delta, 'Lâm rời sơn môn.')).toEqual([
      {
        field: 'worldDelta.characters[1].evidence',
        character: 'Vân',
        excerpt: 'Trích dẫn không có thật',
      },
    ]);
  });
});
