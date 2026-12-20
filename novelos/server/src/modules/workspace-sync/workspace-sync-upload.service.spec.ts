import { createHash } from 'node:crypto';
import { WorkspaceSyncUploadService } from '@server/root/modules/workspace-sync/workspace-sync-upload.service';

describe('WorkspaceSyncUploadService', () => {
  it('assembles a complete chunk upload before writing the Cloud record', async () => {
    const uploadId = 'd0ad992f-0699-5ca5-8576-82b777d32583';
    const syncId = 'fcd857e9-5097-5b89-802e-e23bac131e63';
    const payload = JSON.stringify({
      syncId,
      recordType: 'DOCUMENT',
      subtype: 'CANON',
      title: 'Ghi Chép Địa Lý Thế Giới',
      sourceRef: 'canon/005.md',
      status: 'APPROVED',
      contentMd: '# Ghi Chép Địa Lý Thế Giới',
      contentJson: {},
    });
    const auth = {
      requireAuthor: jest
        .fn()
        .mockResolvedValue({ id: 'editor-user', role: 'editor' }),
    };
    const projects = {
      resolveAccessible: jest.fn().mockResolvedValue({ id: 'project-1' }),
    };
    const uploads = {
      listChunks: jest.fn().mockResolvedValue([
        {
          chunk_index: 0,
          total_chunks: 1,
          payload_hash: createHash('sha256').update(payload).digest('hex'),
          chunk_base64: Buffer.from(payload).toString('base64'),
        },
      ]),
      deleteUpload: jest.fn().mockResolvedValue(undefined),
    };
    const workspaceSync = {
      upsertResolved: jest.fn().mockResolvedValue({ syncId }),
    };
    const service = new WorkspaceSyncUploadService(
      auth as never,
      projects as never,
      uploads as never,
      workspaceSync as never,
    );

    await service.finalizeChunkUpload({} as never, 'project-1', {
      uploadId,
      syncId,
    });

    expect(uploads.deleteUpload).toHaveBeenCalledWith(
      expect.objectContaining({ uploadId, recordSyncId: syncId }),
    );
    expect(workspaceSync.upsertResolved).toHaveBeenCalledWith(
      'editor-user',
      'project-1',
      expect.objectContaining({
        syncId,
        contentMd: '# Ghi Chép Địa Lý Thế Giới',
      }),
    );
  });
});
