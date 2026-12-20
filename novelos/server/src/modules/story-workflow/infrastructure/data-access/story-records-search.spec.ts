import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';

function queryChain(data: unknown[] = []) {
  const query: Record<string, jest.Mock> = {};
  for (const operation of ['select', 'eq', 'is', 'not', 'or', 'in', 'order']) {
    query[operation] = jest.fn(() => query);
  }
  query.range = jest.fn().mockResolvedValue({ data, error: null });
  return query;
}

describe('StoryRecordsDataAccess SQL-first project-scoped discovery', () => {
  it('uses the current owner RPC and hydrates only exact matching document IDs', async () => {
    const hydrate = queryChain([]);
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: ['canon-42'], error: null });
    const from = jest.fn(() => hydrate);
    const store = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from, rpc }),
    } as never);

    await store.searchActiveDocuments('p-1', 'Long Ẩn', 20);
    expect(rpc).toHaveBeenCalledWith('novelos_mcp_search_story_candidate_ids', {
      p_project_id: 'p-1',
      p_search: 'Long Ẩn',
      p_kind: 'DOCUMENT',
      p_limit: 20,
    });
    expect(hydrate.eq).toHaveBeenCalledWith('project_id', 'p-1');
    expect(hydrate.in).toHaveBeenCalledWith('id', ['canon-42']);
    expect(hydrate.range).toHaveBeenCalledWith(0, 19);
    expect(from).toHaveBeenCalledTimes(1);
  });

  it('does not load any entity content when current project scope has no matches', async () => {
    const rpc = jest.fn().mockResolvedValue({ data: [], error: null });
    const from = jest.fn(() => {
      throw new Error('WHOLE_ENTITY_LIBRARY_SCAN_FORBIDDEN');
    });
    const store = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from, rpc }),
    } as never);

    expect(
      await store.searchActiveEntities('p-1', 'Nhân vật không tồn tại', 20),
    ).toEqual([]);
    expect(rpc).toHaveBeenCalledWith('novelos_mcp_search_story_candidate_ids', {
      p_project_id: 'p-1',
      p_search: 'Nhân vật không tồn tại',
      p_kind: 'ENTITY',
      p_limit: 20,
    });
    expect(from).not.toHaveBeenCalled();
  });

  it('rejects a failed scoped search instead of falling back to unrestricted reads', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: null,
      error: { code: 'PGRST202', message: 'RPC missing' },
    });
    const from = jest.fn();
    const store = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from, rpc }),
    } as never);
    await expect(store.searchActiveDocuments('p-1', 'Canon')).rejects.toThrow();
    expect(from).not.toHaveBeenCalled();
  });
});
