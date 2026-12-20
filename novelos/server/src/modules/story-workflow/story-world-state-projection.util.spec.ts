import { createHash } from 'node:crypto';
import {
  approvedChapterProgress,
  findApprovedChapter,
  latestProjectionNodesBeforeChapter,
  mergeCharacterSnapshot,
  mergeChapterTimeline,
  normalizeProjectionDerivedFrom,
  normalizeProjectionEvidence,
  projectTimelineProjectionNodes,
  verifyThreadPayoffEvidence,
  knownCharacterProjectionsBeforeChapter,
  chapterWorldStateBeforeChapter,
  type ActiveDocuments,
} from '@server/root/modules/story-workflow/story-world-state-projection.util';
import {
  documentRowFixture,
  documentVersionRowFixture,
} from '@server/root/modules/story-workflow/test-fixtures/document-row.fixture';

function chapter(input: {
  id: string;
  number: number;
  slug?: string;
  externalId?: string;
  approvedPointer?: boolean;
  content?: string;
}): ActiveDocuments[number] {
  return {
    document: documentRowFixture({
      id: input.id,
      document_type: 'CHAPTER',
      slug: input.slug ?? `chapter-${input.number}`,
      title: `Chapter ${input.number}`,
      current_active_version_id: `${input.id}-version`,
      current_approved_version_id:
        input.approvedPointer === false ? null : `${input.id}-version`,
      metadata_json: {
        chapterNumber: input.number,
        ...(input.externalId ? { externalId: input.externalId } : {}),
      },
    }),
    version: documentVersionRowFixture({
      id: `${input.id}-version`,
      document_id: input.id,
      version_number: 1,
      version_kind: 'APPROVED',
      status: 'APPROVED',
      content_md: input.content ?? '',
      content_json: null,
      base_version_id: null,
      knowledge_version: 1,
      created_by_type: 'AUTHOR',
      created_by_id: 'author-1',
      change_summary: null,
      created_at: '2026-09-19T00:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
    }),
  };
}

function settledChapter(
  input: Parameters<typeof chapter>[0],
): ActiveDocuments[number] {
  const row = chapter(input);
  row.document.current_approved_version_id = null;
  row.document.current_author_view_version_id = row.version.id;
  row.version.version_kind = 'EDIT';
  row.version.status = 'DRAFT';
  return row;
}

describe('findApprovedChapter', () => {
  it('never treats a legacy Working version with an Approved status as approved prose', () => {
    const working = chapter({
      id: 'legacy-working',
      number: 1,
      approvedPointer: false,
    });
    working.version.version_kind = 'WORKING';

    expect(approvedChapterProgress([working])).toEqual([]);
    expect(findApprovedChapter([working], 'chapter-1')).toBeNull();
  });

  it('prefers an exact chapter identity over digits embedded in an opaque id', () => {
    const chapter30 = chapter({ id: 'doc-chapter-30', number: 30 });
    const chapter4 = chapter({
      id: '8fa14db2-93aa-4ef3-a9b1-opaque-id-ending-30',
      number: 4,
    });

    expect(
      findApprovedChapter(
        [chapter30, chapter4],
        '8fa14db2-93aa-4ef3-a9b1-opaque-id-ending-30',
      ),
    ).toBe(chapter4);
  });

  it('does not interpret digits inside an unknown opaque id as a chapter number', () => {
    const chapter30 = chapter({ id: 'doc-chapter-30', number: 30 });

    expect(
      findApprovedChapter([chapter30], 'unknown-version-like-id-ending-30'),
    ).toBeNull();
  });

  it('keeps explicit chapter-number fallback for supported human refs', () => {
    const chapter4 = chapter({
      id: 'doc-4',
      number: 4,
      slug: 'fourth-chapter',
    });

    expect(findApprovedChapter([chapter4], 'chapter-4')).toBe(chapter4);
    expect(findApprovedChapter([chapter4], 'chuong_4')).toBe(chapter4);
    expect(findApprovedChapter([chapter4], '4')).toBe(chapter4);
  });
});

