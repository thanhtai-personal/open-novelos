import { createHash } from 'node:crypto';
import type { ActiveDocuments } from '@server/root/modules/story-workflow/story-world-state-projection.util';
import {
  createService,
  chapterDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';

describe('StoryProposalsService AI chapter workflow guards', () => {
  it('rejects prose for a chapter absent from the current approved chapter map', async () => {
    const { service, records } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-not-current', {
        ...chapterDto,
        chapterId: 'chapter-5',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
        details: expect.objectContaining({ targetChapter: 5 }),
      }),
    });

    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('does not save AI prose when the legacy CURRENT arc is chapter-shaped', async () => {
    const { service, records } = createService();
    const active = await records.listActiveDocuments();
    active[1].version.content_json.outlineUnits = [
      {
        stableId: 'CO-LV7-CH01',
        type: 'chapter',
        title: 'Chapter 1',
        order: 1,
      },
    ];
    records.listActiveDocuments.mockResolvedValue(active);

    await expect(
      service.createChapter(
        'project-1',
        'invalid-current-arc-prose',
        chapterDto,
      ),
    ).rejects.toMatchObject({
      response: { code: 'OUTLINE_DOCUMENT_ROLE_MISMATCH' },
    });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('does not use a chapter map with inferred rather than exact CURRENT arc provenance for AI prose', async () => {
    const { service, records } = createService();
    const documents = await records.listActiveDocuments();
    const map = documents.find(
      (row: ActiveDocuments[number]) => row.document.id === 'chapter-map',
    );
    delete map.version.content_json.sourceOutlineVersionId;
    records.listActiveDocuments.mockResolvedValue(documents);

    await expect(
      service.createChapter('project-1', 'inferred-map-prose', chapterDto),
    ).rejects.toMatchObject({
      response: { code: 'INVALID_CHAPTER_OUTLINE_LINEAGE' },
    });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('rejects missing world-state evidence before creating a chapter proposal', async () => {
    const { service, records, worldState } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-1', {
        ...chapterDto,
        worldDelta: undefined,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'AI_WORLD_DELTA_REQUIRED' }),
    });

    expect(worldState.assertAiCanWriteChapter).toHaveBeenCalledWith(
      'project-1',
      4,
    );
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('rejects incomplete prose review without a real final diagnosis', async () => {
    const { service, records } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-2', {
        ...chapterDto,
        proseReview: { cycles: chapterDto.proseReview.cycles.slice(0, 2) },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'VALIDATION_ERROR' }),
    });

    expect(records.createDocumentProposal).not.toHaveBeenCalled();
  });

  it('accepts a clean Critic diagnosis with zero rewrites and exact prose evidence', async () => {
    const { service, records } = createService();
    await service.createChapter('project-1', 'chapter-no-rewrite', {
      ...chapterDto,
      proseReview: {
        cycles: [],
        proseVersions: [chapterDto.contentMd],
        finalCritic: {
          mode: 'DIAGNOSE',
          pass: true,
          severity: 'none',
          issues: [],
        },
        criticalIssuesRemaining: [],
        publicationReady: true,
      },
    });
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          aiProseReview: expect.objectContaining({
            minimumCycles: 0,
            cycles: [],
          }),
        }),
      }),
    );
  });

  it('persists valid world delta and review evidence with the pending chapter proposal', async () => {
    const { service, records } = createService();

    await service.createChapter('project-1', 'chapter-3', chapterDto);

    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          outlineLineage: chapterDto.outlineLineage,
          aiWorldDelta: chapterDto.worldDelta,
          aiProseReview: expect.objectContaining({
            minimumCycles: 0,
            publicationReady: true,
            proseMd5: createHash('md5')
              .update(chapterDto.contentMd)
              .digest('hex'),
          }),
        }),
      }),
    );
  });

  it('saves chapter RAW with optional character evidence and leaves graph ownership intact', async () => {
    const { service, records } = createService();
    const result = await service.createChapter(
      'project-1',
      'chapter-optional-character-evidence',
      {
        ...chapterDto,
        worldDelta: {
          ...chapterDto.worldDelta,
          characters: [{ name: 'Lâm', location: 'Sơn môn' }],
        },
      },
    );
    expect(result).toMatchObject({ status: 'RAW' });
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      4,
    );
    expect(records.createChapterRaw).toHaveBeenCalledTimes(1);
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          chapterGraphNodeId: 'CHAPTER-0004',
          aiWorldDelta: expect.objectContaining({
            characters: [{ name: 'Lâm', location: 'Sơn môn' }],
          }),
        }),
      }),
    );
  });

  it('rejects fabricated worldDelta evidence with a precise path before writing RAW or graph nodes', async () => {
    const { service, records } = createService();
    await expect(
      service.createChapter('project-1', 'chapter-invalid-character-evidence', {
        ...chapterDto,
        worldDelta: {
          ...chapterDto.worldDelta,
          characters: [
            {
              name: 'Lâm',
              relevance: 'appears',
              evidence: ['This evidence was not written in the chapter.'],
            },
          ],
        },
      }),
    ).rejects.toMatchObject({
      response: {
        code: 'VALIDATION_ERROR',
        details: {
          issues: [
            expect.objectContaining({
              field: 'worldDelta.characters[0].evidence',
              character: 'Lâm',
            }),
          ],
        },
      },
    });
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('repairs missing Cloud chapter graph nodes from the synced Draft list before saving AI prose', async () => {
    const { service, records } = createService();

    await service.createChapter(
      'project-1',
      'chapter-graph-preflight',
      chapterDto,
    );

    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      4,
    );
    expect(
      records.reconcileChapterGraphFromDraft.mock.invocationCallOrder[0],
    ).toBeLessThan(records.createChapterRaw.mock.invocationCallOrder[0]);
  });

  it('uses the chapter label, not a segmented manuscript filename suffix, for AI graph preflight', async () => {
    const { service, records } = createService();
    await service.createChapter('project-1', 'chapter-segment-preflight', {
      ...chapterDto,
      chapterId: 'manuscript/drafts/00004_Chuong-4-qua-mon--02.md',
    });
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      4,
    );
  });

  it('continues the author chapter owner linked by chapter number instead of creating an AI duplicate', async () => {
    const { service, records } = createService();
    records.findChapterOwners.mockResolvedValue([
      {
        id: 'author-owner',
        slug: 'chuong-4-qua-mon-abcd1234',
      },
    ]);
    records.getDocument.mockImplementation((_projectId: string, ref: string) =>
      Promise.resolve(
        ref === 'author-owner'
          ? {
              document: {
                id: 'author-owner',
                slug: 'chuong-4-qua-mon-abcd1234',
                document_type: 'CHAPTER',
                sync_revision: 5,
                current_approved_version_id: null,
                approved_revision: 0,
                metadata_json: {
                  sourcePath: 'manuscript/drafts/00004_Chuong-4-qua-mon.md',
                },
              },
              version: {
                id: 'author-working',
                content_json: {},
                status: 'APPROVED',
              },
            }
          : null,
      ),
    );

    await service.createChapter('project-1', 'continue-author-chapter', {
      ...chapterDto,
      baseVersionId: 'author-working',
      baseOwnerRevision: 5,
    });
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'chuong-4-qua-mon-abcd1234',
        baseVersionId: 'author-working',
      }),
    );
  });
});
