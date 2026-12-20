import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';
import type { CloudRecord } from '@server/root/modules/workspace-sync/workspace-sync-record.util';

export type ManifestCacheState = {
  generation: number;
  records: CloudRecord[] | null;
};

type RpcError = { code?: string | null; message?: string | null };

/** Optional during rolling deploys. Never derive hashes from revision alone. */
function schemaNotDeployed(error: RpcError): boolean {
  return ['PGRST202', '42883', 'PGRST205'].includes(error.code ?? '');
}

/**
 * The database RPC joins cached rows to the current mutation epoch.
 * On miss, callers must compute canonical hashes with snapshotForUser.
 */
@Injectable()
export class WorkspaceSyncManifestDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async read(projectId: string): Promise<ManifestCacheState | null> {
    const result = await this.supabase
      .createServiceRoleClient()
      .rpc('workspace_sync_manifest_read', { p_project_id: projectId });
    if (result.error) {
      if (schemaNotDeployed(result.error)) return null;
      throw workspaceSyncDatabaseError(result.error);
    }
    const value = result.data as {
      generation?: unknown;
      records?: unknown;
    } | null;
    if (
      !value ||
      !Number.isSafeInteger(value.generation) ||
      Number(value.generation) < 0 ||
      !(value.records === null || Array.isArray(value.records))
    ) {
      throw new Error('WORKSPACE_SYNC_MANIFEST_CACHE_INVALID');
    }
    return {
      generation: Number(value.generation),
      records: value.records as CloudRecord[] | null,
    };
  }

  async storeIfCurrent(
    projectId: string,
    generation: number,
    records: CloudRecord[],
  ): Promise<boolean> {
    const result = await this.supabase
      .createServiceRoleClient()
      .rpc('workspace_sync_manifest_store', {
        p_project_id: projectId,
        p_expected_generation: generation,
        p_records: records,
      });
    if (result.error) throw workspaceSyncDatabaseError(result.error);
    return result.data === true;
  }
}
