import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  normalizeRecordSourceRef,
  normalizeRootPath,
  normalizeSourceRef,
} from '@server/root/modules/github-sync/github-sync-path.util';
import { isValidGithubSyncManifest } from '@server/root/modules/github-sync/github-sync-manifest-schema.util';
import type {
  GithubFileSet,
  GithubManifestRecord,
  GithubPushAction,
  GithubSnapshot,
  GithubSyncManifest,
  GithubSyncRecord,
} from '@server/root/modules/github-sync/github-sync-files.types';
import { hashWorkspaceSyncRecord } from '@server/root/modules/workspace-sync/workspace-sync-hash.util';

export { normalizeRootPath } from '@server/root/modules/github-sync/github-sync-path.util';
export type {
  GithubFileSet,
  GithubManifestRecord,
  GithubPushAction,
  GithubSyncManifest,
  GithubSyncRecord,
} from '@server/root/modules/github-sync/github-sync-files.types';

type JsonObject = Record<string, unknown>;

export const GITHUB_SYNC_MANIFEST_PATH = '.novelos/github-sync-manifest.json';
const MAX_SYNC_RECORDS = 2_000;
const MAX_SYNC_FILES = 6_001;
const MAX_SYNC_FILE_BYTES = 5_000_000;
const MAX_SYNC_TOTAL_BYTES = 20_000_000;

