import { ConflictException, NotFoundException } from '@nestjs/common';
import { PublisherBridgeService } from '@server/root/modules/story-workflow/publisher-bridge.service';

function planningDocuments(chapters = [1, 2]) {
  return [
    {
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
          outlineDepth: 2,
          resolutionLevel: 1,
          outlineSufficiency: {
            readyForChapterMap: true,
            missingResolution: [],
            reasoningSummary: 'The current outline is ready for a chapter map.',
          },
        },
      },
    },
    {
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
      },
    },
  ];
}

function chapter(
  id: string,
  number: number,
  content = `Nội dung chương ${number}`,
) {
  return {
    document: {
      id,
      slug: id,
      document_type: 'CHAPTER',
      title: `Chương ${number}`,
      current_active_version_id: `${id}-v1`,
      current_public_version_id: `${id}-v1`,
      metadata_json: {
        chapterNumber: number,
        sourcePath: `chapters/${id}.md`,
      },
    },
    version: {
      id: `${id}-v1`,
      version_number: 1,
      status: 'PUBLISHED',
      version_kind: 'PUBLIC',
      content_md: content,
      content_json: null,
    },
  };
}

function createService(
  activeDocuments = planningDocuments(),
  publishedChapterRows: ReturnType<typeof chapter>[] | null = null,
) {
  const openIds = {
    authenticate: jest.fn().mockResolvedValue({
      credentialId: 'credential-1',
      openId: 'oid_test',
      projectId: 'project-1',
      userId: 'author-1',
    }),
  };
  const projects = {
    resolveForUser: jest.fn().mockResolvedValue({
      id: 'project-1',
      slug: 'project-one',
      name: 'Project One',
    }),
  };
  const chapterRows = [chapter('chapter-1', 1), chapter('chapter-2', 2)];
  const publishedRows = publishedChapterRows ?? chapterRows;
  const chapters = {
    listActive: jest.fn().mockResolvedValue(chapterRows),
    listPublished: jest.fn().mockResolvedValue(publishedRows),
  };
  const records = {
    listActiveDocuments: jest.fn().mockResolvedValue(activeDocuments),
    getDocument: jest.fn((_projectId: string, documentId: string) =>
      Promise.resolve(
        chapterRows.find((row) => row.document.id === documentId) ?? null,
      ),
    ),
    getPublishedChapter: jest.fn((_projectId: string, documentId: string) =>
      Promise.resolve(
        publishedRows.find((row) => row.document.id === documentId) ?? null,
      ),
    ),
  };
  const service = new PublisherBridgeService(
    openIds as never,
    projects as never,
    chapters as never,
    records as never,
  );
  return { service, openIds, projects, chapters, records };
}

describe('PublisherBridgeService', () => {
  it('resolves the publisher session from the GPT Open ID token', async () => {
    const { service, openIds, projects } = createService();

    const result = await service.session('Bearer novelos_gpt_test');

    expect(openIds.authenticate).toHaveBeenCalledWith('novelos_gpt_test');
    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'author-1',
      'project-1',
      false,
    );
    expect(result).toEqual({
      openId: 'oid_test',
      project: {
        id: 'project-1',
        slug: 'project-one',
        name: 'Project One',
      },
    });
  });

  it('reads only a chapter in the CURRENT chapter map from token project scope', async () => {
    const { service } = createService();

    const result = await service.chapter('Bearer novelos_gpt_test', {
      chapterNumber: 2,
    });

    expect(result).toMatchObject({
      project: {
        id: 'project-1',
        slug: 'project-one',
        name: 'Project One',
      },
      chapter: {
        id: 'chapter-2',
        title: 'Chương 2',
        chapterNumber: 2,
        version: 1,
        status: 'PUBLISHED',
      },
      content: 'Nội dung chương 2',
    });
  });

  it('does not expose a chapter with no ACTIVE PUBLIC snapshot', async () => {
    const { service, records } = createService(planningDocuments(), []);

    await expect(
      service.chapter('Bearer novelos_gpt_test', { chapterNumber: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(records.getDocument).not.toHaveBeenCalled();
  });

  it('rejects ambiguous published chapter numbers instead of selecting another owner', async () => {
    const { service, records } = createService(planningDocuments(), [
      chapter('chapter-1', 1),
      chapter('another-chapter-1', 1),
    ]);

    await expect(
      service.chapter('Bearer novelos_gpt_test', { chapterNumber: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(records.getPublishedChapter).not.toHaveBeenCalled();
  });

  it('does not revive historical chapters when the token project is LV0', async () => {
    const { service, chapters, records } = createService([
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
    ]);

    await expect(
      service.chapter('Bearer novelos_gpt_test', { chapterNumber: 1 }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(records.listActiveDocuments).toHaveBeenCalledWith('project-1', {
      documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
    expect(chapters.listActive).not.toHaveBeenCalled();
  });
});
