import {
  createService,
  chapterDto,
  proseReviewForText,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService AI chapter workflow guards', () => {
  it('bases AI continuation on newer author Working while preserving the older Approved pointer', async () => {
    const { service, records } = createService();
    records.findChapterOwners.mockResolvedValue([
      { id: 'author-owner', slug: 'chapter-4' },
    ]);
    records.getDocument.mockResolvedValue({
      document: {
        id: 'author-owner',
        slug: 'chapter-4',
        document_type: 'CHAPTER',
        current_active_version_id: 'author-working',
        current_approved_version_id: 'old-approved',
        approved_revision: 3,
        sync_revision: 12,
        metadata_json: { chapterNumber: 4 },
      },
      version: {
        id: 'author-working',
        version_kind: 'WORKING',
        created_by_type: 'AUTHOR',
        content_md: 'Tác giả đã viết.',
      },
    });

    await service.createChapter('project-1', 'continue-newer-author-working', {
      ...chapterDto,
      contentMd: 'Tác giả đã viết. AI viết tiếp.',
      proseReview: proseReviewForText('Tác giả đã viết. AI viết tiếp.'),
      baseVersionId: 'author-working',
      baseOwnerRevision: 12,
    });
    expect(records.getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-4',
      true,
    );
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        baseVersionId: 'author-working',
      }),
    );
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      4,
      true,
    );
  });

  it('saves independent RAW without overwriting the author Working manuscript', async () => {
    const { service, records } = createService();
    records.findChapterOwners.mockResolvedValue([
      { id: 'author-owner', slug: 'chapter-4' },
    ]);
    records.getDocument.mockResolvedValue({
      document: {
        id: 'author-owner',
        slug: 'chapter-4',
        document_type: 'CHAPTER',
        current_active_version_id: 'author-working',
        current_approved_version_id: 'old-approved',
        approved_revision: 3,
        sync_revision: 12,
        metadata_json: { chapterNumber: 4 },
      },
      version: {
        id: 'author-working',
        version_kind: 'WORKING',
        created_by_type: 'AUTHOR',
        content_md: 'Tác giả đã viết.',
      },
    });

    await expect(
      service.createChapter('project-1', 'omit-author-prose', {
        ...chapterDto,
        outlineLineage: undefined,
        contentMd: 'AI viết tiếp.',
        baseVersionId: 'author-working',
        baseOwnerRevision: 12,
        authorDirection: {
          mode: 'AUTHOR_DIRECTED',
          authorInstruction: 'Write immediately without the creative workflow.',
          skippedSteps: [
            'SKILLS',
            'OUTLINE',
            'WORLD_STATE',
            'CRITIC_REVISER',
            'WORLD_DELTA',
          ],
        },
      }),
    ).resolves.toMatchObject({ status: 'RAW' });
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({ contentMd: 'AI viết tiếp.' }),
    );
  });

  it('reuses a Raw-only chapter owner without treating its pending Raw as approved base', async () => {
    const { service, records } = createService();
    records.findChapterOwners.mockResolvedValue([
      {
        id: 'raw-only-owner',
        slug: 'chapter-four-raw-owner',
      },
    ]);

    await service.createChapter(
      'project-1',
      'continue-raw-only-owner',
      chapterDto,
    );
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'chapter-four-raw-owner',
        baseVersionId: null,
      }),
    );
  });

  it('stops when a chapter number already belongs to multiple Cloud owners', async () => {
    const { service, records } = createService();
    records.findChapterOwners.mockResolvedValue([
      { id: 'author-owner', slug: 'chuong-4-qua-mon-abcd1234' },
      { id: 'ai-owner', slug: 'chapter-4' },
    ]);
    await expect(
      service.createChapter(
        'project-1',
        'ambiguous-author-chapter',
        chapterDto,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VERSION_CONFLICT' }),
    });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('does not save AI prose when Draft graph reconciliation fails', async () => {
    const { service, records } = createService();
    records.reconcileChapterGraphFromDraft.mockRejectedValue(
      new Error('CHAPTER_GRAPH_OUTLINE_NODE_MISSING'),
    );

    await expect(
      service.createChapter(
        'project-1',
        'chapter-graph-missing-outline',
        chapterDto,
      ),
    ).rejects.toThrow('CHAPTER_GRAPH_OUTLINE_NODE_MISSING');
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('persists optional semantic outline lineage with the pending chapter proposal', async () => {
    const { service, records } = createService();
    const outlineLineage = { level1: ['l1-root'], level2: ['chapter-4-beat'] };

    await service.createChapter('project-1', 'chapter-with-lineage', {
      ...chapterDto,
      outlineLineage,
    });

    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({ outlineLineage }),
      }),
    );
  });

  it('rejects malformed chapter outline lineage before persisting the proposal', async () => {
    const { service, records } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-invalid-lineage', {
        ...chapterDto,
        outlineLineage: { level8: ['not-a-resolution-level'] },
      } as never),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
      }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('preserves and validates outline lineage when revising a chapter', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'chapter-document',
        sync_revision: 8,
        document_type: 'CHAPTER',
        slug: 'chapter-4',
        metadata_json: { chapterNumber: 4 },
      },
      version: {
        id: 'chapter-version',
        version_number: 2,
        content_json: {
          outlineLineage: { level1: ['l1-root'], level2: ['chapter-4-beat'] },
        },
      },
    } as never);

    await service.createRevision('project-1', 'chapter-revision-lineage', {
      targetDocumentId: 'chapter-document',
      title: 'Chapter 4 revision',
      contentMd: 'Revised chapter prose.',
      summary: 'Clarify the beat.',
      baseVersionId: 'chapter-version',
      baseOwnerRevision: 8,
      knowledgeVersion: 'kv_7',
      worldDelta: chapterDto.worldDelta,
      proseReview: proseReviewForText('Revised chapter prose.'),
    });

    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          outlineLineage: { level1: ['l1-root'], level2: ['chapter-4-beat'] },
        }),
      }),
    );
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      4,
    );
    expect(
      records.reconcileChapterGraphFromDraft.mock.invocationCallOrder[0],
    ).toBeLessThan(records.createChapterRaw.mock.invocationCallOrder[0]);
  });
});
