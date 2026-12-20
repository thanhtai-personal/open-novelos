import { auditStoryGraphRelations } from '@server/root/modules/story-workflow/story-graph-relations-audit.util';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import type { ChapterWorldDelta } from '@server/root/modules/story-workflow/ai-world-state.policy';
import {
  contentJsonOf,
  documentRowFixture,
  documentVersionRowFixture,
} from '@server/root/modules/story-workflow/test-fixtures/document-row.fixture';

type StatePoint = Record<string, unknown> & {
  characters: unknown[];
  projections: Array<
    Record<string, unknown> & { evidence: Array<Record<string, unknown>> }
  >;
  threads: unknown;
};

type StateContentJson = Record<string, unknown> & {
  chapters: StatePoint[];
  characters: unknown[];
  settledThroughChapter: unknown;
};

/** Checked accessor for state rows written through the mock boundary. */
function stateContent(value: unknown): StateContentJson {
  if (!value || typeof value !== 'object') {
    throw new Error('expected stored state contentJson');
  }
  return value as StateContentJson;
}

const projectId = 'd0ad992f-0699-5ca5-8576-82b777d32583';
const authorId = 'fcd857e9-5097-5b89-802e-e23bac131e63';

const delta: ChapterWorldDelta = {
  summary: 'The company reached the pass.',
  characters: [
    {
      name: 'Linh',
      location: 'North pass',
      condition: 'Uninjured',
      relevance: 'appears',
      evidence: ['Linh reached the pass.'],
    },
  ],
  worldChanges: [{ kind: 'location-change', target: 'North pass' }],
  threads: [{ id: 'border-warning', status: 'open' }],
};

function chapter(number: number, chapterDelta: ChapterWorldDelta | null) {
  return {
    document: documentRowFixture({
      id: `document-${number}`,
      document_type: 'CHAPTER',
      title: `Chapter ${number}`,
      slug: `chapter-${number}`,
      current_approved_version_id: null,
      current_author_view_version_id: `version-${number}`,
      current_public_version_id: null,
      metadata_json: { chapterNumber: number, externalId: `chapter-${number}` },
    }),
    version: documentVersionRowFixture({
      id: `version-${number}`,
      document_id: `document-${number}`,
      version_kind: 'EDIT',
      status: 'DRAFT',
      content_md: `Linh reached the pass. Approved prose for chapter ${number}.`,
      content_json: chapterDelta ? { aiWorldDelta: chapterDelta } : {},
    }),
  };
}

function makePublic(row: ReturnType<typeof chapter>, versionId: string) {
  row.version.id = versionId;
  row.version.version_kind = 'PUBLIC';
  row.version.status = 'PUBLISHED';
  row.document.current_approved_version_id = null;
  row.document.current_public_version_id = versionId;
  row.document.current_author_view_version_id = versionId;
}

function createService(chapters: ReturnType<typeof chapter>[]) {
  const stateRows = new Map<string, Record<string, unknown>>();
  const records = {
    listActiveEntities: jest.fn().mockResolvedValue([]),
    listActiveDocuments: jest.fn().mockResolvedValue([
      ...chapters,
      {
        document: documentRowFixture({
          id: 'profile-linh',
          document_type: 'CHARACTER_REFERENCE',
          slug: 'profile-linh',
          title: 'Linh',
          current_active_version_id: 'profile-linh-v1',
          metadata_json: {},
        }),
        version: documentVersionRowFixture({
          id: 'profile-linh-v1',
          document_id: 'profile-linh',
          content_json: {},
        }),
      },
    ]),
    findChapterOwners: jest
      .fn()
      .mockImplementation((_projectId: string, number: number) =>
        Promise.resolve(
          chapters
            .filter(
              (row) => row.document.metadata_json?.chapterNumber === number,
            )
            .map((row) => row.document),
        ),
      ),
    listChapterOwners: jest
      .fn()
      .mockResolvedValue(chapters.map((row) => row.document)),
    getCreativeChapter: jest
      .fn()
      .mockImplementation((_projectId: string, documentId: string) => {
        const row = chapters.find((entry) => entry.document.id === documentId);
        return Promise.resolve(
          row
            ? {
                ...row,
                source: {
                  branch: 'EDIT',
                  versionId: row.version.id,
                  versionNumber: 1,
                  sourceVersionKind: row.version.version_kind,
                  provisional: true,
                },
              }
            : null,
        );
      }),
  };
  const projects = {
    resolve: jest
      .fn()
      .mockResolvedValue({ id: projectId, active_knowledge_version: 1 }),
    claimIdempotency: jest
      .fn()
      .mockResolvedValue({ claimed: true, response: null }),
    completeIdempotency: jest.fn().mockResolvedValue(undefined),
    releaseIdempotency: jest.fn().mockResolvedValue(undefined),
    issueKnowledgeVersion: jest.fn().mockResolvedValue(2),
    auditGpt: jest.fn().mockResolvedValue(undefined),
  };
  const state = {
    get: jest.fn((_projectId: string, subtype: string) =>
      Promise.resolve(stateRows.get(subtype) ?? null),
    ),
    upsert: jest.fn(
      (input: { subtype: string; contentJson: Record<string, unknown> }) => {
        stateRows.set(input.subtype, { contentJson: input.contentJson });
        return Promise.resolve();
      },
    ),
  };
  return {
    service: new StoryWorldStateService(
      projects as never,
      records as never,
      state as never,
    ),
    projects,
    records,
    state,
  };
}

