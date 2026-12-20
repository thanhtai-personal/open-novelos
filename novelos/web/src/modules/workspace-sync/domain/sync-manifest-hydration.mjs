const HYDRATE_ACTIONS = new Set(["CREATE_LOCAL", "UPDATE_LOCAL", "CONFLICT"]);
const MAX_CONCURRENT_DETAIL_READS = 8;

/**
 * PERF-03: The manifest is already the sync planner's content-hash authority.
 * Only actions writing locally or requiring a conflict review need bodies.
 * Read them with bounded concurrency; even 10,000 changed records MUST NOT
 * trigger one giant workspace /snapshot response.
 *
 * If an exact record read disagrees with the manifest, fail closed: using a
 * different snapshot to satisfy the old plan could accidentally overwrite a
 * newer change. The caller must reprepare against a fresh manifest.
 */
export async function hydrateSyncManifestRecords(
  manifestRecords,
  planItems,
  readDetail,
) {
  const required = new Map();
  for (const item of planItems) {
    if (!HYDRATE_ACTIONS.has(item.action) || !item.cloud || item.cloud.deleted) continue;
    required.set(item.cloud.syncId, item.cloud);
  }
  const hydrated = new Map();
  const toRead = [...required.values()];
  for (let offset = 0; offset < toRead.length; offset += MAX_CONCURRENT_DETAIL_READS) {
    await Promise.all(toRead.slice(offset, offset + MAX_CONCURRENT_DETAIL_READS).map(async (record) => {
      const detail = await readDetail(record);
      if (!detail ||
        detail.syncId !== record.syncId ||
        detail.recordType !== record.recordType ||
        detail.contentHash !== record.contentHash ||
        detail.revision !== record.revision) {
        throw new Error("CLOUD_MANIFEST_RECORD_CHANGED");
      }
      hydrated.set(record.syncId, detail);
    }));
  }
  return manifestRecords.map((record) => hydrated.get(record.syncId) ?? record);
}
