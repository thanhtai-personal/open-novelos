import { withWorkspaceSyncLock } from "@/modules/workspace-sync/domain/workspace-sync-run-lock.mjs";
import type { SyncPlanItem } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { getWorkspaceStorageSyncAdapter } from "@/modules/storage-providers/services/workspace-storage-provider-registry";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { localSaveCloudMessage } from "@/modules/workspace-sync/domain/local-save-cloud-message.mjs";
import type { LocalSaveCloudMessageOutcome } from "@/modules/workspace-sync/domain/local-save-cloud-message.mjs";
import { localWorkspaceApi } from "@/modules/workspace-sync/api/local-workspace.api";
import type { DirtySourceVersion } from "@/modules/workspace-sync/domain/dirty-source-version.mjs";
import { shouldClearDirtySourceAfterAiSync } from "@/modules/workspace-sync/domain/dirty-source-version.mjs";

export type AiDirtySourceResolution = {
  sourceRef: string;
  consumedCurrentContent: string;
};

export type LocalSaveCloudOutcome =
  | { status: "UNLINKED" | "OFFLINE" | "SIGNED_OUT" | "LOCAL_UNAVAILABLE" | "NOT_SYNCABLE" }
  | { status: "SYNCED"; changed: number }
  | { status: "CONFLICT"; sourceRef: string }
  | { status: "FAILED"; message: string };

export function localSaveOutcomeMessage(
  outcome: LocalSaveCloudOutcome,
  t?: (vietnamese: string, english: string) => string,
) {
  return localSaveCloudMessage(outcome as LocalSaveCloudMessageOutcome, t);
}

