const DIRTY_SCHEMA_VERSION = "1.0";
const GRAPH_EDIT_ROOT = "story-graph/";
const DIRTY_EDGE_KINDS = new Set([
  "semantic_owner_source",
  "source_references",
  "outline_links_canon",
  "outline_parent",
  "faction_part_of",
  "character_member_of_faction",
  "character_affiliated_with_faction",
  "collection_has_member",
  "record_describes_chapter",
  "chapter_candidate_outline",
  "chapter_uses_outline",
  "chapter_uses_canon",
  "foreshadow_outline_placement",
  "foreshadow_outline_payoff",
  "foreshadow_chapter_placement",
  "foreshadow_chapter_payoff",
]);

function normalizePath(value) {
  return String(value ?? "").replaceAll("\\", "/").replace(/^\.\//, "");
}

function ownerPaths(node) {
  return [
    node?.provenance?.sourceFile,
    node?.data?.ownerSource,
    ...(Array.isArray(node?.data?.ownerSources) ? node.data.ownerSources : []),
  ].map(normalizePath).filter(Boolean);
}

function normalizedLedger(value) {
  const entries = Array.isArray(value?.entries) ? value.entries : [];
  return {
    schemaVersion: DIRTY_SCHEMA_VERSION,
    updatedAt: value?.updatedAt ?? null,
    entries: entries
      .filter((entry) => typeof entry?.nodeId === "string" && entry.nodeId.trim())
      .map((entry) => ({
        nodeId: entry.nodeId,
        sourcePaths: [...new Set((entry.sourcePaths ?? []).map(normalizePath).filter(Boolean))].sort(),
        sourceHashes: entry.sourceHashes && typeof entry.sourceHashes === "object" ? { ...entry.sourceHashes } : {},
        markedAt: entry.markedAt ?? null,
      })),
  };
}

export function markDirtyNodesForSourceChanges({
  ledger = {},
  graph = {},
  changedFiles = [],
  sourceHashes = {},
  markedAt = new Date().toISOString(),
} = {}) {
  const next = normalizedLedger(ledger);
  const byId = new Map(next.entries.map((entry) => [entry.nodeId, entry]));
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const nodeById = new Map(nodes.map((node) => [String(node?.id ?? ""), node]));
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];

  for (const changed of changedFiles ?? []) {
    const sourcePath = normalizePath(changed?.path);
    if (!sourcePath || sourcePath.startsWith(GRAPH_EDIT_ROOT)) continue;

    const directlyAffected = new Set(nodes
      .filter((node) => ownerPaths(node).includes(sourcePath))
      .map((node) => String(node.id)));
    if (!directlyAffected.size) continue;

    const affected = new Set(directlyAffected);
    for (const edge of edges) {
      if (!DIRTY_EDGE_KINDS.has(String(edge?.kind ?? "")) && edge?.context !== true) continue;
      const from = String(edge?.from ?? "");
      const to = String(edge?.to ?? "");
      if (directlyAffected.has(from) && nodeById.has(to)) affected.add(to);
      else if (directlyAffected.has(to) && nodeById.has(from)) affected.add(from);
    }

    for (const nodeId of affected) {
      const entry = byId.get(nodeId) ?? {
        nodeId,
        sourcePaths: [],
        sourceHashes: {},
        markedAt,
      };
      if (!entry.sourcePaths.includes(sourcePath)) entry.sourcePaths.push(sourcePath);
      entry.sourcePaths.sort();
      if (Object.hasOwn(sourceHashes, sourcePath)) entry.sourceHashes[sourcePath] = sourceHashes[sourcePath];
      byId.set(nodeId, entry);
    }
  }

  next.entries = [...byId.values()].sort((a, b) => a.nodeId.localeCompare(b.nodeId));
  next.updatedAt = markedAt;
  return next;
}

export function clearDirtyNodes(ledger = {}, nodeIds = [], updatedAt = new Date().toISOString()) {
  const clear = new Set((nodeIds ?? []).map((id) => String(id ?? "").trim()).filter(Boolean));
  const next = normalizedLedger(ledger);
  next.entries = next.entries.filter((entry) => !clear.has(entry.nodeId));
  next.updatedAt = updatedAt;
  return next;
}

export function updatedDirtyNodeIdsForSourceEdits({ sourceEdits = [], changedFiles = [], graph = {} } = {}) {
  const changedPaths = new Set((changedFiles ?? []).map((row) => normalizePath(row?.path)).filter(Boolean));
  const materializedIds = new Set((graph?.nodes ?? []).map((node) => String(node?.id ?? "")));
  return [...new Set((sourceEdits ?? [])
    .filter((record) => changedPaths.has(normalizePath(record?.sourceFile)))
    .filter((record) => record?.entity === "node" && record?.operation === "upsert")
    .map((record) => String(record?.node?.id ?? "").trim())
    .filter((id) => id && materializedIds.has(id)))];
}

export function withDirtyNodeState(graph = {}, ledger = {}) {
  const dirtyById = new Map(normalizedLedger(ledger).entries.map((entry) => [entry.nodeId, entry]));
  return {
    ...graph,
    nodes: (Array.isArray(graph?.nodes) ? graph.nodes : []).map((node) => {
      const dirty = dirtyById.get(String(node?.id ?? ""));
      const data = { ...(node?.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : {}) };
      delete data.dirty;
      delete data.dirtySources;
      delete data.dirtyMarkedAt;
      if (dirty) {
        data.dirty = true;
        data.dirtySources = dirty.sourcePaths;
        data.dirtyMarkedAt = dirty.markedAt;
      }
      return { ...node, data };
    }),
  };
}
