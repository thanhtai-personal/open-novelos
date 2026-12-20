import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';

describe('workspaceSyncDatabaseError', () => {
  it('reports a Cloud project slug collision explicitly', () => {
    const error = workspaceSyncDatabaseError({
      code: '23505',
      message:
        'duplicate key value violates unique constraint "idx_projects_owner_slug_unique"',
      details:
        'Key (owner_user_id, slug)=(author-1, demo-story) already exists.',
    });

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'CLOUD_WORKSPACE_SLUG_TAKEN',
      message: 'This slug is already used by one of your Cloud projects',
    });
  });

  it('reports ambiguous chapter owner adoption as a conflict without changing story data', () => {
    const error = workspaceSyncDatabaseError({
      message: 'CHAPTER_OWNER_AMBIGUOUS',
    });
    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      code: 'CHAPTER_OWNER_AMBIGUOUS',
    });
  });

  it('identifies a missing Resource Explorer migration', () => {
    const error = workspaceSyncDatabaseError({
      code: 'PGRST202',
      message:
        'Could not find the function public.novelos_resource_explorer_page in the schema cache',
    });
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect((error as ServiceUnavailableException).getResponse()).toMatchObject({
      code: 'RESOURCE_EXPLORER_MIGRATION_REQUIRED',
    });
  });
});