export async function syncLocalSaveToCloud(
  remoteProjectId: string | null | undefined,
  sourceRefs: string[],
  options: {
    includeStoryGraph?: boolean;
    aiResolvedDirtySources?: AiDirtySourceResolution[];
    /** AI writes already carry their own reconciliation snapshot. */
    trackDirtySources?: boolean;
    upgradeVersion?: boolean;
  } = {},
): Promise<LocalSaveCloudOutcome> {
  const localCloudSync = getWorkspaceStorageSyncAdapter("local-cloud");
  try {
    const dirtyBeforeAi = new Map<string, DirtySourceVersion>();
    const restored = await workspaceConnectionService.restoreRecentLocalWorkspace(remoteProjectId ?? undefined);
    const workspace = restored.workspace;
    const registry = restored.registry;
    if (workspace && (!remoteProjectId || registry?.remoteProjectId === remoteProjectId)) {
      const aiResolutions = new Map(
        (options.aiResolvedDirtySources ?? []).map((entry) => [normalizeSourceRef(entry.sourceRef), entry]),
      );
      const requestedRefs = new Set(sourceRefs.map(normalizeSourceRef));
      if ([...aiResolutions.keys()].some((sourceRef) => !requestedRefs.has(sourceRef))) {
        return { status: "FAILED", message: "AI dirty resolution must include every resolved source in the sync request." };
      }

      for (const [normalizedRef, resolution] of aiResolutions) {
        const dirty = await localWorkspaceApi.readSourceDirty(workspace, resolution.sourceRef);
        if (!dirty || dirty.currentContent !== resolution.consumedCurrentContent) {
          return { status: "FAILED", message: `Dirty source changed before AI resolution: ${resolution.sourceRef}. Reload it and retry.` };
        }
        const currentSourceContent = await localWorkspaceApi.readSourceContent(workspace, resolution.sourceRef);
        if (currentSourceContent === null) {
          return { status: "FAILED", message: `AI-resolved source is missing locally: ${resolution.sourceRef}.` };
        }
        dirtyBeforeAi.set(normalizedRef, dirty);
        await localWorkspaceApi.updateDirtySourceCurrent(workspace, resolution.sourceRef, currentSourceContent);
      }

      for (const sourceRef of sourceRefs) {
        if (options.trackDirtySources !== false && !aiResolutions.has(normalizeSourceRef(sourceRef))) {
          await localWorkspaceApi.markSourceDirty(workspace, sourceRef);
        }
      }

    }

    if (!remoteProjectId) return { status: "UNLINKED" };
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      return { status: "OFFLINE" };
    }
    if (!workspaceConnectionService.loadCloudSession()) {
      return { status: "SIGNED_OUT" };
    }
    if (!workspace || !registry) {
      return { status: "LOCAL_UNAVAILABLE" };
    }
    if (registry.remoteProjectId !== remoteProjectId) {
      return { status: "UNLINKED" };
    }

    const result = await withWorkspaceSyncLock(
      `${workspace.manifest.workspaceId}:${remoteProjectId}`,
      async () => {
        const preparation = await localCloudSync.preview({
          workspace,
          projectId: remoteProjectId,
          direction: "LOCAL_TO_CLOUD",
        });
        const matching = preparation.plan.items.filter((item) =>
          matchesSourceRef(item, sourceRefs),
        );
        if (matching.length === 0 && !options.includeStoryGraph) {
          return { kind: "not-syncable" as const };
        }

        const execution = await localCloudSync.execute({
          workspace,
          preparation,
          // Preview and execute run consecutively under the same local sync lock.
          // Cloud writes still enforce expectedRevision, so a second full
          // workspace snapshot would add egress without weakening conflict safety.
          options: {
            localSaveSourceRefs: sourceRefs,
            includeStoryGraph: options.includeStoryGraph,
            upgradeVersion: options.upgradeVersion,
            revalidateBeforeExecute: false,
          },
        });
        await workspaceConnectionService.rememberSyncOutcome(workspace, execution);
        const targetConflict = execution.conflicts.find((item) =>
          matchesSourceRef(item, sourceRefs),
        );
        if (targetConflict) {
          return {
            kind: "conflict" as const,
            sourceRef: targetConflict.local?.sourceRef ?? targetConflict.cloud?.sourceRef ?? "",
          };
        }
        if (execution.failures.length || execution.commitError || execution.storyGraphError || execution.pendingCloudCommitCount > 0) {
          return {
            kind: "failed" as const,
            message: execution.failures[0]?.message ?? execution.commitError ?? execution.storyGraphError ?? "Cloud chưa xác nhận hoàn tất lưu.",
          };
        }
        if (options.includeStoryGraph && execution.storyGraphSynced !== true) {
          return {
            kind: "failed" as const,
            message: "Cloud has not confirmed the story graph save.",
          };
        }
        for (const resolution of options.aiResolvedDirtySources ?? []) {
          const normalizedRef = normalizeSourceRef(resolution.sourceRef);
          const dirtyBefore = dirtyBeforeAi.get(normalizedRef);
          const item = matching.find((candidate) => matchesSourceRef(candidate, [resolution.sourceRef]));
          if (!dirtyBefore || !item?.local) continue;
          const cloudSaveConfirmed = item.action === "NOOP"
            ? Boolean(item.cloud && !item.cloud.deleted && item.cloud.contentHash === item.local.contentHash)
            : item.action === "CREATE_CLOUD" || item.action === "UPDATE_CLOUD";
          const currentSourceContent = await localWorkspaceApi.readSourceContent(workspace, resolution.sourceRef);
          const currentDirty = await localWorkspaceApi.readSourceDirty(workspace, resolution.sourceRef);
          const canClear = shouldClearDirtySourceAfterAiSync({
            dirty: dirtyBefore,
            consumedCurrentContent: resolution.consumedCurrentContent,
            currentSourceContent,
            syncedCloudContent: item.local.contentMd,
            cloudSaveConfirmed,
          }) && currentDirty?.baselineContent === dirtyBefore.baselineContent
            && currentDirty.currentContent === currentSourceContent;
          if (canClear) {
            await localWorkspaceApi.clearSourceDirty(workspace, resolution.sourceRef);
          } else if (currentSourceContent !== null) {
            await localWorkspaceApi.updateDirtySourceCurrent(workspace, resolution.sourceRef, currentSourceContent);
          }
        }
        return { kind: "synced" as const, changed: execution.cloudChanges };
      },
    );

    switch (result.kind) {
      case "not-syncable":
        return { status: "NOT_SYNCABLE" };
      case "conflict":
        return { status: "CONFLICT", sourceRef: result.sourceRef };
      case "failed":
        return { status: "FAILED", message: result.message };
      default:
        return { status: "SYNCED", changed: result.changed };
    }
  } catch (cause) {
    if (!remoteProjectId) return { status: "UNLINKED" };
    return {
      status: "FAILED",
      message: cause instanceof Error ? cause.message : "Không ghi được dữ liệu lên Cloud.",
    };
  }
}

