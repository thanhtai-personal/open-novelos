import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

describe('WorkspaceSyncService project metadata lookup', () => {
  const row = {
    id: 'project-id',
    sync_id: 'project-sync-id',
    owner_user_id: 'author-id',
    slug: 'my-story',
    name: 'My Story',
    status: 'ACTIVE',
    active_knowledge_version: 7,
    sync_revision: 12,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-10-01T00:00:00.000Z',
  };

  function setup() {
    const projects = { resolveAccessible: jest.fn().mockResolvedValue(row) };
    const records = { listDocuments: jest.fn(), listEntities: jest.fn() };
    const resources = { listIdeas: jest.fn(), listMotifs: jest.fn() };
    const skills = { list: jest.fn() };
    const service = new WorkspaceSyncService(
      {} as never,
      projects as never,
      records as never,
      resources as never,
      skills as never,
      {} as never,
    );
    return { service, projects, records, resources, skills };
  }

  it('returns authorized project metadata without enumerating story content', async () => {
    const { service, projects, records, resources, skills } = setup();
    const project = await service.projectForUser('author-id', 'my-story');

    expect(project).toMatchObject({
      id: 'project-id',
      syncId: 'project-sync-id',
      knowledgeVersion: 7,
      revision: 12,
    });
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'author-id',
      'my-story',
      false,
    );
    expect(records.listDocuments).not.toHaveBeenCalled();
    expect(records.listEntities).not.toHaveBeenCalled();
    expect(resources.listIdeas).not.toHaveBeenCalled();
    expect(resources.listMotifs).not.toHaveBeenCalled();
    expect(skills.list).not.toHaveBeenCalled();
  });

  it('propagates project-access denial and never falls back to a broader lookup', async () => {
    const { service, projects, records } = setup();
    projects.resolveAccessible.mockRejectedValueOnce(
      new Error('CLOUD_WORKSPACE_NOT_FOUND'),
    );
    await expect(
      service.projectForUser('other-user', 'project-id'),
    ).rejects.toThrow('CLOUD_WORKSPACE_NOT_FOUND');
    expect(projects.resolveAccessible).toHaveBeenCalledTimes(1);
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'other-user',
      'project-id',
      false,
    );
    expect(records.listDocuments).not.toHaveBeenCalled();
  });
});