export function buildGithubFileSet(
  snapshot: GithubSnapshot,
  rootPath: string,
  baseCommitSha: string | null = null,
): GithubFileSet {
  const root = normalizeRootPath(rootPath);
  const activeRecords = snapshot.records
    .filter((record) => !record.deleted)
    .map((record) => ({ record, sourceRef: normalizeRecordSourceRef(record) }));
  const duplicateConflicts = findRecordDuplicates(activeRecords);
  if (duplicateConflicts.length) {
    throw new BadRequestException({
      code: 'GITHUB_SYNC_RECORD_DUPLICATE',
      message: duplicateRecordMessage(duplicateConflicts),
      conflicts: duplicateConflicts,
    });
  }

  const files = new Map<string, string>();
  const manifestRecords: GithubManifestRecord[] = [];

  for (const { record, sourceRef } of activeRecords) {
    if (manifestRecords.length >= MAX_SYNC_RECORDS) {
      throw new BadRequestException('GITHUB_SYNC_TOO_MANY_FILES');
    }
    const contentPath = joinRoot(root, sourceRef);
    files.set(contentPath, record.contentMd);
    if (record.recordType !== 'PROJECT_DATA') {
      files.set(
        `${contentPath}.metadata`,
        `${JSON.stringify({ formatVersion: 1, syncId: record.syncId }, null, 2)}\n`,
      );
    }
    if (record.recordType === 'SKILL') {
      const indexPath = sourceRef.replace(/\/SKILL\.md$/u, '/skill.index.json');
      if (!record.contentJson) {
        throw new BadRequestException('GITHUB_SYNC_SKILL_INDEX_REQUIRED');
      }
      files.set(
        joinRoot(root, indexPath),
        `${JSON.stringify(record.contentJson, null, 2)}\n`,
      );
    }
    manifestRecords.push({
      syncId: record.syncId,
      recordType: record.recordType,
      subtype: record.subtype,
      title: record.title,
      sourceRef,
      status: record.status,
      contentJson: record.contentJson,
      contentHash: record.contentHash,
      path: sourceRef,
    });
  }

  const manifest: GithubSyncManifest = {
    formatVersion: 1,
    projectSyncId: snapshot.project.syncId,
    knowledgeVersion: snapshot.project.knowledgeVersion,
    baseCommitSha,
    records: manifestRecords.sort((left, right) =>
      left.sourceRef.localeCompare(right.sourceRef),
    ),
    files: [...files.entries()]
      .map(([path, content]) => ({
        path: withoutRoot(root, path),
        sha256: sha256(content),
      }))
      .sort((left, right) => left.path.localeCompare(right.path)),
  };
  files.set(
    joinRoot(root, GITHUB_SYNC_MANIFEST_PATH),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  assertFileSetSize(files);
  return { files, manifest };
}

function findRecordDuplicates(
  entries: Array<{ record: GithubSyncRecord; sourceRef: string }>,
) {
  const bySyncId = new Map<string, GithubSyncRecord[]>();
  const bySourceRef = new Map<string, GithubSyncRecord[]>();
  for (const { record, sourceRef } of entries) {
    bySyncId.set(record.syncId, [
      ...(bySyncId.get(record.syncId) ?? []),
      record,
    ]);
    bySourceRef.set(sourceRef, [...(bySourceRef.get(sourceRef) ?? []), record]);
  }

  const conflicts: Array<{
    reason: 'SYNC_ID' | 'SOURCE_REF';
    value: string;
    records: Array<{ syncId: string; recordType: string; title: string }>;
  }> = [];
  for (const [syncId, records] of bySyncId) {
    if (records.length > 1) {
      conflicts.push({
        reason: 'SYNC_ID',
        value: syncId,
        records: describeRecords(records),
      });
    }
  }
  for (const [sourceRef, records] of bySourceRef) {
    if (records.length > 1) {
      conflicts.push({
        reason: 'SOURCE_REF',
        value: sourceRef,
        records: describeRecords(records),
      });
    }
  }
  return conflicts;
}

function describeRecords(records: GithubSyncRecord[]) {
  return records.map(({ syncId, recordType, title }) => ({
    syncId,
    recordType,
    title,
  }));
}

function duplicateRecordMessage(
  conflicts: Array<{ reason: 'SYNC_ID' | 'SOURCE_REF'; value: string }>,
) {
  const paths = conflicts
    .filter((conflict) => conflict.reason === 'SOURCE_REF')
    .map((conflict) => conflict.value);
  const identityCount = conflicts.filter(
    (conflict) => conflict.reason === 'SYNC_ID',
  ).length;
  const summary = [
    paths.length
      ? `${paths.length} duplicate source paths: ${paths.join(', ')}`
      : '',
    identityCount ? `${identityCount} duplicate sync identities` : '',
  ]
    .filter(Boolean)
    .join('; ');
  return `GITHUB_SYNC_RECORD_DUPLICATE: ${summary}`;
}

function assertFileSetSize(files: Map<string, string>): void {
  if (files.size > MAX_SYNC_FILES) {
    throw new BadRequestException('GITHUB_SYNC_TOO_MANY_FILES');
  }
  let totalBytes = 0;
  for (const content of files.values()) {
    const bytes = Buffer.byteLength(content, 'utf8');
    totalBytes += bytes;
    if (bytes > MAX_SYNC_FILE_BYTES || totalBytes > MAX_SYNC_TOTAL_BYTES) {
      throw new BadRequestException('GITHUB_SYNC_CONTENT_TOO_LARGE');
    }
  }
}

export function buildGithubPushPreview(
  desired: Map<string, string>,
  remote: Map<string, string>,
  previousManifest: GithubSyncManifest | null,
): {
  actions: GithubPushAction[];
  counts: Record<GithubPushAction['action'], number>;
} {
  const actions: GithubPushAction[] = [];
  for (const [path, content] of [...desired.entries()].sort(([left], [right]) =>
    left.localeCompare(right),
  )) {
    const current = remote.get(path);
    actions.push({
      path,
      action:
        current === undefined
          ? 'CREATE'
          : current === content
            ? 'NOOP'
            : 'UPDATE',
    });
  }

  const manifestPath = [...desired.keys()].find((path) =>
    path.endsWith(GITHUB_SYNC_MANIFEST_PATH),
  );
  const root = manifestPath
    ? manifestPath
        .slice(0, -GITHUB_SYNC_MANIFEST_PATH.length)
        .replace(/\/$/u, '')
    : '';
  for (const owned of previousManifest?.files ?? []) {
    const path = joinRoot(root, normalizeSourceRef(owned.path));
    if (!desired.has(path) && remote.has(path)) {
      actions.push({ action: 'DELETE', path });
    }
  }

  const counts = { CREATE: 0, UPDATE: 0, DELETE: 0, NOOP: 0 };
  for (const item of actions) counts[item.action] += 1;
  return { actions, counts };
}

export function assertNoUnownedGithubOverwrite(
  desired: Map<string, string>,
  remote: Map<string, string>,
  previousManifest: GithubSyncManifest | null,
): void {
  const manifestPath = [...desired.keys()].find((path) =>
    path.endsWith(GITHUB_SYNC_MANIFEST_PATH),
  );
  if (!manifestPath) {
    throw new BadRequestException('GITHUB_SYNC_MANIFEST_REQUIRED');
  }
  const root = manifestPath
    .slice(0, -GITHUB_SYNC_MANIFEST_PATH.length)
    .replace(/\/$/u, '');
  const owned = new Set(
    (previousManifest?.files ?? []).map((file) =>
      joinRoot(root, normalizeSourceRef(file.path)),
    ),
  );
  if (previousManifest) owned.add(manifestPath);
  if (
    [...desired.keys()].some((path) => remote.has(path) && !owned.has(path))
  ) {
    throw new ConflictException('GITHUB_SYNC_UNOWNED_PATH_CONFLICT');
  }
}

export function readGithubManifestRecords(
  files: Map<string, string>,
  rootPath: string,
): GithubSyncRecord[] {
  const root = normalizeRootPath(rootPath);
  const manifestContent = files.get(joinRoot(root, GITHUB_SYNC_MANIFEST_PATH));
  if (!manifestContent) {
    throw new BadRequestException('GITHUB_SYNC_MANIFEST_REQUIRED');
  }
  const manifest = parseGithubSyncManifest(manifestContent);
  for (const item of manifest.files) {
    const relativePath = normalizeSourceRef(item.path);
    const fileContent = files.get(joinRoot(root, relativePath));
    if (fileContent === undefined || sha256(fileContent) !== item.sha256) {
      throw new BadRequestException('GITHUB_SYNC_MANIFEST_HASH_MISMATCH');
    }
  }
  return manifest.records.map((entry) => {
    const sourceRef = normalizeSourceRef(entry.sourceRef);
    const contentMd = files.get(joinRoot(root, sourceRef));
    if (contentMd === undefined) {
      throw new BadRequestException('GITHUB_SYNC_MANIFEST_FILE_MISSING');
    }
    let contentJson = entry.contentJson;
    if (entry.recordType === 'PROJECT_DATA') {
      contentJson = parseJsonObject(
        contentMd,
        'GITHUB_SYNC_PROJECT_DATA_INVALID',
      );
    } else {
      const metadata = parseJsonObject(
        files.get(`${joinRoot(root, sourceRef)}.metadata`) ?? '',
        'GITHUB_SYNC_METADATA_INVALID',
      );
      if (metadata.syncId !== entry.syncId) {
        throw new BadRequestException('GITHUB_SYNC_METADATA_ID_MISMATCH');
      }
      if (entry.recordType === 'SKILL') {
        const indexPath = sourceRef.replace(
          /\/SKILL\.md$/u,
          '/skill.index.json',
        );
        contentJson = parseJsonObject(
          files.get(joinRoot(root, indexPath)) ?? '',
          'GITHUB_SYNC_SKILL_INDEX_REQUIRED',
        );
      }
    }
    const record = {
      ...entry,
      sourceRef,
      contentMd,
      contentJson,
      deleted: false,
    };
    return {
      ...record,
      contentHash: hashWorkspaceSyncRecord(record),
    };
  });
}

function parseJsonObject(content: string, code: string): JsonObject {
  try {
    const value = JSON.parse(content) as unknown;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as JsonObject;
    }
  } catch {
    // The stable public error code below is intentionally content-free.
  }
  throw new BadRequestException(code);
}

export function parseGithubSyncManifest(content: string): GithubSyncManifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new BadRequestException('GITHUB_SYNC_MANIFEST_INVALID');
  }
  if (!isValidGithubSyncManifest(parsed)) {
    throw new BadRequestException('GITHUB_SYNC_MANIFEST_INVALID');
  }
  return parsed;
}

function joinRoot(root: string, path: string): string {
  return root ? `${root}/${path}` : path;
}

function withoutRoot(root: string, path: string): string {
  return root ? path.slice(root.length + 1) : path;
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
