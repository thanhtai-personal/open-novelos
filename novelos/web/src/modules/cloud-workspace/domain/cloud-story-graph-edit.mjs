import { isCurrentOutlineNode } from "../../studio/domain/outline-node-lifecycle.mjs";
import { embedNodeLinks, isProjectedNodeEdge, projectNodeLinks, removeNodeReferences, updateNodeLink } from "../../studio/domain/story-graph-node-links.mjs";

const EMPTY_COUNTS = {
  nodes: 0,
  edges: 0,
  sourceNodes: 0,
  outlineNodes: 0,
  chapterNodes: 0,
  foreshadowNodes: 0,
  canonLikeNodes: 0,
  criticalIssues: 0,
  warnings: 0,
};

export function emptyCloudStoryGraph() {
  return {
    schemaVersion: "cloud-author-story-graph/1.0",
    generatedAt: null,
    status: "ACTIVE",
    counts: { ...EMPTY_COUNTS },
    coverage: {
      indexedSourceFiles: 0,
      sourceNodes: 0,
      ungraphedSourceFiles: [],
      pendingSemanticMigrations: [],
    },
    linkedLists: {
      outline: [],
      outlineHierarchy: {
        roots: [],
        maxDepth: 0,
        parentByChild: {},
        childrenByParent: {},
        depths: {},
      },
      chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] },
    },
    issues: [],
    nodes: [],
    edges: [],
  };
}

export function applyCloudStoryGraphMutation(graph, mutation) {
  const current = graph ?? emptyCloudStoryGraph();
  const nodes = embedNodeLinks(current.nodes ?? [], current.edges ?? []);
  let edges = [...(current.edges ?? [])];

  if (mutation.action === "create-node" || mutation.action === "update-node") {
    const existingIndex = nodes.findIndex((node) => node.id === mutation.node.id);
    if (mutation.action === "create-node" && existingIndex >= 0) {
      throw new Error(`CLOUD_GRAPH_NODE_ALREADY_EXISTS: ${mutation.node.id}`);
    }
    if (mutation.action === "update-node" && existingIndex < 0) {
      throw new Error(`CLOUD_GRAPH_NODE_NOT_FOUND: ${mutation.node.id}`);
    }
    if (existingIndex >= 0) assertEditable(nodes[existingIndex]);

    const previous = existingIndex >= 0 ? nodes[existingIndex] : null;
    const nextNode = {
      ...mutation.node,
      provenance: previous?.provenance ?? { source: "cloud-author-edit" },
    };
    nodes[existingIndex >= 0 ? existingIndex : nodes.length] = nextNode;
    edges = syncOutlineParentEdge(nodes, edges, nextNode);

    if (previous?.kind === "outline" && nextNode.kind !== "outline") {
      clearChildrenOf(nodes, nextNode.id);
      edges = edges.filter((edge) => !(edge.kind === "outline_parent" && (edge.from === nextNode.id || edge.to === nextNode.id)));
    }
  } else if (mutation.action === "delete-node") {
    const index = nodes.findIndex((node) => node.id === mutation.nodeId);
    if (index < 0) throw new Error(`CLOUD_GRAPH_NODE_NOT_FOUND: ${mutation.nodeId}`);
    assertEditable(nodes[index]);
    nodes.splice(index, 1);
    clearChildrenOf(nodes, mutation.nodeId);
    removeNodeReferences(nodes, mutation.nodeId);
    edges = edges.filter((edge) => edge.from !== mutation.nodeId && edge.to !== mutation.nodeId);
  } else if (mutation.action === "create-edge" || mutation.action === "update-edge") {
    const edgeIndex = edges.findIndex((edge) => edge.id === mutation.edge.id);
    if (mutation.action === "create-edge" && edgeIndex >= 0) {
      throw new Error(`CLOUD_GRAPH_EDGE_ALREADY_EXISTS: ${mutation.edge.id}`);
    }
    if (mutation.action === "update-edge" && edgeIndex < 0) {
      throw new Error(`CLOUD_GRAPH_EDGE_NOT_FOUND: ${mutation.edge.id}`);
    }
    assertEdge(nodes, mutation.edge);
    if (edgeIndex >= 0) updateNodeLink(nodes, edges[edgeIndex], true);
    if (!updateNodeLink(nodes, mutation.edge)) {
      edges[edgeIndex >= 0 ? edgeIndex : edges.length] = mutation.edge;
    }
    if (mutation.edge.kind === "outline_parent") {
      const child = nodes.find((node) => node.id === mutation.edge.from);
      const parent = nodes.find((node) => node.id === mutation.edge.to);
      if (child?.kind === "outline" && parent?.kind === "outline") {
        child.data = { ...objectData(child.data), parentId: parent.id };
        assertNoOutlineCycle(nodes, edges, child.id, parent.id);
      }
    }
  } else if (mutation.action === "delete-edge") {
    const edge = edges.find((candidate) => candidate.id === mutation.edgeId);
    if (!edge) throw new Error(`CLOUD_GRAPH_EDGE_NOT_FOUND: ${mutation.edgeId}`);
    if (edge.kind === "sequence_next" && edge.scope === "outline") {
      throw new Error("CLOUD_GRAPH_OUTLINE_SEQUENCE_REQUIRED");
    }
    updateNodeLink(nodes, edge, true);
    edges = edges.filter((candidate) => candidate.id !== mutation.edgeId);
    if (edge.kind === "outline_parent") {
      const child = nodes.find((node) => node.id === edge.from);
      if (child?.kind === "outline" && objectData(child.data).parentId === edge.to) {
        child.data = { ...objectData(child.data), parentId: "" };
      }
    }
  } else {
    throw new Error("CLOUD_GRAPH_MUTATION_INVALID");
  }

  return refreshGraphMetadata({
    ...current,
    nodes,
    edges: [...edges.filter((edge) => !isProjectedNodeEdge(edge)), ...projectNodeLinks(nodes)],
    generatedAt: new Date().toISOString(),
  });
}

