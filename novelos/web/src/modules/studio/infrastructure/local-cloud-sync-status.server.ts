import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { summarizeLocalCloudSyncStatus, type LocalCloudSyncStatus } from "@/modules/workspace-sync/domain/local-cloud-sync-status.mjs";
import { parseWorkspaceRecord } from "@/modules/workspace-sync/domain/workspace-record-parser.mjs";
import type { SyncRegistry } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { readJson } from "@/modules/studio/infrastructure/studio-server.utils";

const SYNC_ROOTS = [
  "canon",
  "characters",
  "worlds",
  "outlines",
  "timelines",
  "writing-profile",
  "motifs",
  "ideas/items",
  "manuscript/raw",
  "manuscript/drafts",
  "manuscript/ready",
] as const;

export async function readLocalCloudSyncStatus(root: string): Promise<LocalCloudSyncStatus> {
  const registry = await readJson<SyncRegistry | null>(
    path.join(root, ".novelos", "sync.json"),
    null,
  );
  if (!registry?.remoteProjectId) {
    return summarizeLocalCloudSyncStatus({ mappings: {}, records: [] });
  }

  const paths = await listSyncableMarkdown(root);
  const records: Array<{ syncId: string; contentHash: string }> = [];
  for (let start = 0; start < paths.length; start += 24) {
    const batch = await Promise.all(paths.slice(start, start + 24).map(async (sourceRef) => {
      try {
        const content = await fsp.readFile(path.join(root, sourceRef), "utf8");
        return parseWorkspaceRecord(sourceRef, content);
      } catch {
        return null;
      }
    }));
    for (const record of batch) {
      if (record?.syncId) records.push({ syncId: record.syncId, contentHash: record.contentHash });
    }
  }

  return summarizeLocalCloudSyncStatus({
    remoteProjectId: registry.remoteProjectId,
    pendingCloudCommitCount: registry.pendingCloudCommitCount,
    mappings: registry.mappings ?? {},
    records,
  });
}

async function listSyncableMarkdown(root: string): Promise<string[]> {
  const files: string[] = [];
  for (const relativeRoot of SYNC_ROOTS) {
    const absoluteRoot = path.join(root, relativeRoot);
    if (!fs.existsSync(absoluteRoot)) continue;
    const stack = [absoluteRoot];
    while (stack.length) {
      const current = stack.pop()!;
      for (const entry of await fsp.readdir(current, { withFileTypes: true })) {
        if (entry.isSymbolicLink()) continue;
        const absolute = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(absolute);
        } else if (entry.isFile() && entry.name.toLocaleLowerCase().endsWith(".md")) {
          files.push(path.relative(root, absolute).split(path.sep).join("/"));
        }
      }
    }
  }
  return files;
}
