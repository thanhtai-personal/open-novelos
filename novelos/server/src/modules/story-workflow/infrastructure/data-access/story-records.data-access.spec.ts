import {
  documentProposalOwnerRevision,
  StoryRecordsDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';

/** Chainable Supabase query-builder mock; only the methods a test uses. */
interface SupabaseQueryMock {
  select?: jest.Mock;
  eq: jest.Mock;
  is?: jest.Mock;
  not?: jest.Mock;
  neq?: jest.Mock;
  or?: jest.Mock;
  order?: jest.Mock;
  in?: jest.Mock;
  limit?: jest.Mock;
  range?: jest.Mock;
  maybeSingle?: jest.Mock;
}

describe('StoryRecordsDataAccess chapter branches', () => {
  it('reads only the exact ACTIVE PUBLIC chapter snapshot', async () => {
    const owner = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: 'chapter-1', current_public_version_id: 'public-v1' },
        error: null,
      }),
    };
    const version = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'public-v1',
          document_id: 'chapter-1',
          version_kind: 'PUBLIC',
          status: 'PUBLISHED',
          content_md: 'Published prose',
        },
        error: null,
      }),
    };
    const from = jest.fn((table: string) =>
      table === 'story_documents' ? owner : version,
    );
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const result = await access.getPublishedChapter('project-1', 'chapter-1');

    expect(owner.eq).toHaveBeenCalledWith('project_id', 'project-1');
    expect(owner.eq).toHaveBeenCalledWith('document_type', 'CHAPTER');
    expect(version.eq).toHaveBeenCalledWith('id', 'public-v1');
    expect(version.eq).toHaveBeenCalledWith('document_id', 'chapter-1');
    expect(version.eq).toHaveBeenCalledWith('version_kind', 'PUBLIC');
    expect(version.eq).toHaveBeenCalledWith('status', 'PUBLISHED');
    expect(result?.version.content_md).toBe('Published prose');
  });

  it('does not read any version when a chapter has no ACTIVE PUBLIC pointer', async () => {
    const from = jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: 'chapter-1', current_public_version_id: null },
        error: null,
      }),
    }));
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      access.getPublishedChapter('project-1', 'chapter-1'),
    ).resolves.toBeNull();
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('requires a synced Draft when reconciling graph for author Working continuation', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: { repaired: false }, error: null });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);

    await access.reconcileChapterGraphFromDraft('project-1', 4, true);
    expect(rpc).toHaveBeenCalledWith(
      'reconcile_ai_author_chapter_graph_from_draft',
      {
        p_project_id: 'project-1',
        p_target_chapter: 4,
      },
    );
  });

  it('uses the Working owner revision when AI explicitly continues author Working', () => {
    const document = {
      document_type: 'CHAPTER',
      current_approved_version_id: 'approved-version',
      approved_revision: 3,
      sync_revision: 12,
    };
    expect(
      documentProposalOwnerRevision(document as never, 'approved-version'),
    ).toBe(3);
    expect(
      documentProposalOwnerRevision(document as never, 'author-working'),
    ).toBe(12);
  });
  it('finds chapter owners by exact chapter identity across author source paths and AI slugs', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'author-owner',
            slug: 'qua-mon-abcd1234',
            metadata_json: {
              sourcePath: 'manuscript/drafts/00004_Chuong-4-qua-mon--02.md',
            },
          },
          { id: 'ai-owner', slug: 'chapter-4', metadata_json: {} },
          { id: 'other-owner', slug: 'chapter-40', metadata_json: {} },
        ],
        error: null,
      }),
    };
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    expect(await access.findChapterOwners('project-1', 4)).toEqual([
      { id: 'author-owner', slug: 'qua-mon-abcd1234' },
      { id: 'ai-owner', slug: 'chapter-4' },
    ]);
  });

  it('includes version kind in document history rows', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockResolvedValue({
        data: [{ id: 'raw-version', version_kind: 'RAW', status: 'RAW' }],
        error: null,
      }),
    };
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    const versions = await access.listDocumentVersions('chapter-document');

    expect(query.select).toHaveBeenCalledWith(
      expect.stringContaining('version_kind'),
    );
    expect(versions[0].version_kind).toBe('RAW');
  });

  it('finds a Raw-only chapter owner for version history without exposing Raw as CURRENT', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'chapter-document',
          document_type: 'CHAPTER',
          current_raw_version_id: 'raw-version',
        },
        error: null,
      }),
    };
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    const owner = await access.getDocumentOwnerById(
      'project-1',
      'chapter-document',
    );

    expect(owner?.id).toBe('chapter-document');
    expect(query.eq).toHaveBeenCalledWith('project_id', 'project-1');
    expect(query.eq).toHaveBeenCalledWith('id', 'chapter-document');
  });

  it('reads a RAW-only chapter through the creative source resolver', async () => {
    const owner = {
      id: 'chapter-document',
      document_type: 'CHAPTER',
      current_raw_version_id: 'raw-version',
      current_public_version_id: null,
      current_active_version_id: null,
      current_approved_version_id: null,
      metadata_json: { chapterNumber: 4 },
    };
    const raw = {
      id: 'raw-version',
      document_id: owner.id,
      version_kind: 'RAW',
      status: 'RAW',
      version_number: 2,
      content_md: 'AI draft for chapter 4',
      content_json: null,
    };
    const from = jest.fn((table: string) => {
      const filters = new Map<string, string>();
      const query: SupabaseQueryMock = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn((column: string, value: string) => {
          filters.set(column, value);
          return query;
        }),
        is: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({ data: [raw], error: null }),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
        maybeSingle: jest.fn(() =>
          Promise.resolve({
            data:
              table === 'story_documents'
                ? owner
                : filters.get('id') === raw.id
                  ? raw
                  : null,
            error: null,
          }),
        ),
      };
      return query;
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const result = await access.getCreativeChapter('project-1', owner.id);

    expect(result).toMatchObject({
      document: { id: owner.id },
      version: { id: raw.id, content_md: raw.content_md },
      source: { branch: 'RAW', provisional: true, versionId: raw.id },
    });
    expect(from).toHaveBeenCalledWith('story_documents');
  });

  it('selects the highest-numbered RAW when Active and Public pointers are absent, ignoring a newer EDIT', async () => {
    const owner = {
      id: 'chapter-owner',
      document_type: 'CHAPTER',
      current_author_view_version_id: null,
      current_public_version_id: null,
      current_raw_version_id: null,
      current_edit_version_id: 'edit-v19',
      current_active_version_id: null,
      current_approved_version_id: null,
      metadata_json: { chapterNumber: 8 },
    };
    const raw = {
      id: 'raw-v17',
      document_id: owner.id,
      version_kind: 'RAW',
      status: 'RAW',
      version_number: 17,
      content_md: 'Correct RAW source.',
      content_json: null,
      base_version_id: null,
      knowledge_version: 17,
      created_by_type: 'AI',
      created_by_id: 'ai',
      change_summary: null,
      created_at: '2026-11-04T00:00:00Z',
      reviewed_by: null,
      reviewed_at: null,
    };
    const edit = {
      id: 'edit-v19',
      document_id: owner.id,
      version_kind: 'EDIT',
      status: 'DRAFT',
      version_number: 19,
    };
    const from = jest.fn((table: string) => {
      const filters = new Map<string, unknown>();
      const query: SupabaseQueryMock = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn((field: string, value: unknown) => {
          filters.set(field, value);
          return query;
        }),
        is: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        in: jest.fn().mockResolvedValue({ data: [], error: null }),
        limit: jest.fn(() =>
          Promise.resolve({
            data: filters.get('version_kind') === 'RAW' ? [raw] : [edit],
            error: null,
          }),
        ),
        maybeSingle: jest.fn(() =>
          Promise.resolve({
            data:
              table === 'story_documents'
                ? owner
                : filters.get('id') === raw.id
                  ? raw
                  : null,
            error: null,
          }),
        ),
      };
      return query;
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const result = await access.getCreativeChapter('project-1', owner.id);

    expect(result).toMatchObject({
      document: { id: owner.id },
      version: { id: raw.id, version_number: 17, content_md: raw.content_md },
      source: { branch: 'RAW', versionId: raw.id, provisional: true },
    });
    const rawQuery = from.mock.results
      .map((call) => call.value)
      .find((query) => (query.limit?.mock.calls.length ?? 0) > 0);
    expect(rawQuery?.eq).toHaveBeenCalledWith('version_kind', 'RAW');
    expect(rawQuery?.eq).toHaveBeenCalledWith('status', 'RAW');
    expect(rawQuery?.order).toHaveBeenCalledWith('version_number', {
      ascending: false,
    });
  });

  it('resolves a fresh RAW owner by chapter number when a deleted slug is reserved', async () => {
    const owner = {
      id: 'new-owner',
      document_type: 'CHAPTER',
      slug: '1-raw-1234',
      metadata_json: { chapterNumber: 1 },
      current_raw_version_id: 'new-raw',
      current_author_view_version_id: 'new-raw',
      current_public_version_id: null,
      current_edit_version_id: null,
      current_active_version_id: null,
      current_approved_version_id: null,
    };
    const raw = {
      id: 'new-raw',
      document_id: owner.id,
      version_kind: 'RAW',
      status: 'RAW',
      version_number: 1,
      content_md: 'Recreated chapter one.',
      content_json: null,
    };
    const from = jest.fn((table: string) => {
      const filters = new Map<string, string>();
      const query: SupabaseQueryMock = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn((field: string, value: string) => {
          filters.set(field, value);
          return query;
        }),
        is: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockResolvedValue({
          data:
            table === 'story_documents'
              ? [
                  {
                    id: owner.id,
                    slug: owner.slug,
                    metadata_json: owner.metadata_json,
                  },
                ]
              : [],
          error: null,
        }),
        in: jest.fn().mockResolvedValue({ data: [raw], error: null }),
        limit: jest.fn().mockResolvedValue({ data: [], error: null }),
        maybeSingle: jest.fn().mockImplementation(() =>
          Promise.resolve({
            data:
              table === 'story_documents'
                ? filters.get('id') === owner.id
                  ? owner
                  : null
                : filters.get('id') === raw.id
                  ? raw
                  : null,
            error: null,
          }),
        ),
      };
      return query;
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const result = await access.getCreativeChapter('project-1', '1');

    expect(result).toMatchObject({
      document: { id: owner.id, slug: owner.slug },
      version: { id: raw.id, content_md: raw.content_md },
      source: { branch: 'RAW', versionId: raw.id },
    });
    expect(from).toHaveBeenCalledWith('story_documents');

    const viaTitleSlug = await access.getCreativeChapter(
      'project-1',
      'chuong-1-ban-tay-sau-man-hinh',
    );
    expect(viaTitleSlug).toMatchObject({
      document: { id: owner.id },
      version: { id: raw.id },
    });
  });

  it('rejects ambiguous active owners when resolving a numeric chapter alias', async () => {
    const from = jest.fn(() => {
      const query = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
        range: jest.fn().mockResolvedValue({
          data: [
            {
              id: 'owner-a',
              slug: '1-raw-a',
              metadata_json: { chapterNumber: 1 },
            },
            {
              id: 'owner-b',
              slug: '1-raw-b',
              metadata_json: { chapterNumber: 1 },
            },
          ],
          error: null,
        }),
      };
      return query;
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      access.getCreativeChapter('project-1', '1'),
    ).rejects.toMatchObject({
      response: { code: 'VERSION_CONFLICT' },
    });
  });

  it('saves RAW without invoking the review proposal RPC', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: { versionId: 'raw-version' }, error: null });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);

    await access.createChapterRaw({
      projectId: 'project-1',
      slug: 'chapter-4',
      title: 'Chapter 4',
      contentMd: 'Revised prose.',
      baseVersionId: 'approved-version',
      knowledgeVersion: 7,
      summary: 'Update prose.',
    });

    expect(rpc).toHaveBeenCalledWith(
      'save_ai_chapter_raw',
      expect.objectContaining({
        p_source_version_id: 'approved-version',
      }),
    );
    expect(rpc.mock.calls[0][1]).not.toHaveProperty('p_review_type');
  });

  it('keeps an explicit Approved source on the same RAW-only write path', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: { versionId: 'raw-version' }, error: null });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);

    await access.createChapterRaw({
      projectId: 'project-1',
      slug: 'chapter-4',
      title: 'Chapter 4',
      contentMd: 'Revised Approved prose.',
      baseVersionId: 'approved-version',
      knowledgeVersion: 7,
      summary: 'Update prose.',
    });

    expect(rpc).toHaveBeenCalledWith(
      'save_ai_chapter_raw',
      expect.objectContaining({
        p_source_version_id: 'approved-version',
      }),
    );
  });

  it('routes every chapter read through the owner-version resolver', async () => {
    const resolved = {
      document: { id: 'chapter-owner', document_type: 'CHAPTER' },
      version: { id: 'edit-active', version_kind: 'EDIT', status: 'DRAFT' },
      source: { branch: 'EDIT', versionId: 'edit-active', provisional: true },
    };
    const client = { from: jest.fn() };
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => client,
    } as never);
    const resolver = jest
      .spyOn(access, 'getCreativeChapter')
      .mockResolvedValue(resolved as never);

    const result = await access.getDocument('project-1', 'chapter-4', true);

    expect(result).toBe(resolved);
    expect(resolver).toHaveBeenCalledWith('project-1', 'chapter-4', true);
    expect(client.from).not.toHaveBeenCalled();
  });

  it('does not fall back to a legacy Approved pointer when chapter source resolution fails', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      neq: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    const client = { from: jest.fn(() => query) };
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => client,
    } as never);
    const resolver = jest
      .spyOn(access, 'getCreativeChapter')
      .mockResolvedValue(null);

    const result = await access.getDocument('project-1', 'chapter-4', true);

    expect(result).toBeNull();
    expect(resolver).toHaveBeenCalled();
    expect(client.from).toHaveBeenCalledWith('story_documents');
    expect(client.from).not.toHaveBeenCalledWith('story_document_versions');
  });

  it('preserves an explicitly requested APPROVED chapter read', async () => {
    const owner = {
      id: 'chapter-owner',
      document_type: 'CHAPTER',
      slug: 'chapter-4',
      title: 'Chapter 4',
      current_active_version_id: null,
      current_approved_version_id: 'approved-v4',
      current_raw_version_id: 'raw-v5',
      current_public_version_id: 'public-v3',
      current_author_view_version_id: null,
      metadata_json: { chapterNumber: 4 },
    };
    const approved = {
      id: 'approved-v4',
      document_id: owner.id,
      version_number: 4,
      version_kind: 'APPROVED',
      status: 'APPROVED',
      content_md: 'Explicit Approved prose',
      content_json: null,
    };
    const ownerQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: owner, error: null }),
    };
    const versionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({ data: approved, error: null }),
    };
    const from = jest
      .fn()
      .mockReturnValueOnce(ownerQuery)
      .mockReturnValueOnce(versionQuery);
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const result = await access.getDocument(
      'project-1',
      'chapter-4',
      false,
      true,
      'APPROVED',
    );

    expect(result?.version).toMatchObject({
      id: 'approved-v4',
      version_kind: 'APPROVED',
      content_md: 'Explicit Approved prose',
    });
    expect(versionQuery.eq).toHaveBeenCalledWith('document_id', owner.id);
    expect(versionQuery.eq).toHaveBeenCalledWith('id', 'approved-v4');
  });

  it('gets one entity directly without downloading the full entity collection', async () => {
    const entityQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'hero',
          slug: 'hero',
          canonical_name: 'Hero',
          active_version_id: 'hero-v2',
          sync_revision: 2,
          metadata_json: {},
        },
        error: null,
      }),
    };
    const versionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'hero-v2',
          entity_id: 'hero',
          status: 'APPROVED',
          content_md: '# Hero',
        },
        error: null,
      }),
    };
    const client = {
      from: jest.fn((table: string) =>
        table === 'story_entities' ? entityQuery : versionQuery,
      ),
    };
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => client,
    } as never);

    const result = await access.getEntity('project-1', 'hero');

    expect(result?.entity.id).toBe('hero');
    expect(entityQuery.eq).toHaveBeenCalledWith('slug', 'hero');
    expect(versionQuery.eq).toHaveBeenCalledWith('id', 'hero-v2');
    expect(versionQuery.eq).toHaveBeenCalledWith('entity_id', 'hero');
  });
});

