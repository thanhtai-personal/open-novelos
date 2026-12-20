import { StoryQueryGraphqlService } from '@server/root/modules/story-query-graphql/story-query-graphql.service';

describe('GraphQL approved chapter content projection', () => {
  const originalFlag = process.env.MCP_GRAPHQL_READ_ENABLED;
  const user = { id: 'admin-1', role: 'admin', status: 'active' };
  beforeEach(() => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
  });
  afterEach(() => {
    if (originalFlag === undefined) delete process.env.MCP_GRAPHQL_READ_ENABLED;
    else process.env.MCP_GRAPHQL_READ_ENABLED = originalFlag;
  });
  const owner = {
    id: 'd0ad992f-0699-5ca5-8576-82b777d32583',
    document_type: 'CHAPTER',
    title: 'Chapter 1',
    approved_revision: 7,
    sync_revision: 8,
    current_approved_version_id: 'fcd857e9-5097-5b89-802e-e23bac131e63',
    metadata_json: {},
  };
  const approved = {
    id: owner.current_approved_version_id,
    version_kind: 'APPROVED',
    status: 'APPROVED',
  };
  function fixture(override?: {
    owner?: typeof owner;
    version?: typeof approved;
  }) {
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 12,
      }),
    };
    const records = {
      getCreativeChapter: jest.fn().mockResolvedValue(null),
      getDocument: jest.fn().mockResolvedValue({
        document: override?.owner ?? owner,
        version: override?.version ?? approved,
      }),
      readDocumentPage: jest.fn().mockResolvedValue({
        versionId: approved.id,
        ownerRevision: 7,
        requiresVisibilityFiltering: false,
        contentPage: 'Hello',
        totalChars: 200,
        nextOffset: 100,
      }),
    };
    return {
      projects,
      records,
      service: new StoryQueryGraphqlService(
        projects as never,
        {} as never,
        {} as never,
        records as never,
      ),
    };
  }
  it('deduplicates identical document owner reads across GraphQL aliases', async () => {
    const { service, records } = fixture();
    const result = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document:
        'query Q { story { first:document(id:"chapter-1",branch:APPROVED) { title } second:document(id:"chapter-1",branch:APPROVED) { versionId } } }',
    });
    expect(result.data).toEqual({
      story: {
        first: { title: 'Chapter 1' },
        second: { versionId: approved.id },
      },
    });
    expect(records.getDocument).toHaveBeenCalledTimes(1);
    expect(records.readDocumentPage).not.toHaveBeenCalled();
  });

  it('deduplicates repeated excerpts within one request while revalidating authority', async () => {
    const { service, records } = fixture();
    const result = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document:
        'query Q { story { document(id:"chapter-1",branch:APPROVED) { first:excerpt(offset:12,maxChars:20) { text } second:excerpt(offset:12,maxChars:20) { truncated } } } }',
    });
    expect(result.data).toEqual({
      story: {
        document: {
          first: { text: 'Hello' },
          second: { truncated: true },
        },
      },
    });
    expect(records.readDocumentPage).toHaveBeenCalledTimes(1);
    // Initial owner lookup + one fresh approved-version check for the RPC.
    expect(records.getDocument).toHaveBeenCalledTimes(2);
  });

  it('reads only approved metadata if excerpt was not selected', async () => {
    const { service, records, projects } = fixture();
    const response = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document:
        'query Q { story { document(id:"chapter-1",branch:APPROVED) { title versionId status } } }',
    });
    expect(response.data).toEqual({
      story: {
        document: {
          title: 'Chapter 1',
          versionId: approved.id,
          status: 'APPROVED',
        },
      },
    });
    expect(records.getDocument).toHaveBeenCalledWith(
      'project-1',
      'chapter-1',
      false,
      false,
      'APPROVED',
    );
    expect(records.readDocumentPage).not.toHaveBeenCalled();
    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'admin-1',
      'project-1',
      false,
    );
  });
  it('loads only a bounded page on demand and respects approved revision', async () => {
    const { service, records } = fixture();
    const result = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document:
        'query Q { story { document(id:"chapter-1",branch:APPROVED) { excerpt(offset:12,maxChars:20) { text nextOffset truncated } } } }',
    });
    expect(result.data).toEqual({
      story: {
        document: {
          excerpt: {
            text: 'Hello',
            nextOffset: 100,
            truncated: true,
          },
        },
      },
    });
    expect(records.readDocumentPage).toHaveBeenCalledWith(
      'project-1',
      approved.id,
      'MARKDOWN',
      12,
      20,
    );
  });
  it('never substitutes RAW for an unavailable APPROVED version', async () => {
    const { service, records } = fixture({
      owner: { ...owner, current_approved_version_id: null } as never,
      version: { id: 'raw-version', version_kind: 'RAW', status: 'RAW' },
    });
    const result = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document:
        'query Q { story { document(id:"chapter-1",branch:APPROVED) { title excerpt { text } } } }',
    });
    expect(result.data).toEqual({ story: { document: null } });
    expect(records.readDocumentPage).not.toHaveBeenCalled();
  });
  it.each([
    ['PUBLIC', 'public-version', 'PUBLISHED', false],
    ['EDIT', 'edit-version', 'DRAFT', true],
    ['RAW', 'raw-version', 'RAW', true],
  ] as const)(
    'resolves CURRENT to %s with its source identity',
    async (branch, versionId, status, provisional) => {
      const { service, records } = fixture();
      records.getCreativeChapter = jest.fn().mockResolvedValue({
        document: { ...owner, metadata_json: { chapterNumber: 1 } },
        version: { id: versionId, version_kind: branch, status },
        source: { branch, versionId, provisional },
      });
      const response = await service.execute({
        user: user as never,
        projectId: 'project-1',
        document:
          'query Q { story { document(id:"chapter-1") { chapterNumber sourceBranch versionId provisional activePublic } } }',
      });
      expect(response.data).toEqual({
        story: {
          document: {
            chapterNumber: 1,
            sourceBranch: branch,
            versionId,
            provisional,
            activePublic: branch === 'PUBLIC',
          },
        },
      });
      expect(records.getCreativeChapter).toHaveBeenCalledWith(
        'project-1',
        'chapter-1',
        false,
      );
      expect(records.getDocument).not.toHaveBeenCalled();
    },
  );
  it('returns no CURRENT content rather than falling back to a legacy approved copy', async () => {
    const { service, records } = fixture();
    const response = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document: 'query Q { story { document(id:"chapter-1") { versionId } } }',
    });
    expect(response.data).toEqual({ story: { document: null } });
    expect(records.getDocument).not.toHaveBeenCalled();
  });
  it('reads a CURRENT PUBLIC excerpt only while that snapshot remains selected', async () => {
    const { service, records } = fixture();
    const current = {
      document: { ...owner, metadata_json: { chapterNumber: 1 } },
      version: {
        id: 'public-v1',
        version_kind: 'PUBLIC',
        status: 'PUBLISHED',
        updated_at: '2026-10-17T00:00:00Z',
      },
      source: { branch: 'PUBLIC', versionId: 'public-v1', provisional: false },
    };
    records.getCreativeChapter.mockResolvedValue(current);
    records.readDocumentPage.mockResolvedValue({
      versionId: 'public-v1',
      ownerRevision: owner.sync_revision,
      requiresVisibilityFiltering: false,
      contentPage: 'PUBLIC prose',
      nextOffset: null,
    });

    const response = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document:
        'query Q { story { document(id:"chapter-1") { excerpt { text } } } }',
    });
    expect(response.data).toEqual({
      story: { document: { excerpt: { text: 'PUBLIC prose' } } },
    });
    expect(records.getCreativeChapter).toHaveBeenCalledTimes(2);
  });
  it('rejects a CURRENT excerpt if the active source changes during paging', async () => {
    const { service, records } = fixture();
    const current = {
      document: owner,
      version: {
        id: 'public-v1',
        version_kind: 'PUBLIC',
        status: 'PUBLISHED',
        updated_at: '2026-10-17T00:00:00Z',
      },
      source: { branch: 'PUBLIC', versionId: 'public-v1', provisional: false },
    };
    records.getCreativeChapter
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce({
        ...current,
        version: { ...current.version, id: 'public-v2' },
        source: { ...current.source, versionId: 'public-v2' },
      });
    records.readDocumentPage.mockResolvedValue({
      versionId: 'public-v1',
      ownerRevision: owner.sync_revision,
      requiresVisibilityFiltering: false,
      contentPage: 'Old prose',
      nextOffset: null,
    });

    await expect(
      service.execute({
        user: user as never,
        projectId: 'project-1',
        document:
          'query Q { story { document(id:"chapter-1") { excerpt { text } } } }',
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_FAILED');
  });
  it('rejects a CURRENT EDIT excerpt if its content changes in place', async () => {
    const { service, records } = fixture();
    const current = {
      document: owner,
      version: {
        id: 'edit-v1',
        version_kind: 'EDIT',
        status: 'DRAFT',
        updated_at: '2026-10-17T00:00:00Z',
      },
      source: { branch: 'EDIT', versionId: 'edit-v1', provisional: true },
    };
    records.getCreativeChapter
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce({
        ...current,
        version: { ...current.version, updated_at: '2026-10-17T00:01:00Z' },
      });
    records.readDocumentPage.mockResolvedValue({
      versionId: 'edit-v1',
      ownerRevision: owner.sync_revision,
      requiresVisibilityFiltering: false,
      contentPage: 'Old edit',
      nextOffset: null,
    });

    await expect(
      service.execute({
        user: user as never,
        projectId: 'project-1',
        document:
          'query Q { story { document(id:"chapter-1") { excerpt { text } } } }',
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_FAILED');
  });
  it('blocks author-only context instead of returning unfiltered prose', async () => {
    const { service, records } = fixture();
    records.readDocumentPage.mockResolvedValue({
      versionId: approved.id,
      ownerRevision: 7,
      contentPage: 'private',
      requiresVisibilityFiltering: true,
      nextOffset: null,
    });
    await expect(
      service.execute({
        user: user as never,
        projectId: 'project-1',
        document:
          'query Q { story { document(id:"chapter-1",branch:APPROVED) { excerpt { text } } } }',
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_FAILED');
  });
  it('detects a changed approved owner revision while reading a page', async () => {
    const { service, records } = fixture();
    records.readDocumentPage.mockResolvedValue({
      versionId: approved.id,
      ownerRevision: 8,
      contentPage: 'stale',
      requiresVisibilityFiltering: false,
      nextOffset: null,
    });
    await expect(
      service.execute({
        user: user as never,
        projectId: 'project-1',
        document:
          'query Q { story { document(id:"chapter-1",branch:APPROVED) { excerpt { text } } } }',
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_FAILED');
  });
  it('rejects oversized offset and excerpt arguments before reading a record', async () => {
    const { service, records } = fixture();
    for (const query of [
      'query Q { story { document(id:"chapter-1",branch:APPROVED) { excerpt(maxChars:5001) { text } } } }',
      'query Q { story { document(id:"chapter-1") { excerpt(offset:1000001) { text } } } }',
    ]) {
      await expect(
        service.execute({
          user: user as never,
          projectId: 'project-1',
          document: query,
        }),
      ).rejects.toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    }
    expect(records.getDocument).not.toHaveBeenCalled();
  });
});