function assertEditable(node) {
  const provenance = node?.provenance && typeof node.provenance === "object" ? node.provenance : {};
  if (
    provenance.derived === true ||
    provenance.source === "cloud-current-record" ||
    provenance.source === "cloud-current-chapter" ||
    provenance.source === "cloud-current-projection"
  ) {
    throw new Error(`CLOUD_GRAPH_DERIVED_NODE_READ_ONLY: ${node.id}`);
  }
}

function assertEdge(nodes, edge) {
  if (!nodes.some((node) => node.id === edge.from)) {
    throw new Error(`CLOUD_GRAPH_EDGE_SOURCE_NOT_FOUND: ${edge.from}`);
  }
  if (!nodes.some((node) => node.id === edge.to)) {
    throw new Error(`CLOUD_GRAPH_EDGE_TARGET_NOT_FOUND: ${edge.to}`);
  }
  if (edge.from === edge.to) throw new Error("CLOUD_GRAPH_SELF_EDGE_FORBIDDEN");
}

function syncOutlineParentEdge(nodes, edges, node) {
  const existing = edges.filter((edge) => edge.kind === "outline_parent" && edge.from === node.id);
  const parentId = node.kind === "outline" ? String(objectData(node.data).parentId ?? "").normalize("NFC").trim() : "";
  if (!parentId) return edges.filter((edge) => !(edge.kind === "outline_parent" && edge.from === node.id));
  if (parentId === node.id) throw new Error("CLOUD_GRAPH_OUTLINE_PARENT_SELF_FORBIDDEN");
  const parent = nodes.find((candidate) => candidate.id === parentId);
  if (!parent) throw new Error(`CLOUD_GRAPH_OUTLINE_PARENT_NOT_FOUND: ${parentId}`);
  if (parent.kind !== "outline") throw new Error(`CLOUD_GRAPH_OUTLINE_PARENT_KIND_INVALID: ${parentId}`);
  assertNoOutlineCycle(nodes, edges, node.id, parentId);
  const keep = existing.find((edge) => edge.to === parentId);
  const withoutOld = edges.filter((edge) => !(edge.kind === "outline_parent" && edge.from === node.id));
  return [...withoutOld, keep ?? {
    id: `outline-parent:${node.id}->${parentId}`,
    kind: "outline_parent",
    from: node.id,
    to: parentId,
    scope: "outline",
    role: "hierarchy",
  }];
}

function assertNoOutlineCycle(nodes, edges, childId, parentId) {
  const parentByChild = new Map(
    edges.filter((edge) => edge.kind === "outline_parent").map((edge) => [edge.from, edge.to]),
  );
  const child = nodes.find((node) => node.id === childId);
  const dataParent = objectData(child?.data).parentId;
  if (typeof dataParent === "string" && dataParent) parentByChild.set(childId, dataParent);
  const visited = new Set([childId]);
  let cursor = parentId;
  while (cursor) {
    if (visited.has(cursor)) throw new Error("CLOUD_GRAPH_OUTLINE_PARENT_CYCLE");
    visited.add(cursor);
    cursor = parentByChild.get(cursor) ?? "";
  }
}

function clearChildrenOf(nodes, parentId) {
  for (const node of nodes) {
    if (node.kind !== "outline" || objectData(node.data).parentId !== parentId) continue;
    node.data = { ...objectData(node.data), parentId: "" };
  }
}

