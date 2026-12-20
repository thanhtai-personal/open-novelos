import {
  serializeSyncRecord,
  serializeWorkspaceManifest,
} from "@story-markdown/story-markdown-serializer.mjs";
import type {
  RawLocalRecord,
  WorkspaceManifest,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { parseWorkspaceRecord } from "@/modules/workspace-sync/domain/workspace-record-parser.mjs";
import { incorporateOutlineSidecar } from "@/modules/workspace-sync/domain/outline-sidecar-sync.mjs";
import { parseLocalProjectDataRecord, parseCloudProjectDataForLocalWrite } from "@/modules/workspace-sync/domain/project-data-record.mjs";
import {
  readLocalSkillIndex,
  safeTargetPath,
  skillIndexPath,
} from "@/modules/workspace-sync/infrastructure/local-workspace-path";
import {
  cleanNovelOsMetadata,
  readLegacyNovelOsMetadata,
  readLocalRecordMetadata,
  trashLocalRecordMetadata,
  writeLocalRecordMetadata,
  type LocalRecordMetadata,
} from "@/modules/workspace-sync/infrastructure/local-workspace-metadata";
import {
  ensureWorkspaceDirectory,
  listWorkspaceMarkdownFiles,
  listWorkspaceProjectDataFiles,
  readWorkspaceText,
  trashWorkspaceFile,
  writeWorkspaceText,
} from "@/modules/workspace-sync/infrastructure/local-workspace-files";
import {
  ensureReadWritePermission,
  saveWorkspaceHandle,
} from "@/modules/workspace-sync/infrastructure/workspace-handle-store";
const MANIFEST_PATH = "novelos.json";
const INITIAL_DIRECTORIES = [
  "canon",
  "characters",
  "outlines",
  "timelines",
  "manuscript/raw",
  "manuscript/drafts",
  "manuscript/ready",
  "ideas/items",
  "motifs",
  "skills",
  "writing-profile",
  ".novelos",
];
export interface LocalWorkspace {
  handle: FileSystemDirectoryHandle;
  manifest: WorkspaceManifest;
}

export async function openLocalWorkspace(
  handle: FileSystemDirectoryHandle,
  requestedName?: string,
  expectedWorkspaceId?: string,
): Promise<LocalWorkspace> {
  const granted = await ensureReadWritePermission(handle, true);
  if (!granted) {
    throw new Error("NovelOS cần quyền đọc/ghi để mở Local Workspace.");
  }

  const existing = await readWorkspaceText(handle, MANIFEST_PATH);
  if (expectedWorkspaceId && !existing) {
    throw new Error(
      `Local Workspace ${expectedWorkspaceId} không còn novelos.json. Thư mục có thể đã bị xóa, di chuyển hoặc thay thế.`,
    );
  }
  const manifest = existing
    ? parseManifest(existing)
    : createManifest(requestedName?.trim() || handle.name);
  if (expectedWorkspaceId && manifest.workspaceId !== expectedWorkspaceId) {
    throw new Error(
      `Thư mục đã lưu không còn là Local Workspace ${expectedWorkspaceId}.`,
    );
  }

  if (!existing) {
    await writeWorkspaceText(
      handle,
      MANIFEST_PATH,
      serializeWorkspaceManifest(manifest),
    );
    for (const directory of INITIAL_DIRECTORIES) {
      await ensureWorkspaceDirectory(handle, directory);
    }
  } else {
    await ensureWorkspaceDirectory(handle, ".novelos");
  }

  await saveWorkspaceHandle(manifest.workspaceId, manifest.name, handle);
  return { handle, manifest };
}

export async function scanLocalWorkspace(
  workspace: LocalWorkspace,
): Promise<RawLocalRecord[]> {
  const paths = await listWorkspaceMarkdownFiles(workspace.handle);
  const projectDataPaths = await listWorkspaceProjectDataFiles(workspace.handle);
  const records: RawLocalRecord[] = [];

  for (const sourceRef of paths) {
    const sourceContent = await readWorkspaceText(workspace.handle, sourceRef);
    if (sourceContent === null) continue;
    const storedMetadata = await readLocalRecordMetadata(workspace.handle, sourceRef);
    const legacyMetadata = readLegacyNovelOsMetadata(sourceContent);
    const metadata = storedMetadata ?? legacyMetadata;
    const content = cleanNovelOsMetadata(sourceContent);
    const skillIndex = await readLocalSkillIndex(workspace.handle, sourceRef);
    const parsed = await parseWorkspaceRecord(
      sourceRef,
      content,
      metadata?.syncId,
      skillIndex,
      metadata,
    );
    if (!parsed) continue;

    if (!storedMetadata && metadata) {
      await writeLocalRecordMetadata(workspace.handle, sourceRef, metadata);
    }
    if (content !== sourceContent) {
      await writeWorkspaceText(workspace.handle, sourceRef, content, sourceContent);
    }
    // A rebuilt local graph may have explicit canon links in a sidecar.
    // Promote these to the outline's structured sync payload; the sidecar
    // itself is not scanned as a Cloud workspace record.
    const sidecarContent = parsed.recordType === "DOCUMENT" &&
      ["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(parsed.subtype)
      ? await readWorkspaceText(workspace.handle, `${sourceRef}.story-graph.json`)
      : null;
    let syncRecord = parsed;
    if (sidecarContent !== null) {
      let sidecar: unknown;
      try {
        sidecar = JSON.parse(sidecarContent);
      } catch {
        throw new Error(`OUTLINE_GRAPH_SIDECAR_JSON_INVALID: ${sourceRef}`);
      }
      syncRecord = await incorporateOutlineSidecar(parsed, sidecar);
    }
    records.push(syncRecord);
  }
  for (const sourceRef of projectDataPaths) {
    const content = await readWorkspaceText(workspace.handle, sourceRef);
    if (content === null) continue;
    const parsed = await parseLocalProjectDataRecord(sourceRef, content);
    if (parsed) records.push(parsed as RawLocalRecord);
  }
  return records;
}

export async function parseLocalWorkspaceRecord(
  sourceRef: string,
  content: string,
  forcedSyncId?: string,
  skillIndex?: Record<string, unknown>,
): Promise<RawLocalRecord | null> {
  const projectData = await parseLocalProjectDataRecord(sourceRef, content, forcedSyncId);
  if (projectData) return projectData as RawLocalRecord;
  return parseWorkspaceRecord(sourceRef, content, forcedSyncId, skillIndex);
}
export async function readLocalStoryGraph(
  workspace: LocalWorkspace,
): Promise<{ graph: StoryGraphView; contentHash: string } | null> {
  const content = await readWorkspaceText(
    workspace.handle,
    ".novelos/state/graph/story-graph.json",
  );
  if (content === null) return null;

  let graph: unknown;
  try {
    graph = JSON.parse(content);
  } catch {
    throw new Error("STORY_GRAPH_JSON_INVALID");
  }
  if (!isStoryGraphView(graph)) {
    throw new Error("STORY_GRAPH_PROJECTION_INVALID");
  }
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(content),
  );
  return {
    graph,
    contentHash: [...new Uint8Array(digest)]
      .map((value) => value.toString(16).padStart(2, "0"))
      .join(""),
  };
}

export async function readLocalSourceContent(
  workspace: LocalWorkspace,
  sourceRef: string,
): Promise<string | null> {
  return readWorkspaceText(workspace.handle, sourceRef);
}

export async function ensureLocalSyncIds(
  workspace: LocalWorkspace,
  records: RawLocalRecord[],
): Promise<WorkspaceSyncRecord[]> {
  const output: WorkspaceSyncRecord[] = [];
  for (const record of records) {
    if (record.syncId) {
      output.push(record as WorkspaceSyncRecord);
      continue;
    }
    output.push(
      await replaceLocalSyncId(workspace, record, crypto.randomUUID()),
    );
  }
  return output;
}

export async function replaceLocalSyncId(
  workspace: LocalWorkspace,
  record: RawLocalRecord | WorkspaceSyncRecord,
  syncId: string,
): Promise<WorkspaceSyncRecord> {
  const path = record.localPath ?? record.sourceRef;
  const contentMd = cleanNovelOsMetadata(record.contentMd);
  const metadata: LocalRecordMetadata = {
    formatVersion: 1,
    syncId,
    ...outlineMetadataContent(record),
  };
  const parsed = await parseWorkspaceRecord(
    path,
    contentMd,
    syncId,
    record.contentJson ?? undefined,
    metadata,
  );
  if (!parsed?.syncId) {
    throw new Error(`Không đọc lại được record sau khi gắn syncId: ${path}`);
  }
  await writeLocalRecordMetadata(workspace.handle, path, metadata);
  if (contentMd !== record.contentMd) {
    await writeWorkspaceText(workspace.handle, path, contentMd, record.contentMd);
  }
  return parsed as WorkspaceSyncRecord;
}

export async function writeLocalSyncRecord(
  workspace: LocalWorkspace,
  record: WorkspaceSyncRecord,
  currentPath?: string,
  expectedContent: string | null = null,
): Promise<WorkspaceSyncRecord> {
  const targetPath = safeTargetPath(record);
  if (record.recordType === "PROJECT_DATA") {
    const { content, parsed } = await parseCloudProjectDataForLocalWrite(targetPath, record);
    const sourcePath = currentPath ?? targetPath;
    if (await readWorkspaceText(workspace.handle, sourcePath) !== expectedContent) {
      throw new Error(`LOCAL_SYNC_CONFLICT: ${sourcePath}`);
    }
    await writeWorkspaceText(workspace.handle, targetPath, content, sourcePath === targetPath ? expectedContent : null);
    if (currentPath && currentPath !== targetPath) {
      await trashWorkspaceFile(workspace.handle, currentPath, expectedContent);
    }
    return { ...parsed, cloudId: record.cloudId, revision: record.revision } as WorkspaceSyncRecord;
  }

  const contentMd = cleanNovelOsMetadata(serializeSyncRecord(record));
  let metadata: LocalRecordMetadata = {
    formatVersion: 1,
    syncId: record.syncId,
    ...outlineMetadataContent(record),
  };
  let parsed = await parseWorkspaceRecord(
    targetPath,
    contentMd,
    record.syncId,
    record.contentJson ?? undefined,
    metadata,
  );

  if (
    parsed?.syncId &&
    parsed.recordType === record.recordType &&
    parsed.contentHash !== record.contentHash
  ) {
    metadata = {
      ...metadata,
      reconciliation: {
        title: record.title,
        status: record.status,
        subtype: record.subtype,
        naturalHash: parsed.contentHash,
      },
    };
    parsed = await parseWorkspaceRecord(
      targetPath,
      contentMd,
      record.syncId,
      record.contentJson ?? undefined,
      metadata,
    );
  }

  if (
    !parsed?.syncId ||
    parsed.recordType !== record.recordType ||
    parsed.contentHash !== record.contentHash
  ) {
    throw new Error(`Không parse được Markdown vừa ghi: ${targetPath}`);
  }
  const sourcePath = currentPath ?? targetPath;
  if (
    (await readWorkspaceText(workspace.handle, sourcePath)) !== expectedContent
  ) {
    throw new Error(`LOCAL_SYNC_CONFLICT: ${sourcePath}`);
  }
  if (
    /^manuscript\/(raw|ready)\//u.test(sourcePath) &&
    expectedContent !== null &&
    expectedContent !== contentMd
  ) {
    throw new Error(`IMMUTABLE_MANUSCRIPT: ${sourcePath}`);
  }
  const targetExpected = sourcePath === targetPath ? expectedContent : null;
  await writeLocalRecordMetadata(workspace.handle, targetPath, metadata);

  if (record.recordType === "SKILL") {
    const sidecarPath = skillIndexPath(targetPath);
    if (!record.contentJson)
      throw new Error(`INVALID_SKILL_INDEX: ${targetPath}`);
    const sidecar = `${JSON.stringify(record.contentJson, null, 2)}\n`;
    const previousSidecar = await readWorkspaceText(
      workspace.handle,
      sidecarPath,
    );
    await writeWorkspaceText(
      workspace.handle,
      sidecarPath,
      sidecar,
      previousSidecar,
    );
    try {
      await writeWorkspaceText(
        workspace.handle,
        targetPath,
        contentMd,
        targetExpected,
      );
    } catch (error) {
      if (previousSidecar === null) {
        await trashWorkspaceFile(workspace.handle, sidecarPath, sidecar).catch(
          () => undefined,
        );
      } else {
        await writeWorkspaceText(
          workspace.handle,
          sidecarPath,
          previousSidecar,
          sidecar,
        ).catch(() => undefined);
      }
      throw error;
    }
  } else {
    await writeWorkspaceText(
      workspace.handle,
      targetPath,
      contentMd,
      targetExpected,
    );
  }
  if (currentPath && currentPath !== targetPath) {
    await trashWorkspaceFile(workspace.handle, currentPath, expectedContent);
    await trashLocalRecordMetadata(workspace.handle, currentPath);
  }
  return parsed as WorkspaceSyncRecord;
}

export async function deleteLocalSyncRecord(
  workspace: LocalWorkspace,
  localPath: string,
  expectedContent: string | null = null,
): Promise<void> {
  if (/^manuscript\/(raw|ready)\//u.test(localPath))
    throw new Error(`IMMUTABLE_MANUSCRIPT: ${localPath}`);
  if (/^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u.test(localPath)) {
    await trashWorkspaceFile(workspace.handle, skillIndexPath(localPath));
  }
  await trashWorkspaceFile(workspace.handle, localPath, expectedContent);
  await trashLocalRecordMetadata(workspace.handle, localPath);
}

function createManifest(name: string): WorkspaceManifest {
  return {
    formatVersion: 1,
    workspaceId: crypto.randomUUID(),
    localAuthorId: crypto.randomUUID(),
    name,
    storage: "local-markdown",
  };
}

function parseManifest(content: string): WorkspaceManifest {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    throw new Error("novelos.json không phải JSON hợp lệ.");
  }
  if (!isManifest(value)) {
    throw new Error("novelos.json không đúng Local Workspace formatVersion 1.");
  }
  return value;
}

function isManifest(value: unknown): value is WorkspaceManifest {
  if (!value || typeof value !== "object") return false;
  const manifest = value as Partial<WorkspaceManifest>;
  return (
    manifest.formatVersion === 1 &&
    typeof manifest.workspaceId === "string" &&
    typeof manifest.localAuthorId === "string" &&
    typeof manifest.name === "string" &&
    manifest.storage === "local-markdown"
  );
}

function isStoryGraphView(value: unknown): value is StoryGraphView {
  if (!value || typeof value !== "object") return false;
  const graph = value as Partial<StoryGraphView>;
  return (
    typeof graph.schemaVersion === "string" &&
    Array.isArray(graph.nodes) &&
    Array.isArray(graph.edges) &&
    graph.nodes.every((node) =>
      Boolean(
        node && typeof node.id === "string" && typeof node.kind === "string",
      ),
    ) &&
    graph.edges.every((edge) =>
      Boolean(
        edge &&
        typeof edge.id === "string" &&
        typeof edge.kind === "string" &&
        typeof edge.from === "string" &&
        typeof edge.to === "string",
      ),
    )
  );
}

function outlineMetadataContent(
  record: Pick<RawLocalRecord, "recordType" | "subtype" | "contentJson">,
): Pick<LocalRecordMetadata, "contentJson"> | Record<string, never> {
  if (
    record.recordType !== "DOCUMENT" ||
    !["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(record.subtype) ||
    !record.contentJson ||
    typeof record.contentJson !== "object" ||
    Array.isArray(record.contentJson)
  ) return {};
  return { contentJson: record.contentJson };
}
