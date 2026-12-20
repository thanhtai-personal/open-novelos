import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';

function queryWithResult(result: unknown) {
  const query: Record<string, jest.Mock> = {};
  for (const method of [
    'select',
    'eq',
    'neq',
    'in',
    'is',
    'not',
    'or',
    'order',
    'limit',
  ]) {
    query[method] = jest.fn(() => query);
  }
  query.maybeSingle = jest.fn().mockResolvedValue(result);
  return query;
}

describe('StoryRecordsDataAccess source path lookup', () => {
  it('checks both the requested sourcePath and the canonical slug within the project', async () => {
    const sourcePathQuery = queryWithResult({ data: null, error: null });
    const slugQuery = queryWithResult({
      data: {
        id: 'existing-canon',
        document_type: 'CANON',
        slug: 'canon-03-world-monastic-lineages',
        metadata_json: { sourcePath: 'canon/other.md' },
      },
      error: null,
    });
    const from = jest
      .fn()
      .mockReturnValueOnce(sourcePathQuery)
      .mockReturnValueOnce(slugQuery);
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      dataAccess.findCanonDocumentTarget(
        'project-id',
        'canon/03-world/monastic-lineages.md',
        'canon-03-world-monastic-lineages',
      ),
    ).resolves.toEqual(
      expect.objectContaining({
        document: expect.objectContaining({ id: 'existing-canon' }),
        match: 'SLUG',
      }),
    );

    expect(from).toHaveBeenCalledTimes(2);
    expect(sourcePathQuery.eq).toHaveBeenCalledWith('project_id', 'project-id');
    expect(sourcePathQuery.eq).toHaveBeenCalledWith(
      'metadata_json->>sourcePath',
      'canon/03-world/monastic-lineages.md',
    );
    expect(slugQuery.eq).toHaveBeenCalledWith('document_type', 'CANON');
    expect(slugQuery.eq).toHaveBeenCalledWith(
      'slug',
      'canon-03-world-monastic-lineages',
    );
  });

  it('resolves an exact sourcePath after id and slug lookup miss', async () => {
    const document = {
      id: 'document-id',
      sync_revision: 3,
      document_type: 'CANON',
      slug: 'canon-030',
      title: 'Canon 030',
      current_active_version_id: 'active-version-id',
      metadata_json: { sourcePath: 'canon/030-owner.md' },
    };
    const version = {
      id: 'active-version-id',
      document_id: 'document-id',
      version_number: 1,
      status: 'APPROVED',
      content_md: 'Current canon',
      content_json: null,
      base_version_id: null,
      knowledge_version: 1,
      created_by_type: 'AUTHOR',
      created_by_id: 'author-id',
      change_summary: null,
      created_at: '2026-09-01T00:00:00.000Z',
      reviewed_by: 'author-id',
      reviewed_at: '2026-09-01T00:00:00.000Z',
    };
    const sourcePathQuery = queryWithResult({ data: document, error: null });
    const queries = [
      queryWithResult({ data: null, error: null }),
      sourcePathQuery,
      queryWithResult({ data: version, error: null }),
    ];
    const from = jest.fn(() => queries.shift());
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    jest
      .spyOn(dataAccess, 'getCreativeChapter')
      .mockResolvedValue(null as never);

    await expect(
      dataAccess.getDocument('project-id', 'canon/030-owner.md'),
    ).resolves.toEqual({ document, version });

    expect(from).toHaveBeenCalledTimes(3);
    expect(queries).toHaveLength(0);
    expect(sourcePathQuery.eq).toHaveBeenCalledWith(
      'metadata_json->>sourcePath',
      'canon/030-owner.md',
    );
  });

  it('looks up an exact outline version only through its document in the requested project', async () => {
    const version = {
      id: 'bcabb7d7-c61b-5559-b4ef-d200174250a6',
      document_id: 'document-id',
      version_number: 2,
      status: 'PENDING_REVIEW',
      content_md: 'Outline',
      content_json: { canonCoverage: { coverageComplete: true } },
      base_version_id: 'base-version-id',
      knowledge_version: 2,
      created_by_type: 'GPT',
      created_by_id: 'author-id',
      change_summary: 'Revise outline',
      created_at: '2026-09-01T00:00:00.000Z',
      reviewed_by: null,
      reviewed_at: null,
    };
    const document = {
      id: 'document-id',
      sync_revision: 4,
      document_type: 'ARC_OUTLINE',
      slug: 'active-outline',
      title: 'Outline',
      current_active_version_id: 'active-version-id',
      metadata_json: { sourcePath: 'outlines/active-outline.md' },
    };
    const versionQuery = queryWithResult({ data: version, error: null });
    const documentQuery = queryWithResult({ data: document, error: null });
    const from = jest
      .fn()
      .mockReturnValueOnce(versionQuery)
      .mockReturnValueOnce(documentQuery);
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      dataAccess.getDocumentVersion('project-id', version.id),
    ).resolves.toEqual({ document, version });

    expect(versionQuery.eq).toHaveBeenCalledWith('id', version.id);
    expect(documentQuery.eq).toHaveBeenCalledWith('project_id', 'project-id');
    expect(documentQuery.eq).toHaveBeenCalledWith('id', document.id);
  });

  it('rejects a non-UUID version reference without querying Cloud', async () => {
    const createServiceRoleClient = jest.fn();
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient,
    } as never);

    await expect(
      dataAccess.getDocumentVersion('project-id', 'not-a-version-id'),
    ).resolves.toBeNull();
    expect(createServiceRoleClient).not.toHaveBeenCalled();
  });
});
