import type {
  SyncMappingEntry,
  SyncRegistry,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { readWorkspaceText, writeWorkspaceText } from "@/modules/workspace-sync/infrastructure/local-workspace-files";

const SYNC_REGISTRY_PATH = ".novelos/sync.json";

export async function readSyncRegistry(
  root: FileSystemDirectoryHandle,
): Promise<SyncRegistry> {
  const content = await readWorkspaceText(root, SYNC_REGISTRY_PATH);
  if (!content) return emptySyncRegistry();

  try {
    const parsed = JSON.parse(content) as Partial<SyncRegistry>;
    return {
      formatVersion: 1,
      remoteProjectId:
        typeof parsed.remoteProjectId === "string"
          ? parsed.remoteProjectId
          : undefined,
      remoteProjectSyncId:
        typeof parsed.remoteProjectSyncId === "string"
          ? parsed.remoteProjectSyncId
          : undefined,
      pendingCloudCommitCount: normalizePendingCount(
        parsed.pendingCloudCommitCount,
      ),
      mappings: normalizeMappings(parsed.mappings),
    };
  } catch {
    throw new Error(
      ".novelos/sync.json không hợp lệ. Hãy sửa hoặc đổi tên file trước khi sync.",
    );
  }
}

export async function writeSyncRegistry(
  root: FileSystemDirectoryHandle,
  registry: SyncRegistry,
): Promise<void> {
  await writeWorkspaceText(
    root,
    SYNC_REGISTRY_PATH,
    `${JSON.stringify(registry, null, 2)}\n`,
  );
}

export function emptySyncRegistry(): SyncRegistry {
  return {
    formatVersion: 1,
    mappings: {},
  };
}

export function updateSyncMapping(
  registry: SyncRegistry,
  entry: SyncMappingEntry,
): SyncRegistry {
  return {
    ...registry,
    mappings: {
      ...registry.mappings,
      [entry.syncId]: entry,
    },
  };
}

export function removeSyncMapping(
  registry: SyncRegistry,
  syncId: string,
): SyncRegistry {
  const mappings = { ...registry.mappings };
  delete mappings[syncId];
  return { ...registry, mappings };
}

function normalizeMappings(
  value: SyncRegistry["mappings"] | undefined,
): Record<string, SyncMappingEntry> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([key, entry]) =>
        key.length > 0 &&
        entry &&
        typeof entry === "object" &&
        typeof entry.syncId === "string",
    ),
  );
}

function normalizePendingCount(value: unknown): number | undefined {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : undefined;
}
