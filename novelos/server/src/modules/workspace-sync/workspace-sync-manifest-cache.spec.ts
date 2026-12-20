import { ConflictException } from '@nestjs/common';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { WorkspaceSyncManifestDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-sync-manifest.data-access';

const project = {
  id: 'project-qa-id',
  sync_id: 'project-sync',
  owner_user_id: 'qa-editor',
  slug: 'qa-project',
  name: 'Synthetic QA',
  status: 'ACTIVE',
  active_knowledge_version: 1,
  sync_revision: 1,
  created_at: '2026-10-19T00:00:00.000Z',
  updated_at: '2026-10-19T00:00:00.000Z',
};

function serviceFixture(
  cache:
    | {
        read: jest.Mock;
        storeIfCurrent: jest.Mock;
      }
    | undefined,
) {
  const auth = {
    requireAuthor: jest.fn().mockResolvedValue({ id: 'qa-editor' }),
  };
  const projects = { resolveAccessible: jest.fn().mockResolvedValue(project) };
  const records = {
    listDocuments: jest.fn().mockResolvedValue([]),
    listEntities: jest.fn().mockResolvedValue([]),
  };
  const resources = {
    listIdeas: jest.fn().mockResolvedValue([]),
    listMotifs: jest.fn().mockResolvedValue([]),
  };
  const skills = { list: jest.fn().mockResolvedValue([]) };
  const service = new WorkspaceSyncService(
    auth as never,
    projects as never,
    records as never,
    resources as never,
    skills as never,
    {} as never,
    cache as never,
  );
  return { service, auth, projects, records, resources, skills };
}

describe('PERF-03B authorized canonical Manifest cache', () => {
  it('excludes cached tombstones by default and requires an explicit authorized opt-in', async () => {
    const deleted = {
      syncId: 'deleted-sync',
      cloudId: 'deleted-owner',
      recordType: 'DOCUMENT',
      subtype: 'CANON',
      title: 'Deleted canon',
      sourceRef: 'canon/deleted.md',
      status: 'DELETED',
      contentHash: 'old-hash',
      contentMd: '',
      contentJson: null,
      deleted: true,
      revision: 2,
    };
    const cache = {
      read: jest.fn().mockResolvedValue({ generation: 7, records: [deleted] }),
      storeIfCurrent: jest.fn(),
    };
    const { service, auth, records } = serviceFixture(cache);
    records.listDocuments.mockResolvedValue([
      {
        record: {
          id: deleted.cloudId,
          sync_id: deleted.syncId,
          document_type: 'CANON',
          slug: 'deleted',
          title: deleted.title,
          metadata_json: {},
          sync_revision: 2,
          sync_deleted_at: '2026-10-22T00:00:00Z',
        },
        version: null,
      },
    ]);

    expect((await service.manifest({} as never, 'qa-project')).records).toEqual(
      [],
    );
    expect((await service.snapshot({} as never, 'qa-project')).records).toEqual(
      [],
    );
    expect(
      (await service.listOutlineRecordsForUser('qa-editor', 'qa-project'))
        .records,
    ).toEqual([]);
    const explicit = await service.manifest({} as never, 'qa-project', true);
    expect(explicit.records).toEqual([
      expect.objectContaining({
        syncId: deleted.syncId,
        deleted: true,
      }),
    ]);
    expect(
      (await service.snapshot({} as never, 'qa-project', true)).records,
    ).toEqual([
      expect.objectContaining({ syncId: deleted.syncId, deleted: true }),
    ]);
    expect(cache.read).toHaveBeenCalledTimes(1);
    expect(auth.requireAuthor).toHaveBeenCalledTimes(4);
  });

  it('on a cache hit avoids all story and version body reads', async () => {
    const cached = [
      {
        syncId: 'qa-sync',
        cloudId: 'qa-owner',
        recordType: 'DOCUMENT',
        subtype: 'CHAPTER',
        title: 'QA',
        sourceRef: 'manuscript/qa.md',
        status: 'APPROVED',
        contentHash: 'canonical-sha256',
        contentMd: '',
        contentJson: null,
        deleted: false,
        revision: 3,
      },
    ];
    const cache = {
      read: jest.fn().mockResolvedValue({ generation: 7, records: cached }),
      storeIfCurrent: jest.fn(),
    };
    const { service, records, resources, skills, projects } =
      serviceFixture(cache);
    const result = await service.manifest({} as never, 'qa-project');
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'qa-editor',
      'qa-project',
      expect.any(Boolean),
    );
    expect(result.records).toEqual(cached);
    expect(records.listDocuments).not.toHaveBeenCalled();
    expect(records.listEntities).not.toHaveBeenCalled();
    expect(resources.listIdeas).not.toHaveBeenCalled();
    expect(skills.list).not.toHaveBeenCalled();
    expect(cache.storeIfCurrent).not.toHaveBeenCalled();
  });

  it('on a cold cache computes canonical records and stores only stripped metadata', async () => {
    const cache = {
      read: jest.fn().mockResolvedValue({ generation: 4, records: null }),
      storeIfCurrent: jest.fn().mockResolvedValue(true),
    };
    const { service, records } = serviceFixture(cache);
    const result = await service.manifest({} as never, 'qa-project');
    expect(records.listDocuments).toHaveBeenCalledTimes(1);
    expect(result.records).toEqual([]);
    expect(cache.storeIfCurrent).toHaveBeenCalledWith('project-qa-id', 4, []);
  });

  it('refuses to publish a stale cache after a concurrent mutation', async () => {
    const cache = {
      read: jest.fn().mockResolvedValue({ generation: 4, records: null }),
      storeIfCurrent: jest.fn().mockResolvedValue(false),
    };
    const { service } = serviceFixture(cache);
    await expect(
      service.manifest({} as never, 'qa-project'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('without deployed migration preserves the legacy authoritative hash read', async () => {
    const { service, records } = serviceFixture(undefined);
    const result = await service.manifest({} as never, 'qa-project');
    expect(records.listDocuments).toHaveBeenCalledTimes(1);
    expect(result.records).toEqual([]);
  });
});

describe('PERF-03B cache database rollout', () => {
  it('uses cached RPC rows and enforces numeric generation', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: { generation: 9, records: [] },
      error: null,
    });
    const access = new WorkspaceSyncManifestDataAccess({
      createServiceRoleClient: () => ({ rpc }),
    } as never);
    await expect(access.read('project-qa-id')).resolves.toEqual({
      generation: 9,
      records: [],
    });
    expect(rpc).toHaveBeenCalledWith('workspace_sync_manifest_read', {
      p_project_id: 'project-qa-id',
    });
  });

  it('treats a missing RPC during rolling migration as cache disabled', async () => {
    const access = new WorkspaceSyncManifestDataAccess({
      createServiceRoleClient: () => ({
        rpc: jest.fn().mockResolvedValue({
          data: null,
          error: { code: 'PGRST202', message: 'RPC unavailable' },
        }),
      }),
    } as never);
    await expect(access.read('project-qa-id')).resolves.toBeNull();
  });

  it('rejects malformed or unsafe epoch values', async () => {
    const access = new WorkspaceSyncManifestDataAccess({
      createServiceRoleClient: () => ({
        rpc: jest.fn().mockResolvedValue({
          data: { generation: 'unsafe', records: [] },
          error: null,
        }),
      }),
    } as never);
    await expect(access.read('project-qa-id')).rejects.toThrow(
      'WORKSPACE_SYNC_MANIFEST_CACHE_INVALID',
    );
  });
});
