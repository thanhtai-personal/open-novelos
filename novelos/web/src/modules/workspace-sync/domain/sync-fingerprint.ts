import type { SyncPlan, SyncPlanItem } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function syncItemFingerprint(item: SyncPlanItem): string {
  return JSON.stringify({
    syncId: item.syncId,
    action: item.action,
    reason: item.reason ?? null,
    local: item.local ? [item.local.contentHash, item.local.contentMd, item.local.localPath, item.local.sourceRef] : null,
    cloud: item.cloud ? [item.cloud.cloudId, item.cloud.contentHash, item.cloud.revision, item.cloud.deleted, item.cloud.sourceRef] : null,
    mapping: item.mapping ? [item.mapping.baseHash, item.mapping.localPath, item.mapping.cloudId, item.mapping.cloudRevision] : null,
  });
}

export function syncPlanFingerprint(plan: SyncPlan): string {
  return JSON.stringify([
    plan.direction,
    plan.force ?? false,
    plan.items.map(syncItemFingerprint),
  ]);
}
