import { StoryProposalsService } from '@server/root/modules/story-workflow/story-proposals.service';

export function createService() {
  const projects = {
    resolve: jest.fn().mockResolvedValue({
      id: 'project-1',
      active_knowledge_version: 7,
    }),
    claimIdempotency: jest
      .fn()
      .mockResolvedValue({ claimed: true, response: null }),
    completeIdempotency: jest.fn().mockResolvedValue(undefined),
    releaseIdempotency: jest.fn().mockResolvedValue(undefined),
    auditGpt: jest.fn().mockResolvedValue(undefined),
    listGptReadReceipts: jest.fn().mockResolvedValue([]),
  };
  const records = {
    getDocument: jest.fn().mockResolvedValue(null),
    getCreativeChapter: jest.fn(),
    findChapterOwners: jest.fn().mockResolvedValue([]),
    findCanonDocumentTarget: jest.fn().mockResolvedValue(null),
    getDocumentVersion: jest.fn().mockResolvedValue(null),
    listActiveDocuments: jest.fn().mockResolvedValue([
      {
        document: {
          id: 'routing-document',
          sync_revision: 7,
          document_type: 'CANON',
          slug: 'canon-readme',
          title: 'Canon routing',
          metadata_json: { sourcePath: 'canon/README.md' },
        },
        version: {
          id: 'routing-version',
          version_number: 1,
          status: 'APPROVED',
        },
      },
      {
        document: {
          id: 'outline-l1',
          sync_revision: 2,
          document_type: 'ARC_OUTLINE',
          slug: 'outline-l1',
          title: 'Current outline',
          metadata_json: {},
        },
        version: {
          id: 'outline-l1-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: '',
          knowledge_version: 6,
          created_at: '2026-09-20T00:00:00.000Z',
          content_json: {
            resolutionLevel: 1,
            outlineSufficiency: {
              readyForChapterMap: true,
              missingResolution: [],
              reasoningSummary: 'ready',
            },
            outlineUnits: [
              { stableId: 'l1-root', type: 'arc', title: 'Root', order: 1 },
            ],
          },
        },
      },
      {
        document: {
          id: 'chapter-map',
          sync_revision: 3,
          document_type: 'CHAPTER_OUTLINE',
          slug: 'chapter-map',
          title: 'Current chapter map',
          metadata_json: {},
        },
        version: {
          id: 'chapter-map-version',
          version_number: 1,
          status: 'APPROVED',
          content_md: '',
          knowledge_version: 7,
          created_at: '2026-09-21T00:00:00.000Z',
          content_json: {
            resolutionLevel: 2,
            sourceOutlineVersionId: 'outline-l1-version',
            refinesFrom: [
              {
                outlineId: 'outline-l1',
                stableId: 'l1-root',
                sourceVersionId: 'outline-l1-version',
                resolutionLevel: 1,
              },
            ],
            chapters: [{ chapterNumber: 4 }],
            outlineUnits: [
              {
                stableId: 'chapter-4-beat',
                type: 'chapter',
                title: 'Chapter 4',
                order: 1,
              },
            ],
          },
        },
      },
    ]),
    listActiveEntities: jest.fn().mockResolvedValue([]),
    listOutlineRefinementCandidates: jest.fn().mockResolvedValue([]),
    createDocumentProposal: jest.fn().mockResolvedValue({
      documentId: 'doc-1',
      versionId: 'version-1',
      status: 'PENDING_REVIEW',
    }),
    createChapterRaw: jest.fn().mockResolvedValue({
      documentId: 'doc-1',
      versionId: 'version-1',
      status: 'RAW',
    }),
    createMotifProposal: jest.fn().mockResolvedValue({
      motifId: 'motif-id',
      reviewId: 'motif-review-id',
      status: 'PENDING_REVIEW',
    }),
    createProjectMotif: jest.fn().mockResolvedValue({
      motifId: 'motif-id',
      status: 'ACTIVE',
    }),
    reconcileChapterGraphFromDraft: jest
      .fn()
      .mockResolvedValue({ repaired: false }),
  };
  records.getCreativeChapter.mockImplementation(
    (projectId: string, documentRef: string) =>
      records.getDocument(projectId, documentRef, true),
  );
  const resources = {
    attachValidatedUsage: jest.fn().mockResolvedValue(undefined),
    planOutlineNodeSkillProvenance: jest.fn().mockResolvedValue([]),
    addOutlineNodeSkillProvenance: jest.fn().mockResolvedValue(undefined),
  };
  const worldState = {
    assertAiCanWriteChapter: jest.fn().mockResolvedValue(undefined),
  };
  const graphPlanner = {
    resolveOutlineReferences: jest.fn().mockResolvedValue({
      status: 'GRAPH_UNAVAILABLE',
      graphSnapshotId: null,
      references: [],
      issues: [],
    }),
    plan: jest.fn().mockResolvedValue({
      policyVersion: 1,
      status: 'GRAPH_UNAVAILABLE',
      graphSnapshotId: null,
      graphKnowledgeVersion: null,
      anchorNodeIds: [],
      requiredEdgeIds: [],
      requiredOwners: [],
      recommendedOwners: [],
      unresolvedRequiredSourcePaths: [],
      deferredNodeCount: 0,
      coverageComplete: true,
    }),
  };
  const service = new StoryProposalsService(
    projects as never,
    records as never,
    resources as never,
    worldState as never,
    graphPlanner as never,
  );
  return { service, projects, records, resources, worldState, graphPlanner };
}


