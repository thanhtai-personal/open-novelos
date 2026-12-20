import type { GithubSyncManifest } from '@server/root/modules/github-sync/github-sync-files.types';
import {
  normalizeRecordSourceRef,
  normalizeSourceRef,
} from '@server/root/modules/github-sync/github-sync-path.util';

const RECORD_TYPES = new Set([
  'DOCUMENT',
  'ENTITY',
  'IDEA',
  'MOTIF',
  'SKILL',
  'PROJECT_DATA',
]);
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

export function isValidGithubSyncManifest(
  value: unknown,
): value is GithubSyncManifest {
  if (!value || typeof value !== 'object') return false;
  const manifest = value as Partial<GithubSyncManifest>;
  if (
    manifest.formatVersion !== 1 ||
    typeof manifest.projectSyncId !== 'string' ||
    !Number.isInteger(manifest.knowledgeVersion) ||
    !(
      manifest.baseCommitSha === null ||
      (typeof manifest.baseCommitSha === 'string' &&
        /^[0-9a-f]{40}$/u.test(manifest.baseCommitSha))
    ) ||
    !Array.isArray(manifest.records) ||
    manifest.records.length > 2_000 ||
    !Array.isArray(manifest.files) ||
    manifest.files.length > 6_000
  ) {
    return false;
  }
  const candidate = manifest as GithubSyncManifest;
  return hasValidRecordsAndFiles(candidate) && hasExactInventory(candidate);
}

function hasValidRecordsAndFiles(manifest: GithubSyncManifest): boolean {
  return (
    manifest.records.every(
      (record) =>
        Boolean(record) &&
        typeof record.syncId === 'string' &&
        UUID_V4.test(record.syncId) &&
        typeof record.recordType === 'string' &&
        RECORD_TYPES.has(record.recordType) &&
        typeof record.subtype === 'string' &&
        record.subtype.length <= 120 &&
        typeof record.title === 'string' &&
        record.title.length <= 500 &&
        typeof record.sourceRef === 'string' &&
        record.sourceRef === record.path &&
        typeof record.status === 'string' &&
        record.status.length <= 80 &&
        typeof record.contentHash === 'string' &&
        /^[0-9a-f]{64}$/u.test(record.contentHash) &&
        typeof record.path === 'string' &&
        (record.contentJson === null ||
          (typeof record.contentJson === 'object' &&
            !Array.isArray(record.contentJson))),
    ) &&
    manifest.files.every(
      (file) =>
        Boolean(file) &&
        typeof file.path === 'string' &&
        typeof file.sha256 === 'string' &&
        /^[0-9a-f]{64}$/u.test(file.sha256),
    )
  );
}

function hasExactInventory(manifest: GithubSyncManifest): boolean {
  try {
    const expected = new Set<string>();
    const recordIds = new Set<string>();
    const recordPaths = new Set<string>();
    for (const record of manifest.records) {
      const sourceRef = normalizeRecordSourceRef(record);
      if (recordIds.has(record.syncId) || recordPaths.has(sourceRef)) {
        return false;
      }
      recordIds.add(record.syncId);
      recordPaths.add(sourceRef);
      expected.add(sourceRef);
      if (record.recordType !== 'PROJECT_DATA') {
        expected.add(`${sourceRef}.metadata`);
      }
      if (record.recordType === 'SKILL') {
        expected.add(sourceRef.replace(/\/SKILL\.md$/u, '/skill.index.json'));
      }
    }
    const actual = manifest.files.map((file) => normalizeSourceRef(file.path));
    return (
      new Set(actual).size === actual.length &&
      actual.length === expected.size &&
      actual.every((path) => expected.has(path))
    );
  } catch {
    return false;
  }
}
