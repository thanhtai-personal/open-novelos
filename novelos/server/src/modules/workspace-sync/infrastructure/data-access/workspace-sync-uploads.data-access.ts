import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';
import type { SyncUploadChunkRow } from '@server/root/modules/workspace-sync/workspace-sync-upload.util';

type StoredSyncUploadChunkRow = SyncUploadChunkRow & {
  upload_id: string;
  project_id: string;
  owner_user_id: string;
  record_sync_id: string;
};

@Injectable()
export class WorkspaceSyncUploadsDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async storeChunk(input: {
    uploadId: string;
    projectId: string;
    ownerUserId: string;
    recordSyncId: string;
    chunkIndex: number;
    totalChunks: number;
    payloadHash: string;
    chunkBase64: string;
  }): Promise<void> {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('workspace_sync_upload_chunks').upsert(
      {
        upload_id: input.uploadId,
        project_id: input.projectId,
        owner_user_id: input.ownerUserId,
        record_sync_id: input.recordSyncId,
        chunk_index: input.chunkIndex,
        total_chunks: input.totalChunks,
        payload_hash: input.payloadHash,
        chunk_base64: input.chunkBase64,
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      },
      { onConflict: 'upload_id,project_id,owner_user_id,chunk_index' },
    );
    if (error) throw workspaceSyncDatabaseError(error);
  }

  async listChunks(input: {
    uploadId: string;
    projectId: string;
    ownerUserId: string;
    recordSyncId: string;
  }): Promise<StoredSyncUploadChunkRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('workspace_sync_upload_chunks')
      .select(
        'upload_id,project_id,owner_user_id,record_sync_id,chunk_index,total_chunks,payload_hash,chunk_base64',
      )
      .eq('upload_id', input.uploadId)
      .eq('project_id', input.projectId)
      .eq('owner_user_id', input.ownerUserId)
      .eq('record_sync_id', input.recordSyncId)
      .order('chunk_index');
    if (error) throw workspaceSyncDatabaseError(error);
    return (data ?? []) as StoredSyncUploadChunkRow[];
  }

  async deleteUpload(input: {
    uploadId: string;
    projectId: string;
    ownerUserId: string;
    recordSyncId: string;
  }): Promise<void> {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client
      .from('workspace_sync_upload_chunks')
      .delete()
      .eq('upload_id', input.uploadId)
      .eq('project_id', input.projectId)
      .eq('owner_user_id', input.ownerUserId)
      .eq('record_sync_id', input.recordSyncId);
    if (error) throw workspaceSyncDatabaseError(error);
  }

  async deleteExpired(): Promise<void> {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client
      .from('workspace_sync_upload_chunks')
      .delete()
      .lt('expires_at', new Date().toISOString());
    if (error) throw workspaceSyncDatabaseError(error);
  }
}
