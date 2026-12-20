import { isCurrentOutlineNode } from "../../domain/outline-node-lifecycle.mjs";
import { outlineResolutionLevel } from "../components/graph/layout/outlineResolution.mjs";

function lifecycleTokens(node) {
  const values = [node?.status, node?.data?.workflowStatus, node?.data?.artifactStatus,
    node?.data?.sourceLifecycle, node?.data?.lifecycleStatus, node?.data?.proposalVersionStatus];
  return new Set(values.flatMap((value) => typeof value === "string"
    ? value.toUpperCase().split(/[^A-Z0-9_]+/u)
    : []));
}

export function outlineStatusGroup(node) {
  const tokens = lifecycleTokens(node);
  if (["STALE", "DELETED", "SOFT_DELETED", "SYNC_DELETED"].some((status) => tokens.has(status)) ||
    node?.data?.deleted === true) return null;
  if (tokens.has("PENDING_REVIEW") ||
    (node?.provenance?.source === "cloud-outline-review-proposal" && tokens.has("PENDING"))) return "pending";
  if (tokens.has("SUPERSEDED")) return "superseded";
  if (tokens.has("REJECTED")) return "rejected";
  if (isCurrentOutlineNode(node)) return "current";
  return null;
}

export function outlineStatusCounts(nodes) {
  const counts = { current: 0, pending: 0, superseded: 0, rejected: 0 };
  const reviewIds = {
    pending: new Set(),
    superseded: new Set(),
    rejected: new Set(),
  };
  for (const node of nodes ?? []) {
    const group = outlineStatusGroup(node);
    if (!group) continue;
    if (group === "current") {
      counts.current += 1;
      continue;
    }
    const reviewId = node?.data?.reviewId ?? node?.provenance?.reviewId;
    if (typeof reviewId === "string" && reviewId.trim()) {
      reviewIds[group].add(reviewId);
    } else {
      counts[group] += 1;
    }
  }
  counts.pending += reviewIds.pending.size;
  counts.superseded += reviewIds.superseded.size;
  counts.rejected += reviewIds.rejected.size;
  return counts;
}

function appendUnique(target, ids) {
  for (const id of ids ?? []) {
    if (id && !target.includes(id)) target.push(id);
  }
}

function outlineOwner(node) {
  return node?.data?.ownerDocumentSyncId ?? node?.data?.documentId
    ?? node?.data?.targetDocumentId ?? node?.provenance?.syncId
    ?? node?.provenance?.documentId ?? node?.provenance?.reviewId ?? null;
}

function validOutlineParent(parentId, childId, nodeById, refinement = false) {
  const parent = nodeById.get(parentId);
  const child = nodeById.get(childId);
  if (!parent || !child || parentId === childId) return false;
  const parentOwner = outlineOwner(parent);
  const childOwner = outlineOwner(child);
  // parentId/outline_parent describe a hierarchy inside one document.
  // Cross-document ancestry must come from an explicit refinement edge, even
  // for legacy nodes that have no resolutionLevel metadata.
  if (!refinement && parentOwner && childOwner && parentOwner !== childOwner) return false;
  const parentLevel = outlineResolutionLevel(parent);
  const childLevel = outlineResolutionLevel(child);
  if (parentLevel === null || childLevel === null) return true;
  if (childLevel < parentLevel || (refinement && childLevel <= parentLevel)) return false;
  return true;
}

function refinementEndpoints(edge) {
  if (edge?.kind === "outline_refines_parent") {
    return { parentId: edge.to, childId: edge.from };
  }
  if (edge?.kind === "refines_to") {
    return { parentId: edge.from, childId: edge.to };
  }
  return null;
}

