import { StoryChaptersReadService } from '@server/root/modules/story-workflow/story-chapters-read.service';

function planningDocuments(chapters = [1, 2, 3]) {
  const outline = {
    document: {
      id: 'outline-current',
      document_type: 'ARC_OUTLINE',
      metadata_json: {
        sourcePath: 'canon/05-dan-y/current.md',
        sourceAuthority: 'CANON',
      },
    },
    version: {
      id: 'outline-current-v1',
      version_number: 1,
      status: 'APPROVED',
      content_md:
        'Goal: tiến lên. Pressure: bị ép. Turn: biến cố. Choice: lựa chọn. Price: cái giá. Carryover state change: trạng thái đổi.',
      content_json: {
        resolutionLevel: 7,
        outlineSufficiency: {
          readyForChapterMap: true,
          missingResolution: [],
          reasoningSummary: 'Ready for chapter mapping.',
        },
      },
      knowledge_version: 10,
      created_at: '2026-09-23T01:00:00.000Z',
    },
  };
  const chapterMap = {
    document: {
      id: 'chapter-map-current',
      document_type: 'CHAPTER_OUTLINE',
      metadata_json: {
        sourcePath: 'canon/06-danh-sach-chuong/current.md',
        sourceAuthority: 'CANON',
      },
    },
    version: {
      id: 'chapter-map-current-v1',
      version_number: 1,
      status: 'APPROVED',
      content_md: [
        '| Chương | Tiêu đề |',
        '| --- | --- |',
        ...chapters.map((chapter) => `| ${chapter} | Chương ${chapter} |`),
      ].join('\n'),
      content_json: null,
      knowledge_version: 10,
      created_at: '2026-09-23T02:00:00.000Z',
    },
  };
  return [outline, chapterMap];
}

function chapter(id: string, chapterNumber: number, status = 'PUBLISHED') {
  return {
    document: {
      id,
      slug: id,
      title: `Chương ${chapterNumber}`,
      current_active_version_id: `${id}-v1`,
      metadata_json: {
        chapterNumber,
        sourcePath: `chapters/${id}.md`,
      },
    },
    version: {
      id: `${id}-v1`,
      version_number: 1,
      status,
    },
  };
}

function chapterPageRows(
  chapters: ReturnType<typeof chapter>[],
  page = 1,
  pageSize = 20,
) {
  const ordered = [...chapters].sort(
    (left, right) =>
      Number(left.document.metadata_json.chapterNumber) -
      Number(right.document.metadata_json.chapterNumber),
  );
  return {
    rows: ordered
      .slice((page - 1) * pageSize, page * pageSize)
      .map(({ document }) => ({
        id: document.id,
        slug: document.slug,
        title: document.title,
        metadata_json: document.metadata_json,
        chapter_number: document.metadata_json.chapterNumber,
      })),
    total: ordered.length,
  };
}

describe('StoryChaptersReadService', () => {
  it('returns paginated chapter metadata without prose bodies', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 7,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const chapters = {
      pageCurrent: jest
        .fn()
        .mockImplementation(
          (
            _project: string,
            _numbers: number[],
            options: { page?: number; pageSize?: number },
          ) =>
            Promise.resolve(
              chapterPageRows(
                [
                  chapter('chapter-3', 3),
                  chapter('chapter-1', 1),
                  chapter('chapter-2', 2),
                ],
                options.page,
                options.pageSize,
              ),
            ),
        ),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue(planningDocuments()),
    };
    const service = new StoryChaptersReadService(
      projects as never,
      chapters as never,
      records as never,
    );

    const result = await service.list('project-1', {
      page: 1,
      pageSize: 2,
      sortOrder: 'asc',
    });

    expect(result).toMatchObject({
      knowledgeVersion: 'kv_7',
      page: 1,
      pageSize: 2,
      total: 3,
      totalPages: 2,
      hasNext: true,
      pagination: {
        page: 1,
        pageSize: 2,
        total: 3,
        totalPages: 2,
        hasNext: true,
      },
    });
    expect(result.items.map((item) => item.chapterNumber)).toEqual([1, 2]);
    expect(result.items[0]).toEqual({
      id: 'chapter-1',
      slug: 'chapter-1',
      title: 'Chương 1',
      sourcePath: 'chapters/chapter-1.md',
      chapterNumber: 1,
    });
    expect(JSON.stringify(result)).not.toContain('contentMd');
    expect(JSON.stringify(result)).not.toContain('content_md');
  });

  it('ignores legacy version status and returns all chapter owners before pagination', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 9,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const chapters = {
      pageCurrent: jest
        .fn()
        .mockImplementation(
          (
            _project: string,
            _numbers: number[],
            options: { page?: number; pageSize?: number },
          ) =>
            Promise.resolve(
              chapterPageRows(
                [
                  chapter('chapter-1', 1, 'DRAFT'),
                  chapter('chapter-2', 2, 'APPROVED'),
                  chapter('chapter-3', 3, 'APPROVED'),
                ],
                options.page,
                options.pageSize,
              ),
            ),
        ),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue(planningDocuments()),
    };
    const service = new StoryChaptersReadService(
      projects as never,
      chapters as never,
      records as never,
    );

    const result = await service.list('project-1', {
      status: 'approved',
      page: 1,
      pageSize: 20,
    });

    expect(result.total).toBe(3);
    expect(result.items.map((item) => item.id)).toEqual([
      'chapter-1',
      'chapter-2',
      'chapter-3',
    ]);
    expect(
      result.items.every((item) => !('version' in item) && !('status' in item)),
    ).toBe(true);
    expect(chapters.pageCurrent).toHaveBeenCalledWith('project-1', [1, 2, 3], {
      page: 1,
      pageSize: 20,
      sortOrder: undefined,
    });
  });
  it('returns LV0 instead of projecting historical manuscript as the CURRENT chapter list', async () => {
    const projects = {
      resolve: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 12,
      }),
      auditGpt: jest.fn().mockResolvedValue(undefined),
    };
    const chapters = {
      pageCurrent: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
      pageImported: jest.fn().mockResolvedValue({ rows: [], total: 0 }),
    };
    const records = {
      listActiveDocuments: jest.fn().mockResolvedValue([
        {
          document: {
            id: 'chapter-readme',
            document_type: 'CHAPTER_OUTLINE',
            metadata_json: {
              sourcePath: 'canon/06-danh-sach-chuong/README.md',
              sourceAuthority: 'CANON',
            },
          },
          version: {
            id: 'chapter-readme-v1',
            version_number: 1,
            status: 'APPROVED',
            content_md: '# README',
            content_json: null,
          },
        },
      ]),
    };
    const service = new StoryChaptersReadService(
      projects as never,
      chapters as never,
      records as never,
    );

    const result = await service.list('project-1', {
      page: 1,
      pageSize: 20,
    });

    expect(result.total).toBe(0);
    expect(result.items).toEqual([]);
    expect(result.chapterization).toEqual({
      level: 'LV0',
      status: 'UNCHAPTERIZED',
    });
    expect(chapters.pageCurrent).not.toHaveBeenCalled();
    expect(chapters.pageImported).toHaveBeenCalled();
    expect(records.listActiveDocuments).toHaveBeenCalledWith('project-1', {
      documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
  });
});
