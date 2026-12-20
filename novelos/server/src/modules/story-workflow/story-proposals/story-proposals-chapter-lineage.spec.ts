import {
  createService,
  chapterDto,
} from '@server/root/modules/story-workflow/story-proposals/story-proposals-test-helpers';
import type { ActiveDocuments } from '@server/root/modules/story-workflow/story-world-state-projection.util';

describe('StoryProposalsService AI chapter workflow guards', () => {
  it('rejects a malformed creative waiver before writing RAW', async () => {
    const { service, records } = createService();
    await expect(
      service.createChapter('project-1', 'invalid-waiver', {
        ...chapterDto,
        authorDirection: {
          mode: 'AUTHOR_DIRECTED',
          authorInstruction: '',
          skippedSteps: ['SKILLS'],
        },
      }),
    ).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('rejects AI chapter prose without explicit approved outline lineage', async () => {
    const { service, records } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-no-lineage', {
        ...chapterDto,
        outlineLineage: undefined,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
      }),
    });

    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('rejects chapter lineage that does not resolve to a current approved outline node', async () => {
    const { service, records } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-stale-lineage', {
        ...chapterDto,
        outlineLineage: {
          level1: ['retired-root'],
          level2: ['chapter-4-beat'],
        },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
        details: expect.objectContaining({
          stableId: 'retired-root',
          matches: 0,
        }),
      }),
    });

    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('rejects lineage that omits the current chapter-map owner', async () => {
    const { service, records } = createService();

    await expect(
      service.createChapter('project-1', 'chapter-without-map-lineage', {
        ...chapterDto,
        outlineLineage: { level1: ['l1-root'] },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
        details: expect.objectContaining({ targetChapter: 4 }),
      }),
    });

    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('rejects a chapter lineage linked to another chapter in the same map', async () => {
    const { service, records } = createService();
    const documents = await records.listActiveDocuments();
    const map = documents.find(
      (row: ActiveDocuments[number]) => row.document.id === 'chapter-map',
    );
    map.version.content_json.chapters = [
      { chapterNumber: 4 },
      { chapterNumber: 5 },
    ];
    map.version.content_json.outlineUnits = [
      {
        stableId: 'chapter-4-beat',
        type: 'chapter',
        title: 'Chapter 4',
        order: 1,
        chapterNumber: 4,
      },
      {
        stableId: 'chapter-5-beat',
        type: 'chapter',
        title: 'Chapter 5',
        order: 2,
        chapterNumber: 5,
      },
    ];
    records.listActiveDocuments.mockResolvedValue(documents);

    await expect(
      service.createChapter('project-1', 'chapter-wrong-map-unit', {
        ...chapterDto,
        outlineLineage: { level1: ['l1-root'], level2: ['chapter-5-beat'] },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
      }),
    });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('rejects another chapter node even when the target chapter node is also present', async () => {
    const { service, records } = createService();
    const documents = await records.listActiveDocuments();
    const map = documents.find(
      (row: ActiveDocuments[number]) => row.document.id === 'chapter-map',
    );
    map.version.content_json.chapters = [
      { chapterNumber: 4 },
      { chapterNumber: 5 },
    ];
    map.version.content_json.outlineUnits = [
      {
        stableId: 'chapter-4-beat',
        type: 'chapter',
        title: 'Chapter 4',
        order: 1,
        chapterNumber: 4,
      },
      {
        stableId: 'chapter-5-beat',
        type: 'chapter',
        title: 'Chapter 5',
        order: 2,
        chapterNumber: 5,
      },
    ];
    records.listActiveDocuments.mockResolvedValue(documents);

    await expect(
      service.createChapter('project-1', 'chapter-mixed-map-units', {
        ...chapterDto,
        outlineLineage: {
          level1: ['l1-root'],
          level2: ['chapter-4-beat', 'chapter-5-beat'],
        },
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
        details: expect.objectContaining({
          targetChapter: 4,
          stableId: 'chapter-5-beat',
        }),
      }),
    });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });

  it('accepts lineage explicitly bound to the requested chapter in a shared map', async () => {
    const { service, records } = createService();
    const documents = await records.listActiveDocuments();
    const map = documents.find(
      (row: ActiveDocuments[number]) => row.document.id === 'chapter-map',
    );
    map.version.content_json.chapters = [
      { chapterNumber: 4, outlineUnitStableIds: ['chapter-4-beat'] },
      { chapterNumber: 5, outlineUnitStableIds: ['chapter-5-beat'] },
    ];
    map.version.content_json.outlineUnits = [
      {
        stableId: 'chapter-4-beat',
        type: 'chapter',
        title: 'Chapter 4',
        order: 1,
      },
      {
        stableId: 'chapter-5-beat',
        type: 'chapter',
        title: 'Chapter 5',
        order: 2,
      },
    ];
    records.listActiveDocuments.mockResolvedValue(documents);

    await expect(
      service.createChapter('project-1', 'chapter-right-map-unit', chapterDto),
    ).resolves.toMatchObject({ status: 'RAW' });
    expect(records.createChapterRaw).toHaveBeenCalledTimes(1);
  });

  it('stops AI prose when two current approved chapter maps both claim the same chapter', async () => {
    const { service, records } = createService();
    const documents = await records.listActiveDocuments();
    const map = documents.find(
      (row: ActiveDocuments[number]) => row.document.id === 'chapter-map',
    );
    documents.push({
      document: {
        ...map.document,
        id: 'chapter-map-alternative',
        slug: 'chapter-map-alternative',
      },
      version: {
        ...map.version,
        id: 'chapter-map-alternative-version',
        content_json: {
          ...map.version.content_json,
          outlineUnits: [
            {
              stableId: 'alternative-chapter-4-beat',
              type: 'chapter',
              title: 'Alternative',
              order: 1,
            },
          ],
        },
      },
    });
    records.listActiveDocuments.mockResolvedValue(documents);

    await expect(
      service.createChapter(
        'project-1',
        'ambiguous-chapter-map-owner',
        chapterDto,
      ),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'INVALID_CHAPTER_OUTLINE_LINEAGE',
        details: expect.objectContaining({
          targetChapter: 4,
          mapOwnerIds: ['chapter-map', 'chapter-map-alternative'],
        }),
      }),
    });
    expect(records.createChapterRaw).not.toHaveBeenCalled();
  });
});
