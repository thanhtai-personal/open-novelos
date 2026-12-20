import {
  readNovelOsSyncId,
  stripNovelOsSyncId,
} from "@story-markdown/markdown-utils.mjs";
import {
  readNovelOsSyncEnvelope,
  stripNovelOsSyncEnvelope,
} from "@story-markdown/sync-envelope.mjs";
import {
  readWorkspaceText,
  trashWorkspaceFile,
  writeWorkspaceText,
} from "@/modules/workspace-sync/infrastructure/local-workspace-files";

export interface LocalRecordMetadata {
  formatVersion: 1;
  syncId: string;
  contentJson?: Record<string, unknown>;
  reconciliation?: {
    title: string;
    status: string;
    subtype: string;
    naturalHash: string;
  };
}

export function localRecordMetadataPath(sourceRef: string): string {
  return `${sourceRef.replaceAll("\\", "/")}.metadata`;
}

export function cleanNovelOsMetadata(content: string): string {
  return stripNovelOsSyncId(stripNovelOsSyncEnvelope(content));
}

export function readLegacyNovelOsMetadata(content: string): LocalRecordMetadata | null {
  const syncId = readNovelOsSyncId(content);
  if (!syncId) return null;
  const reconciliation = readNovelOsSyncEnvelope(content);
  return {
    formatVersion: 1,
    syncId,
    ...(reconciliation ? { reconciliation } : {}),
  };
}

export async function readLocalRecordMetadata(
  root: FileSystemDirectoryHandle,
  sourceRef: string,
): Promise<LocalRecordMetadata | null> {
  const content = await readWorkspaceText(root, localRecordMetadataPath(sourceRef));
  if (content === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`LOCAL_METADATA_INVALID: ${localRecordMetadataPath(sourceRef)}`);
  }
  if (!isLocalRecordMetadata(parsed)) {
    throw new Error(`LOCAL_METADATA_INVALID: ${localRecordMetadataPath(sourceRef)}`);
  }
  return parsed;
}

export async function writeLocalRecordMetadata(
  root: FileSystemDirectoryHandle,
  sourceRef: string,
  metadata: LocalRecordMetadata,
): Promise<void> {
  const path = localRecordMetadataPath(sourceRef);
  const previous = await readWorkspaceText(root, path);
  await writeWorkspaceText(root, path, serializeLocalRecordMetadata(metadata), previous);
}

export async function trashLocalRecordMetadata(
  root: FileSystemDirectoryHandle,
  sourceRef: string,
): Promise<void> {
  const path = localRecordMetadataPath(sourceRef);
  const content = await readWorkspaceText(root, path);
  if (content === null) return;
  await trashWorkspaceFile(root, path, content);
}

export function serializeLocalRecordMetadata(metadata: LocalRecordMetadata): string {
  return `${JSON.stringify(metadata, null, 2)}\n`;
}

function isLocalRecordMetadata(value: unknown): value is LocalRecordMetadata {
  if (!value || typeof value !== "object") return false;
  const metadata = value as Partial<LocalRecordMetadata>;
  if (metadata.formatVersion !== 1 || !isUuid(metadata.syncId)) return false;
  if (
    metadata.contentJson !== undefined &&
    (!metadata.contentJson || typeof metadata.contentJson !== "object" || Array.isArray(metadata.contentJson))
  ) return false;
  if (!metadata.reconciliation) return true;
  return (
    typeof metadata.reconciliation.title === "string" &&
    typeof metadata.reconciliation.status === "string" &&
    typeof metadata.reconciliation.subtype === "string" &&
    typeof metadata.reconciliation.naturalHash === "string"
  );
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}