describe('chapterWorldStateBeforeChapter', () => {
  const approved = [
    settledChapter({ id: 'chapter-1', number: 1 }),
    settledChapter({ id: 'chapter-2', number: 2 }),
    settledChapter({ id: 'chapter-3', number: 3 }),
  ];
  const point = (number: number) => ({
    chapter: number,
    chapterId: `chapter-${number}`,
    chapterVersionId: `chapter-${number}-version`,
    projectionStatus: 'current',
    summary: `Chapter ${number} summary`,
    characters: [{ name: 'A', location: `place-${number}` }],
    worldChanges: [{ chapter: number }],
    threads: [{ thread: `thread-${number}` }],
  });

  it('loads only the immediate predecessor snapshot, never a newer state', () => {
    const checkpoint = { chapters: [point(1), point(2), point(3)] };
    const snapshot = chapterWorldStateBeforeChapter(checkpoint, approved, 3);
    expect(snapshot).toMatchObject({
      status: 'current',
      afterChapter: 2,
      chapterId: 'chapter-2',
      chapterVersionId: 'chapter-2-version',
      characters: [{ location: 'place-2' }],
      recentWorldChanges: [{ chapter: 2 }],
    });
    expect(JSON.stringify(snapshot)).not.toContain('place-3');
  });

  it('requires an exact approved predecessor and matching settled version', () => {
    expect(chapterWorldStateBeforeChapter(null, approved, 1)).toEqual({
      status: 'empty',
      afterChapter: 0,
    });
    expect(
      chapterWorldStateBeforeChapter(
        { chapters: [point(1)] },
        [approved[0]],
        3,
      ),
    ).toMatchObject({
      status: 'unavailable',
      reason: 'PREVIOUS_APPROVED_CHAPTER_MISSING_OR_AMBIGUOUS',
    });
    expect(
      chapterWorldStateBeforeChapter(
        { chapters: [{ ...point(2), chapterVersionId: 'stale' }] },
        approved,
        3,
      ),
    ).toMatchObject({
      status: 'unavailable',
      reason: 'PREVIOUS_CHAPTER_STATE_NOT_SETTLED',
    });
  });
});

describe('knownCharacterProjectionsBeforeChapter', () => {
  const approved = [
    settledChapter({ id: 'chapter-1', number: 1, content: 'A arrives home.' }),
    settledChapter({ id: 'chapter-2', number: 2 }),
  ];
  const profiles = [
    {
      document: {
        id: 'profile-a',
        document_type: 'CHARACTER_REFERENCE',
        title: 'A',
        metadata_json: {},
      },
      version: { id: 'profile-a-v1', content_json: {} },
    },
  ] as ActiveDocuments;
  const point = (number: number, projections: Record<string, unknown>[]) => ({
    chapter: number,
    chapterId: `chapter-${number}`,
    chapterVersionId: `chapter-${number}-version`,
    projectionStatus: 'current',
    projections,
  });

  it('uses the latest relevant projection and preserves its chapter and version provenance', () => {
    const first = {
      id: 'chapter-1::profile-a',
      characterId: 'profile-a',
      chapterVersionId: 'chapter-1-version',
      stateAfterChapter: { location: 'home' },
      stale: false,
      evidence: [
        {
          chapterVersionId: 'chapter-1-version',
          excerptOrRange: 'A arrives home.',
        },
      ],
    };
    const result = knownCharacterProjectionsBeforeChapter(
      { chapters: [point(1, [first]), point(2, [])] },
      [...approved, ...profiles],
      3,
      ['profile-a'],
    );
    expect(result).toMatchObject({
      status: 'current',
      upToChapter: 2,
      characters: [
        {
          characterId: 'profile-a',
          sourceChapter: 1,
          chapterVersionId: 'chapter-1-version',
          stateAfterChapter: { location: 'home' },
        },
      ],
    });
  });

  it('withholds all known states when an intervening chapter is missing or stale', () => {
    const checkpoint = {
      chapters: [
        point(1, [
          {
            id: 'p-a',
            characterId: 'profile-a',
            chapterVersionId: 'chapter-1-version',
            stateAfterChapter: { location: 'home' },
            evidence: [
              {
                chapterVersionId: 'chapter-1-version',
                excerptOrRange: 'A arrives home.',
              },
            ],
          },
        ]),
      ],
    };
    const missing = knownCharacterProjectionsBeforeChapter(
      checkpoint,
      [...approved, ...profiles],
      3,
    );
    expect(missing).toMatchObject({
      status: 'unavailable',
      firstUnsettledChapter: 2,
      characters: [],
    });
    const edited = knownCharacterProjectionsBeforeChapter(
      {
        chapters: [
          ...checkpoint.chapters,
          { ...point(2, []), chapterVersionId: 'outdated-version' },
        ],
      },
      [...approved, ...profiles],
      3,
    );
    expect(edited).toMatchObject({
      status: 'unavailable',
      firstUnsettledChapter: 2,
      characters: [],
    });
  });

  it('excludes the target chapter and rejects broken character profile links', () => {
    const projection = {
      id: 'chapter-1::profile-a',
      characterId: 'profile-a',
      chapterVersionId: 'chapter-1-version',
      stateAfterChapter: { location: 'home' },
      evidence: [
        {
          chapterVersionId: 'chapter-1-version',
          excerptOrRange: 'A arrives home.',
        },
      ],
    };
    expect(
      knownCharacterProjectionsBeforeChapter(
        { chapters: [point(1, [projection])] },
        [...approved, ...profiles],
        2,
      ).characters,
    ).toHaveLength(1);
    expect(
      knownCharacterProjectionsBeforeChapter(
        { chapters: [point(1, [projection])] },
        [approved[0]],
        2,
      ),
    ).toMatchObject({
      status: 'unavailable',
      firstUnsettledChapter: 1,
      characters: [],
    });
  });
});

