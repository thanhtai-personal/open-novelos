import { StoryContextService } from '@server/root/modules/story-workflow/story-context.service';
import {
  contentJsonOf,
  documentRowFixture,
  documentVersionRowFixture,
  metadataJsonOf,
} from '@server/root/modules/story-workflow/test-fixtures/document-row.fixture';

function documentRow(params: {
  id: string;
  type: string;
  title?: string;
  content?: string;
  contentJson?: Record<string, unknown> | null;
  sourcePath?: string;
  chapterNumber?: number;
  isPrimaryOutline?: boolean;
}) {
  return {
    document: documentRowFixture({
      id: params.id,
      sync_revision: 14,
      approved_revision: 14,
      document_type: params.type,
      slug: params.id,
      title: params.title ?? params.id,
      current_active_version_id: `${params.id}-v1`,
      metadata_json: {
        sourcePath: params.sourcePath ?? `canon/${params.id}.md`,
        sourceAuthority: 'CANON',
        chapterNumber: params.chapterNumber,
        isPrimaryOutline: params.isPrimaryOutline ?? false,
      },
    }),
    version: documentVersionRowFixture({
      id: `${params.id}-v1`,
      document_id: params.id,
      version_number: 1,
      version_kind: 'WORKING',
      status: params.type === 'CHAPTER' ? 'PUBLISHED' : 'APPROVED',
      content_md: params.content ?? 'Tam Sơn đại chiến owner material',
      content_json: params.contentJson ?? null,
      base_version_id: null,
      knowledge_version: 7,
      created_by_type: 'IMPORT',
      created_by_id: 'test',
      change_summary: null,
      created_at: '2026-09-07T00:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
    }),
  };
}

function entityRow(id: string, type: string, sourcePath: string) {
  return {
    entity: {
      id,
      sync_revision: 22,
      entity_type: type,
      canonical_name: `Tam Sơn ${id}`,
      slug: id,
      active_version_id: `${id}-v1`,
      metadata_json: { sourcePath },
    },
    version: {
      id: `${id}-v1`,
      entity_id: id,
      version_number: 1,
      status: 'APPROVED',
      data_json: {
        knows: ['Tam Sơn đại chiến'],
        notes: 'x'.repeat(10_000),
      },
      content_md: 'Tam Sơn đại chiến character owner material '.repeat(500),
      base_version_id: null,
      knowledge_version: 7,
      created_by_type: 'IMPORT',
      created_by_id: 'test',
      created_at: '2026-09-07T00:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
    },
  };
}

function convergedWorldState() {
  return {
    convergence: jest.fn().mockResolvedValue({
      latestApprovedChapter: 9,
      settledThroughChapter: 9,
      converged: true,
      firstUnsettledChapter: null,
      unsettledApprovedChapters: [],
    }),
  };
}

const approvedL1Refinement = [
  {
    outlineId: 'outline-l1',
    stableId: 'arc-1',
    sourceVersionId: 'outline-l1-v1',
    resolutionLevel: 1,
  },
];

