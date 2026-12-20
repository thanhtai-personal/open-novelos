export const CORRECTION_OUTBOX_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;

function timestamp(value, fallback) {
  const parsed = Date.parse(String(value ?? ""));
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : fallback;
}

function deduplicate(records, now) {
  const normalized = [];
  const positions = new Map();
  for (const candidate of Array.isArray(records) ? records : []) {
    if (!candidate || typeof candidate !== "object") continue;
    const requestId = String(candidate.requestId ?? "").trim();
    if (!requestId) continue;
    const position = positions.get(requestId);
    if (position == null) {
      positions.set(requestId, normalized.length);
      normalized.push({
        ...candidate,
        requestId,
        createdAt: timestamp(candidate.createdAt, now),
        updatedAt: timestamp(candidate.updatedAt, now),
        syncedAt: candidate.syncedAt ? timestamp(candidate.syncedAt, null) : null,
      });
      continue;
    }
    const existing = normalized[position];
    if (existing.syncedAt) continue;
    normalized[position] = {
      ...existing,
      ...candidate,
      requestId,
      createdAt: existing.createdAt,
      updatedAt: timestamp(candidate.updatedAt, existing.updatedAt),
      syncedAt: candidate.syncedAt ? timestamp(candidate.syncedAt, null) : null,
    };
  }
  return normalized;
}

export function compactOutboxRecords(records, now = new Date().toISOString()) {
  const normalizedNow = timestamp(now, new Date().toISOString());
  const cutoff = Date.parse(normalizedNow) - CORRECTION_OUTBOX_RETENTION_MS;
  return deduplicate(records, normalizedNow).filter((record) => {
    if (!record.syncedAt) return true;
    const syncedAt = Date.parse(record.syncedAt);
    return !Number.isFinite(syncedAt) || syncedAt >= cutoff;
  });
}

export function upsertOutboxRecord(records, next, now = new Date().toISOString()) {
  const normalizedNow = timestamp(now, new Date().toISOString());
  const requestId = String(next?.requestId ?? "").trim();
  if (!requestId) throw new Error("INVALID_CORRECTION_EXPERIENCE_REQUEST_ID");
  const normalized = deduplicate(records, normalizedNow);
  const position = normalized.findIndex((record) => record.requestId === requestId);
  if (position >= 0 && normalized[position].syncedAt) return compactOutboxRecords(normalized, normalizedNow);

  const existing = position >= 0 ? normalized[position] : null;
  const merged = {
    ...(existing ?? {}),
    ...next,
    requestId,
    createdAt: existing?.createdAt ?? timestamp(next.createdAt, normalizedNow),
    updatedAt: timestamp(next.updatedAt, normalizedNow),
    syncedAt: existing?.syncedAt ?? null,
  };
  if (position >= 0) normalized[position] = merged;
  else normalized.push(merged);
  return compactOutboxRecords(normalized, normalizedNow);
}

export function acknowledgeOutboxRecord(records, requestId, now = new Date().toISOString()) {
  const normalizedNow = timestamp(now, new Date().toISOString());
  const normalizedId = String(requestId ?? "").trim();
  const normalized = deduplicate(records, normalizedNow).map((record) =>
    record.requestId === normalizedId && !record.syncedAt
      ? { ...record, syncedAt: normalizedNow, updatedAt: normalizedNow }
      : record);
  return compactOutboxRecords(normalized, normalizedNow);
}
