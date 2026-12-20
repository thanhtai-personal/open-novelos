import { isRetiredOutlineNode } from "../../domain/outline-node-lifecycle.mjs";

function directNeighborIds(edges, nodeId) {
  const ids = new Set();
  if (!nodeId) return ids;
  for (const edge of edges) {
    if (edge.kind === "source_references") continue;
    if (edge.from === nodeId) ids.add(edge.to);
    if (edge.to === nodeId) ids.add(edge.from);
  }
  return ids;
}

export function selectOutlineScreenNodes(nodes, edges, filters) {
  const normalized = filters.query.trim().toLocaleLowerCase("vi");
  const visibleIds = new Set(
    nodes
      .filter((node) => filters.kind === "all" || node.kind === filters.kind)
      .filter((node) => !isRetiredOutlineNode(node))
      .filter((node) => filters.status === "all" || node.status === filters.status)
      .filter((node) => !normalized || nodeSearchText(node).includes(normalized))
      .map((node) => node.id),
  );

  const activeNode = nodes.find((node) => node.id === filters.activeNodeId && !isRetiredOutlineNode(node));
  if (activeNode) visibleIds.add(activeNode.id);
  if (activeNode?.kind === "outline") {
    const nodeById = new Map(nodes.map((node) => [node.id, node]));
    for (const id of directNeighborIds(edges, activeNode.id)) {
      if (!isRetiredOutlineNode(nodeById.get(id))) visibleIds.add(id);
    }
  }

  return nodes.filter((node) => visibleIds.has(node.id));
}

export function selectChapterScreenNodes(nodes, edges, chapterIds, activeNodeId, limit = 30) {
  const visibleIds = new Set(chapterIds.slice(0, Math.max(1, limit)));
  const activeNode = nodes.find((node) => node.id === activeNodeId);
  if (activeNode?.kind === "chapter") {
    visibleIds.add(activeNode.id);
    for (const id of directNeighborIds(edges, activeNode.id)) visibleIds.add(id);
  }
  return nodes.filter((node) => visibleIds.has(node.id));
}

function nodeSearchText(node) {
  return `${node.id} ${node.label} ${node.status} ${JSON.stringify(node.data)}`.toLocaleLowerCase("vi");
}
