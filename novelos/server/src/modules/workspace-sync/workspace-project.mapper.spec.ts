import { WorkspaceProjectMapper } from '@server/root/modules/workspace-sync/mappers/WorkspaceProject.mapper';

describe('WorkspaceProjectMapper', () => {
  const mapper = new WorkspaceProjectMapper();
  const row = {
    id: 'project-1',
    sync_id: 'sync-1',
    owner_user_id: 'author-1',
    owner_display_name: 'Nguyễn An',
    owner_email: 'an@example.com',
    slug: 'story-one',
    name: 'Story One',
    status: 'ACTIVE',
    active_knowledge_version: 3,
    sync_revision: 8,
    created_at: '2026-09-13T12:00:00.000Z',
    updated_at: '2026-09-14T12:00:00.000Z',
  };

  it('exposes the project owner identity for admin inventory labels', () => {
    expect(mapper.map(row)).toMatchObject({
      ownerUserId: 'author-1',
      ownerDisplayName: 'Nguyễn An',
      ownerEmail: 'an@example.com',
    });
  });

  it('maps project collections', () => {
    expect(mapper.maps([row])).toEqual([mapper.map(row)]);
  });
});
