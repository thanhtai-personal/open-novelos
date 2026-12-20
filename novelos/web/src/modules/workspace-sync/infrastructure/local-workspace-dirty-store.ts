import type { LocalWorkspace } from "@/modules/workspace-sync/infrastructure/local-workspace";
import type { DirtySourceVersion } from "@/modules/workspace-sync/domain/dirty-source-version.mjs";
import { readSyncBase } from "@/modules/workspace-sync/infrastructure/sync-base-store";
import { readSyncRegistry } from "@/modules/workspace-sync/infrastructure/sync-registry";
import {
  createDirtySourceVersion,
  shouldTrackManualDirtySource,
  updateDirtySourceVersionCurrent,
} from "@/modules/workspace-sync/domain/dirty-source-version.mjs";
import {
  readWorkspaceText,
  removeWorkspaceFile,
  writeWorkspaceText,
} from "@/modules/workspace-sync/infrastructure/local-workspace-files";

const DIRTY_ROOT = ".novelos/dirty-versions";

export async function markLocalSourceDirty(
  workspace: LocalWorkspace,
  sourceRef: string,
): Promise<DirtySourceVersion | null> {
  const normalizedPath = normalizeSourceRef(sourceRef);
  if (!shouldTrackManualDirtySource(normalizedPath)) return null;
  const currentContent = await readWorkspaceText(workspace.handle, normalizedPath);
  if (currentContent === null) return null;

  const previous = await readLocalSourceDirty(workspace, normalizedPath);
  if (previous) {
    const next = updateDirtySourceVersionCurrent(previous, currentContent);
    await writeWorkspaceText(workspace.handle, dirtyPath(normalizedPath), JSON.stringify(next, null, 2));
    return next;
  }

  const registry = await readSyncRegistry(workspace.handle);
  const mapping = Object.values(registry.mappings).find((row) =>
    normalizeSourceRef(row.localPath ?? "") === normalizedPath,
  );
  const baselineContent = mapping
    ? await readSyncBase(workspace.handle, mapping.syncId)
    : null;
  const dirty = createDirtySourceVersion({
    sourceRef: normalizedPath,
    syncId: mapping?.syncId ?? null,
    baselineContent,
    currentContent,
  });
  await writeWorkspaceText(
    workspace.handle,
    dirtyPath(normalizedPath),
    JSON.stringify(dirty, null, 2),
  );
  return dirty;
}

export async function readLocalSourceDirty(
  workspace: LocalWorkspace,
  sourceRef: string,
): Promise<DirtySourceVersion | null> {
  const content = await readWorkspaceText(
    workspace.handle,
    dirtyPath(normalizeSourceRef(sourceRef)),
  );
  if (!content) return null;
  try {
    const parsed = JSON.parse(content) as DirtySourceVersion;
    return parsed.schemaVersion === 1 && parsed.status === "DIRTY" ? parsed : null;
  } catch {
    return null;
  }
}

export async function clearLocalSourceDirty(
  workspace: LocalWorkspace,
  sourceRef: string,
): Promise<void> {
  await removeWorkspaceFile(
    workspace.handle,
    dirtyPath(normalizeSourceRef(sourceRef)),
  );
}

export async function updateLocalSourceDirtyCurrent(
  workspace: LocalWorkspace,
  sourceRef: string,
  currentContent: string,
): Promise<void> {
  const normalizedPath = normalizeSourceRef(sourceRef);
  const existing = await readLocalSourceDirty(workspace, normalizedPath);
  if (!existing) {
    const registry = await readSyncRegistry(workspace.handle);
    const mapping = Object.values(registry.mappings).find((row) =>
      normalizeSourceRef(row.localPath ?? "") === normalizedPath,
    );
    const baselineContent = mapping
      ? await readSyncBase(workspace.handle, mapping.syncId)
      : null;
    const next = createDirtySourceVersion({
      sourceRef: normalizedPath,
      syncId: mapping?.syncId ?? null,
      baselineContent,
      currentContent,
    });
    await writeWorkspaceText(workspace.handle, dirtyPath(normalizedPath), JSON.stringify(next, null, 2));
    return;
  }
  const next = updateDirtySourceVersionCurrent(existing, currentContent);
  await writeWorkspaceText(workspace.handle, dirtyPath(normalizedPath), JSON.stringify(next, null, 2));
}

function dirtyPath(sourceRef: string): string {
  return `${DIRTY_ROOT}/${sourceRefHash(sourceRef)}.json`;
}

function normalizeSourceRef(value: string): string {
  return value.replaceAll("\\", "/").replace(/^\.\//u, "");
}

function sourceRefHash(value: string): string {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const byte of new TextEncoder().encode(value.toLocaleLowerCase("en-US"))) {
    hash = ((hash ^ BigInt(byte)) * prime) & mask;
  }
  return hash.toString(16).padStart(16, "0");
}