function outlineChapterRanks(graph, nodeById) {
  const chapterById = new Map((graph?.nodes ?? [])
    .filter((node) => node.kind === "chapter")
    .map((node) => [node.id, Number(node.data?.chapter ?? node.data?.chapterNumber)]));
  const directRanks = new Map();
  const childrenByParent = new Map();
  const addChild = (parentId, childId, refinement = false) => {
    if (!validOutlineParent(parentId, childId, nodeById, refinement)) return;
    const children = childrenByParent.get(parentId) ?? new Set();
    children.add(childId);
    childrenByParent.set(parentId, children);
  };
  for (const [parentId, childIds] of Object.entries(graph?.linkedLists?.outlineHierarchy?.childrenByParent ?? {})) {
    for (const childId of childIds) addChild(parentId, childId);
  }
  for (const edge of graph?.edges ?? []) {
    const refinement = refinementEndpoints(edge);
    if (refinement) addChild(refinement.parentId, refinement.childId, true);
    if (edge.kind === "outline_parent") addChild(edge.to, edge.from);
    const outlineId = edge.kind === "realized_by" ? edge.from
      : edge.kind === "chapter_uses_outline" || edge.kind === "chapter_candidate_outline" ? edge.to : null;
    const chapterId = edge.kind === "realized_by" ? edge.to : edge.from;
    const chapter = chapterById.get(chapterId);
    if (outlineId && nodeById.has(outlineId) && Number.isInteger(chapter) && chapter > 0) {
      directRanks.set(outlineId, Math.min(directRanks.get(outlineId) ?? Infinity, chapter));
    }
  }
  const ranks = new Map();
  const rankOf = (id, visiting = new Set()) => {
    if (ranks.has(id)) return ranks.get(id);
    if (visiting.has(id)) return Infinity;
    visiting.add(id);
    let rank = directRanks.get(id) ?? Infinity;
    for (const childId of childrenByParent.get(id) ?? []) {
      rank = Math.min(rank, rankOf(childId, visiting));
    }
    visiting.delete(id);
    ranks.set(id, rank);
    return rank;
  };
  for (const id of nodeById.keys()) rankOf(id);
  return ranks;
}

function orderOutlineSiblings(ids, graph, nodeById, chapterRanks) {
  if (ids.length < 2) return ids;
  const siblingIds = new Set(ids);
  const originalIndex = new Map(ids.map((id, index) => [id, index]));
  // A missing chapter link means unknown position, not "after the last chapter".
  // Use chapter order only when it can compare every visible sibling.
  const hasCompleteChapterOrder = ids.every((id) => Number.isFinite(chapterRanks.get(id)));
  const orderOf = (id) => {
    const order = nodeById.get(id)?.data?.order;
    return Number.isInteger(order) && order > 0 ? order : Number.MAX_SAFE_INTEGER;
  };
  const ownerOf = (id) => outlineOwner(nodeById.get(id));
  const compare = (left, right) => (hasCompleteChapterOrder
    ? chapterRanks.get(left) - chapterRanks.get(right) : 0)
    || orderOf(left) - orderOf(right)
    || originalIndex.get(left) - originalIndex.get(right);
  const nextById = new Map(ids.map((id) => [id, new Set()]));
  const incoming = new Map(ids.map((id) => [id, 0]));
  const addSequence = (from, to) => {
    if (from === to || nextById.get(from).has(to)) return;
    nextById.get(from).add(to);
    incoming.set(to, incoming.get(to) + 1);
  };
  const reaches = (start, target) => {
    const visited = new Set();
    const pending = [start];
    while (pending.length) {
      const id = pending.pop();
      if (id === target) return true;
      if (visited.has(id)) continue;
      visited.add(id);
      pending.push(...nextById.get(id));
    }
    return false;
  };
  for (const edge of graph?.edges ?? []) {
    if (edge.kind !== "sequence_next" || edge.scope !== "outline"
      || !siblingIds.has(edge.from) || !siblingIds.has(edge.to) || edge.from === edge.to
      || nextById.get(edge.from).has(edge.to)) continue;
    addSequence(edge.from, edge.to);
  }
  const idsByOwner = new Map();
  for (const id of ids) {
    const owner = ownerOf(id);
    const members = idsByOwner.get(owner) ?? [];
    members.push(id);
    idsByOwner.set(owner, members);
  }
  for (const members of idsByOwner.values()) {
    if (members.length < 2) continue;
    members.sort((left, right) => orderOf(left) - orderOf(right)
      || originalIndex.get(left) - originalIndex.get(right));
    for (let index = 1; index < members.length; index += 1) {
      if (orderOf(members[index - 1]) < orderOf(members[index])
        && !reaches(members[index], members[index - 1])) {
        addSequence(members[index - 1], members[index]);
      }
    }
  }
  const ready = ids.filter((id) => incoming.get(id) === 0);
  const ordered = [];
  while (ready.length) {
    ready.sort(compare);
    const id = ready.shift();
    ordered.push(id);
    for (const nextId of nextById.get(id)) {
      incoming.set(nextId, incoming.get(nextId) - 1);
      if (incoming.get(nextId) === 0) ready.push(nextId);
    }
  }
  // Keep malformed/cyclic legacy graph nodes visible in their original order.
  return [...ordered, ...ids.filter((id) => incoming.get(id) > 0)];
}

