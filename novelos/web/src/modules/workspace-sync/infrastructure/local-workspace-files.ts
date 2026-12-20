import { isSafeWorkspacePath } from "@story-markdown/markdown-utils.mjs";
import { retryStaleFileSystemOperation } from "@/modules/workspace-sync/infrastructure/local-workspace-file-retry.mjs";

type DirectoryWithValues = FileSystemDirectoryHandle & {
  values(): AsyncIterableIterator<FileSystemHandle>;
};

const IGNORED_DIRECTORIES = new Set([
  ".git",
  ".novelos",
  "node_modules",
  "dist",
  "build",
]);

export async function readWorkspaceText(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<string | null> {
  return retryStaleFileSystemOperation(async () => {
    try {
      const fileHandle = await getFileHandle(root, relativePath, false);
      const file = await fileHandle.getFile();
      return file.text();
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  });
}

export async function writeWorkspaceText(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  content: string,
  expectedContent?: string | null,
): Promise<void> {
  await retryStaleFileSystemOperation(async () => {
    if (expectedContent !== undefined) {
      const currentBeforeWrite = await readWorkspaceText(root, relativePath);
      if (currentBeforeWrite !== expectedContent) {
        if (currentBeforeWrite === content) return;
        throw new Error(`LOCAL_SYNC_CONFLICT: ${relativePath}`);
      }
    }

    const fileHandle = await getFileHandle(root, relativePath, true);
    const writable = await fileHandle.createWritable();
    try {
      // Recheck after opening the atomic stream, before committing any replacement.
      if (expectedContent !== undefined) {
        const current = await (await fileHandle.getFile()).text();
        if (current !== (expectedContent ?? "")) {
          if (current === content) {
            await writable.abort().catch(() => undefined);
            return;
          }
          throw new Error(`LOCAL_SYNC_CONFLICT: ${relativePath}`);
        }
      }
      await writable.write(content);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => undefined);
      throw error;
    }
  });
}

export async function listWorkspaceMarkdownFiles(
  root: FileSystemDirectoryHandle,
): Promise<string[]> {
  return retryStaleFileSystemOperation(async () => {
    const output: string[] = [];
    await walk(root, "", output);
    return output.sort((left, right) => left.localeCompare(right));
  });
}

export async function listWorkspaceProjectDataFiles(
  root: FileSystemDirectoryHandle,
): Promise<string[]> {
  return retryStaleFileSystemOperation(async () => {
    const candidates: Array<{ directory: string; pattern: RegExp }> = [
      { directory: ".novelos/plans/scenes", pattern: /^chapter-\d{4,6}\.json$/iu },
      { directory: ".novelos/plans/chapter-list", pattern: /^draft\.json$/iu },
      { directory: ".novelos/plans/chapter-list/ready", pattern: /^chapter-list-ready-\d+\.json$/iu },
      { directory: ".novelos/plans/chapters", pattern: /^(?:chapter-)?\d{1,6}\.(?:approved|proposal)\.json$/iu },
      { directory: ".novelos/config", pattern: /^novel-os\.json$/iu },
      { directory: ".novelos/state/characters", pattern: /^characters\.json$/iu },
      { directory: ".novelos/state/timeline", pattern: /^(?:timeline|chapter-state-timeline|chapter-projection-corrections)\.json$/iu },
    ];
    const output: string[] = [];
    for (const candidate of candidates) {
      let directory: FileSystemDirectoryHandle;
      try {
        directory = await getDirectoryHandle(root, candidate.directory.split("/"), false);
      } catch (error) {
        if (isNotFound(error)) continue;
        throw error;
      }
      const iterable = directory as DirectoryWithValues;
      for await (const entry of iterable.values()) {
        if (entry.kind === "file" && candidate.pattern.test(entry.name)) {
          output.push(`${candidate.directory}/${entry.name}`);
        }
      }
    }
    return output.sort((left, right) => left.localeCompare(right));
  });
}

export async function trashWorkspaceFile(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  expectedContent?: string | null,
): Promise<void> {
  assertSafePath(relativePath);
  const stamp = new Date().toISOString().replace(/[:.]/gu, "-");
  await retryStaleFileSystemOperation(async () => {
    const content = await readWorkspaceText(root, relativePath);
    if (expectedContent !== undefined && content !== expectedContent) throw new Error(`LOCAL_SYNC_CONFLICT: ${relativePath}`);
    if (content === null) return;

    await writeWorkspaceText(
      root,
      `.novelos/trash/${stamp}/${relativePath}`,
      content,
    );

    const parts = relativePath.split("/");
    const fileName = parts.pop();
    if (!fileName) return;
    const parent = await getDirectoryHandle(root, parts, false);
    if (await readWorkspaceText(root, relativePath) !== content) throw new Error(`LOCAL_SYNC_CONFLICT: ${relativePath}`);
    await parent.removeEntry(fileName);
  });
}

export async function removeWorkspaceFile(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<void> {
  assertSafePath(relativePath);
  const parts = relativePath.split("/");
  const fileName = parts.pop();
  if (!fileName) return;
  await retryStaleFileSystemOperation(async () => {
    try {
      const parent = await getDirectoryHandle(root, parts, false);
      await parent.removeEntry(fileName);
    } catch (error) {
      if (isNotFound(error)) return;
      throw error;
    }
  });
}

export async function ensureWorkspaceDirectory(
  root: FileSystemDirectoryHandle,
  relativePath: string,
): Promise<void> {
  const parts = normalizedParts(relativePath);
  await retryStaleFileSystemOperation(async () => {
    await getDirectoryHandle(root, parts, true);
  });
}

async function walk(
  directory: FileSystemDirectoryHandle,
  prefix: string,
  output: string[],
): Promise<void> {
  const iterable = directory as DirectoryWithValues;
  for await (const entry of iterable.values()) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === "directory") {
      if (IGNORED_DIRECTORIES.has(entry.name)) continue;
      await walk(entry as FileSystemDirectoryHandle, relativePath, output);
      continue;
    }
    if (entry.kind === "file" && entry.name.toLowerCase().endsWith(".md")) {
      output.push(relativePath);
    }
  }
}

async function getFileHandle(
  root: FileSystemDirectoryHandle,
  relativePath: string,
  create: boolean,
): Promise<FileSystemFileHandle> {
  assertSafePath(relativePath);
  const parts = relativePath.split("/");
  const fileName = parts.pop();
  if (!fileName) throw new Error("Đường dẫn file không hợp lệ.");
  const directory = await getDirectoryHandle(root, parts, create);
  return directory.getFileHandle(fileName, { create });
}

async function getDirectoryHandle(
  root: FileSystemDirectoryHandle,
  parts: string[],
  create: boolean,
): Promise<FileSystemDirectoryHandle> {
  let current = root;
  for (const part of parts) {
    if (!part) continue;
    current = await current.getDirectoryHandle(part, { create });
  }
  return current;
}

function normalizedParts(relativePath: string): string[] {
  assertSafePath(relativePath);
  return relativePath.replaceAll("\\", "/").split("/").filter(Boolean);
}

function assertSafePath(relativePath: string): void {
  if (!isSafeWorkspacePath(relativePath)) {
    throw new Error(`Unsafe workspace path: ${relativePath}`);
  }
}

function isNotFound(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotFoundError";
}
