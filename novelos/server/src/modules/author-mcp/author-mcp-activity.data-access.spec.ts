import {
  AuthorMcpActivityDataAccess,
  projectAuthorActivityRow,
} from '@server/root/modules/author-mcp/author-mcp-activity.data-access';

const currentTimestamp = new Date().toISOString();
const row = {
  id: 'run-1',
  project_id: 'project-1',
  author_user_id: 'author-1',
  kind: 'CHAPTER_REVISION' as const,
  status: 'RUNNING' as const,
  title: 'Revise chapter 12',
  target_type: 'DOCUMENT',
  target_id: 'chapter-12',
  result_type: null,
  result_id: null,
  error_code: null,
  created_at: currentTimestamp,
  updated_at: currentTimestamp,
  completed_at: null,
};

function queryResult(data: unknown) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['insert', 'update', 'select', 'eq', 'order', 'limit']) {
    query[method] = jest.fn().mockReturnValue(query);
  }
  query.single = jest.fn().mockResolvedValue({ data, error: null });
  query.maybeSingle = jest.fn().mockResolvedValue({ data, error: null });
  query.then = jest.fn((resolve) =>
    Promise.resolve(resolve({ data, error: null })),
  );
  return query;
}

describe('AuthorMcpActivityDataAccess', () => {
  it('starts a run scoped to the authenticated author and project', async () => {
    const query = queryResult(row);
    const from = jest.fn().mockReturnValue(query);
    const dataAccess = new AuthorMcpActivityDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      dataAccess.start({
        projectId: 'project-1',
        authorUserId: 'author-1',
        kind: 'CHAPTER_REVISION',
        title: 'Revise chapter 12',
        targetType: 'DOCUMENT',
        targetId: 'chapter-12',
      }),
    ).resolves.toMatchObject({
      id: 'run-1',
      projectId: 'project-1',
      authorUserId: 'author-1',
      status: 'RUNNING',
    });

    expect(from).toHaveBeenCalledWith('author_mcp_activity_runs');
    expect(query.insert).toHaveBeenCalledWith({
      project_id: 'project-1',
      author_user_id: 'author-1',
      kind: 'CHAPTER_REVISION',
      status: 'RUNNING',
      title: 'Revise chapter 12',
      target_type: 'DOCUMENT',
      target_id: 'chapter-12',
    });
  });

  it('constrains terminal transitions to the exact running author/project row', async () => {
    const completed = {
      ...row,
      status: 'COMPLETED',
      result_type: 'REVIEW',
      result_id: 'review-2',
      completed_at: '2026-10-04T01:05:00.000Z',
    };
    const query = queryResult(completed);
    const dataAccess = new AuthorMcpActivityDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    await dataAccess.complete({
      id: 'run-1',
      projectId: 'project-1',
      authorUserId: 'author-1',
      resultType: 'REVIEW',
      resultId: 'review-2',
    });

    expect(query.update).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'COMPLETED',
        result_type: 'REVIEW',
        result_id: 'review-2',
        completed_at: expect.any(String),
      }),
    );
    expect(query.eq.mock.calls).toEqual(
      expect.arrayContaining([
        ['id', 'run-1'],
        ['project_id', 'project-1'],
        ['author_user_id', 'author-1'],
        ['status', 'RUNNING'],
      ]),
    );
  });

  it('returns the same terminal row when a completion is retried', async () => {
    const completed = {
      ...row,
      status: 'COMPLETED',
      completed_at: currentTimestamp,
    };
    const updateQuery = queryResult(null);
    const existingQuery = queryResult(completed);
    const from = jest
      .fn()
      .mockReturnValueOnce(updateQuery)
      .mockReturnValueOnce(existingQuery);
    const dataAccess = new AuthorMcpActivityDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      dataAccess.complete({
        id: 'run-1',
        projectId: 'project-1',
        authorUserId: 'author-1',
      }),
    ).resolves.toMatchObject({ id: 'run-1', status: 'COMPLETED' });

    expect(from).toHaveBeenCalledTimes(2);
    expect(existingQuery.eq.mock.calls).toEqual(
      expect.arrayContaining([
        ['id', 'run-1'],
        ['project_id', 'project-1'],
        ['author_user_id', 'author-1'],
      ]),
    );
  });

  it('lists newest activity only for the requested author/project', async () => {
    const query = queryResult([row]);
    const dataAccess = new AuthorMcpActivityDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    await expect(
      dataAccess.listForProject({
        projectId: 'project-1',
        authorUserId: 'author-1',
        limit: 8,
      }),
    ).resolves.toHaveLength(1);

    expect(query.eq.mock.calls).toEqual(
      expect.arrayContaining([
        ['project_id', 'project-1'],
        ['author_user_id', 'author-1'],
      ]),
    );
    expect(query.order).toHaveBeenCalledWith('updated_at', {
      ascending: false,
    });
    expect(query.limit).toHaveBeenCalledWith(8);
  });

  it('projects stale running rows as interrupted without mutating storage', () => {
    expect(
      projectAuthorActivityRow(
        { ...row, updated_at: '2026-10-04T01:00:00.000Z' },
        new Date('2026-10-04T01:31:00.000Z'),
      ),
    ).toMatchObject({ status: 'INTERRUPTED', storedStatus: 'RUNNING' });
    expect(
      projectAuthorActivityRow(
        { ...row, updated_at: '2026-10-04T01:00:00.000Z' },
        new Date('2026-10-04T01:29:00.000Z'),
      ),
    ).toMatchObject({ status: 'RUNNING', storedStatus: 'RUNNING' });
  });
});