describe('mergeChapterTimeline projections', () => {
  it('drops legacy event arrays when rebuilding chapter-end checkpoints', () => {
    const previous = {
      timelineEvents: [{ id: 'legacy-ledger-event' }],
      chapters: [
        {
          chapter: 1,
          timelineEvents: [{ id: 'legacy-chapter-event' }],
          projections: [],
          characters: [],
        },
      ],
    };
    const result = mergeChapterTimeline(
      previous,
      chapter({ id: 'chapter-2', number: 2, content: 'A arrives.' }),
      2,
      { summary: 'A arrives.', characters: [], worldChanges: [], threads: [] },
      [],
      'GPT_BACKFILL',
      'provisional',
      '2026-11-05T00:00:00Z',
    );
    expect(result).not.toHaveProperty('timelineEvents');
    const priorPoint = (result.chapters as Record<string, unknown>[]).find(
      (row) => row.chapter === 1,
    );
    expect(priorPoint).not.toHaveProperty('timelineEvents');
  });

  it('resolves a uniquely named entity profile and its Hư-life qualifier without merging an unknown character', () => {
    const prose = 'Lạc Tam Sơn crossed the gate. Long Giáp followed.';
    const entities = [
      {
        entity: {
          id: 'tam-son-entity',
          entity_type: 'CHARACTER',
          canonical_name: 'Lạc Tam Sơn',
          metadata_json: {
            sourcePath: 'characters/001_Lac_Tam_Son.md',
            aliases: ['Tam Sơn'],
          },
        },
        version: { id: 'tam-son-v1', data_json: {} },
      },
    ] as any;
    const result = mergeChapterTimeline(
      null,
      chapter({ id: 'chapter-2', number: 2, content: prose }),
      2,
      {
        summary: prose,
        characters: [
          {
            name: 'Lạc Tam Sơn (đời Hư)',
            evidence: ['Lạc Tam Sơn crossed the gate.'],
          },
          { name: 'Long Giáp', evidence: ['Long Giáp followed.'] },
        ],
        worldChanges: [],
        threads: [],
      },
      [],
      'GPT_BACKFILL',
      'provisional',
      '2026-10-17T00:00:00Z',
      [],
      'project-1',
      entities,
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    expect(point.projections).toEqual([
      expect.objectContaining({
        characterId: 'tam-son-entity',
        chapterVersionId: 'chapter-2-version',
      }),
    ]);
    expect(point.unresolvedCharacters).toEqual(['Long Giáp']);
  });

  it('does not inherit an unmentioned activity into a later chapter snapshot', () => {
    const state = mergeCharacterSnapshot(
      [{ name: 'A', location: 'home', currentActivity: 'working' }],
      2,
      {
        summary: 'A arrives.',
        characters: [{ name: 'A', location: 'hall' }],
        worldChanges: [],
        threads: [],
      },
      '2026-10-12T00:00:00Z',
    );
    expect(state[0].currentActivity).toBeUndefined();
  });
  it('merges an alias into the same profile state before producing a chapter projection', () => {
    const profiles: ActiveDocuments = [
      {
        document: documentRowFixture({
          id: 'profile-linh',
          document_type: 'CHARACTER_REFERENCE',
          title: 'Linh',
          metadata_json: { aliases: ['Tiểu Linh'] },
        }),
        version: documentVersionRowFixture({
          id: 'profile-linh-v1',
          document_id: 'profile-linh',
          content_json: {},
        }),
      },
    ];
    const delta = {
      summary: 'Linh travels.',
      characters: [
        {
          name: 'Tiểu Linh',
          location: 'road',
          relevance: 'appears' as const,
          evidence: ['Tiểu Linh travels.'],
        },
      ],
      worldChanges: [],
      threads: [],
    };
    const settled = mergeCharacterSnapshot(
      [{ name: 'Linh', cultivation: 'Trúc Cơ', location: 'home' }],
      2,
      delta,
      '2026-10-12T00:00:00Z',
      profiles,
    );
    expect(settled).toHaveLength(1);
    expect(settled[0]).toMatchObject({
      characterId: 'profile-linh',
      cultivation: 'Trúc Cơ',
      location: 'road',
    });
    const result = mergeChapterTimeline(
      null,
      chapter({ id: 'chapter-2', number: 2, content: 'Tiểu Linh travels.' }),
      2,
      delta,
      settled,
      'AI_CHAPTER_APPROVAL',
      'kv_2',
      '2026-10-12T00:00:00Z',
      profiles,
      'project-1',
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    expect(point.projections).toEqual([
      expect.objectContaining({
        characterId: 'profile-linh',
        stateAfterChapter: expect.objectContaining({
          cultivation: 'Trúc Cơ',
          location: 'road',
        }),
      }),
    ]);
  });
  it('creates only delta character nodes linked to stable profile and chapter ids', () => {
    const chapterRow = chapter({
      id: 'chapter-2',
      number: 2,
      content: 'B reaches the road.',
    });
    const profiles = ['A', 'B'].map((name) => ({
      document: {
        id: `profile-${name}`,
        document_type: 'CHARACTER_REFERENCE',
        title: name,
        metadata_json: {},
      },
      version: { id: `profile-${name}-v1`, content_json: {} },
    })) as ActiveDocuments;
    const result = mergeChapterTimeline(
      null,
      chapterRow,
      2,
      {
        summary: 'B reaches the road.',
        characters: [
          {
            name: 'B',
            location: 'road',
            currentActivity: 'traveling',
            relevance: 'appears',
            evidence: ['B reaches the road.'],
          },
        ],
        worldChanges: [],
        threads: [],
      },
      [
        { name: 'A', location: 'home' },
        { name: 'B', location: 'road', currentActivity: 'traveling' },
      ],
      'AI_CHAPTER_APPROVAL',
      'kv_2',
      '2026-10-12T00:00:00Z',
      profiles,
      'project-1',
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    const projections = point.projections as Record<string, unknown>[];
    expect(projections).toHaveLength(1);
    expect(projections[0]).toMatchObject({
      id: 'chapter-2::profile-B',
      chapterId: 'chapter-2',
      characterId: 'profile-B',
      chapterVersionId: 'chapter-2-version',
      stateAfterChapter: { location: 'road', currentActivity: 'traveling' },
      evidence: [{ excerptOrRange: 'B reaches the road.' }],
    });
    expect(point.projectionStatus).toBe('current');
    expect(point.projectionIds).toEqual(['chapter-2::profile-B']);
  });

  it('keeps a synced Local projection ID when Cloud settles the same chapter and profile source', () => {
    const sourcePath = 'characters/a.md';
    const stableId = createHash('sha256')
      .update(sourcePath)
      .digest('hex')
      .slice(0, 12);
    const profiles: ActiveDocuments = [
      {
        document: documentRowFixture({
          id: 'cloud-profile-a',
          document_type: 'CHARACTER_REFERENCE',
          title: 'A',
          metadata_json: { sourcePath },
        }),
        version: documentVersionRowFixture({
          id: 'profile-a-v1',
          document_id: 'cloud-profile-a',
          content_json: {},
        }),
      },
    ];
    const result = mergeChapterTimeline(
      null,
      chapter({ id: 'cloud-chapter', number: 1, content: 'A stays home.' }),
      1,
      {
        summary: 'A stays home.',
        characters: [
          {
            name: 'A',
            location: 'home',
            relevance: 'appears',
            evidence: ['A stays home.'],
          },
        ],
        worldChanges: [],
        threads: [],
      },
      [{ name: 'A', characterId: 'cloud-profile-a', location: 'home' }],
      'AI_CHAPTER_APPROVAL',
      'kv_1',
      '2026-10-12T00:00:00Z',
      profiles,
      'project-1',
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    expect(point.projections).toEqual([
      expect.objectContaining({
        id: `chapter-0001::${stableId}`,
        characterId: 'cloud-profile-a',
        characterSourcePath: sourcePath,
        chapterId: 'cloud-chapter',
      }),
    ]);
  });

  it('keeps ambiguous names unresolved instead of linking the wrong character', () => {
    const profiles = ['one', 'two'].map((suffix) => ({
      document: {
        id: `profile-${suffix}`,
        document_type: 'CHARACTER_REFERENCE',
        title: 'Twin',
        metadata_json: {},
      },
      version: { id: `profile-${suffix}-v1`, content_json: {} },
    })) as ActiveDocuments;
    const result = mergeChapterTimeline(
      null,
      chapter({ id: 'chapter-1', number: 1, content: 'Twin acts.' }),
      1,
      {
        summary: 'Twin acts.',
        characters: [
          { name: 'Twin', location: 'hall', evidence: ['Twin acts.'] },
        ],
        worldChanges: [],
        threads: [],
      },
      [{ name: 'Twin', location: 'hall' }],
      'AI_CHAPTER_APPROVAL',
      'kv_1',
      '2026-10-12T00:00:00Z',
      profiles,
      'project-1',
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    expect(point.projections).toEqual([]);
    expect(point.unresolvedCharacters).toEqual(['Twin']);
    expect(point.projectionStatus).toBe('failed');
  });

  it('does not create a projection from a quote absent from the current prose version', () => {
    const profiles = [
      {
        document: {
          id: 'profile-a',
          document_type: 'CHARACTER_REFERENCE',
          title: 'A',
          metadata_json: {},
        },
        version: { id: 'profile-a-v1', content_json: {} },
      },
    ] as ActiveDocuments;
    const result = mergeChapterTimeline(
      null,
      chapter({ id: 'chapter-1', number: 1, content: 'A stays home.' }),
      1,
      {
        summary: 'A stays home.',
        characters: [
          {
            name: 'A',
            location: 'road',
            relevance: 'appears',
            evidence: ['A travels on the road.'],
          },
        ],
        worldChanges: [],
        threads: [],
      },
      [{ name: 'A', location: 'road' }],
      'AI_CHAPTER_APPROVAL',
      'kv_1',
      '2026-10-12T00:00:00Z',
      profiles,
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    expect(point.projections).toEqual([]);
    expect(point.unresolvedCharacters).toEqual(['A']);
    expect(point.projectionStatus).toBe('failed');
  });

  it('allows a state change outside the scene when the prose explicitly establishes it', () => {
    const profiles = [
      {
        document: {
          id: 'profile-b',
          document_type: 'CHARACTER_REFERENCE',
          title: 'B',
          metadata_json: {},
        },
        version: { id: 'profile-b-v1', content_json: {} },
      },
    ] as ActiveDocuments;
    const quote = 'A received word that B was injured far away.';
    const result = mergeChapterTimeline(
      null,
      chapter({ id: 'chapter-1', number: 1, content: quote }),
      1,
      {
        summary: quote,
        characters: [
          {
            name: 'B',
            condition: 'injured',
            relevance: 'state_changed_off_page',
            evidence: [quote],
          },
        ],
        worldChanges: [],
        threads: [],
      },
      [{ name: 'B', condition: 'injured' }],
      'AI_CHAPTER_APPROVAL',
      'kv_1',
      '2026-10-12T00:00:00Z',
      profiles,
    );
    const point = (result.chapters as Record<string, unknown>[])[0];
    expect(point.projectionStatus).toBe('current');
    expect(point.projections).toEqual([
      expect.objectContaining({
        relevance: 'state_changed_off_page',
        evidence: [
          {
            sourceRef: 'chapter-1',
            chapterVersionId: 'chapter-1-version',
            excerptOrRange: quote,
          },
        ],
      }),
    ]);
  });

  it('preserves later chapter nodes as stale when an earlier chapter is resettled', () => {
    const later = {
      chapter: 3,
      chapterId: 'chapter-3',
      chapterVersionId: 'version-3',
      projectionStatus: 'current',
      projections: [
        { id: 'chapter-3::profile-a', characterId: 'profile-a', stale: false },
      ],
    };
    const result = mergeChapterTimeline(
      { chapters: [later] },
      chapter({ id: 'chapter-2', number: 2 }),
      2,
      {
        summary: 'Revised chapter 2',
        characters: [],
        worldChanges: [],
        threads: [],
      },
      [],
      'AI_CHAPTER_APPROVAL',
      'kv_2',
      '2026-10-12T00:00:00Z',
    );
    const downstream = (result.chapters as Record<string, unknown>[]).find(
      (point) => point.chapter === 3,
    )!;
    expect(downstream.projectionStatus).toBe('stale');
    expect(downstream.projections).toEqual([
      expect.objectContaining({ stale: true }),
    ]);
    expect(downstream.isCurrent).toBe(true);
  });
});

describe('foreshadow payoff uses selected prose, never outline intent', () => {
  it('does not turn a claimed resolved thread into an actual payoff without prose evidence', () => {
    const reported = verifyThreadPayoffEvidence(
      { id: 'thread-A', status: 'resolved', payoffEvidence: 'The bell rang.' },
      'The chapter ends before the bell rang',
      'public-v1',
    );
    expect(reported).toMatchObject({
      id: 'thread-A',
      claimedStatus: 'resolved',
      status: 'unverified',
      evidenceStatus: 'MISSING_PROSE_EVIDENCE',
    });
  });

  it('confirms only verbatim evidence in the selected prose version', () => {
    const thread = {
      id: 'thread-A',
      status: 'resolved',
      evidence: [
        {
          chapterVersionId: 'public-v1',
          excerptOrRange: 'The bronze bell fell silent.',
        },
      ],
    };
    expect(
      verifyThreadPayoffEvidence(
        thread,
        'The bronze bell fell silent.',
        'public-v1',
      ),
    ).toMatchObject({ status: 'resolved', evidenceStatus: 'VERIFIED' });
    expect(
      verifyThreadPayoffEvidence(
        thread,
        'The bronze bell fell silent.',
        'public-v2',
      ),
    ).toMatchObject({ status: 'unverified', claimedStatus: 'resolved' });
  });
});

describe('projectTimelineProjectionNodes', () => {
  const section91Points = (): Record<string, unknown>[] => [
    {
      chapter: 1,
      chapterId: 'chapter-1-doc',
      chapterVersionId: 'chapter-1-version',
      title: 'Chapter 1',
      sourceStatus: 'approved',
      projectionStatus: 'current',
      sourceHash: 'hash-1',
      projections: [
        {
          id: 'chapter-0001::aaa111',
          chapterId: 'chapter-1-doc',
          characterId: 'profile-a',
          characterSourcePath: 'characters/a.md',
          name: 'A',
          relevance: 'appears',
          stateAfterChapter: { location: 'home' },
          changedFields: ['location'],
          evidence: [
            {
              sourceRef: 'chapter-1-doc',
              chapterVersionId: 'chapter-1-version',
              excerptOrRange: 'A stays home.',
            },
          ],
          derivedFrom: 'settled_narrative_snapshot',
          reviewStatus: 'derived',
          stale: false,
        },
        {
          id: 'chapter-0001::bbb222',
          chapterId: 'chapter-1-doc',
          characterId: 'profile-b',
          characterSourcePath: 'characters/b.md',
          name: 'B',
          relevance: 'appears',
          stateAfterChapter: { location: 'home' },
          changedFields: ['location'],
          evidence: [
            {
              sourceRef: 'chapter-1-doc',
              chapterVersionId: 'chapter-1-version',
              excerptOrRange: 'B stays home.',
            },
          ],
          derivedFrom: 'settled_narrative_snapshot',
          reviewStatus: 'derived',
          stale: false,
        },
      ],
    },
    {
      chapter: 2,
      chapterId: 'chapter-2-doc',
      chapterVersionId: 'chapter-2-version',
      title: 'Chapter 2',
      sourceStatus: 'approved',
      projectionStatus: 'current',
      sourceHash: 'hash-2',
      projections: [
        {
          id: 'chapter-0002::bbb222',
          chapterId: 'chapter-2-doc',
          characterId: 'profile-b',
          characterSourcePath: 'characters/b.md',
          name: 'B',
          relevance: 'state_changed_off_page',
          stateAfterChapter: { location: 'road' },
          changedFields: ['location'],
          evidence: [
            {
              sourceRef: 'chapter-2-doc',
              chapterVersionId: 'chapter-2-version',
              excerptOrRange: 'B travels.',
            },
          ],
          derivedFrom: 'settled_narrative_snapshot',
          reviewStatus: 'derived',
          stale: false,
        },
      ],
    },
    {
      chapter: 3,
      chapterId: 'chapter-3-doc',
      chapterVersionId: 'chapter-3-version',
      title: 'Chapter 3',
      sourceStatus: 'approved',
      projectionStatus: 'current',
      sourceHash: 'hash-3',
      projections: [
        {
          id: 'chapter-0003::aaa111',
          chapterId: 'chapter-3-doc',
          characterId: 'profile-a',
          characterSourcePath: 'characters/a.md',
          name: 'A',
          relevance: 'appears',
          stateAfterChapter: { location: 'home' },
          changedFields: [],
          evidence: [
            {
              sourceRef: 'chapter-3-doc',
              chapterVersionId: 'chapter-3-version',
              excerptOrRange: 'A returns.',
            },
          ],
          derivedFrom: 'settled_narrative_snapshot',
          reviewStatus: 'derived',
          stale: false,
        },
      ],
    },
  ];
  const profiles = [
    { id: 'profile-a', sourceRef: 'characters/a.md' },
    { id: 'profile-b', sourceRef: 'characters/b.md' },
  ];

  it('§9.1: derives A@1, B@1, B@2, A@3 — no A@2', () => {
    const { nodes, edges } = projectTimelineProjectionNodes(section91Points(), {
      generation: {
        timelineGeneratedAt: '2026-11-25T00:00:00.000Z',
        sourceKnowledgeVersion: 'pending',
      },
      profiles,
    });
    const projections = nodes.filter(
      (node) => node.kind === 'character-projection',
    );
    expect(projections).toHaveLength(4);
    expect(
      projections
        .map(
          (node) =>
            `${typeof node.data.chapter === 'number' ? node.data.chapter : ''}:${typeof node.data.characterId === 'string' ? node.data.characterId : ''}`,
        )
        .sort(),
    ).toEqual(['1:profile-a', '1:profile-b', '2:profile-b', '3:profile-a']);
    expect(
      projections.filter(
        (node) =>
          node.data.chapter === 2 && node.data.characterId === 'profile-a',
      ),
    ).toEqual([]);
    for (const node of projections) {
      expect(node.id).toBe(
        `projection:${node.data.chapter === 1 ? 'chapter-0001' : node.data.chapter === 2 ? 'chapter-0002' : 'chapter-0003'}::${node.data.characterId === 'profile-a' ? 'aaa111' : 'bbb222'}`,
      );
      expect(node.subtype).toBe('chapter-character-state');
      expect(node.provenance.source).toBe('chapter-state-timeline');
      expect(node.data.generation).toEqual({
        timelineGeneratedAt: '2026-11-25T00:00:00.000Z',
        sourceKnowledgeVersion: 'pending',
      });
    }
    expect(
      edges.filter((edge) => edge.kind === 'projection_at_chapter'),
    ).toHaveLength(4);
    expect(
      edges.filter((edge) => edge.kind === 'projection_of_character'),
    ).toHaveLength(4);
    expect(edges).toContainEqual(
      expect.objectContaining({
        kind: 'projection_of_character',
        from: 'projection:chapter-0001::aaa111',
        to: 'profile:profile-a',
      }),
    );
  });

  it('skips planned points and projections without identity', () => {
    expect(
      projectTimelineProjectionNodes([
        {
          chapter: 4,
          sourceStatus: 'planned',
          projectionStatus: 'missing',
          projections: [
            {
              id: 'chapter-0004::aaa111',
              characterId: 'profile-a',
              name: 'A',
              evidence: ['x'],
            },
          ],
        },
        {
          chapter: 5,
          sourceStatus: 'approved',
          projectionStatus: 'current',
          projections: [{ name: 'Nameless', evidence: ['x'] }],
        },
      ]),
    ).toEqual({ nodes: [], edges: [] });
  });

  it('marks nodes stale when the point is stale and links only resolved profiles', () => {
    const points = section91Points();
    points[1].projectionStatus = 'stale';
    points[1].projections = (
      points[1].projections as Record<string, unknown>[]
    ).map((projection) => ({ ...projection, stale: true }));
    const { nodes, edges } = projectTimelineProjectionNodes(points, {
      profiles: [profiles[0]],
    });
    const bAt2 = nodes.find(
      (node) => node.id === 'projection:chapter-0002::bbb222',
    );
    expect(bAt2?.status).toBe('stale');
    expect(bAt2?.data.stale).toBe(true);
    expect(
      edges.filter(
        (edge) =>
          edge.kind === 'projection_of_character' &&
          edge.from === 'projection:chapter-0002::bbb222',
      ),
    ).toEqual([]);
    const aAt1 = nodes.find(
      (node) => node.id === 'projection:chapter-0001::aaa111',
    );
    expect(aAt1?.status).toBe('current');
  });

  it('normalizes derivedFrom and string evidence', () => {
    expect(normalizeProjectionDerivedFrom('ai-projection')).toBe('ai');
    expect(normalizeProjectionDerivedFrom('settled-narrative-snapshot')).toBe(
      'settled_narrative_snapshot',
    );
    expect(normalizeProjectionDerivedFrom('author')).toBe('author');
    expect(normalizeProjectionEvidence(['A stays home.'], 'hash-1')).toEqual([
      { sourceHash: 'hash-1', excerptOrRange: 'A stays home.' },
    ]);
  });
});

describe('latestProjectionNodesBeforeChapter', () => {
  it('§9.1: latest projection of A before chapter 2 is A@1, and lookup creates nothing', () => {
    const points = [
      {
        chapter: 1,
        chapterId: 'chapter-1-doc',
        sourceStatus: 'approved',
        projectionStatus: 'current',
        projections: [
          {
            id: 'chapter-0001::aaa111',
            chapterId: 'chapter-1-doc',
            characterId: 'profile-a',
            name: 'A',
            stateAfterChapter: { location: 'home' },
            evidence: [{ excerptOrRange: 'A stays home.' }],
            stale: false,
          },
        ],
      },
      {
        chapter: 2,
        chapterId: 'chapter-2-doc',
        sourceStatus: 'approved',
        projectionStatus: 'current',
        projections: [
          {
            id: 'chapter-0002::bbb222',
            chapterId: 'chapter-2-doc',
            characterId: 'profile-b',
            name: 'B',
            stateAfterChapter: { location: 'road' },
            evidence: [{ excerptOrRange: 'B travels.' }],
            stale: false,
          },
        ],
      },
      {
        chapter: 3,
        chapterId: 'chapter-3-doc',
        sourceStatus: 'approved',
        projectionStatus: 'current',
        projections: [
          {
            id: 'chapter-0003::aaa111',
            chapterId: 'chapter-3-doc',
            characterId: 'profile-a',
            name: 'A',
            stateAfterChapter: { location: 'home' },
            evidence: [{ excerptOrRange: 'A returns.' }],
            stale: false,
          },
        ],
      },
    ];
    const { nodes, edges } = projectTimelineProjectionNodes(points, {
      profiles: [{ id: 'profile-a' }, { id: 'profile-b' }],
    });
    const nodeCount = nodes.length;
    const edgeCount = edges.length;
    const latestA = latestProjectionNodesBeforeChapter(nodes, 2, {
      characterIds: ['profile-a'],
    });
    expect(latestA).toHaveLength(1);
    expect(latestA[0]).toMatchObject({
      sourceChapter: 1,
      characterId: 'profile-a',
      nodeId: 'projection:chapter-0001::aaa111',
    });
    expect(
      latestProjectionNodesBeforeChapter(nodes, 3, {
        characterIds: ['profile-b'],
      })[0],
    ).toMatchObject({ sourceChapter: 2 });
    expect(
      latestProjectionNodesBeforeChapter(nodes, 4, {
        characterIds: ['profile-a'],
      })[0],
    ).toMatchObject({ sourceChapter: 3 });
    expect(nodes).toHaveLength(nodeCount);
    expect(edges).toHaveLength(edgeCount);
  });
});
