// Read-only linked context. Never infer edges from proximity or source metadata.
const CHAPTER_EDGES = new Set(["chapter_uses_outline", "chapter_candidate_outline", "chapter_uses_canon"]);
const OUTLINE_EDGES = new Set(["outline_links_canon", "outline_uses_resource", "outline_character_appears"]);
const RETIRED = new Set(["DEPRECATED", "SUPERSEDED", "REJECTED", "DELETED", "ARCHIVED"]);
const text = (value) => typeof value === "string" ? value.trim() : "";
const object = (value) => value && typeof value === "object" && !Array.isArray(value) ? value : {};
const unique = (items) => [...new Set(items.filter(Boolean))];
const pathsFor = (node) => {
  const data = object(node.data);
  const origin = object(node.provenance);
  return unique([origin.sourceFile, origin.sourceRef, data.ownerSource, data.sourceRef, data.sourcePath,
    ...(Array.isArray(data.ownerSources) ? data.ownerSources : [])].map(text));
};
const isLive = (node) => node && !RETIRED.has(text(node.status).toUpperCase());
function isThisChapter(node, chapter, sourceRef, syncId) {
  if (node.kind !== "chapter" || !isLive(node)) return false;
  const data = object(node.data);
  const origin = object(node.provenance);
  const normalize = (value) => text(value).replaceAll("\\", "/").toLowerCase();
  if (sourceRef && pathsFor(node).some((path) => normalize(path) === normalize(sourceRef))) return true;
  if (syncId && [data.syncId, data.recordSyncId, origin.syncId].includes(syncId)) return true;
  if (!Number.isInteger(chapter) || chapter <= 0) return false;
  if (node.id === "CHAPTER-" + String(chapter).padStart(4, "0")) return true;
  return [data.chapter, data.chapterNumber, data.ordinal].some((value) =>
    value !== null && value !== undefined && Number.isInteger(Number(value)) && Number(value) === chapter);
}
export function selectLinkedWritingContext({
  graph, chapterNumber, chapterSourceRef = "", chapterSyncId = "",
  outlineNodeIds = [], canonNodeIds = [],
}) {
  if (!graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return { available: false, chapterMatched: false, items: [], truncated: false };
  }
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const candidates = graph.nodes.filter((node) => node.kind === "chapter" && isLive(node));
  const normalize = (value) => text(value).replaceAll("\\", "/").toLowerCase();
  const bySource = chapterSourceRef ? candidates.filter((node) =>
    pathsFor(node).some((path) => normalize(path) === normalize(chapterSourceRef))) : [];
  const bySync = chapterSyncId ? candidates.filter((node) => {
    const data = object(node.data);
    return [data.syncId, data.recordSyncId, object(node.provenance).syncId].includes(chapterSyncId);
  }) : [];
  // The exact source/record wins over matching just a chapter ordinal.
  const anchors = bySource.length ? bySource : bySync.length ? bySync :
    candidates.filter((node) => isThisChapter(node, chapterNumber, chapterSourceRef, chapterSyncId));
  const chapterIds = new Set(anchors.map((node) => node.id));
  const found = new Map();
  const outlineIds = new Set();
  function add(id, relation, origin) {
    const node = nodes.get(id);
    if (!isLive(node) || node.kind === "chapter" || found.has(id)) return;
    const data = object(node.data);
    const summary = text(data.summary) || text(data.description) || text(data.purpose) || text(data.role);
    found.set(id, { id: node.id, label: text(node.label) || node.id,
      kind: text(node.kind) || "other", status: text(node.status),
      relation, origin, sourcePaths: pathsFor(node), summary: summary.slice(0, 240) });
    if (node.kind === "outline") outlineIds.add(id);
  }
  for (const id of unique(outlineNodeIds.map(text))) add(id, "chapter_plan_outline", "plan");
  for (const id of unique(canonNodeIds.map(text))) add(id, "chapter_plan_canon", "plan");
  for (const edge of graph.edges) {
    if (chapterIds.has(edge.from) && CHAPTER_EDGES.has(edge.kind)) add(edge.to, edge.kind, "edge");
  }
  for (const edge of graph.edges) {
    if (outlineIds.has(edge.from) && OUTLINE_EDGES.has(edge.kind)) add(edge.to, edge.kind, "edge");
  }
  const items = [...found.values()];
  return { available: true, chapterMatched: chapterIds.size > 0,
    items: items.slice(0, 30), truncated: items.length > 30 };
}
