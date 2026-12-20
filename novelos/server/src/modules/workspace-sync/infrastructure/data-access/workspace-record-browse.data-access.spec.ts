import { WorkspaceRecordBrowseDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-browse.data-access';

type MockResult = { data: unknown; error: null; count?: number };
function selectsBodyColumn(projection: string): boolean {
  return projection
    .split(',')
    .some((field) =>
      /^(?:[^:]+:)?(?:content_md|content_json|data_json|instruction_md|description_md)(?:$|->)/iu.test(
        field.trim(),
      ),
    );
}
function makeQuery(result: MockResult) {
  const query: Record<
    string,
    jest.Mock | ((resolve: (result: MockResult) => unknown) => Promise<unknown>)
  > = {};
  for (const method of [
    'select',
    'eq',
    'is',
    'not',
    'like',
    'ilike',
    'contains',
    'gt',
    'or',
    'order',
    'limit',
  ]) {
    query[method] = jest.fn(() => query);
  }
  query.then = (resolve: (value: MockResult) => unknown) =>
    Promise.resolve(result).then(resolve);
  query.maybeSingle = jest.fn().mockResolvedValue(result);
  return query;
}

describe('WorkspaceRecordBrowseDataAccess', () => {
  const first = 'd0ad992f-0699-5ca5-8576-82b777d32583';
  const second = 'fcd857e9-5097-5b89-802e-e23bac131e63';
  const third = '5f27eb67-8962-52ea-91cf-b424f556ed7e';

  it('selects only bounded document metadata and returns a keyset cursor', async () => {
    const rows = [first, second, third].map((syncId) => ({
      id: syncId,
      sync_id: syncId,
      document_type: 'CHAPTER',
      slug: 'chapter',
      title: 'Chapter',
      sync_revision: 1,
      current_raw_version_id: null,
      current_approved_version_id: null,
      current_active_version_id: null,
    }));
    const q = makeQuery({ data: rows, error: null });
    const from = jest.fn().mockReturnValue(q);
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const result = await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      limit: 2,
      cursor: null,
    });
    expect(result.items).toHaveLength(2);
    expect(result.nextCursor).toBe(second);
    expect(from).toHaveBeenCalledWith('story_documents');
    expect(q.eq).toHaveBeenCalledWith('project_id', 'project-id');
    expect(q.order).toHaveBeenCalledWith('sync_id', { ascending: true });
    expect(q.limit).toHaveBeenCalledWith(3);
    const fields = (q.select as jest.Mock).mock.calls[0][0] as string;
    expect(selectsBodyColumn(fields)).toBe(false);
    expect(selectsBodyColumn('id,body:content_json->>chapter')).toBe(true);
  });

  it('filters document subtype, status and cursor directly inside the query', async () => {
    const q = makeQuery({ data: [], error: null });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from: jest.fn().mockReturnValue(q) }),
    } as never);
    await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      status: 'APPROVED',
      query: 'Thiên Đạo',
      limit: 10,
      cursor: first,
    });
    expect(q.eq).toHaveBeenCalledWith('document_type', 'CHAPTER');
    expect(q.eq).toHaveBeenCalledWith(
      'metadata_json->>sourceLifecycle',
      'APPROVED',
    );
    expect(q.gt).toHaveBeenCalledWith('sync_id', first);
    expect(q.or).toHaveBeenCalledWith(
      expect.stringContaining('title.ilike.%Thiên Đạo%'),
    );
  });

  it('returns the filtered total without applying the page cursor to the count', async () => {
    const pageQuery = makeQuery({ data: [], error: null });
    const countQuery = makeQuery({ data: null, error: null, count: 23 });
    const from = jest
      .fn()
      .mockReturnValueOnce(pageQuery)
      .mockReturnValueOnce(countQuery);
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const page = await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'STYLE_GUIDE',
      query: 'gold',
      limit: 10,
      cursor: first,
      includeTotal: true,
    } as never);
    expect(page.totalCount).toBe(23);
    expect(countQuery.eq).toHaveBeenCalledWith('document_type', 'STYLE_GUIDE');
    expect(countQuery.or).toHaveBeenCalledWith(
      expect.stringContaining('title.ilike.%gold%'),
    );
    expect(countQuery.gt).not.toHaveBeenCalled();
  });

  it('applies tag and status to both the page and its total', async () => {
    const pageQuery = makeQuery({ data: [], error: null });
    const countQuery = makeQuery({ data: null, error: null, count: 4 });
    const from = jest
      .fn()
      .mockReturnValueOnce(pageQuery)
      .mockReturnValueOnce(countQuery);
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const page = await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'STYLE_GUIDE',
      status: 'APPROVED',
      tag: 'nguyệt hoa',
      sceneType: 'ceremonial_dance',
      limit: 10,
      cursor: first,
      includeTotal: true,
    });
    expect(page.totalCount).toBe(4);
    expect(from).toHaveBeenCalledWith('novelos_style_guide_browse');
    for (const query of [pageQuery, countQuery]) {
      expect(query.eq).toHaveBeenCalledWith('project_id', 'project-id');
      expect(query.eq).toHaveBeenCalledWith(
        'metadata_json->>sourceLifecycle',
        'APPROVED',
      );
      expect(query.eq).toHaveBeenCalledWith('scene_type', 'ceremonial_dance');
      expect(query.contains).toHaveBeenCalledWith('metadata_json', {
        tags: ['nguyệt hoa'],
      });
    }
    expect(countQuery.gt).not.toHaveBeenCalled();
  });

  it('filters legacy manuscript README before applying chapter pagination', async () => {
    const q = makeQuery({ data: [], error: null });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from: jest.fn().mockReturnValue(q) }),
    } as never);
    await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      limit: 10,
      cursor: null,
      sort: 'chapter-asc',
    });
    expect(q.or).toHaveBeenCalledWith(
      'metadata_json->>sourcePath.is.null,metadata_json->>sourcePath.not.ilike.%/README.md',
    );
    expect(q.limit).toHaveBeenCalledWith(11);
    expect(q.order).toHaveBeenCalledWith('sync_id', { ascending: true });
  });

  it('keeps unrelated document types and non-chapter metadata untouched', async () => {
    const q = makeQuery({ data: [], error: null });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from: jest.fn().mockReturnValue(q) }),
    } as never);
    await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CANON',
      limit: 10,
      cursor: null,
    });
    expect(q.or).not.toHaveBeenCalled();
  });

  it('does not load version bodies until an exact document is requested', async () => {
    const owner = {
      id: 'owner-id',
      sync_id: third,
      sync_revision: 3,
      document_type: 'CHAPTER',
      slug: 'chapter-3',
      title: 'Chapter 3',
      metadata_json: { sourcePath: 'manuscript/chapter-3.md' },
      current_active_version_id: null,
      current_approved_version_id: null,
      current_raw_version_id: 'raw-version-id',
    };
    const version = {
      id: 'raw-version-id',
      version_number: 1,
      version_kind: 'RAW',
      status: 'RAW',
      content_md: '# Chapter 3',
      content_json: {},
    };
    const ownerQuery = makeQuery({ data: owner, error: null });
    const versionQuery = makeQuery({ data: version, error: null });
    const from = jest.fn((table: string) =>
      table === 'story_documents' ? ownerQuery : versionQuery,
    );
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const record = await access.read({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      syncId: third,
      branch: 'RAW',
    });
    expect(record).toMatchObject({
      syncId: third,
      contentMd: '# Chapter 3',
      versionKind: 'RAW',
      status: 'RAW',
    });
    expect(ownerQuery.eq).toHaveBeenCalledWith('project_id', 'project-id');
    expect(ownerQuery.eq).toHaveBeenCalledWith('sync_id', third);
    expect(versionQuery.eq).toHaveBeenCalledWith('document_id', 'owner-id');
    expect(versionQuery.eq).toHaveBeenCalledWith('id', 'raw-version-id');
  });

  it('selects the highest-numbered RAW when Active and Public are unset, not a newer EDIT', async () => {
    const editId = 'cf7b0c4f-4073-5ef0-8f7d-1d9e81af3475';
    const owner = {
      id: 'chapter-001',
      sync_id: first,
      sync_revision: 10,
      document_type: 'CHAPTER',
      slug: 'chapter-001',
      title: 'Chương 001',
      metadata_json: { chapterNumber: 1 },
      current_author_view_version_id: null,
      current_active_version_id: 'old-legacy',
      current_approved_version_id: 'old-approved',
      current_edit_version_id: editId,
      current_raw_version_id: 'raw-old',
      current_public_version_id: null,
    };
    const raw = {
      id: 'raw-latest',
      version_kind: 'RAW',
      status: 'RAW',
      version_number: 12,
      content_md: 'latest RAW',
      content_json: {},
    };
    const ownerQ = makeQuery({ data: owner, error: null });
    const rawQ = makeQuery({ data: raw, error: null });
    const from = jest.fn((table: string) =>
      table === 'story_documents' ? ownerQ : rawQ,
    );
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const current = await access.read({
      projectId: 'project',
      recordType: 'DOCUMENT',
      syncId: first,
      branch: 'CURRENT',
    });

    expect(current).toMatchObject({
      versionId: 'raw-latest',
      versionKind: 'RAW',
      versionNumber: 12,
      contentMd: 'latest RAW',
    });
    expect(rawQ.eq).toHaveBeenCalledWith('document_id', owner.id);
    expect(rawQ.eq).toHaveBeenCalledWith('version_kind', 'RAW');
    expect(rawQ.eq).toHaveBeenCalledWith('status', 'RAW');
    expect(rawQ.order).toHaveBeenCalledWith('version_number', {
      ascending: false,
    });
    expect(rawQ.limit).toHaveBeenCalledWith(1);
  });

  it('returns no content when owner does not belong to selected project', async () => {
    const query = makeQuery({ data: null, error: null });
    const from = jest.fn().mockReturnValue(query);
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    await expect(
      access.read({
        projectId: 'project-id',
        recordType: 'DOCUMENT',
        syncId: third,
        branch: 'CURRENT',
      }),
    ).resolves.toBeNull();
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('reads shared motifs only within global, author, or selected project visibility', async () => {
    const motif = (name: string) => ({
      id: first,
      sync_id: first,
      sync_revision: 1,
      name,
      category: 'SCENE',
      description_md: 'content',
      status: 'ACTIVE',
    });
    const readWith = (project: unknown, author: unknown, global: unknown) => {
      const projectQuery = makeQuery({ data: project, error: null });
      const authorQuery = makeQuery({ data: author, error: null });
      const globalQuery = makeQuery({ data: global, error: null });
      const from = jest
        .fn()
        .mockReturnValueOnce(projectQuery)
        .mockReturnValueOnce(authorQuery)
        .mockReturnValueOnce(globalQuery);
      return {
        access: new WorkspaceRecordBrowseDataAccess({
          createServiceRoleClient: () => ({ from }),
        } as never),
        from,
        projectQuery,
        authorQuery,
        globalQuery,
      };
    };
    const input = {
      projectId: 'project-id',
      ownerUserId: 'author-1',
      recordType: 'MOTIF' as const,
      syncId: first,
      branch: 'CURRENT' as const,
    };
    const denied = readWith(null, null, null);
    await expect(denied.access.read(input)).resolves.toBeNull();
    expect(denied.from).toHaveBeenCalledTimes(3);
    expect(denied.projectQuery.eq).toHaveBeenCalledWith(
      'project_id',
      'project-id',
    );
    expect(denied.authorQuery.eq).toHaveBeenCalledWith(
      'owner_user_id',
      'author-1',
    );
    expect(denied.globalQuery.is).toHaveBeenCalledWith('owner_user_id', null);

    const project = readWith(
      motif('Project motif'),
      motif('Author motif'),
      motif('Global motif'),
    );
    await expect(project.access.read(input)).resolves.toMatchObject({
      title: 'Project motif',
    });
    expect(project.from).toHaveBeenCalledTimes(1);

    const author = readWith(null, motif('Author motif'), motif('Global motif'));
    await expect(author.access.read(input)).resolves.toMatchObject({
      title: 'Author motif',
    });
    expect(author.from).toHaveBeenCalledTimes(2);

    const global = readWith(null, null, motif('Global motif'));
    await expect(global.access.read(input)).resolves.toMatchObject({
      title: 'Global motif',
    });
  });

  it('paginates chapters by numeric chapter and stable sync ID, including null chapter tail', async () => {
    const q = makeQuery({
      data: [
        {
          id: first,
          sync_id: first,
          document_type: 'CHAPTER',
          title: 'One',
          sync_revision: 1,
          timeline_chapter_number: 1,
        },
        {
          id: second,
          sync_id: second,
          document_type: 'CHAPTER',
          title: 'Two',
          sync_revision: 1,
          timeline_chapter_number: 2,
        },
        {
          id: third,
          sync_id: third,
          document_type: 'CHAPTER',
          title: 'None',
          sync_revision: 1,
          timeline_chapter_number: null,
        },
      ],
      error: null,
    });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from: jest.fn().mockReturnValue(q) }),
    } as never);
    const page = await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      limit: 2,
      cursor: null,
      sort: 'chapter-asc',
    });
    expect(page.nextCursor).toBe(`2:${second}`);
    expect(q.order).toHaveBeenCalledWith('timeline_chapter_number', {
      ascending: true,
      nullsFirst: false,
    });
    expect(q.order).toHaveBeenCalledWith('sync_id', { ascending: true });

    await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      limit: 2,
      cursor: `2:${second}`,
      sort: 'chapter-asc',
    });
    expect(q.or).toHaveBeenCalledWith(
      expect.stringContaining(
        `and(timeline_chapter_number.eq.2,sync_id.gt.${second})`,
      ),
    );

    await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      limit: 2,
      cursor: `x:${third}`,
      sort: 'chapter-desc',
    });
    expect(q.is).toHaveBeenCalledWith('timeline_chapter_number', null);
    expect(q.gt).toHaveBeenCalledWith('sync_id', third);
  });

  it('builds a source index and applies author visibility to motifs', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: { rows: [] }, error: null });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);
    const calls: string[] = [];
    jest.spyOn(access, 'list').mockImplementation((input) => {
      calls.push(input.recordType);
      return Promise.resolve({ items: [], nextCursor: null });
    });
    const index = await access.activeRecordIndex('project-id', 'author-id');
    expect(index).toEqual({ items: [], nextCursor: null });
    expect(calls).toEqual([
      'DOCUMENT',
      'PROJECT_DATA',
      'ENTITY',
      'IDEA',
      'SKILL',
    ]);
    expect(rpc).toHaveBeenCalledWith(
      'novelos_mcp_page_motifs',
      expect.objectContaining({
        p_project_id: 'project-id',
        p_owner_id: 'author-id',
      }),
    );
  });

  it('requests one filtered inventory page without fetching resource bodies', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: {
        rows: [
          {
            record_type: 'MOTIF',
            id: first,
            sync_id: first,
            name: 'Moon motif',
            category: 'SCENE',
            status: 'ACTIVE',
            resource_scope: 'AUTHOR',
            tags: ['moon'],
            source_ref: 'motifs/moon.md',
          },
        ],
        total: 81,
        selectedPage: 4,
        facetCounts: {
          type: [{ value: 'MOTIF', count: 81 }],
          category: [{ value: 'SCENE', count: 81 }],
          sceneType: [],
          status: [{ value: 'ACTIVE', count: 81 }],
          tag: [{ value: 'moon', count: 81 }],
          format: [{ value: 'md', count: 81 }],
          scope: [{ value: 'AUTHOR', count: 81 }],
        },
      },
      error: null,
    });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);
    const result = await access.resourceExplorerPage({
      projectId: 'project-id',
      ownerUserId: 'author-id',
      view: 'library',
      page: 4,
      pageSize: 20,
      query: 'moon',
      scope: 'AUTHOR',
      selectedSyncId: first,
      group: 'category',
      sort: 'updated-desc',
    });
    expect(rpc).toHaveBeenCalledWith(
      'novelos_resource_explorer_page',
      expect.objectContaining({
        p_project_id: 'project-id',
        p_owner_id: 'author-id',
        p_view: 'library',
        p_page: 4,
        p_page_size: 20,
        p_scope: 'AUTHOR',
        p_selected_sync_id: first,
      }),
    );
    expect(result).toMatchObject({
      totalCount: 81,
      selectedPage: 4,
      facetCounts: { type: [{ value: 'MOTIF', count: 81 }] },
      items: [{ syncId: first, recordType: 'MOTIF', scope: 'AUTHOR' }],
    });
  });

  it('lists RAW chapter owners without loading content bodies', async () => {
    const q = makeQuery({ data: [], error: null });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from: jest.fn().mockReturnValue(q) }),
    } as never);
    await access.list({
      projectId: 'project-id',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      branch: 'RAW',
      limit: 10,
      cursor: null,
    });
    expect(q.not).toHaveBeenCalledWith('current_raw_version_id', 'is', null);
    const projection = (q.select as jest.Mock).mock.calls[0][0] as string;
    expect(selectsBodyColumn(projection)).toBe(false);
  });

  it('paginates skill version rows on a unique version ID instead of shared sync ID', async () => {
    const q = makeQuery({ data: [], error: null });
    const access = new WorkspaceRecordBrowseDataAccess({
      createServiceRoleClient: () => ({ from: jest.fn().mockReturnValue(q) }),
    } as never);
    await access.list({
      projectId: 'project-id',
      recordType: 'SKILL',
      limit: 10,
      cursor: first,
    });
    expect(q.gt).toHaveBeenCalledWith('id', first);
    expect(q.order).toHaveBeenCalledWith('id', { ascending: true });
  });
});
