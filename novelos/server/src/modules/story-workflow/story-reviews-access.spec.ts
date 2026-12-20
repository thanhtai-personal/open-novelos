import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';

function createService(role: 'editor' | 'admin') {
  const auth = {
    requireAuthor: jest.fn().mockResolvedValue({
      id: `${role}-user`,
      role,
    }),
  };
  const projects = {
    resolveForUser: jest.fn().mockResolvedValue({
      id: 'project-1',
      slug: 'project',
      name: 'Project',
      active_knowledge_version: 1,
    }),
    resolve: jest
      .fn()
      .mockResolvedValue({ id: 'project-1', active_knowledge_version: 7 }),
  };
  const reviews = {
    list: jest.fn().mockResolvedValue([]),
    getActivePointers: jest.fn().mockResolvedValue(new Map()),
    getDocumentVersion: jest.fn(),
    getEntityVersion: jest.fn(),
    get: jest.fn(),
    approve: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    approveWithMcpSession: jest.fn().mockResolvedValue({ status: 'APPROVED' }),
    rebuildOutlineGraph: jest.fn().mockResolvedValue({ status: 'ACTIVE' }),
    reject: jest.fn().mockResolvedValue({ status: 'REJECTED' }),
  };
  const records = {
    listOutlineRefinementChildren: jest.fn().mockResolvedValue([]),
    getDocument: jest.fn(),
    getEntity: jest.fn(),
    reconcileChapterGraphFromDraft: jest.fn().mockResolvedValue(undefined),
  };
  const resources = {
    listUsageForArtifact: jest.fn().mockResolvedValue([]),
  };

  const worldState = {
    settleApprovedThroughChapterFromStoredDeltas: jest.fn().mockResolvedValue({
      settled: true,
      settledThroughChapter: 4,
    }),
  };

  const service = new StoryReviewsService(
    auth as never,
    projects as never,
    records as never,
    reviews as never,
    resources as never,
    worldState as never,
  );

  return { service, projects, reviews, records, resources, worldState };
}

