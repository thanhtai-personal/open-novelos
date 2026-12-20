const CAPABILITY_TIER_EDGE_KINDS = new Set([
  "capability_projects_above_tier",
  "capability_target_tier",
]);

function dataObject(node) {
  return node?.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : {};
}

function numericField(node, key) {
  const value = dataObject(node)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function textField(node, key) {
  const value = dataObject(node)[key];
  return typeof value === "string" ? value : "";
}

function compareByNumericField(key) {
  return (left, right) => {
    const leftValue = numericField(left, key) ?? Number.MAX_SAFE_INTEGER;
    const rightValue = numericField(right, key) ?? Number.MAX_SAFE_INTEGER;
    return leftValue - rightValue || left.id.localeCompare(right.id, "vi");
  };
}

function orderByLinkedEdges(nodes, edges, edgeKind, fallbackCompare) {
  if (nodes.length < 2) return [...nodes];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const nextIds = new Map();
  const inboundIds = new Set();

  for (const edge of edges) {
    if (edge.kind !== edgeKind || !nodeById.has(edge.from) || !nodeById.has(edge.to)) continue;
    const targets = nextIds.get(edge.from) ?? [];
    targets.push(edge.to);
    nextIds.set(edge.from, targets);
    inboundIds.add(edge.to);
  }

  const result = [];
  const visited = new Set();
  const visit = (id) => {
    if (visited.has(id)) return;
    const node = nodeById.get(id);
    if (!node) return;
    visited.add(id);
    result.push(node);
    const targets = (nextIds.get(id) ?? [])
      .map((targetId) => nodeById.get(targetId))
      .filter(Boolean)
      .sort(fallbackCompare);
    for (const target of targets) visit(target.id);
  };

  const heads = nodes.filter((node) => !inboundIds.has(node.id)).sort(fallbackCompare);
  for (const head of heads) visit(head.id);
  for (const node of [...nodes].sort(fallbackCompare)) visit(node.id);
  return result;
}

function historyItem(node) {
  return {
    id: node.id,
    label: node.label || node.id,
    status: node.status || "UNKNOWN",
    summary: textField(node, "summary"),
    ownerSource: textField(node, "ownerSource"),
    node,
  };
}

export function buildWorldHistory(nodes, edges) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const orderedTierNodes = orderByLinkedEdges(
    nodes.filter((node) => node.subtype === "world-tier"),
    edges,
    "world_tier_next",
    compareByNumericField("dimension"),
  );
  const orderedEpochNodes = orderByLinkedEdges(
    nodes.filter((node) => node.subtype === "world-epoch"),
    edges,
    "world_epoch_next",
    compareByNumericField("order"),
  );
  const capabilityNodes = nodes.filter((node) => node.subtype === "capability-law");
  const epochTierById = new Map();
  const eventsByEpochId = new Map();
  const outlinesByEpochId = new Map();
  const capabilityLinksById = new Map();

  for (const edge of edges) {
    if (edge.kind === "epoch_operates_at_tier") {
      epochTierById.set(edge.from, edge.to);
      continue;
    }
    if (edge.kind === "world_event_occurs_in_epoch") {
      const event = nodeById.get(edge.from);
      if (!event || event.subtype !== "world-event") continue;
      const related = eventsByEpochId.get(edge.to) ?? [];
      related.push(event);
      eventsByEpochId.set(edge.to, related);
      continue;
    }
    if (edge.kind === "outline_occurs_in_epoch") {
      const outline = nodeById.get(edge.from);
      if (!outline || outline.kind !== "outline") continue;
      const related = outlinesByEpochId.get(edge.to) ?? [];
      related.push(outline);
      outlinesByEpochId.set(edge.to, related);
      continue;
    }
    if (CAPABILITY_TIER_EDGE_KINDS.has(edge.kind)) {
      const capability = nodeById.get(edge.from);
      const tier = nodeById.get(edge.to);
      if (capability?.subtype !== "capability-law" || tier?.subtype !== "world-tier") continue;
      const links = capabilityLinksById.get(capability.id) ?? [];
      links.push({ tierId: tier.id, kind: edge.kind, role: edge.role ?? "" });
      capabilityLinksById.set(capability.id, links);
    }
  }

  const epochs = orderedEpochNodes.map((node) => ({
    ...historyItem(node),
    order: numericField(node, "order"),
    tierId: epochTierById.get(node.id) ?? (textField(node, "primaryTierId") || null),
    events: (eventsByEpochId.get(node.id) ?? []).sort(compareByNumericField("order")).map(historyItem),
    outlines: (outlinesByEpochId.get(node.id) ?? []).sort(compareByNumericField("order")).map(historyItem),
  }));
  const capabilities = capabilityNodes.map((node) => ({
    ...historyItem(node),
    tierLinks: capabilityLinksById.get(node.id) ?? [],
  }));
  const tiers = orderedTierNodes.map((node) => ({
    ...historyItem(node),
    dimension: numericField(node, "dimension"),
    epochIds: epochs.filter((epoch) => epoch.tierId === node.id).map((epoch) => epoch.id),
    capabilityIds: capabilities
      .filter((capability) => capability.tierLinks.some((link) => link.tierId === node.id))
      .map((capability) => capability.id),
  }));
  const currentEpoch = epochs.find((epoch) => epoch.status.toUpperCase() === "CURRENT") ?? epochs.at(-1) ?? null;

  return {
    tiers,
    epochs,
    capabilities,
    currentEpochId: currentEpoch?.id ?? null,
    counts: {
      tiers: tiers.length,
      epochs: epochs.length,
      events: nodes.filter((node) => node.subtype === "world-event").length,
      outlines: new Set(epochs.flatMap((epoch) => epoch.outlines.map((outline) => outline.id))).size,
      capabilities: capabilities.length,
    },
  };
}

export function selectWorldEpochOutlineSubgraph(nodes, edges, epochId, options = {}) {
  const epoch = nodes.find((node) => node.id === epochId && node.subtype === "world-epoch");
  if (!epoch) {
    return { nodes: [], edges: [], totalOutlines: 0, offset: 0, limit: 0, hasPrevious: false, hasNext: false };
  }

  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const seenOutlineIds = new Set();
  const pairs = [];
  for (const graphEdge of edges) {
    if (graphEdge.kind !== "outline_occurs_in_epoch" || graphEdge.to !== epochId) continue;
    const outline = nodeById.get(graphEdge.from);
    if (outline?.kind !== "outline" || seenOutlineIds.has(outline.id)) continue;
    seenOutlineIds.add(outline.id);
    pairs.push({ node: outline, edge: graphEdge });
  }
  pairs.sort((left, right) => compareByNumericField("order")(left.node, right.node));

  const offset = Math.max(0, Math.floor(options.offset ?? 0));
  const limit = Math.max(1, Math.floor(options.limit ?? 12));
  const visiblePairs = pairs.slice(offset, offset + limit);
  return {
    nodes: [epoch, ...visiblePairs.map((pair) => pair.node)],
    edges: visiblePairs.map((pair) => pair.edge),
    totalOutlines: pairs.length,
    offset,
    limit,
    hasPrevious: offset > 0,
    hasNext: offset + visiblePairs.length < pairs.length,
  };
}