// Cloud refinement queries are authoritative for a specific approved parent
// (document + version + stableId). Never union in cached/snapshot edges: those
// can refer to multiple APPROVED versions that have since been replaced.
export function selectCurrentRefinementChildren(_projectedNodes, fetchedNodes) {
  const seen = new Set();
  return (fetchedNodes ?? []).filter((node) => {
    const data = node?.data ?? {};
    const identity = data.documentId && data.stableId && data.resolutionLevel
      ? JSON.stringify([data.documentId, data.stableId, data.resolutionLevel])
      : node.id;
    if (!identity || seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

export function outlineDirectChildIds(graph, parentId) {
  const nodeById = new Map((graph?.nodes ?? []).filter((node) => node?.kind === "outline")
    .map((node) => [node.id, node]));
  const childIds = [];
  appendUnique(childIds, (graph?.linkedLists?.outlineHierarchy?.childrenByParent?.[parentId] ?? [])
    .filter((id) => validOutlineParent(parentId, id, nodeById)));
  for (const group of graph?.linkedLists?.outline ?? []) {
    if (group.parentId === parentId) appendUnique(childIds, (group.nodeIds ?? [])
      .filter((id) => validOutlineParent(parentId, id, nodeById)));
  }
  for (const edge of graph?.edges ?? []) {
    const refinement = refinementEndpoints(edge);
    if (refinement?.parentId === parentId
      && validOutlineParent(parentId, refinement.childId, nodeById, true)) {
      appendUnique(childIds, [refinement.childId]);
    }
    if (edge.kind === "outline_parent" && edge.to === parentId
      && validOutlineParent(parentId, edge.from, nodeById)) appendUnique(childIds, [edge.from]);
  }
  return childIds;
}

export function buildOutlineHierarchyTree(
  graph,
  visibleNodes,
  statusFilters = ["current", "pending"],
  expandableIds = new Set(),
  { lazy = false, loadedChildIdsByParent = {} } = {},
) {
  if (!graph) return [];

  const outlineNodes = (graph.nodes ?? []).filter((node) => node?.kind === "outline");
  const nodeById = new Map(outlineNodes.map((node) => [node.id, node]));
  const chapterRanks = outlineChapterRanks(graph, nodeById);
  const selectedFilters = new Set(statusFilters);
  const visibleIds = new Set(
    (visibleNodes ?? [])
      .filter((node) => node.kind === "outline" && nodeById.has(node.id)
        && selectedFilters.has(outlineStatusGroup(node)))
      .map((node) => node.id),
  );
  if (!visibleIds.size) return [];

  const hierarchy = graph.linkedLists?.outlineHierarchy;
  const parentByChild = Object.fromEntries(Object.entries(hierarchy?.parentByChild ?? {})
    .filter(([childId, parentId]) => validOutlineParent(parentId, childId, nodeById)));
  const refinementEdges = (graph.edges ?? [])
    .map(refinementEndpoints)
    .filter((edge) => edge
      && validOutlineParent(edge.parentId, edge.childId, nodeById, true));
  for (const edge of refinementEdges) {
    if (!parentByChild[edge.childId]) parentByChild[edge.childId] = edge.parentId;
  }
  const outlineParentEdges = (graph.edges ?? []).filter(
    (edge) => edge.kind === "outline_parent" && validOutlineParent(edge.to, edge.from, nodeById),
  );
  for (const edge of outlineParentEdges) {
    if (!parentByChild[edge.from]) parentByChild[edge.from] = edge.to;
  }
  const includedIds = new Set(visibleIds);
  const retainAsContext = (node) => {
    const group = outlineStatusGroup(node);
    return group === "current" || group === "pending" || selectedFilters.has(group);
  };
  for (const visibleId of visibleIds) {
    const visited = new Set([visibleId]);
    let parentId = parentByChild[visibleId];
    while (parentId && nodeById.has(parentId) && !visited.has(parentId)
      && retainAsContext(nodeById.get(parentId))) {
      includedIds.add(parentId);
      visited.add(parentId);
      parentId = parentByChild[parentId];
    }
  }

  const childrenByParent = new Map();
  const orderedIds = [];
  for (const group of graph.linkedLists?.outline ?? []) {
    const parentId = group.parentId ?? "ROOT";
    const children = childrenByParent.get(parentId) ?? [];
    appendUnique(children, (group.nodeIds ?? []).filter((id) => parentId === "ROOT"
      || validOutlineParent(parentId, id, nodeById)));
    childrenByParent.set(parentId, children);
    if (parentId !== "ROOT") {
      for (const childId of group.nodeIds ?? []) {
        if (!parentByChild[childId] && validOutlineParent(parentId, childId, nodeById)) parentByChild[childId] = parentId;
      }
    }
    appendUnique(orderedIds, group.nodeIds);
  }
  for (const [parentId, childIds] of Object.entries(hierarchy?.childrenByParent ?? {})) {
    const children = childrenByParent.get(parentId) ?? [];
    appendUnique(children, childIds.filter((id) => validOutlineParent(parentId, id, nodeById)));
    childrenByParent.set(parentId, children);
    appendUnique(orderedIds, childIds);
  }
  for (const edge of refinementEdges) {
    const children = childrenByParent.get(edge.parentId) ?? [];
    appendUnique(children, [edge.childId]);
    childrenByParent.set(edge.parentId, children);
    appendUnique(orderedIds, [edge.parentId, edge.childId]);
  }
  for (const edge of outlineParentEdges) {
    const children = childrenByParent.get(edge.to) ?? [];
    appendUnique(children, [edge.from]);
    childrenByParent.set(edge.to, children);
    appendUnique(orderedIds, [edge.to, edge.from]);
  }
  appendUnique(orderedIds, outlineNodes.map((node) => node.id));

  const rootIds = [];
  appendUnique(
    rootIds,
    (childrenByParent.get("ROOT") ?? []).filter((id) => {
      const parentId = parentByChild[id];
      return !parentId || !includedIds.has(parentId);
    }),
  );
  appendUnique(rootIds, hierarchy?.roots);
  appendUnique(
    rootIds,
    orderedIds.filter((id) => {
      const parentId = parentByChild[id];
      return !parentId || !includedIds.has(parentId);
    }),
  );

  const emittedIds = new Set();
  function buildRow(id, depth) {
    if (!includedIds.has(id) || emittedIds.has(id)) return null;
    const node = nodeById.get(id);
    if (!node) return null;

    emittedIds.add(id);
    const children = [];
    const childIds = lazy
      ? loadedChildIdsByParent[id] ?? []
      : childrenByParent.get(id) ?? [];
    for (const childId of orderOutlineSiblings(childIds.filter((childId) => includedIds.has(childId)), graph, nodeById, chapterRanks)) {
      const child = buildRow(childId, depth + 1);
      if (child) children.push(child);
    }
    return {
      node,
      depth,
      level: depth + 1,
      semanticLevel: outlineResolutionLevel(node),
      contextOnly: !visibleIds.has(id),
      hasChildren: (childrenByParent.get(id) ?? []).length > 0 || expandableIds.has(id),
      children,
    };
  }

  const tree = [];
  for (const rootId of orderOutlineSiblings(rootIds.filter((rootId) => includedIds.has(rootId)), graph, nodeById, chapterRanks)) {
    const row = buildRow(rootId, 0);
    if (row) tree.push(row);
  }
  for (const id of orderedIds) {
    if (lazy && parentByChild[id] && includedIds.has(parentByChild[id])) continue;
    const row = buildRow(id, 0);
    if (row) tree.push(row);
  }
  return tree;
}