describe('StoryContextService GPT Action bounds', () => {
  it('uses the exact RAW predecessor as provisional writing context', async () => {
    const raw = documentRow({
      id: 'chapter-one',
      type: 'CHAPTER',
      chapterNumber: 1,
      content: 'Chapter one RAW prose',
    });
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    raw.version.content_json = {
      aiWorldDelta: { summary: 'The company crossed the pass.' },
    };
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'story',
        name: 'Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest
        .fn()
        .mockImplementation((_projectId: string, number: number) =>
          Promise.resolve(number === 1 ? [{ id: raw.document.id }] : []),
        ),
      getCreativeChapter: jest.fn().mockResolvedValue({
        ...raw,
        source: {
          branch: 'RAW',
          versionId: raw.version.id,
          versionNumber: 1,
          sourceVersionKind: 'RAW',
          provisional: true,
        },
      }),
    };
    const worldState = convergedWorldState();
    worldState.convergence.mockResolvedValue({
      latestApprovedChapter: null,
      settledThroughChapter: 0,
      converged: true,
      firstUnsettledChapter: null,
      unsettledApprovedChapters: [],
      provisionalChapterWorldState: {
        status: 'provisional',
        afterChapter: 1,
        chapterVersionId: raw.version.id,
        characters: [{ name: 'Linh', location: 'North pass' }],
        worldChangeHistory: [{ chapter: 1, change: { place: 'North pass' } }],
        sourceVersions: [
          { chapter: 1, branch: 'RAW', versionId: raw.version.id },
        ],
      },
    });
    const service = new StoryContextService(
      projects as never,
      records as never,
      worldState as never,
    );

    const context = await service.prepare('project-1', {
      taskType: 'chapter_write',
      chapterId: 'chapter-2',
      authorDirection: {
        mode: 'AUTHOR_DIRECTED',
        authorInstruction: 'Continue from chapter one.',
        skippedSteps: ['OUTLINE'],
      },
    });

    expect(context.previousChapterSource).toMatchObject({
      documentId: 'chapter-one',
      chapterNumber: 1,
      versionId: raw.version.id,
      chapterBranch: 'CURRENT',
      sourceBranch: 'RAW',
      provisional: true,
    });
    expect(context.recentApprovedManuscript[0]).toMatchObject({
      id: 'chapter-one',
      sourceBranch: 'RAW',
      provisional: true,
      contentMd: 'Chapter one RAW prose',
    });
    expect(context.provisionalWorldState).toMatchObject({
      status: 'PROVISIONAL',
      sourceBranch: 'RAW',
      sourceVersionId: raw.version.id,
      worldDelta: { summary: 'The company crossed the pass.' },
      characters: [{ name: 'Linh', location: 'North pass' }],
      worldChangeHistory: [{ chapter: 1, change: { place: 'North pass' } }],
      sourceVersions: [
        { chapter: 1, branch: 'RAW', versionId: raw.version.id },
      ],
    });
    expect(context.worldStateProgress.gate).toBe('DIAGNOSTIC');
  });

  it('discovers a RAW-only chapter by its Cloud owner title', async () => {
    const raw = documentRow({
      id: 'raw-chapter',
      type: 'CHAPTER',
      chapterNumber: 1,
      content: 'The first RAW prose.',
    });
    raw.document.title = 'The first chapter';
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'story',
        name: 'Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      searchActiveDocuments: jest.fn().mockResolvedValue([]),
      searchActiveEntities: jest.fn().mockResolvedValue([]),
      listChapterOwners: jest.fn().mockResolvedValue([raw.document]),
      getCreativeChapter: jest.fn().mockResolvedValue({
        ...raw,
        source: {
          branch: 'RAW',
          versionId: raw.version.id,
          provisional: true,
        },
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.search('story', {
      query: 'first chapter',
      types: ['MANUSCRIPT'],
    });
    expect(result.results).toEqual([
      expect.objectContaining({
        id: 'raw-chapter',
        sourceBranch: 'RAW',
        provisional: true,
        versionId: raw.version.id,
      }),
    ]);
  });

  it('resolves chapter Graph content to the selected creative version', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({ id: 'project-1' }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      findChapterOwners: jest.fn().mockResolvedValue([{ id: 'chapter-owner' }]),
      getCreativeChapter: jest.fn().mockResolvedValue({
        document: { id: 'chapter-owner' },
        version: { id: 'active-public-version' },
        source: { branch: 'PUBLIC', provisional: false },
      }),
    };
    const graphPlanner = {
      searchNodes: jest.fn().mockResolvedValue({
        items: [
          {
            id: 'CHAPTER-0002',
            kind: 'chapter',
            nextNodeId: 'CHAPTER-0003',
            contentVersionId: 'old-approved-version',
          },
        ],
        pagination: { page: 1, pageSize: 20, total: 1 },
        searchStatus: 'MATCHED',
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
      graphPlanner as never,
    );

    const result = await service.searchGraph('story', { query: 'chapter' });
    expect(result.items[0]).toMatchObject({
      id: 'CHAPTER-0002',
      nextNodeId: 'CHAPTER-0003',
      contentVersionId: 'active-public-version',
      chapterSource: {
        documentId: 'chapter-owner',
        sourceBranch: 'PUBLIC',
        provisional: false,
      },
    });
  });

  it('includes versioned character state from the prior chapter in the next chapter context', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const worldState = {
      convergence: jest.fn().mockResolvedValue({
        latestApprovedChapter: 1,
        settledThroughChapter: 1,
        converged: true,
        firstUnsettledChapter: null,
        unsettledApprovedChapters: [],
        knownCharacterStates: {
          status: 'current',
          upToChapter: 1,
          firstUnsettledChapter: null,
          characters: [
            {
              projectionId: 'chapter-1::profile-a',
              characterId: 'profile-a',
              name: 'A',
              sourceChapter: 1,
              chapterId: 'chapter-1',
              chapterVersionId: 'version-1',
              stateAfterChapter: {
                location: 'road',
                currentActivity: 'traveling',
              },
              reviewStatus: 'derived',
            },
          ],
        },
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      worldState as never,
    );
    const context = await service.prepare('project-1', {
      taskType: 'chapter_write',
      chapterId: 'chapter-2',
      povCharacterIds: ['profile-a'],
      authorDirection: {
        mode: 'AUTHOR_DIRECTED',
        authorInstruction: 'Continue A.',
        skippedSteps: [
          'SKILLS',
          'CANON_CONTEXT',
          'OUTLINE',
          'SCENE_PLAN',
          'WORLD_STATE',
          'CRITIC_REVISER',
          'WRITING_EVAL',
          'WORLD_DELTA',
        ],
      },
    });
    expect(worldState.convergence).toHaveBeenCalledWith(
      'project-1',
      [],
      2,
      ['profile-a'],
      null,
    );
    expect(context.knownCharacterStates).toMatchObject({
      status: 'current',
      characters: [
        {
          characterId: 'profile-a',
          sourceChapter: 1,
          chapterVersionId: 'version-1',
          stateAfterChapter: { location: 'road', currentActivity: 'traveling' },
        },
      ],
    });
    expect(context.worldStateProgress).not.toHaveProperty(
      'knownCharacterStates',
    );
  });

  it('prepares author-directed prose without a chapter map while preserving chapter ownership', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );
    const context = await service.prepare('project-1', {
      taskType: 'chapter_write',
      chapterId: 'chapter-1',
      authorDirection: {
        mode: 'AUTHOR_DIRECTED',
        authorInstruction: 'Write chapter one now.',
        skippedSteps: [
          'SKILLS',
          'CANON_CONTEXT',
          'OUTLINE',
          'SCENE_PLAN',
          'WORLD_STATE',
          'CRITIC_REVISER',
          'WRITING_EVAL',
          'WORLD_DELTA',
        ],
      },
    });
    expect(records.findChapterOwners).toHaveBeenCalledWith('project-1', 1);
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(context.aiWorkflow.requiredSteps).toEqual([
      'PREPARE_LIVE_CONTEXT',
      'WRITE_REQUESTED_ARTIFACT',
      'SAVE_THROUGH_NOVELOS',
    ]);
    expect(context.workflowEnforcement.authorCreativeWaiver).toMatchObject({
      source: 'MODEL_REPORTED',
    });
    expect(
      context.workflowEnforcement.proseReview.minimumCriticReviserCycles,
    ).toBe(0);
    expect(context.retrievalPolicy.nextActions).not.toEqual(
      expect.arrayContaining([
        expect.stringContaining('settleChapterWorldState first'),
      ]),
    );
    expect(
      context.workflowEnforcement.outlineResolution.levelMeaning,
    ).toContain('Never reject L2');
    expect(
      context.workflowEnforcement.outlineResolution.refinementReview,
    ).toContain('exact parent portion');
  });
  it('does not let an outline waiver choose between two chapter owners', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn(),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest
        .fn()
        .mockResolvedValue([{ id: 'one' }, { id: 'two' }]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );
    await expect(
      service.prepare('project-1', {
        taskType: 'chapter_write',
        chapterId: 'chapter-1',
        authorDirection: {
          mode: 'AUTHOR_DIRECTED',
          authorInstruction: 'Write now.',
          skippedSteps: ['OUTLINE'],
        },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VERSION_CONFLICT' }),
    });
    expect(projects.auditGpt).not.toHaveBeenCalled();
  });
  it('does not plan AI prose from an approved legacy map without exact current arc lineage', async () => {
    const outline = documentRow({
      id: 'current-arc',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const legacyMap = documentRow({
      id: 'legacy-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, legacyMap]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const context = await service.prepare('project-1', {
      taskType: 'write_story_from_idea',
    });
    expect(context.aiWorkflow.missingLayers).toContain('CHAPTER_LIST');
    expect(context.aiWorkflow.requiredSteps).toContain(
      'WAIT_FOR_CHAPTER_MAP_APPROVAL',
    );
    expect(context.aiWorkflow.requiredSteps).not.toContain(
      'WRITE_REQUESTED_ARTIFACT',
    );
  });

  it('does not plan AI prose from unapproved CURRENT outline and chapter-map versions', async () => {
    const outline = documentRow({
      id: 'working-outline',
      type: 'ARC_OUTLINE',
      contentJson: {
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
      },
    });
    const map = documentRow({ id: 'working-map', type: 'CHAPTER_OUTLINE' });
    outline.version.status = 'WORKING';
    map.version.status = 'WORKING';
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(
      service.prepare('project-1', {
        taskType: 'chapter_write',
        chapterId: 'chapter-1',
        query: 'Continue Chapter 1',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
      }),
    });
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(projects.auditGpt).not.toHaveBeenCalled();

    await expect(
      service.prepare('project-1', {
        taskType: 'write_chapter',
        query: 'Continue the unfinished chapter',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });
    await expect(
      service.prepare('project-1', {
        taskType: 'prose_revise',
        query: 'Revise the unfinished chapter',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });
    expect(projects.auditGpt).not.toHaveBeenCalled();
  });

  it('reconciles the Draft graph before returning approved chapter-writing context', async () => {
    const outline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        sourceOutlineVersionId: 'outline-l1-v1',
        refinesFrom: approvedL1Refinement,
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest.fn().mockResolvedValue([]),
      getDocument: jest.fn().mockResolvedValue(null),
      reconcileChapterGraphFromDraft: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await service.prepare('project-1', {
      taskType: 'write_chapter',
      chapterId: 'chapter-1',
    });
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      1,
    );
    expect(projects.auditGpt).toHaveBeenCalledTimes(1);

    await service.prepare('project-1', {
      taskType: 'prose_revise',
      chapterId: 'chapter-1',
    });
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledTimes(2);
    expect(projects.auditGpt).toHaveBeenCalledTimes(2);

    records.reconcileChapterGraphFromDraft.mockRejectedValueOnce(
      new Error('CHAPTER_GRAPH_OUTLINE_NODE_MISSING'),
    );
    await expect(
      service.prepare('project-1', {
        taskType: 'write_chapter',
        chapterId: 'chapter-1',
      }),
    ).rejects.toThrow('CHAPTER_GRAPH_OUTLINE_NODE_MISSING');
    expect(projects.auditGpt).toHaveBeenCalledTimes(2);
  });

  it('returns parent-linked graph context for scene and chapter writing tasks', async () => {
    const outline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        sourceOutlineVersionId: 'outline-l1-v1',
        refinesFrom: approvedL1Refinement,
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest.fn().mockResolvedValue([]),
      getDocument: jest.fn().mockResolvedValue(null),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const graphPlanner = {
      plan: jest.fn().mockResolvedValue({
        policyVersion: 1,
        status: 'ACTIVE',
        graphSnapshotId: 'snapshot-1',
        graphKnowledgeVersion: 'kv_7',
        anchorNodeIds: ['chapter-outline-node'],
        requiredEdgeIds: ['outline-canon'],
        primaryOwners: [
          {
            ownerId: 'canon-owner',
            ownerType: 'DOCUMENT',
            sourcePath: 'canon/a.md',
            baseVersionId: 'canon-v1',
            baseOwnerRevision: 2,
            nodeIds: ['canon-a'],
          },
        ],
        primaryResources: [],
        requiredOwners: [],
        requiredResources: [],
        recommendedOwners: [],
        unresolvedRequiredSourcePaths: [],
        deferredNodeCount: 0,
        coverageComplete: true,
      }),
    };
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
      graphPlanner as never,
    );

    const context = await service.prepare('project-1', {
      taskType: 'scene_plan',
      chapterId: 'chapter-1',
    });

    expect(graphPlanner.plan).toHaveBeenCalledWith(
      'project-1',
      expect.objectContaining({
        anchorStableIds: ['beat-1'],
      }),
    );
    expect(context).toMatchObject({
      contextSourcePolicy: {
        priority: 'PARENT_LINKS_FIRST',
        recordOnlyActuallyUsedReferences: true,
      },
      graphReadPlan: {
        primaryOwners: [expect.objectContaining({ ownerId: 'canon-owner' })],
      },
    });
  });

  it('uses the chapter map source arc even when another CURRENT arc has higher priority', async () => {
    const unrelated = documentRow({
      id: 'unrelated-arc',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'CH01', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    metadataJsonOf(unrelated).outlinePriority = 10;
    const source = documentRow({
      id: 'source-arc',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        sourceOutlineVersionId: source.version.id,
        refinesFrom: [
          {
            outlineId: source.document.id,
            stableId: 'arc-1',
            sourceVersionId: source.version.id,
            resolutionLevel: 1,
          },
        ],
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest
        .fn()
        .mockResolvedValue([unrelated, source, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(
      service.prepare('project-1', {
        taskType: 'scene_plan',
        chapterId: 'chapter-1',
      }),
    ).resolves.toMatchObject({
      activeOutline: { baseVersionId: source.version.id },
    });
    contentJsonOf(map).sourceOutlineVersionId = '';
    metadataJsonOf(map).sourceOutlineVersionId = source.version.id;
    await expect(
      service.prepare('project-1', {
        taskType: 'scene_plan',
        chapterId: 'chapter-1',
      }),
    ).resolves.toMatchObject({
      activeOutline: { baseVersionId: source.version.id },
    });
    expect(projects.auditGpt).toHaveBeenCalledTimes(2);
  });

  it.each(['write_chapter', 'prose_revise', 'scene_plan', 'beat_plan'])(
    'withholds %s context when two current approved maps both claim the target chapter',
    async (taskType) => {
      const outline = documentRow({
        id: 'outline-l1',
        type: 'ARC_OUTLINE',
        contentJson: {
          resolutionLevel: 1,
          outlineSufficiency: {
            readyForChapterMap: true,
            missingResolution: [],
          },
          outlineUnits: [
            { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
          ],
        },
      });
      const mapContent = {
        resolutionLevel: 2,
        sourceOutlineVersionId: 'outline-l1-v1',
        refinesFrom: approvedL1Refinement,
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      };
      const records = {
        listActiveDocuments: jest.fn().mockResolvedValue([
          outline,
          documentRow({
            id: 'map-a',
            type: 'CHAPTER_OUTLINE',
            contentJson: mapContent,
          }),
          documentRow({
            id: 'map-b',
            type: 'CHAPTER_OUTLINE',
            contentJson: mapContent,
          }),
        ]),
        listActiveEntities: jest.fn().mockResolvedValue([]),
        findChapterOwners: jest.fn().mockResolvedValue([]),
        getDocument: jest.fn().mockResolvedValue(null),
        reconcileChapterGraphFromDraft: jest.fn(),
      };
      const projects = {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-1',
          slug: 'project-1',
          name: 'Project',
          active_knowledge_version: 7,
        }),
        auditGpt: jest.fn(),
      };
      const service = new StoryContextService(
        projects as never,
        records as never,
        convergedWorldState() as never,
      );

      await expect(
        service.prepare('project-1', { taskType, chapterId: 'chapter-1' }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({
          code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
          details: expect.objectContaining({ mapOwnerIds: ['map-a', 'map-b'] }),
        }),
      });
      expect(records.findChapterOwners).not.toHaveBeenCalled();
      expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
      expect(projects.auditGpt).not.toHaveBeenCalled();
    },
  );

  it.each(['scene_plan', 'beat_plan'])(
    'requires an exact approved chapter map before AI %s context',
    async (taskType) => {
      const outline = documentRow({
        id: 'outline-l1',
        type: 'ARC_OUTLINE',
        contentJson: {
          resolutionLevel: 1,
          outlineSufficiency: {
            readyForChapterMap: true,
            missingResolution: [],
          },
          outlineUnits: [
            { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
          ],
        },
      });
      const map = documentRow({
        id: 'chapter-map',
        type: 'CHAPTER_OUTLINE',
        contentJson: {
          resolutionLevel: 2,
          sourceOutlineVersionId: 'outline-l1-v1',
          refinesFrom: approvedL1Refinement,
          chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
          outlineUnits: [
            {
              stableId: 'beat-1',
              type: 'chapter',
              title: 'Chapter 1',
              order: 1,
            },
          ],
        },
      });
      map.version.status = 'PENDING_REVIEW';
      const records = {
        listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
        listActiveEntities: jest.fn().mockResolvedValue([]),
        findChapterOwners: jest.fn(),
        reconcileChapterGraphFromDraft: jest.fn(),
      };
      const projects = {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-1',
          slug: 'project-1',
          name: 'Project',
          active_knowledge_version: 7,
        }),
        auditGpt: jest.fn(),
      };
      const service = new StoryContextService(
        projects as never,
        records as never,
        convergedWorldState() as never,
      );

      await expect(
        service.prepare('project-1', { taskType }),
      ).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
      await expect(
        service.prepare('project-1', { taskType, chapterId: 'chapter-1' }),
      ).rejects.toMatchObject({
        response: { code: 'INVALID_CHAPTER_OUTLINE_LINEAGE' },
      });
      expect(records.findChapterOwners).not.toHaveBeenCalled();
      expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
      expect(projects.auditGpt).not.toHaveBeenCalled();

      map.version.status = 'APPROVED';
      await expect(
        service.prepare('project-1', { taskType, chapterId: 'chapter-1' }),
      ).resolves.toMatchObject({ project: { id: 'project-1' } });
      expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    },
  );

  it('requires the synced Draft before giving AI context to continue author Working', async () => {
    const outline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        sourceOutlineVersionId: 'outline-l1-v1',
        refinesFrom: approvedL1Refinement,
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      findChapterOwners: jest.fn().mockResolvedValue([{ id: 'author-owner' }]),
      getDocument: jest.fn().mockResolvedValue({
        document: { id: 'author-owner', document_type: 'CHAPTER' },
        version: {
          id: 'author-working',
          version_kind: 'WORKING',
          created_by_type: 'AUTHOR',
        },
      }),
      reconcileChapterGraphFromDraft: jest.fn().mockResolvedValue(undefined),
    };
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const workingContext = await service.prepare('project-1', {
      taskType: 'continue_chapter',
      chapterId: 'chapter-1',
    });
    expect(workingContext.targetChapterSource).toEqual({
      documentId: 'author-owner',
      versionId: 'author-working',
      versionKind: 'WORKING',
      chapterBranch: 'CURRENT',
      requiredNextAction: 'getStoryDocument',
    });
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      1,
      true,
    );
    expect(records.getDocument).toHaveBeenCalledWith(
      'project-1',
      'author-owner',
      true,
    );
    records.reconcileChapterGraphFromDraft.mockRejectedValueOnce(
      new Error('CHAPTER_GRAPH_DRAFT_REQUIRED'),
    );
    await expect(
      service.prepare('project-1', {
        taskType: 'continue_chapter',
        chapterId: 'chapter-1',
      }),
    ).rejects.toThrow('CHAPTER_GRAPH_DRAFT_REQUIRED');
    expect(projects.auditGpt).toHaveBeenCalledTimes(1);
    const reconciliationCalls =
      records.reconcileChapterGraphFromDraft.mock.calls.length;

    records.getDocument.mockResolvedValueOnce({
      document: {
        id: 'author-owner',
        document_type: 'CHAPTER',
        current_approved_version_id: 'approved-version',
      },
      version: {
        id: 'approved-version',
        version_kind: 'APPROVED',
        status: 'APPROVED',
        created_by_type: 'AUTHOR',
      },
    });
    const approvedContext = await service.prepare('project-1', {
      taskType: 'prose_revise',
      chapterId: 'chapter-1',
      chapterBranch: 'APPROVED',
    });
    expect(approvedContext.targetChapterSource).toEqual({
      documentId: 'author-owner',
      versionId: 'approved-version',
      versionKind: 'APPROVED',
      chapterBranch: 'APPROVED',
      requiredNextAction: 'getStoryDocument',
    });
    expect(records.getDocument).toHaveBeenLastCalledWith(
      'project-1',
      'author-owner',
      false,
    );
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledTimes(
      reconciliationCalls,
    );
  });

  it('does not give AI prose context from a map linked to CURRENT only by timestamps', async () => {
    const outline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn(),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(
      service.prepare('project-1', {
        taskType: 'write_chapter',
        chapterId: 'chapter-1',
      }),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_CHAPTER_OUTLINE_LINEAGE' },
    });
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
  });

  it('does not begin AI prose when a shared chapter map has no node bound to the target chapter', async () => {
    const outline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          { stableId: 'arc-1', type: 'arc', title: 'Opening', order: 1 },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        sourceOutlineVersionId: 'outline-l1-v1',
        refinesFrom: approvedL1Refinement,
        chapters: [{ chapterNumber: 1 }, { chapterNumber: 2 }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
          { stableId: 'beat-2', type: 'chapter', title: 'Chapter 2', order: 2 },
        ],
      },
    });
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn(),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(
      service.prepare('project-1', {
        taskType: 'write_chapter',
        chapterId: 'chapter-1',
      }),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_CHAPTER_OUTLINE_LINEAGE' },
    });
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
  });

  it('withholds AI writing context when a legacy CURRENT arc contains chapter nodes', async () => {
    const outline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 1,
        outlineSufficiency: { readyForChapterMap: true, missingResolution: [] },
        outlineUnits: [
          {
            stableId: 'CO-LV7-CH01',
            type: 'chapter',
            title: 'Chapter 1',
            order: 1,
          },
        ],
      },
    });
    const map = documentRow({
      id: 'chapter-map',
      type: 'CHAPTER_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        sourceOutlineVersionId: 'outline-l1-v1',
        chapters: [{ chapterNumber: 1, outlineUnitStableIds: ['beat-1'] }],
        outlineUnits: [
          { stableId: 'beat-1', type: 'chapter', title: 'Chapter 1', order: 1 },
        ],
      },
    });
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([outline, map]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      reconcileChapterGraphFromDraft: jest.fn(),
    };
    const service = new StoryContextService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-1',
          active_knowledge_version: 7,
        }),
        auditGpt: jest.fn(),
      } as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(
      service.prepare('project-1', {
        taskType: 'write_chapter',
        chapterId: 'chapter-1',
      }),
    ).rejects.toMatchObject({
      response: { code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH' },
    });
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
  });

  it('prepares semantic outline context without claiming unverified canon coverage', async () => {
    const routing = documentRow({
      id: 'canon-routing',
      type: 'CANON',
      sourcePath: 'canon/README.md',
      content: 'Route all outline work through the current canon index.',
    });
    const activeOutline = documentRow({
      id: 'outline-l1',
      type: 'ARC_OUTLINE',
      sourcePath: 'outlines/l1.md',
      contentJson: {
        resolutionLevel: 1,
        resolutionName: 'macro_story_direction',
        outlineUnits: [
          {
            stableId: 'l1-root',
            type: 'spine',
            title: 'Macro direction',
            order: 1,
          },
        ],
      },
      content: 'Macro direction.',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest
        .fn()
        .mockResolvedValue([routing, activeOutline]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepareOutlineContext('project-1', {
      requestedResolutionLevel: 2,
      scope: 'macro transition into the cultivation realm',
      query: 'macro transition',
    });

    expect(result).toMatchObject({
      currentSemanticLevel: 1,
      requestedSemanticLevel: 2,
      canonCoverage: {
        routingRead: false,
        coverageComplete: false,
        routingSources: [
          { id: 'canon-routing', sourcePath: 'canon/README.md', read: false },
        ],
      },
      recommendedNextAction: 'READ_CANON_ROUTING',
      gapResolution: {
        type: 'RETRIEVABLE_GAP',
        canAutoRetrieve: true,
        requiresAuthorChoice: false,
        suggestedOperations: [
          {
            type: 'getStoryDocument',
            documentId: 'canon/README.md',
            query: 'macro transition',
            maxChars: 2400,
          },
        ],
      },
    });
    expect(result.activeOutline).toMatchObject({
      baseVersionId: 'outline-l1-v1',
      baseOwnerRevision: 14,
    });
  });

  it('lets AI gather outline evidence before choosing whether to create the next semantic level', async () => {
    const routing = documentRow({
      id: 'canon-routing',
      type: 'CANON',
      sourcePath: 'canon/README.md',
      content: 'Route all outline work through the current canon index.',
    });
    const activeOutline = documentRow({
      id: 'outline-l3',
      type: 'ARC_OUTLINE',
      sourcePath: 'outlines/l3.md',
      contentJson: {
        resolutionLevel: 3,
        plannedResolutionDepth: 4,
        outlineSufficiency: {
          readyForChapterMap: false,
          missingResolution: ['semantic_refinement_required'],
          reasoningSummary:
            'AI will reassess after this level using refreshed evidence.',
        },
        outlineUnits: [
          {
            stableId: 'l3-root',
            type: 'arc',
            title: 'Current branch',
            order: 1,
          },
        ],
      },
      content: 'Current branch.',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest
        .fn()
        .mockResolvedValue([routing, activeOutline]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepareOutlineContext('project-1', {
      scope: 'decide whether this branch needs another semantic level',
      query: 'current branch causality and chapter readiness',
    });

    expect(result).toMatchObject({
      currentSemanticLevel: 3,
      currentPlannedResolutionDepth: 4,
      requestedSemanticLevel: null,
      outlineDepthAuthority: 'AI_AFTER_CONTEXT_RETRIEVAL',
      outlineDepthDecisionPolicy: 'REEVALUATE_AFTER_EACH_LEVEL',
      plannedResolutionDepthRole: 'AI_FORECAST_NOT_QUOTA',
    });
  });

  it('marks an exact current routing source as read inside the same ChatGPT session', async () => {
    const routing = documentRow({
      id: 'canon-routing',
      type: 'CANON',
      sourcePath: 'canon/README.md',
      content: 'Route all outline work through the current canon index.',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
      listGptReadReceipts: jest.fn().mockResolvedValue([
        {
          action: 'story.gpt.document.read',
          story_target_type: 'DOCUMENT',
          story_target_id: 'canon-routing',
          payload_json: {
            chatSessionHash: 'session-hash',
            oauthClientId: 'client-1',
            baseVersionId: 'canon-routing-v1',
            baseOwnerRevision: 14,
            sourcePath: 'canon/README.md',
          },
          created_at: '2026-09-26T07:00:00.000Z',
        },
      ]),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([routing]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepareOutlineContext(
      'project-1',
      {
        requestedResolutionLevel: 1,
        scope: 'macro story direction',
      },
      { chatSessionHash: 'session-hash', oauthClientId: 'client-1' },
    );

    expect(projects.listGptReadReceipts).toHaveBeenCalledWith('project-1', {
      chatSessionHash: 'session-hash',
      oauthClientId: 'client-1',
    });
    expect(result).toMatchObject({
      canonCoverage: {
        routingRead: true,
        coverageComplete: false,
        routingSources: [
          { id: 'canon-routing', sourcePath: 'canon/README.md', read: true },
        ],
        ownerSetStatus: 'ROUTING_READ_REQUIRED_OWNERS_NOT_DECLARED',
        readTracking: { sessionScoped: true, receiptCount: 1 },
      },
      retrievalGaps: [],
      recommendedNextAction: 'VERIFY_REQUIRED_OWNERS',
    });
  });

  it('requires only the primary routing anchor and exposes a bounded read plan', async () => {
    const routes = [
      documentRow({
        id: 'canon-readme',
        type: 'CANON',
        sourcePath: 'canon/README.md',
      }),
      documentRow({
        id: 'source-index',
        type: 'CANON',
        sourcePath: 'canon/INDEX_TRA_CUU_SOURCE.md',
      }),
      documentRow({
        id: 'outline-readme',
        type: 'CANON',
        sourcePath: 'canon/05-dan-y/README.md',
      }),
    ];
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
      listGptReadReceipts: jest.fn().mockResolvedValue([
        {
          action: 'story.gpt.document.read',
          story_target_type: 'DOCUMENT',
          story_target_id: 'source-index',
          payload_json: {
            chatSessionHash: 'session-hash',
            oauthClientId: 'client-1',
            baseVersionId: 'source-index-v1',
            baseOwnerRevision: 14,
            sourcePath: 'canon/INDEX_TRA_CUU_SOURCE.md',
          },
          created_at: '2026-09-26T07:00:00.000Z',
        },
      ]),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue(routes),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepareOutlineContext(
      'project-1',
      {
        requestedResolutionLevel: 2,
        scope: 'refine the first major arc',
      },
      { chatSessionHash: 'session-hash', oauthClientId: 'client-1' },
    );

    expect(result).toMatchObject({
      canonCoverage: {
        routingRead: true,
        routingSources: [{ id: 'source-index', read: true }],
      },
      readPlan: {
        policyVersion: 2,
        mode: 'TASK_SCOPED_EVIDENCE',
        requiredRoutingSourceCount: 1,
        deferredRoutingSourceCount: 2,
        maxRequiredRoutingSources: 1,
        maxCharsPerRoutingRead: 2400,
        ownerSelection: 'USED_BY_CURRENT_BATCH_ONLY',
      },
      recommendedNextAction: 'VERIFY_REQUIRED_OWNERS',
    });
  });

  it('honors exactly selected outline Graph anchors, never unrelated active-outline defaults', async () => {
    const activeOutline = documentRow({
      id: 'cold-open',
      type: 'ARC_OUTLINE',
      isPrimaryOutline: true,
      contentJson: {
        resolutionLevel: 2,
        outlineUnits: [
          {
            stableId: 'hu-first',
            type: 'arc',
            title: 'Lạc Hồng tiên môn',
            order: 1,
          },
          {
            stableId: 'hu-second',
            type: 'arc',
            title: 'Hồng Hoang đại kiếp',
            summary:
              'Tam Sơn rời Lạc Hồng trước khi bước vào đại cục Hồng Hoang.',
            order: 2,
          },
        ],
      },
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([activeOutline]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const graphPlanner = {
      plan: jest.fn().mockResolvedValue({
        policyVersion: 1,
        status: 'ANCHOR_NOT_FOUND',
        graphSnapshotId: 'snapshot-7',
        graphKnowledgeVersion: 'kv_7',
        anchorNodeIds: [],
        requiredEdgeIds: [],
        primaryOwners: [],
        primaryResources: [],
        requiredOwners: [],
        requiredResources: [],
        recommendedOwners: [],
        unresolvedRequiredSourcePaths: [],
        deferredNodeCount: 0,
        coverageComplete: true,
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
      graphPlanner as never,
    );
    const first = 'outline:thien-nam:nhap-dao';
    const second = 'outline:thien-nam:ngoai-vien';

    await service.prepareOutlineContext('project-1', {
      scope: 'Thiên Nam admission',
      anchorNodeIds: [first],
    });
    expect(graphPlanner.plan).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({ anchorNodeIds: [first], anchorStableIds: [] }),
    );

    await service.prepareOutlineContext('project-1', {
      scope: 'Thiên Nam admission and outer academy',
      anchorNodeIds: [first, second],
    });
    expect(graphPlanner.plan).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({
        anchorNodeIds: [first, second],
        anchorStableIds: [],
      }),
    );

    await service.prepareOutlineContext('project-1', {
      scope: 'Missing requested node',
      anchorNodeIds: ['outline:unknown:missing'],
    });
    expect(graphPlanner.plan).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({
        anchorNodeIds: ['outline:unknown:missing'],
        anchorStableIds: [],
      }),
    );

    await service.prepareOutlineContext('project-1', {
      scope: 'Lạc Hồng tiên môn',
    });
    expect(graphPlanner.plan).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({
        anchorNodeIds: [],
        anchorStableIds: ['hu-first'],
      }),
    );

    await service.prepareOutlineContext('project-1', {
      scope: 'Hồng Hoang đại kiếp',
    });
    expect(graphPlanner.plan).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({
        anchorNodeIds: [],
        anchorStableIds: ['hu-second'],
      }),
    );

    await service.prepareOutlineContext('project-1', {
      scope: 'General outline discovery',
    });
    expect(graphPlanner.plan).toHaveBeenLastCalledWith(
      'project-1',
      expect.objectContaining({
        anchorNodeIds: [],
        anchorStableIds: [],
      }),
    );
  });

  it('prepopulates mandatory owners from graph links and keeps neighbours optional', async () => {
    const routing = documentRow({
      id: 'canon-routing',
      type: 'CANON',
      sourcePath: 'canon/README.md',
    });
    const owner = documentRow({
      id: 'canon-owner',
      type: 'CANON',
      sourcePath: 'canon/a.md',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
      listGptReadReceipts: jest.fn().mockResolvedValue([]),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([routing, owner]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const graphPlanner = {
      plan: jest.fn().mockResolvedValue({
        policyVersion: 1,
        status: 'ACTIVE',
        graphSnapshotId: 'snapshot-7',
        graphKnowledgeVersion: 'kv_7',
        anchorNodeIds: ['outline-1'],
        requiredEdgeIds: ['outline-canon'],
        requiredOwners: [
          {
            ownerId: 'canon-owner',
            ownerType: 'DOCUMENT',
            sourcePath: 'canon/a.md',
            baseVersionId: 'canon-owner-v1',
            baseOwnerRevision: 14,
            nodeIds: ['canon-a'],
          },
        ],
        primaryOwners: [
          {
            ownerId: 'canon-owner',
            ownerType: 'DOCUMENT',
            sourcePath: 'canon/a.md',
            baseVersionId: 'canon-owner-v1',
            baseOwnerRevision: 14,
            nodeIds: ['canon-a'],
          },
        ],
        primaryResources: [],
        recommendedOwners: [
          {
            ownerId: 'optional-owner',
            ownerType: 'DOCUMENT',
            sourcePath: 'canon/optional.md',
            baseVersionId: 'optional-v1',
            baseOwnerRevision: 2,
            nodeIds: ['optional-node'],
          },
        ],
        unresolvedRequiredSourcePaths: [],
        deferredNodeCount: 20,
        coverageComplete: true,
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
      graphPlanner as never,
    );

    const result = await service.prepareOutlineContext(
      'project-1',
      {
        requestedResolutionLevel: 2,
        scope: 'refine arc',
        anchorNodeIds: ['outline-1'],
      },
      { chatSessionHash: 'session-hash', oauthClientId: 'client-1' },
    );

    expect(records.listActiveDocuments).toHaveBeenCalledTimes(1);
    expect(records.listActiveEntities).toHaveBeenCalledTimes(1);

    expect(result).toMatchObject({
      canonCoverage: {
        routingRequired: false,
        requiredOwnerIds: ['canon-owner'],
        retrievedOwnerIds: [],
        missingOwnerIds: ['canon-owner'],
        graphEvidence: {
          snapshotId: 'snapshot-7',
          anchorNodeIds: ['outline-1'],
          requiredEdgeIds: ['outline-canon'],
          requiredOwnerIds: ['canon-owner'],
        },
      },
      graphReadPlan: {
        status: 'ACTIVE',
        requiredOwners: [
          expect.objectContaining({ ownerId: 'canon-owner', read: false }),
        ],
        recommendedOwners: [
          expect.objectContaining({ ownerId: 'optional-owner' }),
        ],
        deferredNodeCount: 20,
      },
      contextSourcePolicy: {
        priority: 'PARENT_LINKS_FIRST',
        canonRole: 'CONSISTENCY_CONSTRAINT_NOT_SCRIPT',
        externalResearchRole: 'REFERENCE_ONLY_NOT_CANON',
        recordOnlyActuallyUsedReferences: true,
      },
      gapResolution: {
        suggestedOperations: [
          expect.objectContaining({
            type: 'getStoryDocument',
            documentId: 'canon/a.md',
          }),
        ],
      },
      recommendedNextAction: 'READ_GRAPH_REQUIRED_OWNERS',
    });
  });

  it('does not reuse a stale routing read receipt after the owner changes', async () => {
    const routing = documentRow({
      id: 'canon-routing',
      type: 'CANON',
      sourcePath: 'canon/README.md',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
      listGptReadReceipts: jest.fn().mockResolvedValue([
        {
          action: 'story.gpt.document.read',
          story_target_type: 'DOCUMENT',
          story_target_id: 'canon-routing',
          payload_json: {
            chatSessionHash: 'session-hash',
            oauthClientId: 'client-1',
            baseVersionId: 'older-version',
            baseOwnerRevision: 13,
          },
          created_at: '2026-09-26T06:00:00.000Z',
        },
      ]),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([routing]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepareOutlineContext(
      'project-1',
      { requestedResolutionLevel: 1, scope: 'macro story direction' },
      { chatSessionHash: 'session-hash', oauthClientId: 'client-1' },
    );

    expect(result).toMatchObject({
      canonCoverage: {
        routingRead: false,
        routingSources: [{ id: 'canon-routing', read: false }],
      },
      recommendedNextAction: 'READ_CANON_ROUTING',
    });
  });

  it('searches for routing before treating a missing routing index as a new-canon gap', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepareOutlineContext('project-1', {
      requestedResolutionLevel: 1,
      scope: 'macro story direction',
    });

    expect(result).toMatchObject({
      recommendedNextAction: 'RESOLVE_CANON_ROUTING_SOURCE',
      gapResolution: {
        type: 'RETRIEVABLE_GAP',
        canAutoRetrieve: true,
        requiresAuthorChoice: false,
        suggestedOperations: [
          { type: 'searchStoryKnowledge', query: 'macro story direction' },
        ],
      },
    });
  });

  it('keeps prepareStoryContext under its serialized response budget', async () => {
    const longPath = `canon/${'owner/'.repeat(900)}source.md`;
    const documents = [
      ...Array.from({ length: 8 }, (_, index) =>
        documentRow({
          id: `canon-${index}`,
          type: 'CANON',
          sourcePath: `${longPath}-${index}`,
        }),
      ),
      documentRow({
        id: 'timeline-1',
        type: 'TIMELINE',
        sourcePath: `${longPath}-timeline`,
      }),
      documentRow({
        id: 'thread-1',
        type: 'THREAD',
        sourcePath: `${longPath}-thread`,
      }),
      documentRow({
        id: 'outline-1',
        type: 'ARC_OUTLINE',
        sourcePath: `${longPath}-outline`,
        isPrimaryOutline: true,
        content: 'Tam Sơn đại chiến outline '.repeat(2000),
      }),
      documentRow({
        id: 'chapter-9',
        type: 'CHAPTER',
        sourcePath: `${longPath}-chapter`,
        chapterNumber: 9,
        content: 'Tam Sơn đại chiến previous prose '.repeat(2000),
      }),
    ];
    const entities = [
      entityRow('char-1', 'CHARACTER', `${longPath}-char`),
      entityRow('world-1', 'WORLD', `${longPath}-world`),
    ];
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'demo-story',
        name: 'Demo Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue(documents),
      listActiveEntities: jest.fn().mockResolvedValue(entities),
      findChapterOwners: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepare('demo-story', {
      taskType: 'outline_edit',
      chapterId: 'chapter-10',
      query: 'Tam Sơn đại chiến',
      povCharacterIds: ['char-1'],
    });
    const serialized = JSON.stringify(result);
    const response = result as typeof result & {
      responseBudget: {
        maxSerializedBytes: number;
        serializedBytes: number;
        partial: boolean;
      };
      retrievalPolicy: { nonCanonRule: string };
      aiWorkflow: {
        sourceMode: string;
        missingLayers: string[];
        reviewPolicy: string;
        authorDirectWriteUngated: boolean;
      };
      recommendedResources?: unknown;
    };

    const serializedBytes = Buffer.byteLength(serialized, 'utf8');
    expect(serializedBytes).toBeLessThanOrEqual(
      response.responseBudget.maxSerializedBytes,
    );
    expect(response.responseBudget.serializedBytes).toBe(serializedBytes);
    expect(response.responseBudget.partial).toBe(true);
    expect(response.recommendedResources).toBeUndefined();
    expect(response.retrievalPolicy.nonCanonRule).toContain(
      'do not become canon',
    );
    expect(response.aiWorkflow).toMatchObject({
      sourceMode: 'EXISTING_FREEFORM',
      missingLayers: ['CHAPTER_LIST'],
      reviewPolicy: 'APPROVED_PARENT_REQUIRED',
      authorDirectWriteUngated: true,
    });
  });

  it('does not mark an earlier batch chapter list stale only because the current L3+ branch is unresolved', async () => {
    const documents = [
      documentRow({
        id: 'canon-routing',
        type: 'CANON',
        sourcePath: 'canon/README.md',
        content: 'Current canon routing.',
      }),
      documentRow({
        id: 'outline-l3-backlog',
        type: 'ARC_OUTLINE',
        sourcePath: 'outlines/l3-backlog.md',
        isPrimaryOutline: true,
        content: 'Later branch still needs semantic refinement.',
        contentJson: {
          resolutionLevel: 3,
          plannedResolutionDepth: 5,
          outlineSufficiency: {
            readyForChapterMap: false,
            missingResolution: ['semantic_refinement_required'],
            reasoningSummary: 'Later L3 sibling is still backlog.',
          },
          outlineUnits: [
            {
              stableId: 'l3-backlog-1',
              type: 'arc',
              title: 'Later backlog branch',
              order: 1,
            },
          ],
        },
      }),
      documentRow({
        id: 'chapter-list-batch-1',
        type: 'CHAPTER_LIST_READY',
        sourcePath: 'chapter-list/batch-1.md',
        content: 'Earlier chapter-ready branch materialized as chapters.',
      }),
    ];
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue(documents),
      listActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.prepare('project-1', {
      taskType: 'outline_edit',
      query: 'continue L3 backlog',
    });

    expect(result.outlineSufficiency.readyForChapterMap).toBe(false);
    expect(result.warnings).not.toContain(
      'A chapter list exists while the deepest valid outline is not chapter-ready; dependent planning artifacts must be refreshed.',
    );
    expect(result.warnings).toContain(
      'A chapter list already exists while the current outline branch is not chapter-ready. Under incremental L3+ batching this can be valid for an earlier ready branch; verify chapter-list outline lineage and owner freshness before reuse, and refresh only affected or stale descendants.',
    );
  });

  it('returns null when no valid CURRENT outline exists', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'demo-story',
        name: 'Demo Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([
        documentRow({
          id: 'bug-base',
          type: 'ARC_OUTLINE',
          sourcePath: 'canon/05-dan-y/BUG_BASE.md',
          content: '# BUG BASE\n\n**Status:** DEPRECATED',
        }),
      ]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(service.getActiveOutline('demo-story')).resolves.toBeNull();
  });

  it('reports LV0 without projecting historical manuscript as CURRENT progress', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'demo-story',
        name: 'Demo Story',
        active_knowledge_version: 12,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listChapterOwners: jest.fn().mockResolvedValue([]),
      listActiveDocuments: jest.fn().mockResolvedValue([
        documentRow({
          id: 'legacy-outline-l2',
          type: 'ARC_OUTLINE',
          sourcePath: 'canon/05-dan-y/legacy-l2.md',
          content: '# Old outline\n\n**Status:** DEPRECATED',
          contentJson: { resolutionLevel: 2 },
        }),
        documentRow({
          id: 'legacy-chapter-330',
          type: 'CHAPTER',
          sourcePath: 'manuscript/ready/0330_Chuong-330--ready-001.md',
          chapterNumber: 330,
        }),
        documentRow({
          id: 'chapter-readme',
          type: 'CHAPTER_OUTLINE',
          sourcePath: 'canon/06-danh-sach-chuong/README.md',
          content: '# README',
        }),
      ]),
    };
    const worldState = {
      convergence: jest.fn().mockResolvedValue({
        latestApprovedChapter: null,
        settledThroughChapter: 0,
        converged: true,
        firstUnsettledChapter: null,
        unsettledApprovedChapters: [],
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      worldState as never,
    );

    const result = await service.getProgress('demo-story');

    expect(records.listActiveDocuments).toHaveBeenCalledWith('project-1', {
      chapterPayload: 'NO_MARKDOWN',
      contentDocumentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE', 'THREAD'],
    });

    expect(result.chapterization).toEqual({
      level: 'LV0',
      status: 'UNCHAPTERIZED',
      chapterCount: 0,
    });
    expect(result.latestApprovedChapter).toBeNull();
    expect(result.nextSuggestedChapterNumber).toBeNull();
    expect(result.chapterProgress).toEqual({
      active: 0,
      approvedOrPublished: 0,
    });
    expect(result.activeOutline).toBeNull();
    expect(result.progressScope).toEqual({
      outline: 'CURRENT_PROJECTION_ONLY',
      chapters: 'CURRENT_CHAPTER_MAP_ONLY',
      historicalCompletion: 'NOT_DETERMINED',
    });
    expect(result.outlineHistoryEvidence).toEqual({
      observedOutlineRecordCount: 1,
      observedApprovedSemanticLevels: [2],
      allTimeHistoryComplete: false,
    });
    expect(result.manuscriptHistoryEvidence.allTimeHistoryComplete).toBe(false);
    expect(result.note).toContain('does NOT mean L1/L2 were never completed');
  });

  it('suggests the next chapter from RAW-only Cloud progress', async () => {
    const raw = documentRow({
      id: 'raw-chapter-3',
      type: 'CHAPTER',
      chapterNumber: 3,
      content: 'Chapter three RAW',
    });
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'story',
        name: 'Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([]),
      listChapterOwners: jest.fn().mockResolvedValue([
        {
          id: raw.document.id,
          metadata_json: raw.document.metadata_json,
          current_raw_version_id: raw.version.id,
        },
      ]),
      getCreativeChapter: jest.fn().mockResolvedValue({
        ...raw,
        source: {
          branch: 'RAW',
          versionId: raw.version.id,
          provisional: true,
        },
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.getProgress('story');
    expect(result.latestCreativeChapter).toMatchObject({
      id: 'raw-chapter-3',
      chapterNumber: 3,
      sourceBranch: 'RAW',
      provisional: true,
    });
    expect(result.nextSuggestedChapterNumber).toBe(4);
    expect(result.worldStateProgress.gate).toBe('DIAGNOSTIC');
  });

  it('does not present an old Working chapter with status APPROVED as approved context', async () => {
    const working = documentRow({
      id: 'legacy-working',
      type: 'CHAPTER',
      chapterNumber: 1,
      content: 'Unapproved Working prose',
    });
    working.version.status = 'APPROVED';
    working.version.created_by_type = 'AUTHOR';
    const approved = documentRow({
      id: 'approved-chapter',
      type: 'CHAPTER',
      chapterNumber: 2,
      content: 'Reviewed Approved prose',
    });
    approved.version.version_kind = 'APPROVED';
    approved.version.status = 'APPROVED';
    approved.document.current_approved_version_id = approved.version.id;
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project-1',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([working, approved]),
      listChapterOwners: jest
        .fn()
        .mockResolvedValue([working.document, approved.document]),
      findChapterOwners: jest
        .fn()
        .mockImplementation((_projectId: string, number: number) =>
          Promise.resolve(
            number === 1
              ? [working.document]
              : number === 2
                ? [approved.document]
                : [],
          ),
        ),
      getCreativeChapter: jest
        .fn()
        .mockImplementation((_projectId: string, ownerId: string) => {
          const row = ownerId === working.document.id ? working : approved;
          return Promise.resolve({
            ...row,
            source: {
              branch: ownerId === working.document.id ? 'EDIT' : 'PUBLIC',
              sourceVersionKind: row.version.version_kind,
              provisional: ownerId === working.document.id,
            },
          });
        }),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      getDocumentVersion: jest.fn().mockResolvedValue(approved),
      searchActiveDocuments: jest.fn().mockResolvedValue([working, approved]),
      searchActiveEntities: jest.fn().mockResolvedValue([]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const recent = await service.getRecentManuscript(
      'project-1',
      2,
      'chapter-3',
    );
    expect(records.listChapterOwners).toHaveBeenCalledWith('project-1');
    expect(recent.chapters.map((chapter) => chapter.id)).toEqual([
      'approved-chapter',
      'legacy-working',
    ]);
    expect(recent.chapters.map((chapter) => chapter.provisional)).toEqual([
      false,
      true,
    ]);
    const context = await service.prepare('project-1', {
      taskType: 'other',
      chapterId: 'chapter-3',
      query: 'prose',
    });
    expect(
      context.recentApprovedManuscript.map((chapter) => chapter.id),
    ).toEqual(['approved-chapter']);
    expect(context.previousChapterSource).toMatchObject({
      documentId: 'approved-chapter',
      versionId: approved.version.id,
      chapterNumber: 2,
      fullManuscriptReadRequired: true,
      chapterBranch: 'CURRENT',
      sourceBranch: 'PUBLIC',
      requiredNextAction: 'getStoryDocument',
    });
    expect(context.relevantKnowledge.map((item) => item.id)).not.toContain(
      'legacy-working',
    );
    const search = await service.search('project-1', {
      query: 'prose',
      types: ['MANUSCRIPT'],
      chapterId: 'chapter-3',
    });
    expect(
      search.results.find((item) => item.id === 'legacy-working')?.authority,
    ).toBe('AUTHOR_WORKING_MANUSCRIPT');
  });

  it('does not hide a chapter owner with no pointers before resolving its latest RAW', async () => {
    const raw = documentRow({
      id: 'unpointed-raw-owner',
      type: 'CHAPTER',
      chapterNumber: 1,
      content: 'Latest RAW prose',
    });
    raw.version.version_kind = 'RAW';
    raw.version.status = 'RAW';
    raw.document.current_author_view_version_id = null;
    raw.document.current_public_version_id = null;
    raw.document.current_raw_version_id = null;
    raw.document.current_edit_version_id = null;
    raw.document.current_active_version_id = null;
    raw.document.current_approved_version_id = null;
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listChapterOwners: jest.fn().mockResolvedValue([raw.document]),
      getCreativeChapter: jest.fn().mockResolvedValue({
        ...raw,
        source: { branch: 'RAW', versionId: raw.version.id, provisional: true },
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.getRecentManuscript(
      'project-1',
      1,
      'chapter-2',
    );

    expect(records.getCreativeChapter).toHaveBeenCalledWith(
      'project-1',
      raw.document.id,
    );
    expect(result.chapters).toMatchObject([
      {
        id: raw.document.id,
        sourceBranch: 'RAW',
        contentMd: 'Latest RAW prose',
      },
    ]);
  });

  it('reports the RAW source for a chapter with no EDIT or PUBLIC', async () => {
    const row = documentRow({
      id: 'raw-only-chapter',
      type: 'CHAPTER',
      chapterNumber: 4,
      content: 'AI draft',
    });
    row.version.version_kind = 'RAW';
    row.version.status = 'RAW';
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      getDocument: jest.fn().mockResolvedValue({
        ...row,
        source: {
          branch: 'RAW',
          versionId: row.version.id,
          provisional: true,
        },
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument('project-1', 'raw-only-chapter');
    expect(result).toMatchObject({
      versionKind: 'RAW',
      sourceBranch: 'RAW',
      sourceVersionId: row.version.id,
      provisional: true,
      authority: 'AI_RAW_MANUSCRIPT',
      contentMd: 'AI draft',
    });
  });

  it('auto-shrinks oversized owner reads instead of returning an unsafe Action payload', async () => {
    const content = `${'tiền tố rất dài '.repeat(2500)}OWNER_NEEDLE ${'hậu tố rất dài '.repeat(2500)}`;
    const row = documentRow({
      id: 'large-canon-owner',
      type: 'CANON',
      sourcePath: `canon/${'đường-dẫn/'.repeat(300)}owner.md`,
      content,
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'demo-story',
        name: 'Demo Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      getDocument: jest.fn().mockResolvedValue(row),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument(
      'demo-story',
      'large-canon-owner',
      undefined,
      'OWNER_NEEDLE',
      16000,
    );

    expect(result.requestedMaxChars).toBe(16000);
    expect(result.appliedMaxChars).toBeLessThan(16000);
    expect(result.contentMd).toContain('OWNER_NEEDLE');
    expect(result.truncated).toBe(true);
    expect(result.responseBudget.partial).toBe(true);
    expect(result.responseBudget.serializedBytes).toBeLessThanOrEqual(
      result.responseBudget.maxSerializedBytes,
    );
    expect(
      Buffer.byteLength(JSON.stringify(result), 'utf8'),
    ).toBeLessThanOrEqual(result.responseBudget.maxSerializedBytes);
    expect(result.continuationHint).toContain('narrower query');
  });

  it('returns a focused bounded owner document instead of a full source dump', async () => {
    const content = `${'prefix '.repeat(4000)}OWNER_NEEDLE ${'suffix '.repeat(4000)}`;
    const row = documentRow({
      id: 'canon-owner',
      type: 'CANON',
      sourcePath: 'canon/01-nen-tang/owner.md',
      content,
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'demo-story',
        name: 'Demo Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      getDocument: jest.fn().mockResolvedValue(row),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument(
      'demo-story',
      'canon-owner',
      undefined,
      'OWNER_NEEDLE',
      2000,
    );

    expect(result.authority).toBe('ACTIVE_CANON');
    expect(result.baseVersionId).toBe('canon-owner-v1');
    expect(result.baseOwnerRevision).toBe(14);
    expect(result.sourcePath).toBe('canon/01-nen-tang/owner.md');
    expect(result.contentMd).toContain('OWNER_NEEDLE');
    expect(result.contentMd.length).toBeLessThanOrEqual(2004);
    expect(result.truncated).toBe(true);
  });

  it('reports the Approved branch revision when AI reads an approved chapter', async () => {
    const row = documentRow({
      id: 'chapter-4',
      type: 'CHAPTER',
      content: 'Approved prose.',
    });
    row.version.version_kind = 'APPROVED';
    row.version.status = 'APPROVED';
    row.document.sync_revision = 28;
    row.document.approved_revision = 3;
    row.document.current_approved_version_id = row.version.id;
    const projects = {
      resolve: jest
        .fn()
        .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const service = new StoryContextService(
      projects as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument('project-1', 'chapter-4');
    expect(result.baseOwnerRevision).toBe(3);
    expect(result.versionKind).toBe('APPROVED');
    expect(result.authority).toBe('APPROVED_MANUSCRIPT');
  });

  it('returns a requested outline graph audit without changing the outline source', async () => {
    const row = documentRow({
      id: 'outline-1',
      type: 'ARC_OUTLINE',
      contentJson: { outlineUnits: [{ stableId: 'arc-a', references: [] }] },
    });
    const auditOutlineReferences = jest.fn().mockResolvedValue({
      status: 'ACTIVE',
      graphSnapshotId: 'snapshot-1',
      expectedCount: 1,
      projectedCount: 0,
      issueCount: 1,
      issues: [
        {
          code: 'MISSING_PROJECTED_EDGE',
          stableId: 'arc-a',
          referenceIndex: 0,
          targetId: 'owner:document:canon-1',
        },
      ],
    });
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
      { auditOutlineReferences } as never,
    );
    const result = await service.getDocument(
      'project-1',
      'outline-1',
      undefined,
      undefined,
      8000,
      undefined,
      'CURRENT',
      undefined,
      true,
    );
    expect(auditOutlineReferences).toHaveBeenCalledWith(
      'project-1',
      'outline-1',
      'outline-1-v1',
      contentJsonOf(row).outlineUnits,
      'kv_7',
    );
    expect(result.graphAudit).toMatchObject({
      status: 'ACTIVE',
      issueCount: 1,
    });
  });

  it('does not count STALE or orphaned outline owners in ACTIVE relation audits', async () => {
    const current = documentRow({
      id: 'current-outline',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 2,
        outlineUnits: [{ stableId: 'l2-current', order: 1, references: [] }],
      },
    });
    const stale = documentRow({
      id: 'stale-outline',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 3,
        outlineUnits: [{ stableId: 'l3-stale', order: 1, references: [] }],
      },
    });
    stale.version.status = 'STALE';
    const orphan = documentRow({
      id: 'orphan-l3',
      type: 'ARC_OUTLINE',
      contentJson: {
        resolutionLevel: 3,
        outlineUnits: [
          {
            stableId: 'orphan-1',
            order: 1,
            refinesFrom: [
              {
                outlineId: 'missing-l2',
                stableId: 'missing',
                resolutionLevel: 2,
                sourceVersionId: 'missing-l2-v1',
              },
            ],
          },
        ],
      },
    });
    const auditStoryGraphRelations = jest.fn().mockResolvedValue({
      scope: 'ALL_RELATIONS',
      status: 'PARTIAL',
      issues: [],
    });
    const service = new StoryContextService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-1',
          active_knowledge_version: 7,
        }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      {
        getDocument: jest.fn().mockResolvedValue(current),
        listActiveDocuments: jest
          .fn()
          .mockResolvedValue([current, stale, orphan]),
      } as never,
      convergedWorldState() as never,
      {
        auditOutlineReferences: jest.fn().mockResolvedValue({
          status: 'ACTIVE',
          graphSnapshotId: 'graph-1',
          expectedCount: 0,
          projectedCount: 0,
          issueCount: 0,
          issues: [],
        }),
        auditStoryGraphRelations,
      } as never,
    );
    await service.getDocument(
      'project-1',
      'current-outline',
      undefined,
      undefined,
      8000,
      undefined,
      'CURRENT',
      undefined,
      true,
    );
    expect(auditStoryGraphRelations).toHaveBeenCalledWith(
      'project-1',
      expect.objectContaining({
        outlines: [
          expect.objectContaining({
            documentId: 'current-outline',
            status: 'APPROVED',
          }),
        ],
      }),
    );
  });

  it('reports author Working content and its sync revision for chapter continuation', async () => {
    const row = documentRow({
      id: 'chapter-4',
      type: 'CHAPTER',
      content: 'Author unfinished prose.',
    });
    row.document.sync_revision = 12;
    row.document.approved_revision = 3;
    row.document.current_approved_version_id = 'old-approved';
    row.version.id = 'author-working';
    row.version.created_by_type = 'AUTHOR';
    row.version.status = 'APPROVED';
    const getDocument = jest.fn().mockResolvedValue(row);
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument } as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument(
      'project-1',
      'chapter-4',
      'chapter-4',
    );
    expect(getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-4',
      true,
      true,
      'CURRENT',
    );
    expect(result.contentMd).toContain('Author unfinished prose.');
    expect(result.baseVersionId).toBe('author-working');
    expect(result.baseOwnerRevision).toBe(12);
    expect(result.versionKind).toBe('WORKING');
    expect(result.authority).toBe('AUTHOR_WORKING_MANUSCRIPT');
    await service.getDocument('project-1', 'chapter-4');
    expect(getDocument).toHaveBeenLastCalledWith(
      'project-1',
      'chapter-4',
      true,
      true,
      'CURRENT',
    );
  });

  it('reads only the immutable imported original for reverse evidence after Working edits', async () => {
    const originalId = 'd0ad992f-0699-5ca5-8576-82b777d32583';
    const working = documentRow({
      id: 'chapter-4',
      type: 'CHAPTER',
      content: 'Later author edit.',
    });
    metadataJsonOf(working).importOriginalVersionId = originalId;
    const original = documentRow({
      id: 'chapter-4',
      type: 'CHAPTER',
      content: 'Original imported prose.',
    });
    metadataJsonOf(original).importOriginalVersionId = originalId;
    original.version.id = originalId;
    original.version.version_kind = 'RELEASE';
    const getDocument = jest.fn().mockResolvedValue(working);
    const getDocumentVersion = jest.fn().mockResolvedValue(original);
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument, getDocumentVersion } as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument(
      'project-1',
      'chapter-4',
      undefined,
      undefined,
      8000,
      undefined,
      'ORIGINAL',
      0,
    );
    expect(getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-4',
      false,
      true,
      'ORIGINAL',
    );
    expect(getDocumentVersion).toHaveBeenCalledWith(
      'project-1',
      originalId,
      true,
    );
    expect(result).toMatchObject({
      contentMd: 'Original imported prose.',
      baseVersionId: originalId,
      authority: 'IMPORTED_ORIGINAL',
      versionKind: 'RELEASE',
    });

    original.document.id = 'different-chapter';
    await expect(
      service.getDocument(
        'project-1',
        'chapter-4',
        undefined,
        undefined,
        8000,
        undefined,
        'ORIGINAL',
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'NOT_FOUND' }),
    });
    original.document.id = 'chapter-4';
    original.version.created_by_type = 'AUTHOR';
    await expect(
      service.getDocument(
        'project-1',
        'chapter-4',
        undefined,
        undefined,
        8000,
        undefined,
        'ORIGINAL',
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'NOT_FOUND' }),
    });
  });

  it('reads every character of a long author Working chapter in stable bounded pages', async () => {
    const content = `${'Đầu chương. '.repeat(1800)}ĐOẠN CUỐI`;
    const row = documentRow({ id: 'chapter-4', type: 'CHAPTER', content });
    row.version.id = 'author-working';
    row.version.created_by_type = 'AUTHOR';
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
    );

    let offset = 0;
    let assembled = '';
    do {
      const page = (await service.getDocument(
        'project-1',
        'chapter-4',
        undefined,
        undefined,
        5000,
        undefined,
        'CURRENT',
        offset,
      )) as {
        contentMd: string;
        baseVersionId: string;
        contentTotalChars: number;
        nextContentOffset: number | null;
        responseBudget: { maxSerializedBytes: number; serializedBytes: number };
      };
      expect(page.baseVersionId).toBe('author-working');
      expect(page.contentTotalChars).toBe(content.length);
      expect(page.responseBudget.serializedBytes).toBeLessThanOrEqual(
        page.responseBudget.maxSerializedBytes,
      );
      assembled += page.contentMd;
      if (page.nextContentOffset === null) break;
      expect(page.nextContentOffset).toBeGreaterThan(offset);
      offset = page.nextContentOffset;
    } while (offset < content.length);
    expect(assembled).toBe(content);
  });

  it('reads a typical Vietnamese chapter in one page by default', async () => {
    const content = `${'Gió lạnh thổi qua đỉnh núi, Lâm Phong siết chặt kiếm. '.repeat(400)}HẾT`;
    expect(content.length).toBeLessThanOrEqual(24000);
    const row = documentRow({ id: 'chapter-5', type: 'CHAPTER', content });
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
    );

    const page = (await service.getDocument(
      'project-1',
      'chapter-5',
      undefined,
      undefined,
      undefined,
      undefined,
      'CURRENT',
      0,
    )) as {
      contentMd: string;
      nextContentOffset: number | null;
      truncated: boolean;
      responseBudget: { maxSerializedBytes: number; serializedBytes: number };
    };

    expect(page.contentMd).toBe(content);
    expect(page.nextContentOffset).toBeNull();
    expect(page.truncated).toBe(false);
    expect(page.responseBudget.serializedBytes).toBeLessThanOrEqual(
      page.responseBudget.maxSerializedBytes,
    );
  });

  it('reads every character of a long canon document in stable bounded pages', async () => {
    const content = `${'Canon segment. '.repeat(1800)}CANON_TAIL`;
    const row = documentRow({
      id: 'canon-owner',
      type: 'CANON',
      sourcePath: 'canon/01-nen-tang/long-owner.md',
      content,
    });
    const service = new StoryContextService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-1',
          active_knowledge_version: 7,
        }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
    );

    let offset = 0;
    let assembled = '';
    do {
      const page = (await service.getDocument(
        'project-1',
        'canon-owner',
        undefined,
        undefined,
        5000,
        undefined,
        'CURRENT',
        offset,
      )) as {
        contentMd: string;
        authority: string;
        baseVersionId: string;
        contentOffset: number;
        contentTotalChars: number;
        nextContentOffset: number | null;
        continuationHint: string | null;
        responseBudget: { maxSerializedBytes: number; serializedBytes: number };
      };
      expect(page.authority).toBe('ACTIVE_CANON');
      expect(page.baseVersionId).toBe('canon-owner-v1');
      expect(page.contentOffset).toBe(offset);
      expect(page.contentTotalChars).toBe(content.length);
      expect(page.responseBudget.serializedBytes).toBeLessThanOrEqual(
        page.responseBudget.maxSerializedBytes,
      );
      assembled += page.contentMd;
      if (page.nextContentOffset === null) break;
      expect(page.continuationHint).toContain('Continue reading this document');
      expect(page.nextContentOffset).toBeGreaterThan(offset);
      offset = page.nextContentOffset;
    } while (offset < content.length);

    expect(assembled).toBe(content);
  });

  it('exposes complete structured outline data through bounded JSON pages', async () => {
    const contentJson = {
      outlineUnits: Array.from({ length: 180 }, (_, index) => ({
        stableId: `unit-${index}`,
        summary: `Causal change ${index} ${'detail '.repeat(12)}`,
      })),
    };
    const row = documentRow({
      id: 'outline-1',
      type: 'ARC_OUTLINE',
      contentJson,
    });
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
    );
    const summary = await service.getDocument('project-1', 'outline-1');
    expect(summary.contentJson).toMatchObject({ truncated: true });

    let offset = 0;
    let assembled = '';
    do {
      const page = await service.getDocument(
        'project-1',
        'outline-1',
        undefined,
        undefined,
        5000,
        undefined,
        'CURRENT',
        undefined,
        false,
        offset,
      );
      expect(page.baseVersionId).toBe(row.version.id);
      expect(page.contentMd).toBe('');
      expect(page.contentJsonTotalChars).toBe(
        JSON.stringify(contentJson).length,
      );
      expect(page.responseBudget.serializedBytes).toBeLessThanOrEqual(
        page.responseBudget.maxSerializedBytes,
      );
      assembled += page.contentJsonPage;
      if (page.nextContentJsonOffset == null) break;
      expect(page.nextContentJsonOffset).toBeGreaterThan(offset);
      offset = page.nextContentJsonOffset;
    } while (offset < JSON.stringify(contentJson).length);
    expect(JSON.parse(assembled)).toEqual(contentJson);
  });

  it('reads a page from Supabase without fetching the complete version payload', async () => {
    const row = documentRow({
      id: 'chapter-4',
      type: 'CHAPTER',
      content: 'Complete prose.',
    });
    const getDocument = jest.fn().mockResolvedValue({
      ...row,
      version: { ...row.version, content_md: '', content_json: null },
    });
    const readDocumentPage = jest.fn().mockResolvedValue({
      versionId: row.version.id,
      ownerRevision: row.document.sync_revision,
      requiresVisibilityFiltering: false,
      contentPage: 'First page.',
      totalChars: 20,
      nextOffset: 11,
    });
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument, readDocumentPage } as never,
      convergedWorldState() as never,
    );
    const page = await service.getDocument(
      'project-1',
      'chapter-4',
      undefined,
      undefined,
      5000,
      undefined,
      'CURRENT',
      0,
    );
    expect(getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-4',
      true,
      false,
      'CURRENT',
    );
    expect(readDocumentPage).toHaveBeenCalledWith(
      'project-1',
      row.version.id,
      'MARKDOWN',
      0,
      5000,
    );
    expect(page).toMatchObject({
      contentMd: 'First page.',
      contentTotalChars: 20,
      nextContentOffset: 11,
      baseVersionId: row.version.id,
    });
    readDocumentPage.mockResolvedValueOnce({
      versionId: row.version.id,
      ownerRevision: row.document.sync_revision + 1,
      requiresVisibilityFiltering: false,
      contentPage: 'Changed',
      totalChars: 20,
      nextOffset: null,
    });
    await expect(
      service.getDocument(
        'project-1',
        'chapter-4',
        undefined,
        undefined,
        5000,
        undefined,
        'CURRENT',
        0,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VERSION_CONFLICT' }),
    });
  });

  it('signals the separate JSON read when paging outline Markdown', async () => {
    const row = documentRow({
      id: 'outline-1',
      type: 'ARC_OUTLINE',
      content: 'Outline.',
    });
    const getDocument = jest.fn().mockResolvedValue({
      ...row,
      version: { ...row.version, content_md: '', content_json: null },
    });
    const readDocumentPage = jest.fn().mockResolvedValue({
      versionId: row.version.id,
      ownerRevision: row.document.sync_revision,
      requiresVisibilityFiltering: false,
      contentPage: 'Outline.',
      totalChars: 8,
      nextOffset: null,
    });
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument, readDocumentPage } as never,
      convergedWorldState() as never,
    );

    const page = await service.getDocument(
      'project-1',
      'outline-1',
      undefined,
      undefined,
      5000,
      undefined,
      'CURRENT',
      0,
    );
    expect(page.contentJson).toEqual({
      truncated: true,
      readWith: 'getStoryDocument(contentJsonOffset=0)',
    });
  });

  it('filters protected Markdown before returning a page', async () => {
    const row = documentRow({
      id: 'canon-owner',
      type: 'CANON',
      content: 'Visible <!-- NOVELOS-CONTEXT: authorOnly=true --> hidden',
    });
    const getDocument = jest.fn().mockResolvedValue({
      ...row,
      version: {
        ...row.version,
        content_md: '',
        content_json: null,
      },
    });
    const getDocumentVersion = jest.fn().mockResolvedValue(row);
    const readDocumentPage = jest.fn().mockResolvedValue({
      versionId: row.version.id,
      ownerRevision: row.document.sync_revision,
      requiresVisibilityFiltering: true,
    });
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument, getDocumentVersion, readDocumentPage } as never,
      convergedWorldState() as never,
    );

    const page = await service.getDocument(
      'project-1',
      'canon-owner',
      undefined,
      undefined,
      5000,
      undefined,
      'CURRENT',
      0,
    );
    expect(getDocumentVersion).toHaveBeenCalledWith(
      'project-1',
      row.version.id,
    );
    expect(page.contentMd).toBe('Visible');
    expect(page.nextContentOffset).toBeNull();
  });

  it('rejects a content offset beyond the selected story document', async () => {
    const row = documentRow({
      id: 'canon-owner',
      type: 'CANON',
      content: 'Canon prose',
    });
    const service = new StoryContextService(
      {
        resolve: jest.fn().mockResolvedValue({
          id: 'project-1',
          active_knowledge_version: 7,
        }),
      } as never,
      { getDocument: jest.fn().mockResolvedValue(row) } as never,
      convergedWorldState() as never,
    );

    await expect(
      service.getDocument(
        'project-1',
        'canon-owner',
        undefined,
        undefined,
        undefined,
        undefined,
        'CURRENT',
        999,
      ),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        message:
          'contentOffset must be a valid offset in the selected story document',
      },
    });
  });

  it('lets AI read the Approved chapter separately from a newer author Working copy', async () => {
    const approved = documentRow({
      id: 'chapter-4',
      type: 'CHAPTER',
      content: 'Approved prose.',
    });
    approved.version.version_kind = 'APPROVED';
    approved.version.status = 'APPROVED';
    approved.document.current_approved_version_id = approved.version.id;
    approved.document.approved_revision = 3;
    const getDocument = jest.fn().mockResolvedValue(approved);
    const service = new StoryContextService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
        auditGpt: jest.fn().mockResolvedValue(undefined),
      } as never,
      { getDocument } as never,
      convergedWorldState() as never,
    );

    const result = await service.getDocument(
      'project-1',
      'chapter-4',
      undefined,
      undefined,
      undefined,
      undefined,
      'APPROVED',
    );

    expect(getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-4',
      false,
      true,
      'APPROVED',
    );
    expect(result.versionKind).toBe('APPROVED');
    expect(result.baseOwnerRevision).toBe(3);
    expect(result.contentMd).toContain('Approved prose.');
  });

  it('returns structured outline units and their active version identity to GPT', async () => {
    const outlineUnits = [
      { stableId: 'arc-001', type: 'arc', title: 'Khởi đầu', order: 1 },
      {
        stableId: 'phase-001',
        type: 'phase',
        title: 'Biến cố',
        parentId: 'arc-001',
        order: 1,
      },
    ];
    const row = documentRow({
      id: 'outline-current',
      type: 'ARC_OUTLINE',
      sourcePath: 'outlines/current.md',
      contentJson: {
        outlineUnits,
        outlineDepth: 2,
        resolutionLevel: 2,
        resolutionName: 'major_arcs',
        resolutionPolicyVersion: 2,
      },
      content: '# Dàn ý hiện hành\n\nMục tiêu và lựa chọn.',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'demo-story',
        name: 'Demo Story',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([row]),
      listOutlineUpdateWarnings: jest.fn().mockResolvedValue([
        {
          warning_code: 'UPSTREAM_CANON_OR_OWNER_CHANGED',
          source_document_id: 'canon-a',
        },
      ]),
      listOutlineCanonRemaps: jest.fn().mockResolvedValue([
        {
          original_owner_id: 'canon-old',
          effective_owner_id: 'canon-new',
          verification: 'ALIAS_ONLY',
          needs_review: true,
        },
      ]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    const result = await service.getActiveOutline('demo-story');

    expect(result).toMatchObject({
      id: 'outline-current',
      sourcePath: 'outlines/current.md',
      baseVersionId: 'outline-current-v1',
      baseOwnerRevision: 14,
      resolutionLevel: 2,
      resolutionName: 'major_arcs',
      resolutionPolicyVersion: 2,
      outlineUnits,
      outlineUnitsCount: 2,
      outlineUnitsTruncated: false,
      needsCanonReview: true,
      updateWarnings: [
        {
          warning_code: 'UPSTREAM_CANON_OR_OWNER_CHANGED',
          source_document_id: 'canon-a',
        },
      ],
      canonRemaps: [
        {
          original_owner_id: 'canon-old',
          effective_owner_id: 'canon-new',
          verification: 'ALIAS_ONLY',
          needs_review: true,
        },
      ],
    });
  });

  it('remaps stored outline graph links through a stable current owner during retrieval', async () => {
    const row = documentRow({
      id: 'outline-current',
      type: 'ARC_OUTLINE',
      sourcePath: 'outlines/current.md',
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [
          {
            stableId: 'l1-root',
            type: 'milestone',
            title: 'Cross the gate',
            order: 1,
            references: [
              {
                type: 'CHARACTER',
                id: 'old-hero-node',
                graphNodeId: 'old-hero-node',
                ownerId: 'hero-owner',
                ownerSourcePath: 'characters/hero.md',
              },
            ],
          },
        ],
      },
    });
    const hero = documentRow({
      id: 'hero-owner',
      type: 'CHARACTER_REFERENCE',
      sourcePath: 'characters/hero.md',
    });
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        slug: 'project',
        name: 'Project',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([row, hero]),
      listActiveEntities: jest.fn().mockResolvedValue([]),
      listOutlineUpdateWarnings: jest.fn().mockResolvedValue([]),
      listOutlineCanonRemaps: jest.fn().mockResolvedValue([]),
    };
    const graphPlanner = {
      resolveOutlineReferences: jest.fn().mockResolvedValue({
        status: 'ACTIVE',
        graphSnapshotId: 'snapshot-new',
        issues: [],
        references: [
          {
            type: 'CHARACTER',
            id: 'new-hero-node',
            graphNodeId: 'new-hero-node',
            graphSnapshotId: 'snapshot-new',
            targetKind: 'character',
            ownerId: 'hero-owner',
            ownerType: 'DOCUMENT',
            ownerSourcePath: 'characters/hero.md',
            ownerVersionId: 'hero-owner-v1',
            ownerRevision: 14,
          },
        ],
      }),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
      graphPlanner as never,
    );

    const result = await service.getActiveOutline('project');

    expect(result).toMatchObject({
      needsCanonReview: false,
      outlineUnits: [
        {
          stableId: 'l1-root',
          references: [
            expect.objectContaining({
              graphNodeId: 'new-hero-node',
              ownerId: 'hero-owner',
            }),
          ],
        },
      ],
      canonRemaps: [
        expect.objectContaining({
          original_graph_node_id: 'old-hero-node',
          effective_graph_node_id: 'new-hero-node',
          verification: 'OWNER_STABLE_GRAPH_REMAP',
          needs_review: false,
        }),
      ],
    });
  });

  it('returns only direct, version-specific refinement children and audits the query', async () => {
    const child = {
      id: 'edge-1',
      parent_document_id: 'outline-parent',
      parent_version_id: 'parent-v2',
      parent_stable_id: 'l1-root',
      child_document_id: 'outline-child',
      child_version_id: 'child-v3',
      child_stable_id: 'l2-arc-1',
      parent_resolution_level: 1,
      child_resolution_level: 2,
      status: 'PENDING_REVIEW',
      review_id: 'review-1',
      title: 'Qua cửa Thiên Nam',
    };
    const projects = {
      resolve: jest.fn().mockResolvedValue({ id: 'project-1' }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const records = {
      getDocument: jest
        .fn()
        .mockResolvedValue({ version: { id: 'parent-v2' } }),
      listOutlineRefinementChildren: jest.fn().mockResolvedValue([child]),
    };
    const service = new StoryContextService(
      projects as never,
      records as never,
      convergedWorldState() as never,
    );

    await expect(
      service.getOutlineRefinementChildren(
        'project-ref',
        'outline-parent',
        'parent-v2',
        'l1-root',
      ),
    ).resolves.toMatchObject({
      parent: {
        outlineId: 'outline-parent',
        versionId: 'parent-v2',
        stableId: 'l1-root',
      },
      children: [child],
      truncated: false,
    });
    expect(records.listOutlineRefinementChildren).toHaveBeenCalledWith({
      projectId: 'project-1',
      parentDocumentId: 'outline-parent',
      parentVersionId: 'parent-v2',
      parentStableId: 'l1-root',
      includeStale: false,
    });
    expect(projects.auditGpt).toHaveBeenCalledWith(
      'project-1',
      'story.gpt.outline.refinement.read',
      'DOCUMENT',
      'outline-parent',
      expect.objectContaining({
        parentVersionId: 'parent-v2',
        parentStableId: 'l1-root',
        resultCount: 1,
      }),
    );
  });
});
