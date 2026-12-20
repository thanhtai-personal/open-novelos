import { BadRequestException } from '@nestjs/common';
import type { Request } from 'express';
import { StoryGraphSyncService } from '@server/root/modules/workspace-sync/story-graph-sync.service';

describe('PERF-01 bounded Story Graph paging', () => {
  const request = {} as Request;
  const auth = { requireAuthor: jest.fn() };
  const projects = { resolveAccessible: jest.fn() };
  const graph = { readActivePage: jest.fn() };
  let service: StoryGraphSyncService;

  beforeEach(() => {
    jest.resetAllMocks();
    auth.requireAuthor.mockResolvedValue({ id: 'qa-author' });
    projects.resolveAccessible.mockResolvedValue({ id: 'qa-project' });
    graph.readActivePage.mockResolvedValue({
      snapshotId: '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      nodes: [],
      edges: [],
      nextCursor: null,
    });
    service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );
  });

  it('authorizes the project before loading just the requested node kind', async () => {
    await service.readActivePage(
      request,
      'qa-project',
      'outline',
      undefined,
      '30',
    );
    expect(auth.requireAuthor).toHaveBeenCalledWith(request);
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'qa-author',
      'qa-project',
      expect.any(Boolean),
    );
    expect(graph.readActivePage).toHaveBeenCalledWith(
      'qa-project',
      'outline',
      30,
      null,
      null,
    );
  });

  it('preserves the selected snapshot identity across pages', async () => {
    const snapshot = '8245f313-3792-5f62-b2dd-6cd1e3b595ec';
    await service.readActivePage(
      request,
      'qa-project',
      'chapter',
      'node:21',
      '20',
      snapshot,
    );
    expect(graph.readActivePage).toHaveBeenCalledWith(
      'qa-project',
      'chapter',
      20,
      'node:21',
      snapshot,
    );
  });

  it.each([
    ['unknown', undefined, undefined],
    ['outline', undefined, '51'],
    ['outline', 'node:21', '30'],
    ['chapter', undefined, '0'],
  ])(
    'rejects invalid page inputs before accessing author data',
    async (kind, cursor, limit) => {
      await expect(
        service.readActivePage(request, 'qa-project', kind, cursor, limit),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(auth.requireAuthor).not.toHaveBeenCalled();
      expect(graph.readActivePage).not.toHaveBeenCalled();
    },
  );
});