describe('StoryRecordsDataAccess stable multi-page listing', () => {
  it('loads outline content but only owner metadata for unrelated documents', async () => {
    const selectedColumns: string[] = [];
    const owners = [
      {
        id: 'outline-owner',
        document_type: 'ARC_OUTLINE',
        current_active_version_id: 'outline-v',
      },
      {
        id: 'canon-owner',
        document_type: 'CANON',
        current_active_version_id: 'canon-v',
      },
    ];
    const from = jest.fn((table: string) => {
      if (table === 'story_document_versions')
        return {
          select: (columns: string) => {
            selectedColumns.push(columns);
            return {
              in: (_field: string, ids: string[]) =>
                Promise.resolve({
                  error: null,
                  data: ids.map((id) => ({
                    id,
                    document_id:
                      id === 'outline-v' ? 'outline-owner' : 'canon-owner',
                    content_md: 'full text',
                    content_json: { outlineUnits: [] },
                  })),
                }),
            };
          },
        };
      const query = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockResolvedValue({ data: owners, error: null }),
      };
      return query;
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const rows = await access.listActiveDocuments('project-id', {
      contentDocumentTypes: ['ARC_OUTLINE'],
    });
    expect(selectedColumns).toHaveLength(2);
    expect(selectedColumns[0]).toContain('content_md');
    expect(selectedColumns[1]).not.toContain('content_md');
    expect(selectedColumns[1]).not.toContain('content_json');
    expect(
      rows.find((row) => row.document.id === 'outline-owner')?.version
        .content_md,
    ).toBe('full text');
    expect(
      rows.find((row) => row.document.id === 'canon-owner')?.version.content_md,
    ).toBe('');
  });

  it.each(['NO_MARKDOWN', 'METADATA'] as const)(
    'omits chapter prose at the Supabase query boundary in %s mode',
    async (chapterPayload) => {
      const selectedColumns: string[] = [];
      const owners = [
        {
          id: 'chapter-owner',
          document_type: 'CHAPTER',
          current_active_version_id: 'chapter-version',
          current_author_view_version_id: 'chapter-version',
          current_approved_version_id: 'chapter-version',
        },
        {
          id: 'outline-owner',
          document_type: 'ARC_OUTLINE',
          current_active_version_id: 'outline-version',
          current_approved_version_id: null,
        },
      ];
      const from = jest.fn((table: string) => {
        if (table === 'story_document_versions')
          return {
            select: (columns: string) => {
              selectedColumns.push(columns);
              return {
                in: (_field: string, ids: string[]) =>
                  Promise.resolve({
                    error: null,
                    data: ids.map((id) => ({
                      id,
                      document_id: id.startsWith('chapter')
                        ? 'chapter-owner'
                        : 'outline-owner',
                      version_kind: 'APPROVED',
                      status: 'APPROVED',
                      content_md: 'prose',
                      content_json: { outlineUnits: [] },
                    })),
                  }),
              };
            },
          };
        const query = {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          is: jest.fn().mockReturnThis(),
          not: jest.fn().mockReturnThis(),
          or: jest.fn().mockReturnThis(),
          order: jest.fn().mockReturnThis(),
          range: jest.fn().mockResolvedValue({ data: owners, error: null }),
        };
        return query;
      });
      const access = new StoryRecordsDataAccess({
        createServiceRoleClient: () => ({ from }),
      } as never);
      const rows = await access.listActiveDocuments('project-id', {
        chapterPayload,
      });
      expect(selectedColumns).toHaveLength(2);
      expect(selectedColumns[0]).toContain('content_md');
      expect(selectedColumns[1]).not.toContain('content_md');
      expect(selectedColumns[1].includes('content_json')).toBe(
        chapterPayload === 'NO_MARKDOWN',
      );
      expect(
        rows.find((row) => row.document.id === 'chapter-owner')?.version
          .content_md,
      ).toBe('');
      expect(
        rows.find((row) => row.document.id === 'outline-owner')?.version
          .content_md,
      ).toBe('prose');
    },
  );

  it('selects ACTIVE PUBLIC for chapter state without changing the default document source', async () => {
    const owner = {
      id: 'chapter-owner',
      document_type: 'CHAPTER',
      current_active_version_id: 'raw-version',
      current_author_view_version_id: 'raw-version',
      current_approved_version_id: 'approved-version',
      current_public_version_id: 'public-version',
    };
    const predicates: string[] = [];
    const from = jest.fn((table: string) => {
      if (table === 'story_document_versions')
        return {
          select: () => ({
            in: (_field: string, ids: string[]) =>
              Promise.resolve({
                error: null,
                data: ids.map((id) => ({
                  id,
                  document_id: owner.id,
                  version_kind: id === 'public-version' ? 'PUBLIC' : 'APPROVED',
                  status: id === 'public-version' ? 'PUBLISHED' : 'APPROVED',
                  content_md: id,
                  content_json: {},
                })),
              }),
          }),
        };
      const query: SupabaseQueryMock = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        or: jest.fn((predicate: string) => {
          predicates.push(predicate);
          return query;
        }),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockResolvedValue({ data: [owner], error: null }),
      };
      return query;
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const rows = await access.listActiveDocuments('project-id', {
      chapterSource: 'PUBLIC_FIRST',
    });

    expect(predicates[0]).toContain('current_public_version_id.not.is.null');
    expect(rows[0].version.id).toBe('public-version');
  });
  it('resolves the latest RAW for a chapter owner even when all denormalized pointers are null', async () => {
    const owner = {
      id: 'chapter-owner',
      document_type: 'CHAPTER',
      slug: 'chapter-9',
      title: 'Chapter 9',
      current_author_view_version_id: null,
      current_public_version_id: null,
      current_raw_version_id: null,
      current_edit_version_id: 'edit-v19',
      current_active_version_id: null,
      current_approved_version_id: null,
      metadata_json: { chapterNumber: 9 },
    };
    const rawVersions = [
      {
        id: 'raw-v17',
        document_id: owner.id,
        version_number: 17,
        version_kind: 'RAW',
        status: 'RAW',
        content_md: 'latest RAW',
      },
      {
        id: 'raw-v12',
        document_id: owner.id,
        version_number: 12,
        version_kind: 'RAW',
        status: 'RAW',
        content_md: 'older RAW',
      },
    ];
    const selectedColumns: string[] = [];
    const from = jest.fn((table: string) => {
      if (table === 'story_document_versions') {
        return {
          select: (columns: string) => {
            selectedColumns.push(columns);
            const query = {
              in: (field: string, ids: string[]) =>
                field === 'document_id'
                  ? query
                  : Promise.resolve({
                      error: null,
                      data: rawVersions.filter((version) =>
                        ids.includes(version.id),
                      ),
                    }),
              eq: jest.fn().mockReturnThis(),
              order: jest
                .fn()
                .mockResolvedValue({ data: rawVersions, error: null }),
            };
            return query;
          },
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        range: jest.fn().mockResolvedValue({ data: [owner], error: null }),
      };
    });
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const rows = await access.listActiveDocuments('project-1');

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      document: { id: owner.id },
      version: { id: 'raw-v17', version_number: 17, content_md: 'latest RAW' },
    });
    expect(selectedColumns[0]).toContain('document_id');
  });

  const makeStore = (kind: 'document' | 'entity') => {
    const records = Array.from({ length: 450 }, (_, index) => {
      const id = String(index + 1).padStart(6, '0');
      return kind === 'document'
        ? {
            id,
            document_type: 'CANON',
            slug: id,
            title: id,
            sync_revision: 1,
            approved_revision: 1,
            current_active_version_id: `version-${id}`,
            current_approved_version_id: null,
            metadata_json:
              index === 449 ? { sourcePath: 'canon/README.md' } : {},
          }
        : {
            id,
            entity_type: 'CHARACTER',
            slug: id,
            canonical_name: id,
            sync_revision: 1,
            active_version_id: `version-${id}`,
            metadata_json: {},
          };
    });
    const versions = new Map<string, Record<string, unknown>>(
      records.map((record) => [
        `version-${record.id}`,
        {
          id: `version-${record.id}`,
          document_id: record.id,
          entity_id: record.id,
          version_kind: 'WORKING',
          version_number: 1,
          status: 'APPROVED',
          content_md: '# owner',
          content_json: {},
          data_json: {},
        },
      ]),
    );

    const from = (table: string) => {
      if (table.endsWith('_versions')) {
        return {
          select: jest.fn().mockReturnThis(),
          in: jest.fn((_column: string, ids: string[]) =>
            Promise.resolve({
              data: ids.map((id) => versions.get(id)).filter(Boolean),
              error: null,
            }),
          ),
        };
      }
      let ordered = false;
      const query: SupabaseQueryMock = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        is: jest.fn().mockReturnThis(),
        not: jest.fn().mockReturnThis(),
        or: jest.fn().mockReturnThis(),
        order: jest.fn(() => {
          ordered = true;
          return query;
        }),
        range: jest.fn((start: number, end: number) =>
          Promise.resolve({
            // Without ordering the database is permitted to overlap adjacent pages.
            data: ordered
              ? records.slice(start, end + 1)
              : records.slice(
                  Math.max(start - 200, 0),
                  Math.max(end + 1 - 200, 0),
                ),
            error: null,
          }),
        ),
      };
      return query;
    };
    return { from: jest.fn(from) };
  };

  it('returns all document owners exactly once, including the routing index', async () => {
    const client = makeStore('document');
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => client,
    } as never);
    const rows = await access.listActiveDocuments('project-id');
    expect(rows).toHaveLength(450);
    expect(new Set(rows.map((row) => row.document.id)).size).toBe(450);
    expect(
      rows.some(
        (row) => row.document.metadata_json?.sourcePath === 'canon/README.md',
      ),
    ).toBe(true);
  });

  it('returns all character owners exactly once across pages', async () => {
    const client = makeStore('entity');
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => client,
    } as never);
    const rows = await access.listActiveEntities('project-id');
    expect(rows).toHaveLength(450);
    expect(new Set(rows.map((row) => row.entity.id)).size).toBe(450);
  });
});