function refreshGraphMetadata(graph) {
  const currentOutlines = graph.nodes.filter(isCurrentOutlineNode);
  const outlineIds = new Set(currentOutlines.map((node) => node.id));
  const priorOutlineOrder = (graph.linkedLists?.outline ?? []).flatMap((group) => group.nodeIds ?? []);
  const priorOutlineRank = new Map(priorOutlineOrder.map((id, index) => [id, index]));
  const parentByChild = {};
  const childrenByParent = {};
  for (const node of currentOutlines) {
    const edgeParent = graph.edges.find((edge) => edge.kind === "outline_parent" && edge.from === node.id)?.to;
    const parentId = String(objectData(node.data).parentId ?? edgeParent ?? "").trim();
    if (!parentId || !outlineIds.has(parentId)) continue;
    parentByChild[node.id] = parentId;
    (childrenByParent[parentId] ??= []).push(node.id);
  }
  const sortIds = (ids) => ids.sort((left, right) => {
    const leftRank = priorOutlineRank.get(left) ?? Number.MAX_SAFE_INTEGER;
    const rightRank = priorOutlineRank.get(right) ?? Number.MAX_SAFE_INTEGER;
    return leftRank - rightRank || labelFor(graph.nodes, left).localeCompare(labelFor(graph.nodes, right), "vi");
  });
  for (const ids of Object.values(childrenByParent)) sortIds(ids);
  const roots = sortIds(currentOutlines.filter((node) => !parentByChild[node.id]).map((node) => node.id));
  const depths = {};
  const measureDepth = (id, seen = new Set()) => {
    if (depths[id] !== undefined) return depths[id];
    if (seen.has(id)) return 0;
    const nextSeen = new Set(seen).add(id);
    const parent = parentByChild[id];
    return (depths[id] = parent ? measureDepth(parent, nextSeen) + 1 : 0);
  };
  for (const id of outlineIds) measureDepth(id);

  const sequenceNodes = currentOutlines.filter((node) =>
    node.provenance?.source !== "cloud-outline-review-proposal");
  const sequenceById = new Map(sequenceNodes.map((node) => [node.id, node]));
  const baseline = retainPriorOrder(priorOutlineOrder, sequenceNodes.map((node) => node.id));
  const nextById = new Map(sequenceNodes.map((node) => [node.id, objectData(node.data).next]));
  const incoming = new Set([...nextById.values()].filter((id) => sequenceById.has(id)));
  const ordered = [];
  const visited = new Set();
  const walk = (start) => {
    let cursor = start;
    while (sequenceById.has(cursor) && !visited.has(cursor)) {
      ordered.push(cursor);
      visited.add(cursor);
      cursor = nextById.get(cursor);
    }
  };
  for (const id of baseline) if (!incoming.has(id)) walk(id);
  for (const id of baseline) walk(id);
  for (const [index, id] of ordered.entries()) {
    const node = sequenceById.get(id);
    node.data = { ...objectData(node.data), next: ordered[index + 1] ?? null };
  }
  const outline = ordered.length ? [{
    resolution: "all", nodeCount: ordered.length,
    headIds: ordered.slice(0, 1), tailIds: ordered.slice(-1), nodeIds: ordered,
  }] : [];

  const chapters = graph.nodes.filter((node) => node.kind === "chapter");
  const chapterIds = retainPriorOrder(graph.linkedLists?.chapter?.nodeIds ?? [], chapters.map((node) => node.id));
  const linkedLists = {
    ...(graph.linkedLists ?? {}),
    outline,
    outlineHierarchy: {
      roots,
      maxDepth: Object.values(depths).reduce((max, depth) => Math.max(max, depth), 0),
      parentByChild,
      childrenByParent,
      depths,
    },
    chapter: {
      nodeCount: chapterIds.length,
      headIds: chapterIds.slice(0, 1),
      tailIds: chapterIds.slice(-1),
      nodeIds: chapterIds,
    },
  };
  const edges = projectNodeLinks(graph.nodes);
  const counts = {
    ...(graph.counts ?? EMPTY_COUNTS),
    nodes: graph.nodes.length,
    edges: edges.length,
    outlineNodes: graph.nodes.filter((node) => node.kind === "outline").length,
    chapterNodes: chapters.length,
    foreshadowNodes: graph.nodes.filter((node) => node.kind === "foreshadow").length,
  };
  return { ...graph, edges, counts, linkedLists };
}

function retainPriorOrder(previousIds, currentIds) {
  const current = new Set(currentIds);
  const output = previousIds.filter((id) => current.has(id));
  for (const id of currentIds) if (!output.includes(id)) output.push(id);
  return output;
}

function labelFor(nodes, id) {
  return nodes.find((node) => node.id === id)?.label ?? id;
}

function objectData(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
