import { replayProvisionalChapterWorldState } from '@server/root/modules/story-workflow/story-world-state-projection.util';

function source(
  chapterNumber: number,
  contentJson: Record<string, unknown> | null,
  branch: 'PUBLIC' | 'EDIT' | 'RAW' = 'RAW',
) {
  return {
    chapterNumber,
    documentId: `chapter-${chapterNumber}`,
    versionId: `version-${chapterNumber}`,
    branch,
    contentJson,
  };
}

describe('provisional chapter world-state replay', () => {
  it('combines consecutive selected RAW deltas without changing settled state', () => {
    const first = source(1, {
      aiWorldDelta: {
        summary: 'Linh reaches the pass.',
        characters: [{ name: 'Linh', location: 'North pass' }],
        worldChanges: [{ place: 'North pass' }],
        threads: [{ id: 'warning', status: 'open' }],
      },
    });
    const second = source(2, {
      aiWorldDelta: {
        summary: 'Linh enters the city.',
        characters: [{ name: 'Linh', location: 'City', condition: 'Tired' }],
        worldChanges: [{ place: 'City' }],
        threads: [{ id: 'warning', status: 'resolved' }],
      },
    });

    const result = replayProvisionalChapterWorldState([first, second], 3);

    expect(result).toMatchObject({
      status: 'provisional',
      afterChapter: 2,
      chapterVersionId: 'version-2',
      characters: [{ name: 'Linh', location: 'City', condition: 'Tired' }],
      worldChangeHistory: [
        { chapter: 1, change: { place: 'North pass' } },
        { chapter: 2, change: { place: 'City' } },
      ],
      threadHistory: [
        { chapter: 1, thread: { status: 'open' } },
        {
          chapter: 2,
          thread: {
            status: 'unverified',
            claimedStatus: 'resolved',
            evidenceStatus: 'MISSING_PROSE_EVIDENCE',
          },
        },
      ],
      sourceVersions: [
        { chapter: 1, branch: 'RAW', versionId: 'version-1' },
        { chapter: 2, branch: 'RAW', versionId: 'version-2' },
      ],
    });
    expect(first.contentJson?.aiWorldDelta).toMatchObject({
      summary: 'Linh reaches the pass.',
    });
  });

  it('reports the first missing delta instead of inventing a complete state', () => {
    const result = replayProvisionalChapterWorldState(
      [
        source(1, { aiWorldDelta: { summary: 'A valid start.' } }),
        source(2, null, 'EDIT'),
      ],
      3,
    );

    expect(result).toMatchObject({
      status: 'unavailable',
      firstUnavailableChapter: 2,
      reason: 'CHAPTER_WORLD_DELTA_MISSING',
    });
    expect(result).not.toHaveProperty('characters');
  });

  it('continues from a verified settled prefix when an older PUBLIC delta is absent', () => {
    const result = replayProvisionalChapterWorldState(
      [
        source(1, null, 'PUBLIC'),
        source(2, {
          aiWorldDelta: {
            summary: 'Linh enters the city.',
            characters: [{ name: 'Linh', location: 'City' }],
            worldChanges: [{ place: 'City' }],
          },
        }),
      ],
      3,
      [],
      {
        status: 'current',
        afterChapter: 1,
        chapterId: 'chapter-1',
        chapterVersionId: 'version-1',
        summary: 'Linh reached the pass.',
        characters: [{ name: 'Linh', location: 'North pass' }],
        recentWorldChanges: [{ place: 'North pass' }],
        threads: [],
        worldChangeHistory: [{ chapter: 1, change: { place: 'North pass' } }],
        threadHistory: [],
        snapshotKind: 'SETTLED_CHAPTER_END' as const,
      },
    );

    expect(result).toMatchObject({
      status: 'provisional',
      settledBase: { chapter: 1, versionId: 'version-1' },
      characters: [{ name: 'Linh', location: 'City' }],
      worldChangeHistory: [
        { chapter: 1, change: { place: 'North pass' } },
        { chapter: 2, change: { place: 'City' } },
      ],
      sourceVersions: [
        { chapter: 1, versionId: 'version-1' },
        { chapter: 2, versionId: 'version-2' },
      ],
    });
  });

  it('refuses gaps and ambiguous chapter owners', () => {
    expect(
      replayProvisionalChapterWorldState([source(2, {})], 3),
    ).toMatchObject({
      status: 'unavailable',
      firstUnavailableChapter: 1,
      reason: 'CHAPTER_SOURCE_MISSING',
    });
    expect(
      replayProvisionalChapterWorldState([source(1, {}), source(1, {})], 2),
    ).toMatchObject({
      status: 'unavailable',
      firstUnavailableChapter: 1,
      reason: 'CHAPTER_SOURCE_AMBIGUOUS',
    });
  });
});
