export function normalizeOllamaModelNames(payload) {
  const rows = payload && typeof payload === "object" && Array.isArray(payload.models)
    ? payload.models
    : [];
  return [...new Set(rows
    .map((row) => row && typeof row === "object" ? String(row.name ?? "").trim() : "")
    .filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
}