describe('StoryReviewsService project access', () => {
  it('lists entity reviews with their exact active base and keeps stale entity proposals visible', async () => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'review-entity',
        target_type: 'ENTITY',
        target_id: 'entity-1',
        target_version_id: 'entity-proposal-1',
        review_type: 'ENTITY_PROPOSAL',
        status: 'PENDING_REVIEW',
        title: 'Lạc Tổ',
        summary: 'Cập nhật canon nhân vật',
        created_at: '2026-10-24T00:00:00Z',
      },
      {
        id: 'review-idea',
        target_type: 'IDEA',
        target_id: 'idea-1',
        target_version_id: null,
      },
    ]);
    reviews.getEntityVersion.mockResolvedValue({
      base_version_id: 'working-entity-1',
      base_owner_revision: 3,
      version_kind: 'PROPOSAL',
    });
    reviews.getActivePointers.mockImplementation((type: string) =>
      Promise.resolve(
        type === 'ENTITY'
          ? new Map([
              ['entity-1', { versionId: 'working-entity-1', ownerRevision: 3 }],
            ])
          : new Map(),
      ),
    );
    const result = await service.listPendingForMcp('project-1');
    expect(result.reviews).toEqual([
      expect.objectContaining({
        reviewId: 'review-entity',
        targetType: 'ENTITY',
        expectedBaseVersionId: 'working-entity-1',
        currentActiveVersionId: 'working-entity-1',
        stale: false,
      }),
    ]);
    expect(reviews.getEntityVersion).toHaveBeenCalledWith('entity-proposal-1');
    reviews.getActivePointers.mockImplementation((type: string) =>
      Promise.resolve(
        type === 'ENTITY'
          ? new Map([
              ['entity-1', { versionId: 'working-entity-1', ownerRevision: 4 }],
            ])
          : new Map(),
      ),
    );
    const stale = await service.listPendingForMcp('project-1');
    expect(stale.reviews[0].stale).toBe(true);
  });

  it('reads pending entity content with its source version and rejects non-reviewable targets', async () => {
    const { service, reviews, records } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-entity',
      status: 'PENDING_REVIEW',
      target_type: 'ENTITY',
      target_id: 'entity-1',
      target_version_id: 'entity-proposal-1',
      title: 'Lạc Tổ',
      summary: 'Sửa nhân quả Lạc Hồng',
    });
    reviews.getEntityVersion.mockResolvedValue({
      base_version_id: 'working-entity-1',
      content_md: 'Bản sửa nhân vật',
      data_json: { lineage: 'Lạc Tổ' },
    });
    records.getEntity.mockResolvedValue({
      version: { id: 'working-entity-1' },
    });
    const result = await service.getPendingForMcp('project-1', 'review-entity');
    expect(result).toMatchObject({
      targetType: 'ENTITY',
      expectedBaseVersionId: 'working-entity-1',
      currentActiveVersionId: 'working-entity-1',
      proposedContentMd: 'Bản sửa nhân vật',
      proposedData: { lineage: 'Lạc Tổ' },
    });
    expect(records.getEntity).toHaveBeenCalledWith('project-1', 'entity-1');
    reviews.get.mockResolvedValue({
      id: 'review-idea',
      status: 'PENDING_REVIEW',
      target_type: 'IDEA',
      target_version_id: null,
    });
    await expect(
      service.getPendingForMcp('project-1', 'review-idea'),
    ).rejects.toMatchObject({ response: { code: 'NOT_FOUND' } });
  });

  it('leaves a chapter with waived creative checks for direct author approval', async () => {
    const { service, reviews } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-chapter',
      target_type: 'DOCUMENT',
      target_version_id: 'raw-chapter',
      created_by_type: 'GPT',
    });
    reviews.getDocumentVersion.mockResolvedValue({
      content_json: {
        aiCreativeWorkflow: {
          mode: 'AUTHOR_DIRECTED',
          skippedSteps: ['OUTLINE'],
        },
      },
    });
    await expect(
      service.approveFromMcpSession({
        projectId: 'project-1',
        userId: 'editor-user',
        oauthClientId: 'gpt-client',
        chatSessionHash: 'session-hash',
        reviewId: 'review-chapter',
        expectedBaseVersionId: null,
      }),
    ).rejects.toMatchObject({ response: { code: 'AUTHOR_APPROVAL_REQUIRED' } });
    expect(reviews.approveWithMcpSession).not.toHaveBeenCalled();
  });

  it('keeps editors scoped to projects they own', async () => {
    const { service, projects } = createService('editor');

    await service.list({} as never, 'project-1');

    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'editor-user',
      'project-1',
      false,
    );
  });

  it('keeps admin review scoped to projects the admin owns', async () => {
    const { service, projects } = createService('admin');

    await service.list({} as never, 'project-1');

    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'admin-user',
      'project-1',
      false,
    );
  });

  it('loads only direct outline children inside the authorized project', async () => {
    const { service, records } = createService('editor');

    const result = await service.outlineRefinementChildren(
      {} as never,
      'project-1',
      '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      'l1-root',
      true,
    );

    expect(records.listOutlineRefinementChildren).toHaveBeenCalledWith({
      projectId: 'project-1',
      parentDocumentId: '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      parentVersionId: '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      parentStableId: 'l1-root',
      includeStale: true,
    });
    expect(result).toMatchObject({
      projectId: 'project-1',
      parent: { stableId: 'l1-root' },
      children: [],
      truncated: false,
      limit: 200,
    });
  });

  it('resolves outline children by node identity when the caller passes a proposal-snapshot version', async () => {
    const { service, records } = createService('editor');
    records.getDocument.mockResolvedValue({
      document: { id: '8245f313-3792-5f62-b2dd-6cd1e3b595ec' },
      version: {
        id: '4b79455a-4b53-544c-aec3-2455fea0bfe0',
        status: 'APPROVED',
      },
    } as never);

    const result = await service.outlineRefinementChildren(
      {} as never,
      'project-1',
      '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      '3ba7e6d6-540f-59d2-95c5-568602c7e63f',
      'l1-root',
      true,
    );

    expect(records.listOutlineRefinementChildren).toHaveBeenCalledWith({
      projectId: 'project-1',
      parentDocumentId: '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      parentVersionId: '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      parentStableId: 'l1-root',
      includeStale: true,
    });
    expect(result).toMatchObject({
      projectId: 'project-1',
      parent: {
        outlineId: '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
        versionId: '4b79455a-4b53-544c-aec3-2455fea0bfe0',
        stableId: 'l1-root',
      },
    });
  });

  it('marks outline children truncated only when there are more than 200', async () => {
    const { service, records } = createService('editor');
    records.listOutlineRefinementChildren
      .mockResolvedValueOnce(
        Array.from({ length: 200 }, (_, index) => ({
          id: `edge-${index}`,
        })) as never,
      )
      .mockResolvedValueOnce(
        Array.from({ length: 201 }, (_, index) => ({
          id: `edge-${index}`,
        })) as never,
      );

    const exactLimit = await service.outlineRefinementChildren(
      {} as never,
      'project-1',
      '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      'l1-root',
    );
    const overLimit = await service.outlineRefinementChildren(
      {} as never,
      'project-1',
      '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      'l1-root',
    );

    expect(exactLimit).toMatchObject({ truncated: false, limit: 200 });
    expect(exactLimit.children).toHaveLength(200);
    expect(overLimit).toMatchObject({ truncated: true, limit: 200 });
    expect(overLimit.children).toHaveLength(200);
  });

  it.each(['ui', 'mcp'])(
    'materializes the six approved chapter nodes after %s chapter-map approval',
    async (source) => {
      const { service, records, reviews } = createService('editor');
      reviews.get.mockResolvedValue({
        id: 'review-map',
        target_type: 'DOCUMENT',
        target_id: 'approved-map',
        target_version_id: 'review-map-version',
        review_type: 'OUTLINE_PROPOSAL',
        status: 'PENDING_REVIEW',
        created_by_type: 'GPT',
      });
      const units = Array.from({ length: 6 }, (_, index) => ({
        stableId: `demo-chapter-s1-00${index + 1}`,
        chapterNumber: index + 1,
        type: 'chapter',
        title: `Chapter ${index + 1}`,
      }));
      records.getDocument.mockResolvedValue({
        document: { id: 'approved-map', document_type: 'CHAPTER_OUTLINE' },
        version: {
          id: 'approved-map-version',
          status: 'APPROVED',
          content_json: { outlineUnits: units },
        },
      });

      const result =
        source === 'ui'
          ? await service.approve({} as never, 'project-1', 'review-map', {
              expectedBaseVersionId: undefined,
            })
          : await service.approveFromMcpSession({
              projectId: 'project-1',
              userId: 'editor-user',
              oauthClientId: 'client-1',
              chatSessionHash: 'hash-1',
              reviewId: 'review-map',
              expectedBaseVersionId: null,
            });
      expect(result).toMatchObject({
        status: 'APPROVED',
        chapterGraphSync: {
          synced: true,
          chapterCount: 6,
          sourceVersionId: 'approved-map-version',
        },
      });
      expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledTimes(1);
      expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
        'project-1',
        1,
      );
      expect(reviews.rebuildOutlineGraph).toHaveBeenCalledWith(
        'project-1',
        'editor-user',
      );
    },
  );

  it('rebuilds the graph after approving an ARC outline and never does so for a rejected review', async () => {
    const { service, records, reviews } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-arc',
      target_type: 'DOCUMENT',
      target_id: 'arc-id',
      target_version_id: 'proposal-id',
      review_type: 'OUTLINE_PROPOSAL',
    });
    records.getDocument.mockResolvedValue({
      document: { id: 'arc-id', document_type: 'ARC_OUTLINE' },
      version: {
        id: 'working-id',
        status: 'APPROVED',
        content_json: { outlineUnits: [] },
      },
    });
    await expect(
      service.approve({} as never, 'project-1', 'review-arc', {
        expectedBaseVersionId: undefined,
      }),
    ).resolves.toMatchObject({ outlineGraphSync: { synced: true } });
    expect(reviews.rebuildOutlineGraph).toHaveBeenCalledTimes(1);
    await service.reject({} as never, 'project-1', 'review-arc', {
      reasonCode: 'OTHER',
    } as never);
    expect(reviews.rebuildOutlineGraph).toHaveBeenCalledTimes(1);
  });

  it('returns a durable warning if graph repair fails after map approval rather than denying approval', async () => {
    const { service, records, reviews } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-map',
      target_type: 'DOCUMENT',
      target_id: 'approved-map',
      target_version_id: 'review-map-version',
      review_type: 'OUTLINE_PROPOSAL',
    });
    records.getDocument.mockResolvedValue({
      document: { id: 'approved-map', document_type: 'CHAPTER_OUTLINE' },
      version: {
        id: 'approved-map-version',
        status: 'APPROVED',
        content_json: {
          outlineUnits: [
            {
              stableId: 'demo-chapter-s1-001',
              chapterNumber: 1,
              type: 'chapter',
            },
          ],
        },
      },
    });
    records.reconcileChapterGraphFromDraft.mockRejectedValue(
      new Error('CHAPTER_GRAPH_RECOVERY_OWNER_REQUIRED'),
    );
    const result = await service.approve(
      {} as never,
      'project-1',
      'review-map',
      {
        expectedBaseVersionId: undefined,
      },
    );
    expect(result).toMatchObject({
      status: 'APPROVED',
      chapterGraphSync: {
        synced: false,
        code: 'CHAPTER_GRAPH_SYNC_PENDING',
        warning: 'CHAPTER_GRAPH_RECOVERY_OWNER_REQUIRED',
      },
    });
  });

  it('returns a concept-bank follow-up after approving an AI chapter and preserves settlement', async () => {
    const { service, reviews, records, worldState } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-chapter',
      target_type: 'DOCUMENT',
      target_id: 'chapter-4',
      target_version_id: 'raw-chapter-4',
      review_type: 'CHAPTER_DRAFT',
      status: 'PENDING_REVIEW',
      created_by_type: 'GPT',
    });
    records.getDocument.mockResolvedValue({
      document: { id: 'chapter-4', document_type: 'CHAPTER' },
      version: {
        id: 'approved-chapter-4',
        status: 'APPROVED',
        created_by_type: 'GPT',
      },
    });

    const result = await service.approve(
      {} as never,
      'project-1',
      'review-chapter',
      {
        expectedBaseVersionId: 'base-version-3',
      },
    );

    expect(result).toMatchObject({
      status: 'APPROVED',
      worldStateSettlement: { settled: true, settledThroughChapter: 4 },
      conceptBankFollowUp: {
        status: 'REQUIRED',
        operation: 'dispatchGptTask',
        taskType: 'REVIEW_CHAPTER_CONCEPT_BANK',
        chapterId: 'chapter-4',
        approvedVersionId: 'approved-chapter-4',
        candidateSource: 'APPROVED_CHAPTER_PROSE',
      },
    });
    expect(
      worldState.settleApprovedThroughChapterFromStoredDeltas,
    ).toHaveBeenCalled();
  });

  it('returns the concept-bank follow-up for an approved author chapter without forcing AI settlement', async () => {
    const { service, reviews, records, worldState } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-author-chapter',
      target_type: 'DOCUMENT',
      target_id: 'chapter-4',
      target_version_id: 'proposal-chapter-4',
      review_type: 'REVISION',
      status: 'PENDING_REVIEW',
      created_by_type: 'AUTHOR',
    });
    records.getDocument.mockResolvedValue({
      document: { id: 'chapter-4', document_type: 'CHAPTER' },
      version: {
        id: 'approved-author-4',
        status: 'APPROVED',
        created_by_type: 'AUTHOR',
      },
    });

    const result = await service.approve(
      {} as never,
      'project-1',
      'review-author-chapter',
      {
        expectedBaseVersionId: 'base-version-3',
      },
    );

    expect(result).toMatchObject({
      status: 'APPROVED',
      conceptBankFollowUp: {
        status: 'REQUIRED',
        taskType: 'REVIEW_CHAPTER_CONCEPT_BANK',
        chapterId: 'chapter-4',
      },
    });
    expect(result).not.toHaveProperty('worldStateSettlement');
    expect(
      worldState.settleApprovedThroughChapterFromStoredDeltas,
    ).not.toHaveBeenCalled();
  });

  it('passes structured decision and explicit attribution to the transaction', async () => {
    const { service, reviews } = createService('editor');

    await service.reject({} as never, 'project-1', 'review-1', {
      reasonCode: 'AUTHOR_DIRECTION_CHANGE' as never,
      reasonText: 'Tác giả đổi hướng arc.',
      resourceFeedback: [
        {
          resourceType: 'MOTIF' as never,
          resourceId: 'motif-1',
          effect: 'UNKNOWN' as never,
        },
      ],
    });

    expect(reviews.reject).toHaveBeenCalledWith({
      projectId: 'project-1',
      reviewId: 'review-1',
      reviewerId: 'editor-user',
      reasonCode: 'AUTHOR_DIRECTION_CHANGE',
      reasonText: 'Tác giả đổi hướng arc.',
      reviewNote: undefined,
      resourceFeedback: [
        {
          resourceType: 'MOTIF',
          resourceId: 'motif-1',
          effect: 'UNKNOWN',
        },
      ],
    });
  });

  it('marks a proposal stale when its owner revision changed without a new version id', async () => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'review-1',
        target_type: 'DOCUMENT',
        target_id: 'document-1',
        target_version_id: 'proposal-version-1',
        review_type: 'CANON_PROPOSAL',
        status: 'PENDING_REVIEW',
        priority: 'NORMAL',
        title: 'Canon proposal',
        summary: null,
        created_by_type: 'GPT',
        created_by_id: 'client-1',
        created_at: '2026-01-01T00:00:00Z',
        reviewed_at: null,
      },
    ]);
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        ['document-1', { versionId: 'active-version-1', ownerRevision: 8 }],
      ]),
    );
    reviews.getDocumentVersion.mockResolvedValue({
      base_version_id: 'active-version-1',
      base_owner_revision: 7,
    });

    const result = await service.list({} as never, 'project-1');

    expect(result[0].stale).toBe(true);
  });

  it('keeps a current AI Raw based on author Working visible in the review inbox', async () => {
    const { service, reviews, records } = createService('editor');
    const review = {
      id: 'review-working',
      target_type: 'DOCUMENT',
      target_id: 'chapter-4',
      target_version_id: 'raw-working',
      review_type: 'CHAPTER_DRAFT',
      status: 'PENDING_REVIEW',
      priority: 'NORMAL',
      title: 'Chapter 4',
      summary: null,
      created_by_type: 'GPT',
      created_by_id: 'client-1',
      created_at: '2026-01-01T00:00:00Z',
      reviewed_at: null,
    };
    const raw = {
      id: 'raw-working',
      version_kind: 'RAW',
      status: 'RAW',
      created_by_type: 'GPT',
      knowledge_version: 7,
      base_version_id: 'author-working',
      base_owner_revision: 13,
      proposal_metadata_json: {
        aiChapterSource: 'AUTHOR_WORKING',
        aiRawOwnerRevision: 13,
        approvedBaseVersionId: 'approved-old',
        approvedBaseRevision: 3,
      },
    };
    reviews.list.mockResolvedValue([review]);
    reviews.get.mockResolvedValue(review);
    reviews.getDocumentVersion.mockResolvedValue(raw);
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'chapter-4',
          {
            versionId: 'approved-old',
            ownerRevision: 3,
            activeVersionId: 'author-working',
            syncRevision: 13,
            approvedVersionId: 'approved-old',
            approvedRevision: 3,
            rawVersionId: 'raw-working',
          },
        ],
      ]),
    );
    records.getDocument.mockResolvedValue({
      version: {
        id: 'author-working',
        content_md: 'Author prose',
        status: 'APPROVED',
      },
    });

    expect((await service.list({} as never, 'project-1'))[0].stale).toBe(false);
    const detail = await service.detail({} as never, 'project-1', review.id);
    expect(detail.stale).toBe(false);
    expect(detail.diff?.currentContentMd).toBe('Author prose');
    expect(records.getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-4',
      true,
    );
    expect(
      (await service.listPendingDocumentsForMcp('project-1')).reviews[0],
    ).toMatchObject({
      stale: false,
      currentActiveVersionId: 'author-working',
    });
  });

  it('flags a pending Raw as stale for AI when project knowledge changed after it was created', async () => {
    const { service, projects, reviews } = createService('editor');
    projects.resolve.mockResolvedValue({
      id: 'project-1',
      active_knowledge_version: 8,
    });
    reviews.list.mockResolvedValue([
      {
        id: 'review-raw',
        target_type: 'DOCUMENT',
        target_id: 'chapter-4',
        target_version_id: 'raw-1',
        review_type: 'CHAPTER_DRAFT',
        status: 'PENDING_REVIEW',
        created_by_type: 'GPT',
      },
    ]);
    reviews.getDocumentVersion.mockResolvedValue({
      id: 'raw-1',
      version_kind: 'RAW',
      created_by_type: 'GPT',
      knowledge_version: 7,
      base_version_id: 'approved-1',
      base_owner_revision: 3,
      proposal_metadata_json: { aiRawOwnerRevision: 13 },
    });
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'chapter-4',
          {
            versionId: 'approved-1',
            ownerRevision: 3,
            activeVersionId: 'approved-1',
            syncRevision: 13,
            approvedVersionId: 'approved-1',
            approvedRevision: 3,
            rawVersionId: 'raw-1',
          },
        ],
      ]),
    );

    expect((await service.list({} as never, 'project-1'))[0].stale).toBe(false);
    expect(
      (await service.listPendingDocumentsForMcp('project-1')).reviews[0].stale,
    ).toBe(true);
  });

  it.each([
    ['author edited Working again', { syncRevision: 14 }],
    ['Approved changed', { approvedVersionId: 'approved-new' }],
    ['another Raw replaced it', { rawVersionId: 'raw-new' }],
  ])('marks the author-Working Raw stale when %s', async (_reason, changed) => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'review-working',
        target_type: 'DOCUMENT',
        target_id: 'chapter-4',
        target_version_id: 'raw-working',
        review_type: 'CHAPTER_DRAFT',
        status: 'PENDING_REVIEW',
        created_by_type: 'GPT',
      },
    ]);
    reviews.getDocumentVersion.mockResolvedValue({
      id: 'raw-working',
      base_version_id: 'author-working',
      base_owner_revision: 13,
      proposal_metadata_json: {
        aiChapterSource: 'AUTHOR_WORKING',
        aiRawOwnerRevision: 13,
        approvedBaseVersionId: 'approved-old',
        approvedBaseRevision: 3,
      },
    });
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'chapter-4',
          {
            versionId: 'approved-old',
            ownerRevision: 3,
            activeVersionId: 'author-working',
            syncRevision: 13,
            approvedVersionId: 'approved-old',
            approvedRevision: 3,
            rawVersionId: 'raw-working',
            ...changed,
          },
        ],
      ]),
    );

    expect((await service.list({} as never, 'project-1'))[0].stale).toBe(true);
    expect(
      (await service.listPendingDocumentsForMcp('project-1')).reviews[0].stale,
    ).toBe(true);
  });

  it('marks an AI Raw stale when the author edits a Working-only chapter after Raw creation', async () => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'review-raw',
        target_type: 'DOCUMENT',
        target_id: 'chapter-4',
        target_version_id: 'raw-1',
        review_type: 'CHAPTER_DRAFT',
        status: 'PENDING_REVIEW',
        created_by_type: 'GPT',
      },
    ]);
    reviews.getDocumentVersion.mockResolvedValue({
      id: 'raw-1',
      version_kind: 'RAW',
      created_by_type: 'GPT',
      base_version_id: 'author-working',
      base_owner_revision: 0,
      proposal_metadata_json: { aiRawOwnerRevision: 13 },
    });
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'chapter-4',
          {
            versionId: 'author-working',
            ownerRevision: 0,
            activeVersionId: 'author-working',
            syncRevision: 14,
            approvedVersionId: null,
            approvedRevision: 0,
            rawVersionId: 'raw-1',
          },
        ],
      ]),
    );

    expect((await service.list({} as never, 'project-1'))[0].stale).toBe(true);
  });

  it('treats an author-edited Raw as based on Approved even if it inherited AI Working metadata', async () => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'review-author-raw',
        target_type: 'DOCUMENT',
        target_id: 'chapter-4',
        target_version_id: 'author-raw',
        review_type: 'CHAPTER_DRAFT',
        status: 'PENDING_REVIEW',
        created_by_type: 'GPT',
      },
    ]);
    reviews.getDocumentVersion.mockResolvedValue({
      id: 'author-raw',
      version_kind: 'RAW',
      created_by_type: 'AUTHOR',
      base_version_id: 'approved-old',
      base_owner_revision: 3,
      proposal_metadata_json: {
        aiChapterSource: 'AUTHOR_WORKING',
        aiRawOwnerRevision: 13,
        approvedBaseVersionId: 'approved-old',
        approvedBaseRevision: 3,
      },
    });
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'chapter-4',
          {
            versionId: 'approved-old',
            ownerRevision: 3,
            activeVersionId: 'author-working',
            syncRevision: 14,
            approvedVersionId: 'approved-old',
            approvedRevision: 3,
            rawVersionId: 'author-raw',
          },
        ],
      ]),
    );

    expect((await service.list({} as never, 'project-1'))[0].stale).toBe(false);
  });

  it('keeps an explicitly stale review visibly stale for safe rebasing', async () => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'review-stale',
        target_type: 'DOCUMENT',
        target_id: 'document-1',
        target_version_id: 'proposal-version-1',
        review_type: 'OUTLINE_PROPOSAL',
        status: 'STALE',
        priority: 'NORMAL',
        title: 'Outline proposal',
        summary: null,
        created_by_type: 'GPT',
        created_by_id: 'client-1',
        created_at: '2026-01-01T00:00:00Z',
        reviewed_at: null,
      },
    ]);
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        ['document-1', { versionId: 'active-version-1', ownerRevision: 7 }],
      ]),
    );
    reviews.getDocumentVersion.mockResolvedValue({
      base_version_id: 'active-version-1',
      base_owner_revision: 7,
    });

    const result = await service.list({} as never, 'project-1');

    expect(result[0].stale).toBe(true);
  });

  it('returns structured outline proposal data for the Cloud author graph', async () => {
    const { service, reviews } = createService('editor');
    reviews.list.mockResolvedValue([
      {
        id: 'outline-review-1',
        target_type: 'DOCUMENT',
        target_id: 'outline-document-1',
        target_version_id: 'outline-proposal-version-1',
        review_type: 'OUTLINE_PROPOSAL',
        status: 'PENDING_REVIEW',
        priority: 'NORMAL',
        title: 'Major arcs',
        summary: null,
        created_by_type: 'GPT',
        created_by_id: 'client-1',
        created_at: '2026-01-01T00:00:00Z',
        reviewed_at: null,
      },
    ]);
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'outline-document-1',
          { versionId: 'active-version-1', ownerRevision: 4 },
        ],
      ]),
    );
    reviews.getDocumentVersion.mockResolvedValue({
      base_version_id: 'active-version-1',
      base_owner_revision: 4,
      status: 'PENDING_REVIEW',
      content_json: {
        resolutionLevel: 2,
        resolutionName: 'major_arcs',
        refinesFrom: { stableId: 'l1-root', outlineId: 'outline-document-0' },
        outlineUnits: [
          { stableId: 'l2-arc', type: 'arc', title: 'Qua cửa', order: 1 },
        ],
      },
    });

    const result = await service.list(
      {} as never,
      'project-1',
      'OUTLINE_LIFECYCLE',
    );

    expect(reviews.list).toHaveBeenCalledWith('project-1', 'OUTLINE_LIFECYCLE');
    expect(result[0].proposalOutline).toEqual(
      expect.objectContaining({
        versionId: 'outline-proposal-version-1',
        versionStatus: 'PENDING_REVIEW',
        resolutionLevel: 2,
        resolutionName: 'major_arcs',
        outlineUnits: [
          { stableId: 'l2-arc', type: 'arc', title: 'Qua cửa', order: 1 },
        ],
      }),
    );
  });

  it('excludes soft-deleted outline owners from the live graph feed without deleting review history', async () => {
    const { service, reviews } = createService('editor');
    const rows = [
      {
        id: 'old-approved',
        target_type: 'DOCUMENT',
        target_id: 'deleted-outline',
        target_version_id: 'historical-version',
        review_type: 'OUTLINE_PROPOSAL',
        status: 'APPROVED',
        priority: 'NORMAL',
        title: 'Old outline',
        summary: null,
        created_by_type: 'GPT',
        created_by_id: 'client',
        created_at: '2026-01-01T00:00:00Z',
        reviewed_at: '2026-01-02T00:00:00Z',
      },
      {
        id: 'live-approved',
        target_type: 'DOCUMENT',
        target_id: 'live-outline',
        target_version_id: 'live-version',
        review_type: 'OUTLINE_PROPOSAL',
        status: 'APPROVED',
        priority: 'NORMAL',
        title: 'Live outline',
        summary: null,
        created_by_type: 'GPT',
        created_by_id: 'client',
        created_at: '2026-01-03T00:00:00Z',
        reviewed_at: '2026-01-04T00:00:00Z',
      },
    ];
    reviews.list.mockResolvedValue(rows);
    reviews.getActivePointers.mockResolvedValue(
      new Map([
        [
          'deleted-outline',
          {
            versionId: 'historical-version',
            ownerRevision: 2,
            softDeleted: true,
          },
        ],
        [
          'live-outline',
          { versionId: 'live-version', ownerRevision: 1, softDeleted: false },
        ],
      ]),
    );
    reviews.getDocumentVersion.mockResolvedValue({
      status: 'APPROVED',
      content_json: {
        resolutionLevel: 1,
        outlineUnits: [{ stableId: 'arc', title: 'Arc', order: 1 }],
      },
    });

    const lifecycle = await service.list(
      {} as never,
      'project-1',
      'OUTLINE_LIFECYCLE',
    );
    expect(lifecycle.map((item) => item.id)).toEqual(['live-approved']);

    const history = await service.list({} as never, 'project-1', 'APPROVED');
    expect(history.map((item) => item.id)).toEqual([
      'old-approved',
      'live-approved',
    ]);
  });

  it('keeps a new-document proposal actionable when the owner has no active version yet', async () => {
    const { service, reviews, records } = createService('editor');
    reviews.get.mockResolvedValue({
      id: 'review-1',
      target_type: 'DOCUMENT',
      target_id: 'document-1',
      target_version_id: 'proposal-version-1',
      review_type: 'OUTLINE_PROPOSAL',
      status: 'PENDING_REVIEW',
      priority: 'NORMAL',
      title: 'Major arcs',
      summary: null,
      created_by_type: 'GPT',
      created_by_id: 'client-1',
      created_at: '2026-01-01T00:00:00Z',
      reviewed_by: null,
      reviewed_at: null,
      review_note: null,
    });
    reviews.getDocumentVersion.mockResolvedValue({
      id: 'proposal-version-1',
      version_number: 1,
      status: 'PENDING_REVIEW',
      content_md: '',
      content_json: { outlineUnits: [] },
      base_version_id: null,
      base_owner_revision: 1,
      created_by_type: 'GPT',
      created_by_id: 'client-1',
    });
    reviews.getActivePointers.mockResolvedValue(
      new Map([['document-1', { versionId: null, ownerRevision: 1 }]]),
    );
    records.getDocument.mockResolvedValue(null);

    const result = await service.detail({} as never, 'project-1', 'review-1');

    expect(result.stale).toBe(false);
    expect(result.current).toBeNull();
    expect(reviews.getActivePointers).toHaveBeenCalledWith('DOCUMENT', [
      'document-1',
    ]);
  });
});
