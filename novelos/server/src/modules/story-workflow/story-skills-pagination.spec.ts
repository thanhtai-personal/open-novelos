import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { StorySkillsService } from '@server/root/modules/story-workflow/story-skills.service';
import { skillRow } from '@server/root/modules/story-workflow/story-resources.service.spec-fixtures';

describe('Exact GLOBAL skill availability diagnostics', () => {
  it('reports expected source not synchronized instead of blaming page 1', async () => {
    const resources = {
      searchSkillCatalog: jest.fn().mockResolvedValue([]),
      restoreMissingBuiltInGlobalChapterSkill: jest
        .fn()
        .mockResolvedValue(false),
      usageForSkillIds: jest.fn().mockResolvedValue([]),
      feedbackForSkillIds: jest.fn().mockResolvedValue([]),
      loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
      inspectSkillAvailability: jest.fn().mockResolvedValue([]),
      recordEvents: jest.fn().mockResolvedValue(undefined),
      listSkillCatalog: jest.fn(() => {
        throw new Error('FULL_SCAN_FORBIDDEN');
      }),
    };
    const service = new StorySkillsService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project', owner_user_id: 'author' }),
      } as never,
      resources as never,
    );
    const response = await service.search('project', 'novelos-fiction-critic');
    expect(response).toMatchObject({
      skills: [],
      searchStatus: 'GLOBAL_CATALOG_SYNC_REQUIRED',
    });
    expect(resources.inspectSkillAvailability).toHaveBeenCalledWith(
      'project',
      'author',
      'novelos-fiction-critic',
    );
    expect(resources.listSkillCatalog).not.toHaveBeenCalled();
  });

  it('identifies an inactive exact skill without reporting it as unsynchronized', async () => {
    const service = new StorySkillsService(
      {
        resolve: jest
          .fn()
          .mockResolvedValue({ id: 'project', owner_user_id: null }),
      } as never,
      {
        searchSkillCatalog: jest.fn().mockResolvedValue([]),
        restoreMissingBuiltInGlobalChapterSkill: jest
          .fn()
          .mockResolvedValue(false),
        usageForSkillIds: jest.fn().mockResolvedValue([]),
        feedbackForSkillIds: jest.fn().mockResolvedValue([]),
        loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
        inspectSkillAvailability: jest.fn().mockResolvedValue([
          {
            id: 's-1',
            slug: 'novelos-fiction-critic',
            status: 'DEPRECATED',
            category: 'CHAPTER_WRITING',
          },
        ]),
        recordEvents: jest.fn().mockResolvedValue(undefined),
      } as never,
    );
    expect(
      (await service.search('project', 'novelos-fiction-critic')).searchStatus,
    ).toBe('FILTERED_BY_STATUS');
  });
});

describe('Story skill inventory database pagination', () => {
  it('returns 20 + 14 distinct items for 34 skills without loading the entire catalog', async () => {
    const rows = Array.from({ length: 34 }, (_, index) =>
      skillRow({
        id: `skill-${index + 1}`,
        name: `skill-${String(index + 1).padStart(2, '0')}`,
      }),
    );
    const query: Record<string, jest.Mock> = {};
    for (const method of [
      'select',
      'eq',
      'or',
      'not',
      'in',
      'overlaps',
      'order',
    ]) {
      query[method] = jest.fn(() => query);
    }
    query.range = jest.fn((from: number, to: number) =>
      Promise.resolve({
        data: rows.slice(from, to + 1),
        count: rows.length,
        error: null,
      }),
    );
    const store = new StoryResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);
    const project = { id: 'project-1', owner_user_id: 'owner-1' };
    const service = new StorySkillsService(
      { resolve: jest.fn().mockResolvedValue(project) } as never,
      {
        pageSkillCatalog: (id: string, owner: string, options: object) =>
          store.pageSkillCatalog(id, owner, options),
        usageForSkillIds: jest.fn().mockResolvedValue([]),
        feedbackForSkillIds: jest.fn().mockResolvedValue([]),
        loadEventCountsForSkillIds: jest.fn().mockResolvedValue(new Map()),
        listSkillCatalog: jest.fn(() => {
          throw new Error('Full catalog must not load');
        }),
      } as never,
    );
    const first = await service.list(project.id, { page: 1, pageSize: 20 });
    const second = await service.list(project.id, { page: 2, pageSize: 20 });
    expect(first.skills).toHaveLength(20);
    expect(second.skills).toHaveLength(14);
    expect(first.pagination).toEqual({
      page: 1,
      pageSize: 20,
      total: 34,
      totalPages: 2,
      hasNext: true,
    });
    expect(second.pagination).toEqual({
      page: 2,
      pageSize: 20,
      total: 34,
      totalPages: 2,
      hasNext: false,
    });
    expect(
      new Set([...first.skills, ...second.skills].map((skill) => skill.id))
        .size,
    ).toBe(34);
    expect(query.range).toHaveBeenNthCalledWith(1, 0, 19);
    expect(query.range).toHaveBeenNthCalledWith(2, 20, 39);
    expect(query.or).toHaveBeenCalledWith(
      expect.stringContaining('project_id.eq.project-1'),
    );
  });

  it('searches for an exact GLOBAL skill name through SQL without list pagination', async () => {
    const target = skillRow({
      id: 'target-34',
      name: 'novelos-scene-beat-planning',
      slug: 'novelos-scene-beat-planning',
      resource_scope: 'GLOBAL',
      status: 'ACTIVE',
    });
    const query: Record<string, jest.Mock> = {};
    for (const method of ['select', 'eq', 'or', 'not', 'in', 'order']) {
      query[method] = jest.fn(() => query);
    }
    query.limit = jest.fn().mockResolvedValue({ data: [target], error: null });
    const store = new StoryResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);
    const found = await store.searchSkillCatalog(
      'project-1',
      'owner-1',
      'novelos-scene-beat-planning',
      [],
      8,
    );
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe('novelos-scene-beat-planning');
    expect(query.or).toHaveBeenCalledWith(
      expect.stringContaining('name.ilike.%novelos-scene-beat-planning%'),
    );
    expect(query.limit).toHaveBeenCalledWith(8);
  });

  it('pushes filter and page into Supabase before requesting any rows', async () => {
    const query: Record<string, jest.Mock> = {};
    for (const method of [
      'select',
      'eq',
      'or',
      'not',
      'in',
      'overlaps',
      'order',
    ]) {
      query[method] = jest.fn(() => query);
    }
    query.range = jest
      .fn()
      .mockResolvedValue({ data: [], count: 0, error: null });
    const store = new StoryResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);
    await store.pageSkillCatalog('project-1', null, {
      page: 3,
      pageSize: 10,
      statuses: ['ACTIVE'],
      categories: ['STYLE'],
      tags: ['prose'],
      sortBy: 'priority',
      sortOrder: 'desc',
    });
    expect(query.in).toHaveBeenCalledWith('status', ['ACTIVE']);
    expect(query.in).toHaveBeenCalledWith('category', ['STYLE']);
    expect(query.overlaps).toHaveBeenCalledWith('tags', ['prose']);
    expect(query.order).toHaveBeenCalledWith('priority', { ascending: false });
    expect(query.range).toHaveBeenCalledWith(20, 29);
  });
});
