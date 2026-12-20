import {
  readWorkspaceText,
  writeWorkspaceText,
} from "@/modules/workspace-sync/infrastructure/local-workspace-files";

const BASE_ROOT = ".novelos/sync-base";

export async function readSyncBase(
  root: FileSystemDirectoryHandle,
  syncId: string,
): Promise<string | null> {
  return readWorkspaceText(root, basePath(syncId));
}

export async function writeSyncBase(
  root: FileSystemDirectoryHandle,
  syncId: string,
  content: string,
): Promise<void> {
  await writeWorkspaceText(root, basePath(syncId), content);
}

export async function removeSyncBase(
  root: FileSystemDirectoryHandle,
  syncId: string,
): Promise<void> {
  const path = basePath(syncId);
  const parts = path.split("/");
  const fileName = parts.pop();
  if (!fileName) return;

  try {
    let directory = root;
    for (const part of parts) {
      directory = await directory.getDirectoryHandle(part);
    }
    await directory.removeEntry(fileName);
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return;
    throw error;
  }
}

function basePath(syncId: string): string {
  if (!isUuid(syncId)) throw new Error("syncId không hợp lệ.");
  return `${BASE_ROOT}/${syncId}.md`;
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
    value,
  );
}
