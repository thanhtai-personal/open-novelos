import {
  createService,
  chapterDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';
import type { ActiveDocuments } from '@server/root/modules/story-workflow/story-world-state-projection.util';

describe('StoryProposalsService AI chapter workflow guards', () => {
  it('creates the new chapter slug from chapter number and Vietnamese title', async () => {
    const { service, records } = createService();
    await service.createChapter('project-1', 'chapter-title-slug', {
      ...chapterDto,
      chapterId: '4',
      title: 'Chương 4 — Bàn tay sau màn hình',
    });
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'chuong-4-ban-tay-sau-man-hinh',
        metadata: expect.objectContaining({ chapterNumber: 4 }),
      }),
    );
  });

  it('uses a stable placeholder when a chapter title has no slug letters', async () => {
    const { service, records } = createService();
    await service.createChapter('project-1', 'chapter-empty-title-slug', {
      ...chapterDto,
      chapterId: '4',
      title: 'Chương 4 — !!!',
    });
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'chuong-4-chua-co-tieu-de' }),
    );
  });

  it('keeps a chapter title that does not repeat the chapter number', async () => {
    const { service, records } = createService();
    await service.createChapter('project-1', 'chapter-unnumbered-title-slug', {
      ...chapterDto,
      chapterId: 'chapter-4',
      title: 'Đạo quả thuộc về ai?',
    });
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({ slug: 'chuong-4-dao-qua-thuoc-ve-ai' }),
    );
  });

  it('writes Chương 001 RAW against its existing approved six-chapter map without rewriting the map', async () => {
    const { service, records } = createService();
    const documents = await records.listActiveDocuments();
    const map = documents.find(
      (row: ActiveDocuments[number]) =>
        row.document.document_type === 'CHAPTER_OUTLINE',
    );
    expect(map).toBeDefined();
    map.version.content_json.chapters = Array.from(
      { length: 6 },
      (_, index) => ({
        chapterNumber: index + 1,
        outlineUnitStableIds: [`demo-chapter-s1-00${index + 1}`],
      }),
    );
    map.version.content_json.outlineUnits = Array.from(
      { length: 6 },
      (_, index) => ({
        stableId: `demo-chapter-s1-00${index + 1}`,
        chapterNumber: index + 1,
        type: 'chapter',
        order: index + 1,
        title: `Chương ${index + 1}`,
      }),
    );
    records.listActiveDocuments.mockResolvedValue(documents);

    const result = await service.createChapter(
      'project-1',
      'six-chapter-approved-map-raw-ch001',
      {
        ...chapterDto,
        chapterId: 'chapter-001',
        title: 'Chương 001 — Bàn tay sau màn hình',
        outlineLineage: {
          level1: ['l1-root'],
          level2: ['demo-chapter-s1-001'],
        },
      },
    );

    expect(result).toMatchObject({ status: 'RAW' });
    expect(result).not.toHaveProperty('authorApprovalRequired');
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledTimes(1);
    expect(records.reconcileChapterGraphFromDraft).toHaveBeenCalledWith(
      'project-1',
      1,
    );
    expect(records.createChapterRaw).toHaveBeenCalledTimes(1);
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        slug: 'chuong-1-ban-tay-sau-man-hinh',
        metadata: expect.objectContaining({ chapterNumber: 1 }),
        contentJson: expect.objectContaining({
          outlineLineage: {
            level1: ['l1-root'],
            level2: ['demo-chapter-s1-001'],
          },
          chapterGraphNodeId: 'CHAPTER-0001',
        }),
      }),
    );
    expect(
      records.reconcileChapterGraphFromDraft.mock.invocationCallOrder[0],
    ).toBeLessThan(records.createChapterRaw.mock.invocationCallOrder[0]);
    expect(records.createDocumentProposal).not.toHaveBeenCalled();
    expect(map.version.content_json.outlineUnits[0].stableId).toBe(
      'demo-chapter-s1-001',
    );
  });

  it('saves an author-directed RAW when creative prerequisites are explicitly skipped', async () => {
    const { service, records, worldState } = createService();
    worldState.assertAiCanWriteChapter.mockRejectedValue(
      new Error('world state behind'),
    );

    const result = await service.createChapter(
      'project-1',
      'author-directed-chapter',
      {
        ...chapterDto,
        worldDelta: undefined,
        proseReview: undefined,
        outlineLineage: undefined,
        authorDirection: {
          mode: 'AUTHOR_DIRECTED',
          authorInstruction:
            'Viết chương ngay, bỏ qua các bước chuẩn bị và hậu kiểm.',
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
      } as never,
    );

    expect(result).toMatchObject({ status: 'RAW' });
    expect(worldState.assertAiCanWriteChapter).not.toHaveBeenCalled();
    expect(records.reconcileChapterGraphFromDraft).not.toHaveBeenCalled();
    expect(records.createChapterRaw).toHaveBeenCalledWith(
      expect.objectContaining({
        contentJson: expect.objectContaining({
          aiCreativeWorkflow: expect.objectContaining({
            mode: 'AUTHOR_DIRECTED',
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
            continuityStatus: 'UNVERIFIED',
          }),
        }),
      }),
    );
  });
});