describe('StoryWorldStateService convergence recovery', () => {
  it('rejects unsupported projection evidence before writing any derived state', async () => {
    const invalid = {
      ...delta,
      characters: [
        {
          name: 'Linh',
          location: 'North pass',
          relevance: 'appears' as const,
          evidence: ['Linh was in a different city.'],
        },
      ],
    };
    const { service, state, projects } = createService([chapter(1, invalid)]);
    await expect(
      service.settle(
        'cloud-project',
        { userId: authorId, projectId } as never,
        'invalid-evidence-1',
        {
          chapterId: 'chapter-1',
          chapterVersionId: 'version-1',
          knowledgeVersion: 'kv_1',
          worldDelta: invalid,
        },
      ),
    ).rejects.toThrow(/evidence from the current chapter prose/u);
    expect(state.upsert).not.toHaveBeenCalled();
    expect(projects.issueKnowledgeVersion).not.toHaveBeenCalled();
  });

  it('returns source-linked character continuity for the chapter after a settled chapter', async () => {
    const approved = chapter(1, delta);
    const profile = {
      document: {
        id: 'profile-linh',
        document_type: 'CHARACTER_REFERENCE',
        title: 'Linh',
      },
      version: { id: 'profile-linh-v1' },
    } as ReturnType<typeof chapter>;
    const { service, state } = createService([approved, profile]);
    await state.upsert({
      subtype: 'CHAPTER_STATE_TIMELINE',
      contentJson: {
        chapters: [
          {
            chapter: 1,
            chapterId: 'document-1',
            chapterVersionId: 'version-1',
            projectionStatus: 'current',
            projections: [
              {
                id: 'document-1::profile-linh',
                characterId: 'profile-linh',
                chapterVersionId: 'version-1',
                stateAfterChapter: { location: 'North pass' },
                evidence: [
                  {
                    chapterVersionId: 'version-1',
                    excerptOrRange: 'Linh reached the pass.',
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    const progress = await service.convergence(projectId, undefined, 2, [
      'profile-linh',
    ]);
    expect(progress).toMatchObject({
      converged: true,
      knownCharacterStates: {
        status: 'current',
        characters: [
          {
            characterId: 'profile-linh',
            sourceChapter: 1,
            chapterVersionId: 'version-1',
            stateAfterChapter: { location: 'North pass' },
          },
        ],
      },
    });
  });

  it('marks continuity provisional when the immediate predecessor is unpublished', async () => {
    const { service } = createService([chapter(1, delta)]);
    await expect(
      service.assertAiCanWriteChapter(projectId, 3),
    ).resolves.toMatchObject({
      status: 'PROVISIONAL',
      provisional: true,
      targetChapter: 3,
      predecessorReason: 'PREVIOUS_APPROVED_CHAPTER_MISSING_OR_AMBIGUOUS',
    });
  });

  it('marks a RAW predecessor provisional even when an older approved checkpoint exists', async () => {
    const approved = chapter(1, delta);
    const { service, records, state } = createService([approved]);
    await state.upsert({
      subtype: 'CHAPTER_STATE_TIMELINE',
      contentJson: {
        chapters: [
          {
            chapter: 1,
            chapterId: approved.document.id,
            chapterVersionId: approved.version.id,
            projectionStatus: 'current',
            projections: [],
          },
        ],
      },
    });
    records.getCreativeChapter.mockResolvedValue({
      ...approved,
      version: { ...approved.version, id: 'new-raw-version' },
      source: {
        branch: 'RAW',
        versionId: 'new-raw-version',
        provisional: true,
      },
    });

    await expect(
      service.assertAiCanWriteChapter(projectId, 2),
    ).resolves.toMatchObject({
      status: 'PROVISIONAL',
      predecessorSourceBranch: 'RAW',
      predecessorSourceVersionId: 'new-raw-version',
    });
  });

  it('does not allow AI to use a versioned checkpoint whose projection evidence is broken', async () => {
    const approved = chapter(1, delta);
    const { service, state } = createService([approved]);
    await state.upsert({
      subtype: 'CHAPTER_STATE_TIMELINE',
      contentJson: {
        chapters: [
          {
            chapter: 1,
            chapterId: 'document-1',
            chapterVersionId: 'version-1',
            projectionStatus: 'current',
            projections: [
              {
                id: 'document-1::profile-linh',
                characterId: 'profile-linh',
                chapterVersionId: 'version-1',
                stateAfterChapter: { location: 'North pass' },
                evidence: [
                  {
                    chapterVersionId: 'version-1',
                    excerptOrRange: 'Not in the approved prose.',
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    await expect(
      service.assertAiCanWriteChapter(projectId, 2),
    ).resolves.toMatchObject({
      status: 'PROVISIONAL',
      provisional: true,
    });
    expect(await service.convergence(projectId, undefined, 2)).toMatchObject({
      converged: false,
      firstUnsettledChapter: 1,
      knownCharacterStates: { status: 'unavailable', characters: [] },
    });
  });

  it('settles approved chapters in order until AI world state converges', async () => {
    const { service, projects, state } = createService([
      chapter(1, delta),
      chapter(2, { ...delta, summary: 'The company crossed the pass.' }),
    ]);

    const result = await service.settleApprovedThroughChapterFromStoredDeltas({
      projectId,
      authorId,
      chapter: chapter(2, delta),
    });

    expect(result).toMatchObject({
      settled: true,
      settledCount: 2,
      settledThroughChapter: 2,
    });
    expect(
      state.upsert.mock.calls
        .map(([input]) => input.subtype)
        .filter((subtype) => subtype === 'CHAPTER_STATE_TIMELINE'),
    ).toHaveLength(2);
    expect(projects.issueKnowledgeVersion).toHaveBeenCalledTimes(2);
  });

  it('exposes an explicit backfill action when a legacy approved chapter has no stored delta', async () => {
    const { service, projects, state } = createService([chapter(1, null)]);

    const progress = await service.settleApprovedThroughChapterFromStoredDeltas(
      {
        projectId,
        authorId,
        chapter: chapter(1, null),
      },
    );
    expect(progress).toMatchObject({
      settled: false,
      reason: 'AI_WORLD_DELTA_MISSING',
      blockedAtChapter: 1,
      nextAction: 'settleChapterWorldState',
      authorActionBlocked: false,
    });
    expect(state.upsert).not.toHaveBeenCalled();

    const result = await service.settle(
      'cloud-project',
      { userId: authorId, projectId } as never,
      'backfill-chapter-1',
      {
        chapterId: 'chapter-1',
        chapterVersionId: 'version-1',
        knowledgeVersion: 'kv_1',
        worldDelta: delta,
      },
    );

    expect(result).toMatchObject({
      settled: true,
      alreadySettled: false,
      settledThroughChapter: 1,
      chapter: 1,
      knowledgeVersion: 'kv_2',
    });
    expect(projects.completeIdempotency).toHaveBeenCalledTimes(1);
    expect(state.upsert.mock.calls.map(([input]) => input.subtype)).toEqual([
      'CHARACTER_STATE',
      'CHAPTER_STATE_TIMELINE',
    ]);
  });

  it('resolves Character Entity owners when settling chapter projections', async () => {
    const entityDelta: ChapterWorldDelta = {
      ...delta,
      characters: [
        {
          name: 'Lạc Tam Sơn',
          location: 'Lạc Hồng',
          condition: 'Reached the pass',
          relevance: 'appears',
          evidence: ['Lạc Tam Sơn reached the pass.'],
        },
      ],
    };
    const source = chapter(1, entityDelta);
    source.version.content_md = 'Lạc Tam Sơn reached the pass.';
    const { service, state, records } = createService([source]);
    records.listActiveEntities.mockResolvedValue([
      {
        entity: {
          id: 'character-entity-tam-son',
          entity_type: 'CHARACTER',
          canonical_name: 'Lạc Tam Sơn',
          metadata_json: {},
        },
        version: {
          id: 'character-entity-tam-son-v1',
          data_json: {},
        },
      },
    ]);

    const result = await service.settle(
      'cloud-project',
      { userId: authorId, projectId } as never,
      'settle-character-entity-1',
      {
        chapterId: 'chapter-1',
        chapterVersionId: 'version-1',
        knowledgeVersion: 'kv_1',
        worldDelta: entityDelta,
      },
    );

    expect(result).toMatchObject({
      settled: true,
      alreadySettled: false,
      settledThroughChapter: 1,
      chapter: 1,
    });
    const timelineWrite = state.upsert.mock.calls.find(
      ([input]) => input.subtype === 'CHAPTER_STATE_TIMELINE',
    );
    expect(
      stateContent(timelineWrite?.[0].contentJson).chapters[0].projections,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          characterId: 'character-entity-tam-son',
          canonicalName: 'Lạc Tam Sơn',
          chapterVersionId: 'version-1',
        }),
      ]),
    );
  });

  it('settles the ACTIVE PUBLIC version selected by the author', async () => {
    const published = chapter(1, null);
    published.document.current_approved_version_id = null;
    published.document.current_public_version_id = published.version.id;
    published.version.version_kind = 'PUBLIC';
    published.version.status = 'PUBLISHED';
    const { service, state } = createService([published]);

    const result = await service.settle(
      'cloud-project',
      { userId: authorId, projectId } as never,
      'settle-public-chapter-1',
      {
        chapterId: 'chapter-1',
        chapterVersionId: 'version-1',
        knowledgeVersion: 'kv_1',
        worldDelta: delta,
      },
    );

    expect(result).toMatchObject({
      settled: true,
      alreadySettled: false,
      settledThroughChapter: 1,
      chapter: 1,
    });
    expect(state.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ subtype: 'CHAPTER_STATE_TIMELINE' }),
    );
    expect(
      await service.convergence(projectId, undefined, 2, [], 'version-1'),
    ).toMatchObject({
      converged: true,
      previousChapterWorldState: {
        status: 'current',
        chapterVersionId: 'version-1',
      },
    });
  });

  it('marks an old settled chapter stale when ACTIVE PUBLIC changes', async () => {
    const selected = chapter(1, delta);
    const { service, state } = createService([selected]);
    await service.settleApprovedChapterFromStoredDelta({
      projectId,
      authorId,
      chapter: selected,
    });
    state.upsert.mockClear();
    makePublic(selected, 'public-version-2');
    selected.version.content_json = {};

    const result = await service.convergence(
      projectId,
      undefined,
      2,
      [],
      'public-version-2',
    );

    expect(result).toMatchObject({
      converged: false,
      firstUnsettledChapter: 1,
      previousChapterWorldState: { status: 'unavailable' },
      provisionalChapterWorldState: {
        status: 'unavailable',
        firstUnavailableChapter: 1,
        reason: 'CHAPTER_WORLD_DELTA_MISSING',
      },
    });
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('does not settle a legacy APPROVED version over ACTIVE PUBLIC', async () => {
    const approved = chapter(1, delta);
    const published = chapter(1, delta);
    published.document.current_public_version_id = 'public-version';
    published.version.id = 'public-version';
    published.version.version_kind = 'PUBLIC';
    published.version.status = 'PUBLISHED';
    const { service, state } = createService([published]);

    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: approved,
      }),
    ).rejects.toThrow(/stale chapter version/u);
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('replays a synced author correction during Cloud settlement and carries it forward', async () => {
    const first = chapter(1, delta);
    contentJsonOf(first).timelineSourceHash = 'source-hash';
    const second = chapter(2, {
      ...delta,
      characters: [
        {
          name: 'Linh',
          relevance: 'appears',
          evidence: ['Linh reached the pass.'],
        },
      ],
    });
    const { service, state, records } = createService([first, second]);
    const activeDocuments = await records.listActiveDocuments();
    activeDocuments.at(-1).document.metadata_json.sourcePath =
      'characters/linh.md';
    await state.upsert({
      subtype: 'CHAPTER_PROJECTION_CORRECTIONS',
      contentJson: {
        schemaVersion: '1.0',
        revisions: [
          {
            chapter: 1,
            characterId: 'local-profile-linh',
            characterSourcePath: 'characters/linh.md',
            sourceHash: 'source-hash',
            revision: 1,
            patch: { location: 'Mountain temple' },
          },
        ],
      },
    });

    await service.settleApprovedThroughChapterFromStoredDeltas({
      projectId,
      authorId,
      chapter: second,
    });

    const pointWrites = state.upsert.mock.calls.filter(
      ([input]) => input.subtype === 'CHAPTER_STATE_TIMELINE',
    );
    const firstPoint = stateContent(pointWrites[0][0].contentJson).chapters[0];
    const secondPoint = stateContent(pointWrites[1][0].contentJson).chapters[1];
    expect(firstPoint.projections[0]).toMatchObject({
      characterId: 'profile-linh',
      characterSourcePath: 'characters/linh.md',
      reviewStatus: 'author_confirmed',
      stateAfterChapter: { location: 'Mountain temple' },
    });
    expect(secondPoint.characters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Linh', location: 'Mountain temple' }),
      ]),
    );
  });

  it('blocks AI use of a downstream checkpoint when a newer author correction arrives', async () => {
    const first = chapter(1, delta);
    contentJsonOf(first).timelineSourceHash = 'source-hash';
    const second = chapter(2, delta);
    const { service, state, records } = createService([first, second]);
    const activeDocuments = await records.listActiveDocuments();
    activeDocuments.at(-1).document.metadata_json.sourcePath =
      'characters/linh.md';
    await service.settleApprovedThroughChapterFromStoredDeltas({
      projectId,
      authorId,
      chapter: second,
    });
    await state.upsert({
      subtype: 'CHAPTER_PROJECTION_CORRECTIONS',
      contentJson: {
        revisions: [
          {
            chapter: 1,
            characterId: 'local-profile-linh',
            characterSourcePath: 'characters/linh.md',
            sourceHash: 'source-hash',
            revision: 1,
            patch: { location: 'Mountain temple' },
          },
        ],
      },
    });

    const progress = await service.convergence(projectId, undefined, 3);
    expect(progress).toMatchObject({
      converged: false,
      firstUnsettledChapter: 2,
      knownCharacterStates: { status: 'unavailable', firstUnsettledChapter: 2 },
    });
    await expect(
      service.assertAiCanWriteChapter(projectId, 3),
    ).resolves.toMatchObject({
      status: 'PROVISIONAL',
      provisional: true,
    });
  });

  it('uses an author correction synced after settlement as the next chapter context', async () => {
    const first = chapter(1, delta);
    contentJsonOf(first).timelineSourceHash = 'source-hash';
    const { service, state, records } = createService([first]);
    const activeDocuments = await records.listActiveDocuments();
    activeDocuments.at(-1).document.metadata_json.sourcePath =
      'characters/linh.md';
    await service.settleApprovedThroughChapterFromStoredDeltas({
      projectId,
      authorId,
      chapter: first,
    });
    await state.upsert({
      subtype: 'CHAPTER_PROJECTION_CORRECTIONS',
      contentJson: {
        revisions: [
          {
            chapter: 1,
            characterId: 'local-profile-linh',
            characterSourcePath: 'characters/linh.md',
            sourceHash: 'source-hash',
            revision: 1,
            patch: { location: 'Mountain temple' },
          },
        ],
      },
    });

    const progress = await service.convergence(projectId, undefined, 2);
    expect(progress).toMatchObject({
      converged: true,
      knownCharacterStates: {
        status: 'current',
        characters: [
          {
            characterId: 'profile-linh',
            sourceChapter: 1,
            stateAfterChapter: { location: 'Mountain temple' },
            reviewStatus: 'author_confirmed',
          },
        ],
      },
    });
  });

  it('does not trust an author-confirmed Cloud projection without its correction source', async () => {
    const first = chapter(1, delta);
    const { service, state } = createService([first]);
    await state.upsert({
      subtype: 'CHAPTER_STATE_TIMELINE',
      contentJson: {
        chapters: [
          {
            chapter: 1,
            chapterId: 'document-1',
            chapterVersionId: 'version-1',
            projectionStatus: 'current',
            projections: [
              {
                id: 'document-1::profile-linh',
                characterId: 'profile-linh',
                chapterVersionId: 'version-1',
                reviewStatus: 'author_confirmed',
                correctionRevision: 1,
                stateAfterChapter: { location: 'Mountain temple' },
                evidence: [
                  {
                    chapterVersionId: 'version-1',
                    excerptOrRange: 'Linh reached the pass.',
                  },
                ],
              },
            ],
          },
        ],
      },
    });
    await expect(
      service.assertAiCanWriteChapter(projectId, 2),
    ).resolves.toMatchObject({
      status: 'PROVISIONAL',
      provisional: true,
    });
    state.upsert.mockClear();
    await expect(
      service.settleApprovedThroughChapterFromStoredDeltas({
        projectId,
        authorId,
        chapter: first,
      }),
    ).rejects.toThrow(/corrections need review/u);
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('stops catch-up before any write when a correction targets an older prose hash', async () => {
    const first = chapter(1, delta);
    contentJsonOf(first).timelineSourceHash = 'new-source-hash';
    const { service, state, projects } = createService([first]);
    await state.upsert({
      subtype: 'CHAPTER_PROJECTION_CORRECTIONS',
      contentJson: {
        revisions: [
          {
            chapter: 1,
            characterId: 'local-profile-linh',
            characterSourcePath: 'characters/linh.md',
            sourceHash: 'old-source-hash',
            revision: 1,
            patch: { location: 'Mountain temple' },
          },
        ],
      },
    });
    state.upsert.mockClear();
    await expect(
      service.settleApprovedThroughChapterFromStoredDeltas({
        projectId,
        authorId,
        chapter: first,
      }),
    ).rejects.toThrow(/corrections need review/u);
    expect(state.upsert).not.toHaveBeenCalled();
    expect(projects.issueKnowledgeVersion).not.toHaveBeenCalled();
  });

  it('replays selected RAW chapters into a temporary state for the next chapter', async () => {
    const first = chapter(1, {
      ...delta,
      characters: [{ name: 'Linh', location: 'North pass' }],
    });
    const second = chapter(2, {
      ...delta,
      characters: [{ name: 'Linh', location: 'City' }],
    });
    for (const row of [first, second]) {
      row.document.current_approved_version_id = null;
      row.version.version_kind = 'RAW';
      row.version.status = 'RAW';
    }
    const { service, records, state } = createService([first, second]);
    records.getCreativeChapter.mockImplementation(
      (_projectId: string, documentId: string) => {
        const row = [first, second].find(
          (entry) => entry.document.id === documentId,
        );
        return Promise.resolve(
          row
            ? {
                ...row,
                source: { branch: 'RAW', provisional: true },
              }
            : null,
        );
      },
    );

    const result = await service.convergence(projectId, undefined, 3);

    expect(result).toMatchObject({
      previousChapterWorldState: { status: 'unavailable' },
      provisionalChapterWorldState: {
        status: 'provisional',
        afterChapter: 2,
        characters: [{ name: 'Linh', location: 'City' }],
        sourceVersions: [
          { chapter: 1, versionId: 'version-1' },
          { chapter: 2, versionId: 'version-2' },
        ],
      },
    });
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('replays a newer selected RAW when a settled checkpoint refers to the old version', async () => {
    const first = chapter(1, delta);
    const { service, records } = createService([first]);
    await service.settleApprovedChapterFromStoredDelta({
      projectId,
      authorId,
      chapter: first,
    });
    records.getCreativeChapter.mockResolvedValue({
      ...first,
      version: {
        ...first.version,
        id: 'raw-newer',
        version_kind: 'RAW',
        status: 'RAW',
        content_json: {
          aiWorldDelta: {
            ...delta,
            characters: [{ name: 'Linh', location: 'New city' }],
          },
        },
      },
      source: { branch: 'RAW', provisional: true },
    });

    const result = await service.convergence(
      projectId,
      undefined,
      2,
      [],
      'raw-newer',
    );

    expect(result).toMatchObject({
      converged: true,
      selectedPredecessorVersionDiffers: true,
      knownCharacterStates: { status: 'current' },
      previousChapterWorldState: {
        status: 'current',
        chapterVersionId: 'version-1',
      },
      provisionalChapterWorldState: {
        status: 'provisional',
        chapterVersionId: 'raw-newer',
        characters: [{ location: 'New city' }],
      },
    });
  });

  it('does not trust a settled checkpoint when the selected predecessor has no content', async () => {
    const first = chapter(1, delta);
    const { service, records } = createService([first]);
    await service.settleApprovedChapterFromStoredDelta({
      projectId,
      authorId,
      chapter: first,
    });
    records.listChapterOwners.mockResolvedValue([]);
    first.version.content_md = '';

    const result = await service.convergence(projectId, undefined, 2, [], null);

    expect(result).toMatchObject({
      converged: false,
      knownCharacterStates: { status: 'unavailable', characters: [] },
      provisionalChapterWorldState: {
        status: 'unavailable',
        firstUnavailableChapter: 1,
        reason: 'CHAPTER_SOURCE_MISSING',
      },
    });
  });

  it('uses a matching settled chapter as the base for a later RAW chapter', async () => {
    const first = chapter(1, delta);
    const second = chapter(2, {
      ...delta,
      characters: [{ name: 'Linh', location: 'City' }],
    });
    second.document.current_approved_version_id = null;
    second.version.version_kind = 'RAW';
    second.version.status = 'RAW';
    const { service, records } = createService([first, second]);
    await service.settleApprovedChapterFromStoredDelta({
      projectId,
      authorId,
      chapter: first,
    });
    first.version.content_json = {};
    records.getCreativeChapter.mockImplementation(
      (_projectId: string, documentId: string) => {
        const row = [first, second].find(
          (entry) => entry.document.id === documentId,
        );
        return Promise.resolve(
          row
            ? {
                ...row,
                source: {
                  branch: row === first ? 'EDIT' : 'RAW',
                  provisional: row !== first,
                },
              }
            : null,
        );
      },
    );

    const result = await service.convergence(
      projectId,
      undefined,
      3,
      [],
      'version-2',
    );

    expect(result).toMatchObject({
      provisionalChapterWorldState: {
        status: 'provisional',
        settledBase: { chapter: 1, versionId: 'version-1' },
        characters: [{ name: 'Linh', location: 'City' }],
      },
    });
  });

  it('rejects a settled base when an earlier selected version changed', async () => {
    const first = chapter(1, delta);
    const second = chapter(2, delta);
    second.document.current_approved_version_id = null;
    second.version.version_kind = 'RAW';
    second.version.status = 'RAW';
    const { service, records } = createService([first, second]);
    await service.settleApprovedChapterFromStoredDelta({
      projectId,
      authorId,
      chapter: first,
    });
    records.getCreativeChapter.mockImplementation(
      (_projectId: string, documentId: string) => {
        const row = [first, second].find(
          (entry) => entry.document.id === documentId,
        );
        return Promise.resolve(
          row
            ? {
                ...row,
                version:
                  row === first
                    ? { ...row.version, id: 'new-first', content_json: {} }
                    : row.version,
                source: {
                  branch: row === first ? 'EDIT' : 'RAW',
                  provisional: row !== first,
                },
              }
            : null,
        );
      },
    );

    const result = await service.convergence(
      projectId,
      undefined,
      3,
      [],
      'version-2',
    );

    expect(result).toMatchObject({
      provisionalChapterWorldState: {
        status: 'unavailable',
        firstUnavailableChapter: 1,
        reason: 'CHAPTER_WORLD_DELTA_MISSING',
      },
    });
  });
});

describe('StoryWorldStateService provisional Character Projection persistence', () => {
  it('stores chapter-end projections without creating a separate event ledger', async () => {
    const chapters = [1, 2, 3, 4, 5].map((number) => {
      const row = chapter(number, delta);
      row.version.version_kind = number === 1 ? 'EDIT' : 'RAW';
      row.version.status = number === 1 ? 'DRAFT' : 'RAW';
      return row;
    });
    const { service, state } = createService(chapters);
    for (let chapterNumber = 1; chapterNumber <= 5; chapterNumber += 1) {
      await service.captureProvisionalChapter({
        projectId,
        authorId,
        chapter: chapterNumber,
        versionId: `version-${chapterNumber}`,
      });
    }
    const saved = stateContent(state.upsert.mock.calls.at(-1)![0].contentJson);
    expect(saved.chapters).toHaveLength(5);
    expect(saved).not.toHaveProperty('timelineEvents');
    expect(
      saved.chapters.every(
        (point: Record<string, unknown>) => !('timelineEvents' in point),
      ),
    ).toBe(true);
    for (let chapterNumber = 1; chapterNumber <= 5; chapterNumber += 1) {
      await expect(
        service.captureProvisionalChapter({
          projectId,
          authorId,
          chapter: chapterNumber,
          versionId: `version-${chapterNumber}`,
        }),
      ).resolves.toEqual({ status: 'unchanged' });
    }
    expect(state.upsert).toHaveBeenCalledTimes(5);
  });

  it('keeps valid entity projections and reports other identities unresolved', async () => {
    const raw = chapter(2, {
      ...delta,
      characters: [
        {
          name: 'Lạc Tam Sơn (đời Hư)',
          evidence: ['Lạc Tam Sơn crossed the gate.'],
        },
        { name: 'Long Giáp', evidence: ['Long Giáp followed.'] },
      ],
    });
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    raw.version.content_md =
      'Lạc Tam Sơn crossed the gate. Long Giáp followed.';
    const { service, state, records } = createService([raw]);
    records.listActiveEntities.mockResolvedValue([
      {
        entity: {
          id: 'tam-son-entity',
          entity_type: 'CHARACTER',
          canonical_name: 'Lạc Tam Sơn',
          metadata_json: { sourcePath: 'characters/001_Lac_Tam_Son.md' },
        },
        version: { id: 'tam-son-v1', data_json: {} },
      },
    ]);
    const input = { projectId, authorId, chapter: 2, versionId: 'version-2' };
    await expect(
      service.captureProvisionalChapter(input),
    ).resolves.toMatchObject({
      status: 'partial',
      unresolvedCharacters: ['Long Giáp'],
    });
    const point = stateContent(state.upsert.mock.calls[0][0].contentJson)
      .chapters[0];
    expect(point.projections).toEqual([
      expect.objectContaining({
        characterId: 'tam-son-entity',
        reviewStatus: 'PROVISIONAL',
      }),
    ]);
    expect(point).not.toHaveProperty('timelineEvents');
    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'unchanged',
    });
    expect(state.upsert).toHaveBeenCalledTimes(1);
  });

  it('rebuilds an unresolved version when a matching profile becomes available', async () => {
    const raw = chapter(1, {
      ...delta,
      characters: [
        { name: 'Lạc Tam Sơn', evidence: ['Lạc Tam Sơn reached the pass.'] },
      ],
    });
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    raw.version.content_md = 'Lạc Tam Sơn reached the pass.';
    const { service, records, state } = createService([raw]);
    const input = { projectId, authorId, chapter: 1, versionId: 'version-1' };
    await expect(
      service.captureProvisionalChapter(input),
    ).resolves.toMatchObject({ status: 'unresolved' });
    records.listActiveEntities.mockResolvedValue([
      {
        entity: {
          id: 'tam-son-entity',
          entity_type: 'CHARACTER',
          canonical_name: 'Lạc Tam Sơn',
          metadata_json: {},
        },
        version: { id: 'tam-son-v1', data_json: {} },
      },
    ]);
    await expect(
      service.captureProvisionalChapter(input),
    ).resolves.toMatchObject({ status: 'current' });
    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'unchanged',
    });
    expect(state.upsert).toHaveBeenCalledTimes(2);
    expect(
      stateContent(state.upsert.mock.calls.at(-1)![0].contentJson).chapters[0]
        .projections,
    ).toHaveLength(1);
  });

  it('rechecks a changed foreshadow claim with the same selected prose hash', async () => {
    const raw = chapter(1, delta);
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    const { service, state } = createService([raw]);
    const input = { projectId, authorId, chapter: 1, versionId: 'version-1' };
    await expect(
      service.captureProvisionalChapter(input),
    ).resolves.toMatchObject({ status: 'current' });
    raw.version.content_json = {
      aiWorldDelta: {
        ...delta,
        threads: [
          {
            id: 'border-warning',
            status: 'resolved',
            payoffEvidence: 'Never happened.',
          },
        ],
      },
    };
    await expect(
      service.captureProvisionalChapter(input),
    ).resolves.toMatchObject({ status: 'current' });
    expect(state.upsert).toHaveBeenCalledTimes(2);
    const point = stateContent(state.upsert.mock.calls.at(-1)![0].contentJson)
      .chapters[0];
    expect(point.threads).toEqual([
      expect.objectContaining({
        claimedStatus: 'resolved',
        status: 'unverified',
        evidenceStatus: 'MISSING_PROSE_EVIDENCE',
      }),
    ]);
    expect(point.provisional).toBe(true);
  });

  it('writes a separate provisional checkpoint and does not duplicate an unchanged RAW version', async () => {
    const raw = chapter(1, delta);
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    const { service, state } = createService([raw]);
    const input = { projectId, authorId, chapter: 1, versionId: 'version-1' };

    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'current',
    });
    expect(state.upsert).toHaveBeenCalledTimes(1);
    const saved = state.upsert.mock.calls[0][0];
    expect(saved.subtype).toBe('PROVISIONAL_CHAPTER_STATE_TIMELINE');
    expect(stateContent(saved.contentJson).settledThroughChapter).toBeNull();
    const point = stateContent(saved.contentJson).chapters[0] as Record<
      string,
      unknown
    >;
    expect(point).toMatchObject({
      chapter: 1,
      chapterVersionId: 'version-1',
      sourceBranch: 'RAW',
      projectionStatus: 'current',
      provisional: true,
    });
    expect((point.projections as Record<string, unknown>[])[0]).toMatchObject({
      characterId: 'profile-linh',
      chapterVersionId: 'version-1',
      derivedFrom: 'ai',
    });
    expect(state.upsert.mock.calls.map(([row]) => row.subtype)).not.toContain(
      'CHAPTER_STATE_TIMELINE',
    );

    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'unchanged',
    });
    expect(state.upsert).toHaveBeenCalledTimes(1);
  });

  it('marks later provisional projections stale when an earlier chapter is edited without a delta', async () => {
    const first = chapter(1, null);
    first.version.version_kind = 'EDIT';
    first.version.status = 'DRAFT';
    const second = chapter(2, delta);
    second.version.version_kind = 'RAW';
    second.version.status = 'RAW';
    const { service, state } = createService([first, second]);

    await service.captureProvisionalChapter({
      projectId,
      authorId,
      chapter: 2,
      versionId: 'version-2',
    });
    await expect(
      service.captureProvisionalChapter({
        projectId,
        authorId,
        chapter: 1,
        versionId: 'version-1',
      }),
    ).resolves.toEqual({ status: 'missing' });

    const saved = stateContent(state.upsert.mock.calls.at(-1)![0].contentJson);
    const points = saved.chapters as Record<string, unknown>[];
    expect(
      points.map((point) => [point.chapter, point.projectionStatus]),
    ).toEqual([
      [1, 'missing'],
      [2, 'stale'],
    ]);
    expect((points[1].projections as Record<string, unknown>[])[0].stale).toBe(
      true,
    );
  });
});

describe('CP-05 Character Projection regression guardrails', () => {
  it('does not write a checkpoint for a stale RAW version id', async () => {
    const raw = chapter(1, delta);
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    const { service, state } = createService([raw]);
    await expect(
      service.captureProvisionalChapter({
        projectId,
        authorId,
        chapter: 1,
        versionId: 'superseded-raw-id',
      }),
    ).resolves.toEqual({ status: 'missing' });
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('never writes provisional projections from a settled PUBLIC version', async () => {
    const published = chapter(1, delta);
    published.version.version_kind = 'PUBLIC';
    published.version.status = 'PUBLISHED';
    const { service, state } = createService([published]);
    await expect(
      service.captureProvisionalChapter({
        projectId,
        authorId,
        chapter: 1,
        versionId: 'version-1',
      }),
    ).resolves.toEqual({ status: 'missing' });
    expect(state.upsert).not.toHaveBeenCalled();
  });

  it('preserves the chapter identity and rebuilds only once for an unchanged EDIT', async () => {
    const edited = chapter(1, delta);
    edited.version.version_kind = 'EDIT';
    edited.version.status = 'DRAFT';
    const { service, state } = createService([edited]);
    const input = { projectId, authorId, chapter: 1, versionId: 'version-1' };
    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'current',
    });
    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'unchanged',
    });
    expect(state.upsert).toHaveBeenCalledTimes(1);
    const point = stateContent(state.upsert.mock.calls[0][0].contentJson)
      .chapters[0];
    expect(point).toMatchObject({
      chapter: 1,
      chapterId: 'document-1',
      chapterVersionId: 'version-1',
      sourceBranch: 'EDIT',
      provisional: true,
    });
    expect(point.projections).toHaveLength(1);
    expect(point.projections[0].evidence[0]).toMatchObject({
      chapterVersionId: 'version-1',
      excerptOrRange: 'Linh reached the pass.',
    });
  });

  it('does not invent character projection nodes for chapters with no world delta', async () => {
    const edited = chapter(1, null);
    edited.version.version_kind = 'EDIT';
    edited.version.status = 'DRAFT';
    const { service, state } = createService([edited]);
    const input = { projectId, authorId, chapter: 1, versionId: 'version-1' };
    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'missing',
    });
    await expect(service.captureProvisionalChapter(input)).resolves.toEqual({
      status: 'unchanged',
    });
    expect(state.upsert).toHaveBeenCalledTimes(1);
    const point = stateContent(state.upsert.mock.calls[0][0].contentJson)
      .chapters[0];
    expect(point).toMatchObject({
      chapter: 1,
      projectionStatus: 'missing',
      projections: [],
    });
  });
});

/**
 * Task 05: chapter lifecycle acceptance scenario. These are stateful integration
 * tests against the real Cloud World State service and its projection utilities,
 * with only the DB access boundary mocked. No author/story data is mutated.
 */
describe('Task 05 RAW/EDIT/PUBLIC World Timeline + Graph reconciliation', () => {
  it('records provisional versions, settles PUBLIC in order and invalidates after prior PUBLIC changes', async () => {
    const first = chapter(1, delta);
    const second = chapter(2, {
      ...delta,
      summary: 'Linh crosses the frontier into the city.',
      characters: [
        {
          name: 'Linh',
          location: 'City',
          condition: 'Tired',
          evidence: ['Linh reached the pass.'],
        },
      ],
      threads: [{ id: 'border-warning', status: 'open' }],
    });
    for (const row of [first, second]) {
      row.document.current_approved_version_id = null;
      row.version.version_kind = 'RAW';
      row.version.status = 'RAW';
    }
    const { service, records, state } = createService([first, second]);
    records.getCreativeChapter.mockImplementation(
      (_projectId: string, documentId: string) => {
        const row = [first, second].find(
          ({ document }) => document.id === documentId,
        );
        return Promise.resolve(
          row
            ? {
                ...row,
                source: {
                  branch: row.version.version_kind,
                  versionId: row.version.id,
                  provisional: row.version.version_kind !== 'PUBLIC',
                },
              }
            : null,
        );
      },
    );

    // Chapter 1 RAW -> EDIT are versioned provisional snapshots, not history.
    await expect(
      service.captureProvisionalChapter({
        projectId,
        authorId,
        chapter: 1,
        versionId: 'version-1',
      }),
    ).resolves.toMatchObject({ status: 'current' });
    expect(await state.get(projectId, 'CHAPTER_STATE_TIMELINE')).toBeNull();
    first.version.id = 'chapter-1-edit-v1';
    first.version.version_kind = 'EDIT';
    first.version.status = 'DRAFT';
    await expect(
      service.captureProvisionalChapter({
        projectId,
        authorId,
        chapter: 1,
        versionId: 'chapter-1-edit-v1',
      }),
    ).resolves.toMatchObject({ status: 'current' });
    const working = stateContent(
      (await state.get(projectId, 'PROVISIONAL_CHAPTER_STATE_TIMELINE'))
        ?.contentJson,
    );
    expect(working.chapters[0]).toMatchObject({
      chapter: 1,
      chapterId: 'document-1',
      chapterVersionId: 'chapter-1-edit-v1',
      sourceBranch: 'EDIT',
      provisional: true,
    });

    // First author-selected PUBLIC is the first allowed settlement source.
    makePublic(first, 'chapter-1-public-v1');
    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: first,
      }),
    ).resolves.toMatchObject({ settled: true, settledThroughChapter: 1 });
    const settledOne = stateContent(
      (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
    );
    expect(settledOne.chapters[0]).toMatchObject({
      chapter: 1,
      chapterVersionId: 'chapter-1-public-v1',
      projectionStatus: 'current',
    });
    expect(
      stateContent((await state.get(projectId, 'CHARACTER_STATE'))?.contentJson)
        .characters[0],
    ).toMatchObject({ name: 'Linh', location: 'North pass' });

    // N+1 RAW reads only the earlier PUBLIC base and replays its own RAW
    // version provisionally. It must not settle or leak future state.
    const beforeChapterThree = await service.convergence(
      projectId,
      undefined,
      3,
      [],
      'version-2',
    );
    expect(beforeChapterThree).toMatchObject({
      provisionalChapterWorldState: {
        status: 'provisional',
        settledBase: { chapter: 1, versionId: 'chapter-1-public-v1' },
        chapterVersionId: 'version-2',
        characters: [{ location: 'City' }],
      },
    });
    expect(
      stateContent(
        (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
      ).chapters,
    ).toHaveLength(1);

    makePublic(second, 'chapter-2-public-v1');
    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: second,
      }),
    ).resolves.toMatchObject({ settled: true, settledThroughChapter: 2 });
    expect(
      stateContent(
        (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
      ).chapters,
    ).toHaveLength(2);

    // Author republishes chapter 1 with a new selected prose version.
    makePublic(first, 'chapter-1-public-v2');
    first.version.content_json = {
      aiWorldDelta: {
        ...delta,
        summary: 'Linh took a different route.',
        characters: [
          {
            name: 'Linh',
            location: 'River port',
            evidence: ['Linh reached the pass.'],
          },
        ],
      },
    };
    const writesBeforeAudit = state.upsert.mock.calls.length;
    const stale = await service.convergence(
      projectId,
      undefined,
      3,
      [],
      'chapter-2-public-v1',
    );
    expect(stale).toMatchObject({
      converged: false,
      firstUnsettledChapter: 1,
      knownCharacterStates: { status: 'unavailable', firstUnsettledChapter: 1 },
    });
    expect(state.upsert).toHaveBeenCalledTimes(writesBeforeAudit);
    // An old Graph projection is not considered settled simply because a
    // PUBLIC chapter exists. Audit is read-only, and no false PASS is allowed.
    const graphAudit = auditStoryGraphRelations(
      {
        snapshot: { id: 'graph-old', source_knowledge_version: 'kv_1' },
        nodes: [],
        edges: [],
      } as never,
      {
        sourceKnowledgeVersion: 'kv_2',
        outlines: [],
        chapters: [
          {
            chapterNumber: 1,
            documentId: 'document-1',
            proseVersionId: 'chapter-1-public-v2',
            branch: 'PUBLIC',
            outlineNodeIds: [],
          },
        ],
      },
    );
    expect(graphAudit).toMatchObject({
      status: 'ISSUES',
      complete: false,
      issues: expect.arrayContaining([
        expect.objectContaining({ code: 'GRAPH_STALE' }),
      ]),
    });

    // Reconcile only through permitted PUBLIC settlement, sequentially.
    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: first,
      }),
    ).resolves.toMatchObject({ settled: true, settledThroughChapter: 1 });
    const rewound = stateContent(
      (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
    );
    expect(rewound.chapters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chapter: 2,
          chapterVersionId: 'chapter-2-public-v1',
          projectionStatus: 'stale',
        }),
      ]),
    );
    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: second,
      }),
    ).resolves.toMatchObject({ settled: true, settledThroughChapter: 2 });
    const repaired = stateContent(
      (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
    );
    expect(repaired.chapters).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chapter: 1,
          chapterVersionId: 'chapter-1-public-v2',
          projectionStatus: 'current',
        }),
        expect.objectContaining({
          chapter: 2,
          chapterVersionId: 'chapter-2-public-v1',
          projectionStatus: 'current',
        }),
      ]),
    );
    expect(
      stateContent((await state.get(projectId, 'CHARACTER_STATE'))?.contentJson)
        .characters[0],
    ).toMatchObject({ name: 'Linh', location: 'City' });
  });

  it('does not settle foreshadow payoff from unproven worldDelta text', async () => {
    const first = chapter(1, {
      ...delta,
      threads: [
        {
          id: 'border-warning',
          status: 'resolved',
          payoffEvidence: 'The bronze bell fell silent.',
        },
      ],
    });
    makePublic(first, 'chapter-1-public-v1');
    const { service, state } = createService([first]);
    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: first,
      }),
    ).resolves.toMatchObject({ settled: true });
    const snapshot = stateContent(
      (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
    );
    expect(snapshot.chapters[0].threads).toEqual([
      expect.objectContaining({
        id: 'border-warning',
        status: 'unverified',
        claimedStatus: 'resolved',
        evidenceStatus: 'MISSING_PROSE_EVIDENCE',
      }),
    ]);
    makePublic(first, 'chapter-1-public-v2');
    first.version.content_md += ' The bronze bell fell silent.';
    await expect(
      service.settleApprovedChapterFromStoredDelta({
        projectId,
        authorId,
        chapter: first,
      }),
    ).resolves.toMatchObject({ settled: true });
    const verified = stateContent(
      (await state.get(projectId, 'CHAPTER_STATE_TIMELINE'))?.contentJson,
    );
    expect(verified.chapters[0].threads).toEqual([
      expect.objectContaining({
        id: 'border-warning',
        status: 'resolved',
        evidenceStatus: 'VERIFIED',
        chapterVersionId: 'chapter-1-public-v2',
      }),
    ]);
  });
});
