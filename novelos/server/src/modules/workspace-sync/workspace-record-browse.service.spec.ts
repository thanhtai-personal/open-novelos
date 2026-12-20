import { BadRequestException, NotFoundException } from '@nestjs/common';
import { WorkspaceRecordBrowseService } from '@server/root/modules/workspace-sync/workspace-record-browse.service';

describe('WorkspaceRecordBrowseService', () => {
  function fixture() {
    const auth = {
      requireAuthor: jest.fn().mockResolvedValue({ id: 'author-1' }),
    };
    const projects = {
      resolveAccessible: jest.fn().mockResolvedValue({ id: 'project-1' }),
    };
    const browse = {
      list: jest.fn().mockResolvedValue({
        items: [{ syncId: 'record-1' }],
        nextCursor: null,
      }),
      resourceExplorerPage: jest.fn().mockResolvedValue({
        items: [],
        totalCount: 0,
        selectedPage: null,
        nextCursor: null,
      }),
      read: jest
        .fn()
        .mockResolvedValue({ syncId: 'record-1', contentMd: 'One' }),
      activeRecordIndex: jest
        .fn()
        .mockResolvedValue({ items: [], nextCursor: null }),
    };
    return {
      auth,
      projects,
      browse,
      service: new WorkspaceRecordBrowseService(
        auth as never,
        projects as never,
        browse as never,
      ),
    };
  }

  it('requires the author project scope before requesting metadata', async () => {
    const { service, projects, browse } = fixture();
    const result = await service.list({} as never, 'project-ref', {
      recordType: 'DOCUMENT',
      limit: '10',
    });
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'author-1',
      'project-ref',
      expect.any(Boolean),
    );
    expect(browse.list).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        recordType: 'DOCUMENT',
        limit: 10,
        includeTotal: true,
      }),
    );
    expect(result.items).toHaveLength(1);
  });

  it('denies foreign project before touching any record table', async () => {
    const { service, projects, browse } = fixture();
    projects.resolveAccessible.mockRejectedValueOnce(
      new NotFoundException('CLOUD_WORKSPACE_NOT_FOUND'),
    );
    await expect(
      service.list({} as never, 'foreign', {
        recordType: 'DOCUMENT',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(browse.list).not.toHaveBeenCalled();
  });

  it('accepts style scene filters only for style guides', async () => {
    const { service, browse } = fixture();
    await service.list({} as never, 'p', {
      recordType: 'DOCUMENT',
      subtype: 'STYLE_GUIDE',
      sceneType: 'ceremonial_dance',
    });
    expect(browse.list).toHaveBeenCalledWith(
      expect.objectContaining({ sceneType: 'ceremonial_dance' }),
    );
    await expect(
      service.list({} as never, 'p', {
        recordType: 'DOCUMENT',
        subtype: 'CHAPTER',
        sceneType: 'ceremonial_dance',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it.each(['0', '51', 'NaN', '1.5'])(
    'rejects invalid bounded page limit %s',
    async (limit) => {
      const { service, browse } = fixture();
      await expect(
        service.list({} as never, 'p', { recordType: 'DOCUMENT', limit }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(browse.list).not.toHaveBeenCalled();
    },
  );

  it('rejects cross-family and invalid cursor inputs before database reads', async () => {
    const { service, browse } = fixture();
    await expect(
      service.list({} as never, 'p', { recordType: 'BOGUS' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.list({} as never, 'p', {
        recordType: 'DOCUMENT',
        cursor: 'id.or.1=1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(browse.list).not.toHaveBeenCalled();
  });

  it('accepts numeric chapter-order cursor and rejects malformed or unsafe chapter cursor', async () => {
    const { service, browse } = fixture();
    await service.list({} as never, 'p', {
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      sort: 'chapter-asc',
      cursor: '12:5f27eb67-8962-52ea-91cf-b424f556ed7e',
    });
    expect(browse.list).toHaveBeenCalledWith(
      expect.objectContaining({
        sort: 'chapter-asc',
        cursor: '12:5f27eb67-8962-52ea-91cf-b424f556ed7e',
      }),
    );
    await expect(
      service.list({} as never, 'p', {
        recordType: 'DOCUMENT',
        subtype: 'CHAPTER',
        sort: 'chapter-desc',
        cursor: 'chapter:12:unsafe',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.list({} as never, 'p', {
        recordType: 'DOCUMENT',
        subtype: 'IDEA',
        sort: 'chapter-asc',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('authorizes source index before reading metadata', async () => {
    const { service, projects, browse } = fixture();
    await expect(
      service.activeRecordIndex({} as never, 'project-ref'),
    ).resolves.toEqual({
      items: [],
      nextCursor: null,
    });
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'author-1',
      'project-ref',
      expect.any(Boolean),
    );
    expect(browse.activeRecordIndex).toHaveBeenCalledWith(
      'project-1',
      'author-1',
    );
  });

  it('authorizes paged resource results and validates their filters before the RPC', async () => {
    const { service, projects, browse } = fixture();
    await service.resourceExplorerPage({} as never, 'project-ref', {
      view: 'library',
      page: '2',
      pageSize: '20',
      recordType: 'MOTIF',
      scope: 'AUTHOR',
      tag: 'trăng',
      selectedSyncId: '5f27eb67-8962-52ea-91cf-b424f556ed7e',
    });
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'author-1',
      'project-ref',
      expect.any(Boolean),
    );
    expect(browse.resourceExplorerPage).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        ownerUserId: 'author-1',
        view: 'library',
        page: 2,
        pageSize: 20,
        recordType: 'MOTIF',
        scope: 'AUTHOR',
      }),
    );
    await expect(
      service.resourceExplorerPage({} as never, 'project-ref', {
        view: 'source',
        page: '0',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(browse.resourceExplorerPage).toHaveBeenCalledTimes(1);
    projects.resolveAccessible.mockRejectedValueOnce(
      new NotFoundException('CLOUD_WORKSPACE_NOT_FOUND'),
    );
    await expect(
      service.resourceExplorerPage({} as never, 'foreign', {
        view: 'source',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(browse.resourceExplorerPage).toHaveBeenCalledTimes(1);
  });

  it('accepts the server-paged style explorer view', async () => {
    const { service, browse } = fixture();
    await service.resourceExplorerPage({} as never, 'project-ref', {
      view: 'style',
      page: '1',
      pageSize: '20',
      category: 'ceremonial_dance',
    });
    expect(browse.resourceExplorerPage).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        ownerUserId: 'author-1',
        view: 'style',
        category: 'ceremonial_dance',
        page: 1,
        pageSize: 20,
      }),
    );
  });

  it('restricts RAW list queries to chapter owners', async () => {
    const { service, browse } = fixture();
    await expect(
      service.list({} as never, 'p', {
        recordType: 'DOCUMENT',
        subtype: 'CHAPTER',
        branch: 'RAW',
      }),
    ).resolves.toBeDefined();
    expect(browse.list).toHaveBeenCalledWith(
      expect.objectContaining({ branch: 'RAW' }),
    );
    await expect(
      service.list({} as never, 'p', {
        recordType: 'ENTITY',
        branch: 'RAW',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('requests exactly one owner without enumerating the workspace', async () => {
    const { service, browse } = fixture();
    await expect(
      service.read(
        {} as never,
        'p',
        'DOCUMENT',
        '5f27eb67-8962-52ea-91cf-b424f556ed7e',
        'RAW',
      ),
    ).resolves.toMatchObject({
      contentMd: 'One',
    });
    expect(browse.read).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        recordType: 'DOCUMENT',
        branch: 'RAW',
      }),
    );
    expect(browse.list).not.toHaveBeenCalled();
  });

  it('does not accept an unknown document branch or malformed explicit version id', async () => {
    const { service, browse } = fixture();
    await expect(
      service.read(
        {} as never,
        'p',
        'DOCUMENT',
        '5f27eb67-8962-52ea-91cf-b424f556ed7e',
        'PRIVATE',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.read(
        {} as never,
        'p',
        'DOCUMENT',
        '5f27eb67-8962-52ea-91cf-b424f556ed7e',
        undefined,
        'unsafe',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(browse.read).not.toHaveBeenCalled();
  });

  it('does not leak missing records', async () => {
    const { service, browse } = fixture();
    browse.read.mockResolvedValueOnce(null);
    await expect(
      service.read(
        {} as never,
        'p',
        'ENTITY',
        '5f27eb67-8962-52ea-91cf-b424f556ed7e',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