export const baseDto = {
  outlineId: 'active-outline',
  outlineType: 'ARC_OUTLINE',
  resolutionLevel: 1,
  title: 'Dàn ý hiện hành',
  contentMd: '# Dàn ý hiện hành\n\nBản đọc thuận tiện cho tác giả.',
  summary: 'Thêm dàn ý có cấu trúc.',
  knowledgeVersion: 'kv_7',
  contentJson: {
    chapterSpanEvidence: ['arc-001', 'phase-001'].map((stableId) => ({
      stableId,
      minimumPlausibleChapters: 5,
      distinctChapterPremises: Array.from(
        { length: 5 },
        (_, i) =>
          `Different goal, resistance and consequence for premise ${i + 1} in ${stableId}.`,
      ),
    })),
    canonCoverage: {
      routingRead: true,
      coverageComplete: true,
      routingSources: [
        {
          id: 'routing-document',
          sourcePath: 'canon/README.md',
          baseVersionId: 'routing-version',
          baseOwnerRevision: 7,
        },
      ],
      requiredOwnerIds: [],
      retrievedOwnerIds: [],
      missingOwnerIds: [],
      ownerSnapshots: [],
    },
  },
  outlineUnits: [
    { stableId: 'arc-001', type: 'arc', title: 'Khởi đầu', order: 1 },
    {
      stableId: 'phase-001',
      type: 'phase',
      title: 'Biến cố',
      parentId: 'arc-001',
      order: 1,
    },
  ],
};


export const chapterDto = {
  chapterId: 'chapter-4',
  title: 'Chapter 4',
  contentMd: 'The chapter prose.',
  summary: 'A consequential choice.',
  knowledgeVersion: 'kv_7',
  worldDelta: {
    summary: 'The protagonist chooses a side.',
    characters: [],
    worldChanges: [],
    threads: [],
  },
  proseReview: {
    proseVersions: [
      'Initial chapter prose.',
      'Chapter prose with stakes.',
      'Chapter prose with pacing.',
      'The chapter prose.',
    ],
    cycles: [
      {
        criticMode: 'DIAGNOSE',
        reviserMode: 'REWRITE',
        inputVersion: 'V0',
        outputVersion: 'V1',
        diagnosisSummary: 'Clarified stakes.',
        rewriteApplied: true,
      },
      {
        criticMode: 'DIAGNOSE',
        reviserMode: 'REWRITE',
        inputVersion: 'V1',
        outputVersion: 'V2',
        diagnosisSummary: 'Improved pacing.',
        rewriteApplied: true,
      },
      {
        criticMode: 'DIAGNOSE',
        reviserMode: 'REWRITE',
        inputVersion: 'V2',
        outputVersion: 'V3',
        diagnosisSummary: 'Resolved voice drift.',
        rewriteApplied: true,
      },
    ],
    criticalIssuesRemaining: [],
    publicationReady: true,
  },
  outlineLineage: { level1: ['l1-root'], level2: ['chapter-4-beat'] },
};

export const proseReviewForText = (text: string) => ({
  ...chapterDto.proseReview,
  proseVersions: [...chapterDto.proseReview.proseVersions.slice(0, -1), text],
});
