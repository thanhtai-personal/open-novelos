import { StoryChapterImportService } from '@server/root/modules/story-workflow/story-chapter-import.service';

describe('StoryChapterImportService', () => {
  it('submits 23 original chapters intact and returns per-source import outcomes', async () => {
    const originals = Array.from({ length: 23 }, (_, index) => ({
      sourceId: `archive/chapter-${index + 1}`,
      chapterNumber: index + 1,
      title: `Chapter ${index + 1}`,
      contentMd: `# Chapter ${index + 1}\nOriginal line ${index + 1}.`,
    }));
    const outcome = {
      importedCount: 23,
      chapters: originals.map((chapter) => ({
        sourceId: chapter.sourceId,
        chapterNumber: chapter.chapterNumber,
        status: 'IMPORTED',
      })),
    };
    const rpc = jest
      .fn()
      .mockResolvedValueOnce({ data: outcome, error: null })
      .mockResolvedValueOnce({ data: { status: 'ACTIVE' }, error: null });
    const service = new StoryChapterImportService({
      createServiceRoleClient: () => ({ rpc }),
    } as never);

    expect(
      await service.import('project-id', 'author-id', { chapters: originals }),
    ).toEqual({
      ...outcome,
      graphStatus: 'CURRENT',
    });
    expect(rpc).toHaveBeenCalledWith('import_story_chapters_from_author', {
      p_project_id: 'project-id',
      p_author_id: 'author-id',
      p_chapters: originals,
    });
    expect(rpc).toHaveBeenCalledWith('rebuild_story_graph_from_cloud', {
      p_project_id: 'project-id',
      p_actor_id: 'author-id',
    });
    expect(originals[22].contentMd).toBe('# Chapter 23\nOriginal line 23.');
  });

  it('does not rebuild or duplicate graph owners for an unchanged import rerun', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: { importedCount: 0, chapters: [{ status: 'UNCHANGED' }] },
      error: null,
    });
    const service = new StoryChapterImportService({
      createServiceRoleClient: () => ({ rpc }),
    } as never);
    expect(
      await service.import('project-id', 'author-id', { chapters: [] }),
    ).toMatchObject({
      importedCount: 0,
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('keeps successful imports when a graph refresh needs retry', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValueOnce({ data: { importedCount: 1 }, error: null })
      .mockResolvedValueOnce({
        data: null,
        error: { message: 'graph unavailable' },
      });
    const service = new StoryChapterImportService({
      createServiceRoleClient: () => ({ rpc }),
    } as never);
    expect(
      await service.import('project-id', 'author-id', { chapters: [] }),
    ).toMatchObject({
      importedCount: 1,
      graphStatus: 'PENDING',
      warnings: [
        { code: 'IMPORTED_CHAPTER_GRAPH_PENDING', severity: 'WARNING' },
      ],
    });
  });
});
