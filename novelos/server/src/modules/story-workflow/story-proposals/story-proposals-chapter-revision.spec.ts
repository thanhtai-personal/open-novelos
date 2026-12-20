import { createHash } from 'node:crypto';
import {
  createService,
  chapterDto,
  proseReviewForText,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService AI chapter workflow guards', () => {
  it('revises a chapter RAW under an explicit author-directed creative skip', async () => {
    const { service, records, worldState } = createService();
    worldState.assertAiCanWriteChapter.mockRejectedValue(
      new Error('world state behind'),
    );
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
        content_json: { outlineLineage: chapterDto.outlineLineage },
      },
    });

    const result = await service.createRevision(
      'project-1',
      'author-directed-revision',
      {
        targetDocumentId: 'chapter-document',
        title: 'Chapter 4 revision',
        contentMd: 'Revised chapter prose.',
        summary: 'Revise now.',
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 8,
        knowledgeVersion: 'kv_7',
        authorDirection: {
          mode: 'AUTHOR_DIRECTED',
          authorInstruction: 'Sửa ngay, bỏ qua dàn ý và hậu kiểm.',
          skippedSteps: [
            'OUTLINE',
            'WORLD_STATE',
            'CRITIC_REVISER',
            'WORLD_DELTA',
          ],
        },
      },
    );

    expect(worldState.assertAiCanWriteChapter).not.toHaveBeenCalled();
    expect(result).toMatchObject({
      creativeWorkflow: {
        mode: 'AUTHOR_DIRECTED',
        qualityStatus: 'UNREVIEWED',
      },
    });
    expect(result).not.toHaveProperty('authorApprovalRequired');
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          aiCreativeWorkflow: expect.objectContaining({
            mode: 'AUTHOR_DIRECTED',
          }),
        }),
      }),
    );
    expect(
      records.createChapterRaw.mock.calls[0][0].contentJson.outlineLineage,
    ).toBeUndefined();
  });

  it('saves an independent RAW rewrite without replacing author Working', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'author-owner',
        sync_revision: 5,
        document_type: 'CHAPTER',
        slug: 'chapter-4',
        metadata_json: { chapterNumber: 4 },
      },
      version: {
        id: 'author-working',
        version_kind: 'WORKING',
        created_by_type: 'AUTHOR',
        content_md: 'Tác giả đã viết.',
        content_json: { outlineLineage: chapterDto.outlineLineage },
      },
    });

    const result = await service.createRevision(
      'project-1',
      'author-working-revision-drop-text',
      {
        targetDocumentId: 'author-owner',
        title: 'Chapter 4 revision',
        contentMd: 'AI viết lại từ đầu.',
        summary: 'Continue author chapter.',
        baseVersionId: 'author-working',
        baseOwnerRevision: 5,
        knowledgeVersion: 'kv_7',
        worldDelta: chapterDto.worldDelta,
        proseReview: proseReviewForText('AI viết lại từ đầu.'),
      },
    );
    expect(result).toMatchObject({ status: 'RAW' });
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        baseVersionId: 'author-working',
        contentMd: expect.stringMatching(/^AI /u),
      }),
    );
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('finds the chapter number from an author manuscript source path when revising its Cloud owner', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'author-owner',
        sync_revision: 5,
        document_type: 'CHAPTER',
        slug: 'qua-mon-abcd1234',
        metadata_json: {
          sourcePath: 'manuscript/drafts/00004_Chuong-4-qua-mon--02.md',
        },
      },
      version: {
        id: 'author-working',
        content_json: {
          outlineLineage: { level1: ['l1-root'], level2: ['chapter-4-beat'] },
        },
      },
    });

    await service.createRevision('project-1', 'author-source-path-revision', {
      targetDocumentId: 'author-owner',
      title: 'Chapter 4 revision',
      contentMd: 'Revised chapter prose.',
      summary: 'Continue author chapter.',
      baseVersionId: 'author-working',
      baseOwnerRevision: 5,
      knowledgeVersion: 'kv_7',
      worldDelta: chapterDto.worldDelta,
      proseReview: proseReviewForText('Revised chapter prose.'),
    });
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      4,
    );
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: expect.objectContaining({ chapterNumber: 4 }),
      }),
    );
  });

  it('uses the approved chapter revision instead of an unrelated document sync revision', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'chapter-document',
        sync_revision: 28,
        approved_revision: 3,
        current_approved_version_id: 'chapter-version',
        document_type: 'CHAPTER',
        slug: 'chapter-4',
        metadata_json: { chapterNumber: 4 },
      },
      version: {
        id: 'chapter-version',
        version_number: 5,
        content_json: {
          outlineLineage: { level1: ['l1-root'], level2: ['chapter-4-beat'] },
        },
      },
    } as never);

    await service.createRevision(
      'project-1',
      'chapter-revision-approved-owner',
      {
        targetDocumentId: 'chapter-document',
        title: 'Chapter 4 revision',
        contentMd: 'Revised chapter prose.',
        summary: 'Clarify the beat.',
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 3,
        knowledgeVersion: 'kv_7',
        worldDelta: chapterDto.worldDelta,
        proseReview: proseReviewForText('Revised chapter prose.'),
      },
    );

    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 3,
      }),
    );
  });

  it('revises Approved prose without entering the author Working continuation gate', async () => {
    const { service, records } = createService();
    records.getDocument.mockResolvedValue({
      document: {
        id: 'chapter-document',
        sync_revision: 28,
        approved_revision: 3,
        current_active_version_id: 'author-working',
        current_approved_version_id: 'chapter-version',
        document_type: 'CHAPTER',
        slug: 'chapter-4',
        metadata_json: { chapterNumber: 4 },
      },
      version: {
        id: 'chapter-version',
        version_kind: 'APPROVED',
        status: 'APPROVED',
        content_md: 'Original Approved prose.',
        content_json: {
          outlineLineage: { level1: ['l1-root'], level2: ['chapter-4-beat'] },
        },
      },
    } as never);

    await service.createRevision(
      'project-1',
      'approved-revision-over-working',
      {
        targetDocumentId: 'chapter-document',
        chapterBranch: 'APPROVED',
        title: 'Chapter 4 revision',
        contentMd: 'Edited Approved prose.',
        summary: 'Correct canon wording.',
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 3,
        knowledgeVersion: 'kv_7',
        worldDelta: chapterDto.worldDelta,
        proseReview: proseReviewForText('Edited Approved prose.'),
      },
    );

    expect(records.getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-document',
      false,
    );
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        baseVersionId: 'chapter-version',
        baseOwnerRevision: 3,
        contentJson: expect.objectContaining({
          aiProseReview: expect.objectContaining({
            proseMd5: createHash('md5')
              .update('Edited Approved prose.')
              .digest('hex'),
          }),
        }),
      }),
    );
  });
});
