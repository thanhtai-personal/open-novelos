import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';

function queryWithResult(result: unknown) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'eq', 'in', 'order', 'limit']) {
    query[method] = jest.fn(() => query);
  }
  query.then = jest.fn(
    (
      resolve: (value: unknown) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  );
  return query;
}

describe('StoryRecordsDataAccess outline refinement edges', () => {
  it('queries direct edges for the exact parent version and hydrates proposal node details', async () => {
    const edges = queryWithResult({
      data: [
        {
          id: 'edge-1',
          review_id: 'review-1',
          parent_document_id: 'parent-doc',
          parent_version_id: 'parent-v2',
          parent_stable_id: 'l1-root',
          child_document_id: 'child-doc',
          child_version_id: 'child-v1',
          child_stable_id: 'l2-arc-1',
          parent_resolution_level: 1,
          child_resolution_level: 2,
          status: 'PENDING_REVIEW',
        },
      ],
      error: null,
    });
    const documents = queryWithResult({
      data: [
        { id: 'child-doc', title: 'Child outline', slug: 'child-outline' },
      ],
      error: null,
    });
    const versions = queryWithResult({
      data: [
        {
          id: 'child-v1',
          content_json: {
            outlineUnits: [
              {
                stableId: 'l2-arc-1',
                title: 'Qua cửa Thiên Nam',
                summary: 'Mở tuyến',
              },
            ],
          },
        },
      ],
      error: null,
    });
    const reviews = queryWithResult({
      data: [
        { id: 'review-1', title: 'Child proposal', status: 'PENDING_REVIEW' },
      ],
      error: null,
    });
    const from = jest.fn(
      (table: string) =>
        ({
          outline_refinement_edges: edges,
          story_documents: documents,
          story_document_versions: versions,
          review_items: reviews,
        })[table],
    );
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    await expect(
      dataAccess.listOutlineRefinementChildren({
        projectId: 'project-1',
        parentDocumentId: 'parent-doc',
        parentVersionId: 'parent-v2',
        parentStableId: 'l1-root',
      }),
    ).resolves.toMatchObject([
      {
        parent_version_id: 'parent-v2',
        child_stable_id: 'l2-arc-1',
        status: 'PENDING_REVIEW',
        title: 'Qua cửa Thiên Nam',
        summary: 'Mở tuyến',
        reviewStatus: 'PENDING_REVIEW',
        outlineSlug: 'child-outline',
      },
    ]);

    expect(edges.eq).toHaveBeenCalledWith('parent_version_id', 'parent-v2');
    expect(edges.eq).toHaveBeenCalledWith('parent_stable_id', 'l1-root');
    expect(edges.in).toHaveBeenCalledWith('status', [
      'PENDING_REVIEW',
      'APPROVED',
    ]);
    expect(edges.limit).toHaveBeenCalledWith(201);
    expect(from).toHaveBeenCalledTimes(4);
  });

  it('does not duplicate a logical child after a stale outline is re-approved', async () => {
    const edgeRows = ['old', 'new'].map((suffix) => ({
      id: `edge-${suffix}`,
      review_id: `review-${suffix}`,
      parent_document_id: 'parent-doc',
      parent_version_id: 'parent-v1',
      parent_stable_id: 'l1-root',
      child_document_id: 'child-doc',
      child_version_id: `child-${suffix}`,
      child_stable_id: 'l2-arc-1',
      parent_resolution_level: 1,
      child_resolution_level: 2,
      status: 'APPROVED',
    }));
    const edges = queryWithResult({ data: edgeRows, error: null });
    const documents = queryWithResult({
      data: [
        { id: 'child-doc', title: 'One child document', slug: 'same-slug' },
      ],
      error: null,
    });
    const versions = queryWithResult({
      data: ['old', 'new'].map((suffix) => ({
        id: `child-${suffix}`,
        content_json: {
          outlineUnits: [
            {
              stableId: 'l2-arc-1',
              title: `L2 ${suffix}`,
            },
          ],
        },
      })),
      error: null,
    });
    const reviews = queryWithResult({
      data: [
        {
          id: 'review-old',
          title: 'Old review',
          status: 'APPROVED',
          reviewed_at: '2026-10-08T12:00:00Z',
        },
        {
          id: 'review-new',
          title: 'New review',
          status: 'APPROVED',
          reviewed_at: '2026-10-09T12:00:00Z',
        },
      ],
      error: null,
    });
    const from = jest.fn(
      (table: string) =>
        ({
          outline_refinement_edges: edges,
          story_documents: documents,
          story_document_versions: versions,
          review_items: reviews,
        })[table],
    );
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const base = {
      projectId: 'project-1',
      parentDocumentId: 'parent-doc',
      parentVersionId: 'parent-v1',
      parentStableId: 'l1-root',
    };

    const current = await dataAccess.listOutlineRefinementChildren(base);
    expect(current).toHaveLength(1);
    expect(current[0]).toMatchObject({
      id: 'edge-new',
      child_stable_id: 'l2-arc-1',
      title: 'L2 new',
      reviewStatus: 'APPROVED',
    });
    const history = await dataAccess.listOutlineRefinementChildren({
      ...base,
      includeStale: true,
    });
    expect(history).toHaveLength(2);
  });

  it('hides approved edges of soft-deleted child outlines from current graph, but preserves historical lineage', async () => {
    const edges = queryWithResult({
      data: [
        {
          id: 'edge-deleted',
          review_id: 'review-deleted',
          parent_document_id: 'parent-doc',
          parent_version_id: 'parent-v1',
          parent_stable_id: 'l2-01-01',
          child_document_id: 'deleted-l3',
          child_version_id: 'deleted-version',
          child_stable_id: 'old-l3-scene',
          parent_resolution_level: 2,
          child_resolution_level: 3,
          status: 'APPROVED',
        },
      ],
      error: null,
    });
    const documents = queryWithResult({
      data: [
        {
          id: 'deleted-l3',
          title: 'Obsolete L3',
          slug: 'obsolete',
          sync_deleted_at: '2026-10-09T04:40:30Z',
        },
      ],
      error: null,
    });
    const versions = queryWithResult({
      data: [
        {
          id: 'deleted-version',
          content_json: {
            outlineUnits: [{ stableId: 'old-l3-scene', title: 'Old scene' }],
          },
        },
      ],
      error: null,
    });
    const reviews = queryWithResult({
      data: [
        {
          id: 'review-deleted',
          title: 'Old review',
          status: 'APPROVED',
          reviewed_at: '2026-10-09T01:00:00Z',
        },
      ],
      error: null,
    });
    const from = jest.fn(
      (table: string) =>
        ({
          outline_refinement_edges: edges,
          story_documents: documents,
          story_document_versions: versions,
          review_items: reviews,
        })[table],
    );
    const dataAccess = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const base = {
      projectId: 'project-1',
      parentDocumentId: 'parent-doc',
      parentVersionId: 'parent-v1',
      parentStableId: 'l2-01-01',
    };
    await expect(
      dataAccess.listOutlineRefinementChildren(base),
    ).resolves.toEqual([]);
    const history = await dataAccess.listOutlineRefinementChildren({
      ...base,
      includeStale: true,
    });
    expect(history).toHaveLength(1);
    expect(history[0].child_document_id).toBe('deleted-l3');
  });
  it('returns revised siblings in narrative order when a cold open is inserted last by stable ID', async () => {
    const ids = ['l2-01-1', 'l2-01-2', 'l2-01-cold-open'];
    const edges = queryWithResult({
      data: ids.map((id) => ({
        id: `edge-${id}`,
        review_id: 'review-latest',
        parent_document_id: 'l1',
        parent_version_id: 'l1-v1',
        parent_stable_id: 'l1-01',
        child_document_id: 'l2',
        child_version_id: 'l2-v2',
        child_stable_id: id,
        parent_resolution_level: 1,
        child_resolution_level: 2,
        status: 'APPROVED',
      })),
      error: null,
    });
    const documents = queryWithResult({
      data: [{ id: 'l2', title: 'L2', slug: 'l2', sync_deleted_at: null }],
      error: null,
    });
    const versions = queryWithResult({
      data: [
        {
          id: 'l2-v2',
          content_json: {
            outlineUnits: [
              { stableId: 'l2-01-cold-open', order: 1, title: 'Cold open' },
              { stableId: 'l2-01-1', order: 2, title: 'Old first' },
              { stableId: 'l2-01-2', order: 3, title: 'Old second' },
            ],
          },
        },
      ],
      error: null,
    });
    const reviews = queryWithResult({
      data: [
        {
          id: 'review-latest',
          title: 'L2',
          status: 'APPROVED',
          reviewed_at: '2026-10-10T10:00:00Z',
        },
      ],
      error: null,
    });
    const from = jest.fn(
      (table: string) =>
        ({
          outline_refinement_edges: edges,
          story_documents: documents,
          story_document_versions: versions,
          review_items: reviews,
        })[table],
    );
    const access = new StoryRecordsDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);
    const rows = await access.listOutlineRefinementChildren({
      projectId: 'project',
      parentDocumentId: 'l1',
      parentVersionId: 'l1-v1',
      parentStableId: 'l1-01',
    });
    expect(rows.map((row) => row.child_stable_id)).toEqual([
      'l2-01-cold-open',
      'l2-01-1',
      'l2-01-2',
    ]);
  });
});