export function syncAiResolvedLocalSourceToCloud(
  remoteProjectId: string | null | undefined,
  sourceRef: string,
  consumedCurrentContent: string,
): Promise<LocalSaveCloudOutcome> {
  return syncLocalSaveToCloud(remoteProjectId, [sourceRef], {
    aiResolvedDirtySources: [{ sourceRef, consumedCurrentContent }],
  });
}

/** Sync files written by an AI action while preserving concurrent author edits. */
export async function syncAiGeneratedLocalSaveToCloud(
  remoteProjectId: string | null | undefined,
  sourceRefs: string[],
  options: { includeStoryGraph?: boolean } = {},
): Promise<LocalSaveCloudOutcome> {
  const aiResolvedDirtySources = await readLocalContentsForAiResolution(remoteProjectId, sourceRefs);
  return syncLocalSaveToCloud(remoteProjectId, sourceRefs, {
    ...options,
    aiResolvedDirtySources,
    trackDirtySources: false,
  });
}

export async function syncLocalStoryGraphToCloud(
  remoteProjectId?: string | null,
  options: { upgradeVersion?: boolean } = {},
): Promise<LocalSaveCloudOutcome> {
  if (!remoteProjectId) return { status: "UNLINKED" };
  try {
    return syncLocalSaveToCloud(
      remoteProjectId,
      [".novelos/state/graph/story-graph.json"],
      { includeStoryGraph: true, ...options },
    );
  } catch (cause) {
    return {
      status: "FAILED",
      message: cause instanceof Error ? cause.message : "Không thể đọc story graph Local.",
    };
  }
}

export function syncAiGeneratedLocalStoryGraphToCloud(
  remoteProjectId?: string | null,
): Promise<LocalSaveCloudOutcome> {
  return syncAiGeneratedLocalSaveToCloud(
    remoteProjectId,
    [".novelos/state/graph/story-graph.json"],
    { includeStoryGraph: true },
  );
}

async function readLocalContentsForAiResolution(
  remoteProjectId: string | null | undefined,
  sourceRefs: string[],
): Promise<AiDirtySourceResolution[]> {
  if (!remoteProjectId || sourceRefs.length === 0) return [];
  try {
    const restored = await workspaceConnectionService.restoreRecentLocalWorkspace(remoteProjectId);
    if (!restored.workspace || !restored.registry || restored.registry.remoteProjectId !== remoteProjectId) return [];
    const entries = await Promise.all(sourceRefs.map(async (sourceRef) => {
      const dirty = await localWorkspaceApi.readSourceDirty(restored.workspace!, sourceRef);
      if (!dirty) return null;
      const content = await localWorkspaceApi.readSourceContent(restored.workspace!, sourceRef);
      return typeof content === "string" ? { sourceRef, consumedCurrentContent: content } : null;
    }));
    return entries.filter((entry): entry is AiDirtySourceResolution => Boolean(entry));
  } catch {
    // The underlying sync call still reports LOCAL_UNAVAILABLE/FAILED. A
    // missing snapshot must never prevent the normal Cloud attempt.
    return [];
  }
}

function matchesSourceRef(item: SyncPlanItem, sourceRefs: string[]): boolean {
  const sourceRef = item.local?.localPath ?? item.local?.sourceRef ?? item.cloud?.sourceRef;
  if (!sourceRef) return false;
  const normalized = normalizeSourceRef(sourceRef);
  return sourceRefs.some((target) => normalizeSourceRef(target) === normalized);
}

function normalizeSourceRef(sourceRef: string): string {
  return sourceRef.replaceAll("\\", "/").replace(/^\.\//u, "").toLocaleLowerCase("en-US");
}
