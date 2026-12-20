import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { StoryGraphReadDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import { StoryIdeasService } from '@server/root/modules/story-workflow/story-ideas.service';
import { ideaRow } from '@server/root/modules/story-workflow/story-resources.service.spec-fixtures';

function queryChain(result: Record<string, unknown>) {
  const chain: Record<string, jest.Mock> = {};
  for (const method of [
    'select',
    'eq',
    'is',
    'in',
    'or',
    'overlaps',
    'not',
    'order',
    'limit',
  ]) {
    chain[method] = jest.fn(() => chain);
  }
  chain.range = jest.fn().mockResolvedValue(result);
  chain.maybeSingle = jest.fn().mockResolvedValue(result);
  return chain;
}

describe('SQL-first NovelOS resource search', () => {
  it('searches exact-name ideas without ever scanning listIdeas', async () => {
    const target = ideaRow({
      id: 'idea-42',
      title: 'Nhân vật cất giấu bí mật',
      source_key: 'IDEA-0042',
    });
    const ideaQuery = queryChain({ data: [target], error: null });
    ideaQuery.limit = jest
      .fn()
      .mockResolvedValue({ data: [target], error: null });
    const db = new StoryResourcesDataAccess({
      createServiceRoleClient: () => ({ from: () => ideaQuery }),
    } as never);
    const resources = {
      searchIdeaCatalog: (...args: Parameters<typeof db.searchIdeaCatalog>) =>
        db.searchIdeaCatalog(...args),
      usageForIdeaIds: jest.fn().mockResolvedValue([]),
      feedbackForIdeaIds: jest.fn().mockResolvedValue([]),
      recordEvents: jest.fn().mockResolvedValue(undefined),
      listIdeas: jest.fn(() => {
        throw new Error('FULL_IDEA_SCAN_FORBIDDEN_IN_SEARCH');
      }),
    };
    const service = new StoryIdeasService(
      { resolve: jest.fn().mockResolvedValue({ id: 'p' }) } as never,
      resources as never,
    );
    const result = await service.search('p', 'Nhân vật cất giấu bí mật');
    expect(result.ideas).toEqual([expect.objectContaining({ id: 'idea-42' })]);
    expect(ideaQuery.or).toHaveBeenCalledWith(
      expect.stringContaining('title.ilike.%Nhân%'),
    );
    expect(ideaQuery.eq).toHaveBeenCalledWith('project_id', 'p');
    expect(resources.listIdeas).not.toHaveBeenCalled();
    expect(resources.usageForIdeaIds).toHaveBeenCalledWith('p', ['idea-42']);
  });

  it('loads one canonical idea by exact UUID and never opens the full inventory', async () => {
    const id = 'b96bdeda-2a22-5799-a1ee-67638e7027fd';
    const target = ideaRow({
      id,
      title: 'Một ý tưởng riêng',
      source_key: 'IDEA-0042',
      content_md: 'Nội dung đầy đủ chỉ được đọc khi gọi getIdea.',
    });
    const resources = {
      getIdea: jest.fn().mockResolvedValue(target),
      getCanonicalIdeaGroup: jest.fn().mockResolvedValue({
        ...target,
        canonical_id: 'IDEA-0042',
        aliases: ['alias-id'],
        resource_ids: [id, 'alias-id'],
      }),
      usageForIdeaIds: jest.fn().mockResolvedValue([]),
      feedbackForIdeaIds: jest.fn().mockResolvedValue([]),
      recordEvents: jest.fn().mockResolvedValue(undefined),
      listIdeas: jest.fn(() => {
        throw new Error('FULL_IDEA_SCAN_FORBIDDEN_IN_GET');
      }),
    };
    const service = new StoryIdeasService(
      { resolve: jest.fn().mockResolvedValue({ id: 'p' }) } as never,
      resources as never,
    );
    const detail = await service.get('p', id);
    expect(detail.id).toBe(id);
    expect(detail.contentMd).toContain('Nội dung đầy đủ');
    expect(detail.aliases).toEqual(['alias-id']);
    expect(resources.getCanonicalIdeaGroup).toHaveBeenCalledWith(
      'p',
      'IDEA-0042',
    );
    expect(resources.usageForIdeaIds).toHaveBeenCalledWith('p', [
      id,
      'alias-id',
    ]);
    expect(resources.listIdeas).not.toHaveBeenCalled();
  });

  it('searches only live-owner nodes from the active graph snapshot, applying SQL filters before paging', async () => {
    const snapshotQuery = queryChain({
      data: { id: 's-1', source_knowledge_version: 'kv_1219' },
      error: null,
    });
    const nodeQuery = queryChain({
      data: [
        {
          node_id: 'node-1',
          kind: 'outline',
          subtype: 'L2',
          label: 'Đời Hư Quỷ Long',
          status: 'ACTIVE',
          data_json: {
            stableId: 'arc-2-1',
            next: 'outline:node-2',
            skillProvenance: [
              {
                skillId: 'skill-a',
                usageStatus: 'LOADED',
                contentVersionId: 'proposal-1',
              },
            ],
          },
          provenance_json: {
            ownerId: 'outline-owner',
            contentVersionId: 'proposal-1',
          },
        },
      ],
      count: 1,
      error: null,
    });
    const rpc = jest.fn().mockReturnValue(nodeQuery);
    const db = new StoryGraphReadDataAccess({
      createServiceRoleClient: () => ({
        from: () => snapshotQuery,
        rpc,
      }),
    } as never);
    const result = await db.searchActiveNodes('p', {
      query: 'Đời Hư',
      kinds: ['outline'],
      statuses: ['ACTIVE'],
      page: 2,
      pageSize: 10,
    });
    expect(result.searchStatus).toBe('MATCHED');
    expect(result.items).toEqual([
      expect.objectContaining({
        id: 'node-1',
        stableId: 'arc-2-1',
        nextNodeId: 'outline:node-2',
        resourceType: 'STORY_GRAPH_NODE',
        contentVersionId: 'proposal-1',
        skillProvenance: [
          {
            skillId: 'skill-a',
            usageStatus: 'LOADED',
            contentVersionId: 'proposal-1',
          },
        ],
      }),
    ]);
    expect(rpc).toHaveBeenCalledWith(
      'novelos_current_story_graph_nodes',
      {
        p_project_id: 'p',
        p_snapshot_id: 's-1',
      },
      { count: 'exact' },
    );
    expect(nodeQuery.eq).toHaveBeenCalledWith('snapshot_id', 's-1');
    expect(nodeQuery.in).toHaveBeenCalledWith('kind', ['outline']);
    expect(nodeQuery.in).toHaveBeenCalledWith('status', ['ACTIVE']);
    expect(nodeQuery.range).toHaveBeenCalledWith(10, 19);
    const wrong = await db.searchActiveNodes('p', { query: 'Đời Hư' });
    expect(wrong.items[0].nextNodeId).toBe('outline:node-2');
  });

  it('reports an unavailable graph separately from zero matches', async () => {
    const snapshotQuery = queryChain({ data: null, error: null });
    const from = jest.fn(() => snapshotQuery);
    const db = new StoryGraphReadDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const result = await db.searchActiveNodes('p', { query: 'L2' });
    expect(result.searchStatus).toBe('GRAPH_NOT_SYNCHRONIZED');
    expect(result.items).toHaveLength(0);
    expect(from).toHaveBeenCalledTimes(1);
  });
});
