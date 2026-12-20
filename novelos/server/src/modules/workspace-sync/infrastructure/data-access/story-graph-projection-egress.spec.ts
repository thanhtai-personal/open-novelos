import { StoryGraphProjectionDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';

describe('StoryGraphProjectionDataAccess low-egress snapshot preflight', () => {
  const makeAccess = (data: { id: string; content_hash: string } | null) => {
    const maybeSingle = jest.fn().mockResolvedValue({ data, error: null });
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      maybeSingle,
    };
    const from = jest.fn().mockReturnValue(query);
    const supabase = { createServiceRoleClient: jest.fn(() => ({ from })) };
    const access = new StoryGraphProjectionDataAccess(supabase as never);
    return { access, from, query };
  };

  it('selects only the two indexed snapshot fields, without nodes or edges', async () => {
    const { access, from, query } = makeAccess({
      id: 'snapshot-1',
      content_hash: 'hash-1',
    });
    await expect(access.readActiveMetadata('project-1')).resolves.toEqual({
      snapshotId: 'snapshot-1',
      contentHash: 'hash-1',
    });
    expect(from).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledWith('story_graph_snapshots');
    expect(query.select).toHaveBeenCalledWith('id,content_hash');
    expect(query.eq).toHaveBeenCalledWith('project_id', 'project-1');
    expect(query.eq).toHaveBeenCalledWith('status', 'ACTIVE');
    expect(query.order).toHaveBeenCalledWith('activated_at', {
      ascending: false,
    });
    expect(query.limit).toHaveBeenCalledWith(1);
  });

  it('uses an explicit null baseline for an empty cloud graph', async () => {
    const { access, from } = makeAccess(null);
    await expect(access.readActiveMetadata('project-1')).resolves.toBeNull();
    expect(from).toHaveBeenCalledTimes(1);
  });
});
