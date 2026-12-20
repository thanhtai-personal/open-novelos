import type { NotionApiClientService } from '@server/root/modules/notion-sync/notion-api-client.service';
import type { NotionBindingRow } from '@server/root/modules/notion-sync/notion-sync.data-access';
import type { NotionSyncAction } from '@server/root/modules/notion-sync/notion-sync-plan.util';
import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';
import { hashWorkspaceSyncRecord } from '@server/root/modules/workspace-sync/workspace-sync-hash.util';

export type JsonObject = Record<string, unknown>;

export type ManifestRecord = {
  syncId: string;
  pageId: string;
  contentHash: string;
  lastEditedAt?: string | null;
  managed?: boolean;
};

export function manifestMap(
  binding: NotionBindingRow,
): Map<string, ManifestRecord> {
  const records = binding.last_manifest_json.records;
  if (!Array.isArray(records)) return new Map();
  return new Map(
    records
      .filter(
        (record): record is ManifestRecord =>
          isObject(record) &&
          typeof record.syncId === 'string' &&
          typeof record.pageId === 'string' &&
          typeof record.contentHash === 'string' &&
          (record.lastEditedAt === undefined ||
            record.lastEditedAt === null ||
            typeof record.lastEditedAt === 'string') &&
          (record.managed === undefined || typeof record.managed === 'boolean'),
      )
      .map((record) => [record.syncId, record]),
  );
}

export function withContentHash(
  record: Omit<WorkspaceStorageRecord, 'contentHash'> & {
    contentHash?: string;
  },
): WorkspaceStorageRecord {
  return { ...record, contentHash: hashWorkspaceSyncRecord(record) };
}

export async function appendChildrenInBatches(
  notion: NotionApiClientService,
  token: string,
  pageId: string,
  children: JsonObject[],
) {
  for (let index = 0; index < children.length; index += 100) {
    await notion.appendBlockChildren(
      token,
      pageId,
      children.slice(index, index + 100),
    );
  }
}

export function actionFor(actions: NotionSyncAction[], syncId: string) {
  return actions.find((action) => action.syncId === syncId)?.action;
}

export function countActions(actions: NotionSyncAction[]) {
  const counts = { CREATE: 0, UPDATE: 0, DELETE: 0, NOOP: 0, CONFLICT: 0 };
  for (const action of actions) counts[action.action] += 1;
  return counts;
}

export function publicBinding(binding: NotionBindingRow | null) {
  if (!binding) return null;
  return {
    projectId: binding.project_id,
    pageId: binding.page_id,
    pageTitle: binding.page_title,
    pageUrl: binding.page_url,
    lastSyncedKnowledgeVersion: binding.last_synced_knowledge_version,
    lastSyncedAt: binding.last_synced_at,
  };
}

export function stringField(value: JsonObject, key: string): string | null {
  return typeof value[key] === 'string' && value[key] ? value[key] : null;
}

export function objectField(value: JsonObject, key: string): JsonObject {
  const field = value[key];
  return isObject(field) ? field : {};
}

export function isObject(value: unknown): value is JsonObject {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
