export function findLocalMappingForCloudTarget(mappings, targetId) {
  const target = normalizeId(targetId);
  if (!target || !mappings || typeof mappings !== "object") return null;
  const entries = Object.values(mappings).filter((value) => value && typeof value === "object");
  return entries.find((mapping) => normalizeId(mapping.cloudId) === target)
    ?? entries.find((mapping) => normalizeId(mapping.syncId) === target)
    ?? null;
}

function normalizeId(value) {
  return String(value ?? "").trim().toLocaleLowerCase("en-US");
}
