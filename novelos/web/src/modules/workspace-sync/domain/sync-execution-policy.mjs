import { noopMappingIsCurrent } from "./sync-planner.mjs";

export function selectSyncExecutionItems(items) {
  return items.filter((item) =>
    item.action !== "CONFLICT" && item.action !== "SKIP" && item.action !== "NOOP",
  );
}

export function selectSyncMetadataRepairItems(items) {
  return items.filter(
    (item) => item.action === "NOOP" && !noopMappingIsCurrent(item),
  );
}

export function selectLocalSaveExecutionItems(items, sourceRefs) {
  const targets = new Set(sourceRefs.map(normalizeSourceRef));
  if (targets.size === 0) return [];

  return selectSyncExecutionItems(items).filter((item) => {
    if (!['CREATE_CLOUD', 'UPDATE_CLOUD', 'DELETE_CLOUD', 'NOOP'].includes(item.action)) return false;
    const sourceRef = item.local?.localPath
      ?? item.local?.sourceRef
      ?? item.mapping?.localPath
      ?? item.cloud?.sourceRef;
    return sourceRef ? targets.has(normalizeSourceRef(sourceRef)) : false;
  });
}

export function syncExecutionProgress(items, processed) {
  const current = processed > 0 ? items[processed - 1] : null;
  return {
    processed,
    total: items.length,
    action: current?.action ?? null,
    sourceRef: current?.local?.sourceRef ?? current?.cloud?.sourceRef ?? "",
  };
}

function normalizeSourceRef(sourceRef) {
  return String(sourceRef ?? '').replaceAll('\\', '/').replace(/^\.\//u, '').toLocaleLowerCase('en-US');
}
