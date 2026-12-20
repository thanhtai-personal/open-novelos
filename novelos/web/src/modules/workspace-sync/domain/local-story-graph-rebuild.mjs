import { embedNodeLinks, isProjectedNodeEdge, projectNodeLinks } from "../../studio/domain/story-graph-node-links.mjs";

const INACTIVE_STATUSES = new Set([
  "ARCHIVED", "DELETED", "DEPRECATED", "INACTIVE", "OBSOLETE",
  "REJECTED", "STALE", "SUPERSEDED",
]);
const CANON_KINDS = new Set([
  "artifact", "artifact-collection", "canon", "character",
  "character-collection", "faction", "geography", "world",
]);
const RESOURCE_KINDS = new Set(["idea", "motif", "research", "skill", "style"]);

export function buildLocalWorkspaceStoryGraph({ records = [], generatedAt = null } = {}) {
  const issues = [];
  const inactive = records.filter((record) => !isCurrent(record));
  const current = records.filter(isCurrent).sort(compareRecords);
  const ownerById = new Map();
  const ownersByIdentity = new Map();
  const ownersByPath = new Map();
  const nodes = [];
  const edges = [];

  for (const record of current) {
    const identity = stableOwnerIdentity(record);
    if (!identity) {
      issues.push(issue("MISSING_STABLE_OWNER_ID", "critical",
        `Current record has no syncId or cloudId: ${record.sourceRef ?? "unknown"}.`,
        { sourcePath: stringValue(record.sourceRef) }));
      continue;
    }
    if (ownersByIdentity.has(identity)) {
      issues.push(issue("DUPLICATE_OWNER_ID", "critical",
        `Stable owner ${identity} is declared by more than one current record.`,
        { ownerId: identity, sourcePath: stringValue(record.sourceRef) }));
      continue;
    }

    const id = ownerNodeId(record);
    const kind = ownerKind(record);
    const type = resourceType(record);
    const scope = resourceScope(record);
    const node = {
      id,
      kind,
      subtype: stringValue(record.subtype) || stringValue(record.recordType).toLowerCase(),
      label: stringValue(record.title) || stringValue(record.sourceRef),
      status: normalizedStatus(record.status) || "CURRENT",
      provenance: compact({
        source: "local-workspace-current-record",
        syncId: stringValue(record.syncId),
        cloudId: stringValue(record.cloudId),
        documentId: stringValue(record.cloudId),
        versionId: stringValue(record.versionId),
        sourceFile: normalizePath(record.sourceRef),
        resourceType: type,
        resourceScope: scope,
      }),
      data: compact({
        ownerId: identity,
        ownerType: stringValue(record.recordType),
        ownerSource: normalizePath(record.sourceRef),
        sourceRef: normalizePath(record.sourceRef),
        syncId: stringValue(record.syncId),
        cloudId: stringValue(record.cloudId),
        documentId: stringValue(record.cloudId),
        resourceType: type,
        resourceScope: scope,
      }),
    };
    nodes.push(node);
    ownersByIdentity.set(identity, { record, node });
    for (const alias of ownerIdentityAliases(record, id)) {
      const existing = ownerById.get(alias) ?? [];
      existing.push({ record, node });
      ownerById.set(alias, existing);
    }
    const path = normalizePath(record.sourceRef).toLowerCase();
    if (path) {
      const existing = ownersByPath.get(path) ?? [];
      existing.push({ record, node });
      ownersByPath.set(path, existing);
    }
  }

  const sourceLinkCounts = materializeSourceLinks(
    ownersByIdentity, ownersByPath, edges, issues,
  );

  const outlineRows = [];
  for (const { record, node: ownerNode } of ownersByIdentity.values()) {
    if (!isOutlineRecord(record)) continue;
    const units = outlineUnits(record);
    if (!units.length) {
      issues.push(issue("OUTLINE_UNITS_MISSING", "warning",
        `Current outline has no structured units or usable Markdown headings: ${record.sourceRef}.`,
        { ownerId: stableOwnerIdentity(record), sourcePath: normalizePath(record.sourceRef) }));
      continue;
    }

    const idByStableId = new Map(units.map((unit) => [unit.stableId,
      `outline:${encodeId(stableOwnerIdentity(record))}:${encodeId(unit.stableId)}`]));
    for (const unit of units) {
      const id = idByStableId.get(unit.stableId);
      const parentId = unit.parentId ? idByStableId.get(unit.parentId) ?? null : null;
      const outlineNode = {
        id,
        kind: "outline",
        subtype: stringValue(unit.type) || "macro",
        label: stringValue(unit.title),
        status: normalizedStatus(unit.status) || normalizedStatus(record.status) || "CURRENT",
        provenance: compact({
          source: "local-workspace-current-outline",
          syncId: stringValue(record.syncId),
          cloudId: stringValue(record.cloudId),
          documentId: stringValue(record.cloudId),
          versionId: stringValue(record.versionId),
          outlineUnitStableId: unit.stableId,
          sourceFile: normalizePath(record.sourceRef),
          resourceType: "OUTLINE",
          resourceScope: "PROJECT",
        }),
        data: compact({
          ...unit,
          stableId: unit.stableId,
          order: unit.order,
          parentId,
          ownerId: stableOwnerIdentity(record),
          ownerDocumentSyncId: stringValue(record.syncId),
          ownerSource: normalizePath(record.sourceRef),
          sourceRef: normalizePath(record.sourceRef),
          documentId: stringValue(record.cloudId),
          resolutionLevel: outlineResolution(record),
          resourceType: "OUTLINE",
          resourceScope: "PROJECT",
        }),
      };
      nodes.push(outlineNode);
      outlineRows.push({ record, unit, node: outlineNode });
      edges.push(makeEdge("semantic_owner_source", id, ownerNode.id, "provenance"));
      if (parentId) edges.push(makeEdge("outline_parent", id, parentId, "hierarchy"));
    }
  }
  // The outline has one traversal order across parents and source documents.
  for (let index = 1; index < outlineRows.length; index += 1) {
    edges.push(makeEdge("sequence_next", outlineRows[index - 1].node.id,
      outlineRows[index].node.id, "outline"));
  }
  for (const [index, row] of outlineRows.entries()) {
    row.node.data.next = outlineRows[index + 1]?.node.id ?? null;
  }

  const graphNodeById = new Map(nodes.map((node) => [node.id, node]));
  let validDeclaredLinks = 0;
  let invalidDeclaredLinks = 0;
  for (const { record, unit, node } of outlineRows) {
    const references = [
      ...(Array.isArray(unit.references) ? unit.references : []),
      ...(Array.isArray(unit.canonLinks)
        ? unit.canonLinks.map((reference) => ({ ...reference, type: "CANON" })) : []),
    ];
    for (const [referenceIndex, reference] of references.entries()) {
      const resolved = resolveReference(reference, graphNodeById, ownerById, ownersByPath);
      if (resolved.error) {
        invalidDeclaredLinks += 1;
        issues.push(issue(resolved.error, "critical", resolved.message, {
          outlineNodeId: node.id,
          ownerId: stableOwnerIdentity(record),
          referenceIndex,
          reference,
        }));
        continue;
      }
      validDeclaredLinks += 1;
      const target = resolved.node;
      const role = normalizeRole(reference.type);
      const kind = target.kind === "character" && ["character", "character_appears"].includes(role)
        ? "outline_character_appears"
        : CANON_KINDS.has(target.kind) ? "outline_links_canon"
        : RESOURCE_KINDS.has(target.kind) ? "outline_uses_resource" : "references";
      edges.push(makeEdge(kind, node.id, target.id, role, { referenceIndex }));
    }
  }

  const uniqueEdges = dedupeById(edges, issues, "DUPLICATE_EDGE_ID");
  const uniqueNodes = embedNodeLinks(dedupeById(nodes, issues, "DUPLICATE_NODE_ID"), uniqueEdges);
  const visualEdges = [
    ...uniqueEdges.filter((edge) => !isProjectedNodeEdge(edge)),
    ...projectNodeLinks(uniqueNodes),
  ];
  const nodeIds = new Set(uniqueNodes.map((node) => node.id));
  for (const edge of uniqueEdges) {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
      issues.push(issue("DANGLING_EDGE", "critical",
        `Edge ${edge.id} points to a missing node.`, { edgeId: edge.id, from: edge.from, to: edge.to }));
    }
  }

  const criticalIssues = issues.filter((row) => row.severity === "critical").length;
  const warnings = issues.filter((row) => row.severity === "warning").length;
  const outlineNodes = uniqueNodes.filter((node) => node.kind === "outline");
  const canonLikeNodes = uniqueNodes.filter((node) => CANON_KINDS.has(node.kind));
  return {
    schemaVersion: "local-workspace-story-graph/1.0",
    generatedAt,
    status: criticalIssues ? "INVALID" : "VALIDATED",
    projectionSource: "LOCAL_WORKSPACE_CURRENT",
    counts: {
      nodes: uniqueNodes.length,
      edges: visualEdges.length,
      sourceNodes: uniqueNodes.length - outlineNodes.length,
      outlineNodes: outlineNodes.length,
      chapterNodes: uniqueNodes.filter((node) => node.kind === "chapter").length,
      foreshadowNodes: uniqueNodes.filter((node) => node.kind === "foreshadow").length,
      canonLikeNodes: canonLikeNodes.length,
      owners: ownersByIdentity.size,
      validDeclaredLinks,
      invalidDeclaredLinks,
      validSourceLinks: sourceLinkCounts.valid,
      invalidSourceLinks: sourceLinkCounts.invalid,
      criticalIssues,
      warnings,
    },
    coverage: {
      indexedSourceFiles: current.length,
      sourceNodes: uniqueNodes.length - outlineNodes.length,
      excludedInactiveRecords: inactive.length,
      ungraphedSourceFiles: current
        .filter((record) => !ownersByIdentity.has(stableOwnerIdentity(record)))
        .map((record) => normalizePath(record.sourceRef)),
      pendingSemanticMigrations: issues
        .filter((row) => ["MISSING_STABLE_OWNER_ID", "DUPLICATE_OWNER_ID", "OUTLINE_UNITS_MISSING"].includes(row.code)),
    },
    linkedLists: {
      outline: outlineLinkedLists(outlineRows),
      chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] },
    },
    issues,
    nodes: uniqueNodes,
    edges: visualEdges,
  };
}

export function applyOutlineGraphSidecar(record, sidecar) {
  if (!sidecar || typeof sidecar !== "object" || sidecar.formatVersion !== 1) {
    throw new Error("OUTLINE_GRAPH_SIDECAR_INVALID");
  }
  const source = sidecar.source && typeof sidecar.source === "object" ? sidecar.source : {};
  const expectedOwnerId = stableOwnerIdentity(record);
  if (normalizePath(source.sourcePath) !== normalizePath(record.sourceRef)
    || stringValue(source.syncId) !== stringValue(record.syncId)
    || (record.cloudId && source.ownerId && stringValue(source.ownerId) !== expectedOwnerId)) {
    throw new Error("OUTLINE_GRAPH_SIDECAR_SOURCE_MISMATCH");
  }

  const units = outlineUnits(record);
  const byStableId = new Map(units.map((unit) => [unit.stableId, unit]));
  const markdownUnits = markdownOutlineUnits(record);
  const structuredByOrder = new Map(units.map((unit) => [unit.order, unit]));
  const markdownOrders = new Set(markdownUnits.map((unit) => unit.order));
  const markdownIds = new Set(markdownUnits.map((unit) => unit.stableId));
  const matchingMarkdownUnits = markdownUnits.length === units.length
    && structuredByOrder.size === units.length
    && markdownOrders.size === markdownUnits.length
    && markdownIds.size === markdownUnits.length
    && markdownUnits.every((unit) => structuredByOrder.get(unit.order)?.title === unit.title);
  const markdownIdAliases = matchingMarkdownUnits
    ? new Map(markdownUnits.map((unit) => [unit.stableId,
      structuredByOrder.get(unit.order).stableId]))
    : new Map();
  const declarations = Array.isArray(sidecar.outlineUnits) ? sidecar.outlineUnits : [];
  const declaredIds = new Set();
  for (const declaration of declarations) {
    const stableId = stringValue(declaration?.stableId);
    const targetId = byStableId.has(stableId) ? stableId : markdownIdAliases.get(stableId);
    if (!targetId || declaredIds.has(targetId)
      || !Array.isArray(declaration?.canonLinks)) {
      throw new Error("OUTLINE_GRAPH_SIDECAR_UNIT_INVALID");
    }
    declaredIds.add(targetId);
    byStableId.set(targetId, {
      ...byStableId.get(targetId),
      canonLinks: declaration.canonLinks.map((link) => ({ ...link, type: "CANON" })),
    });
  }

  return {
    ...record,
    contentJson: {
      ...(record.contentJson ?? {}),
      outlineUnits: units.map((unit) => byStableId.get(unit.stableId)),
    },
  };
}

export function validateLocalWorkspaceStoryGraph(graph) {
  const issues = [];
  const nodes = Array.isArray(graph?.nodes) ? graph.nodes : [];
  const edges = Array.isArray(graph?.edges) ? graph.edges : [];
  const nodeIds = new Set();
  const edgeIds = new Set();
  for (const node of nodes) {
    if (!node?.id || nodeIds.has(node.id)) issues.push({ code: "DUPLICATE_NODE_ID", id: node?.id ?? null });
    nodeIds.add(node?.id);
  }
  for (const edge of edges) {
    if (!edge?.id || edgeIds.has(edge.id)) issues.push({ code: "DUPLICATE_EDGE_ID", id: edge?.id ?? null });
    edgeIds.add(edge?.id);
    if (!nodeIds.has(edge?.from) || !nodeIds.has(edge?.to)) {
      issues.push({ code: "DANGLING_EDGE", id: edge?.id ?? null });
    }
  }
  for (const row of graph?.issues ?? []) {
    if (row?.severity === "critical") issues.push({ code: row.code, id: row.ownerId ?? row.edgeId ?? null });
  }
  return { valid: issues.length === 0, issues };
}

function outlineUnits(record) {
  const structured = Array.isArray(record.contentJson?.outlineUnits)
    ? record.contentJson.outlineUnits : [];
  if (structured.length) return normalizeStructuredUnits(structured);
  const legacy = Array.isArray(record.contentJson?.outline?.nodes)
    ? record.contentJson.outline.nodes : [];
  if (legacy.length) return normalizeStructuredUnits(legacy.map((unit, index) => ({
    ...unit,
    stableId: stringValue(unit.stableId) || stringValue(unit.id) || stableUnitId(record, index + 1),
    order: positiveInteger(unit.order) ?? index + 1,
    parentId: unit.parentId ?? unit.parent ?? null,
  })));
  return markdownOutlineUnits(record);
}

function materializeSourceLinks(ownersByIdentity, ownersByPath, edges, issues) {
  let valid = 0;
  let invalid = 0;
  const linked = new Set();
  for (const { record, node: sourceNode } of ownersByIdentity.values()) {
    for (const targetRef of markdownDocumentLinks(record.contentMd)) {
      const targetPath = resolveSourceLink(record.sourceRef, targetRef);
      if (!targetPath) continue;
      const candidates = ownersByPath.get(targetPath.toLowerCase()) ?? [];
      if (candidates.length > 1) {
        invalid += 1;
        issues.push(issue("AMBIGUOUS_SOURCE_LINK", "critical",
          `Markdown link resolves to more than one current owner: ${targetPath}.`, {
            ownerId: stableOwnerIdentity(record),
            sourcePath: normalizePath(record.sourceRef),
            targetPath,
          }));
        continue;
      }
      if (!candidates.length) {
        invalid += 1;
        issues.push(issue("ORPHAN_SOURCE_LINK", "warning",
          `Markdown link has no current owner: ${targetPath}.`, {
            ownerId: stableOwnerIdentity(record),
            sourcePath: normalizePath(record.sourceRef),
            targetPath,
          }));
        continue;
      }
      const targetNode = candidates[0].node;
      if (targetNode.id === sourceNode.id) continue;
      const key = `${sourceNode.id}\u0000${targetNode.id}`;
      if (linked.has(key)) continue;
      linked.add(key);
      valid += 1;
      edges.push(makeEdge("references", sourceNode.id, targetNode.id, "markdown"));
    }
  }
  return { valid, invalid };
}

function markdownDocumentLinks(content) {
  const links = [];
  for (const match of String(content ?? "").matchAll(/\[[^\]]*\]\(([^)]+)\)/gu)) {
    let target = match[1].trim().replace(/^<|>$/gu, "");
    if (!target || /^(?:https?:|mailto:|data:|#)/iu.test(target)) continue;
    target = target.split(/[?#]/u)[0].trim();
    if (/\.md$/iu.test(target)) links.push(target);
  }
  return links;
}

function resolveSourceLink(sourceRef, targetRef) {
  const target = normalizePath(targetRef);
  if (!target) return null;
  const source = normalizePath(sourceRef);
  const base = targetRef.startsWith("/") ? [] : source.split("/").slice(0, -1);
  const parts = [...base, ...target.split("/")];
  const resolved = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!resolved.length) return null;
      resolved.pop();
    } else resolved.push(part);
  }
  return resolved.join("/");
}

function normalizeStructuredUnits(units) {
  const seen = new Set();
  return units.map((unit, index) => {
    const stableId = stringValue(unit?.stableId) || `unit-${String(index + 1).padStart(3, "0")}`;
    const normalized = {
      ...unit,
      stableId,
      type: stringValue(unit?.type) || "macro",
      title: stringValue(unit?.title) || stableId,
      order: positiveInteger(unit?.order) ?? index + 1,
      parentId: stringValue(unit?.parentId) || null,
    };
    if (seen.has(stableId)) normalized.stableId = `${stableId}-${index + 1}`;
    seen.add(normalized.stableId);
    return normalized;
  }).sort((left, right) => left.order - right.order || left.stableId.localeCompare(right.stableId));
}

function markdownOutlineUnits(record) {
  const content = String(record.contentMd ?? "");
  const headings = [...content.matchAll(/^(#{2,4})\s+(?:(\d{1,4})[.)]\s*)?(.+?)\s*$/gmu)];
  const level = outlineResolution(record);
  return headings.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = headings[index + 1]?.index ?? content.length;
    return {
      stableId: stableUnitId(record, positiveInteger(match[2]) ?? index + 1),
      type: level === 1 ? "macro" : "outline",
      title: match[3].trim(),
      summary: content.slice(start, end).trim(),
      order: positiveInteger(match[2]) ?? index + 1,
      parentId: null,
      references: [],
      derivedFromMarkdown: true,
    };
  });
}

function stableUnitId(record, order) {
  const level = outlineResolution(record);
  return `l${level ?? "x"}-${String(order).padStart(3, "0")}`;
}

function outlineResolution(record) {
  const explicit = positiveInteger(record.contentJson?.resolutionLevel)
    ?? positiveInteger(record.contentJson?.outline?.level);
  if (explicit) return explicit;
  const match = /(?:^|[^a-z0-9])l([1-7])(?:[^a-z0-9]|$)/iu.exec(
    `${record.title ?? ""} ${record.sourceRef ?? ""}`);
  return positiveInteger(match?.[1]);
}

function resolveReference(reference, nodes, ownersById, ownersByPath) {
  if (!reference || typeof reference !== "object") return {
    error: "GRAPH_REFERENCE_INVALID", message: "Outline reference must be an object.",
  };
  const graphNodeId = stringValue(reference.graphNodeId) || stringValue(reference.id);
  if (graphNodeId && nodes.has(graphNodeId)) return { node: nodes.get(graphNodeId) };
  const ownerId = stringValue(reference.ownerId);
  const sourcePath = normalizePath(reference.ownerSourcePath || reference.sourcePath).toLowerCase();
  const ownerCandidates = ownerId ? ownersById.get(ownerId) ?? [] : [];
  const pathCandidates = sourcePath ? ownersByPath.get(sourcePath) ?? [] : [];
  if (ownerId && sourcePath) {
    if (ownerCandidates.length > 1 || pathCandidates.length > 1) return {
      error: "GRAPH_REFERENCE_OWNER_AMBIGUOUS",
      message: "The declared reference resolves to more than one current owner.",
    };
    if (ownerCandidates.length !== 1 || pathCandidates.length !== 1
      || ownerCandidates[0].node.id !== pathCandidates[0].node.id) return {
      error: "GRAPH_REFERENCE_OWNER_MISMATCH",
      message: "The declared ownerId and sourcePath do not resolve to the same current owner.",
    };
    return { node: ownerCandidates[0].node };
  }
  const candidates = ownerId ? ownerCandidates : pathCandidates;
  if (candidates.length > 1) return {
    error: "GRAPH_REFERENCE_OWNER_AMBIGUOUS",
    message: "The declared reference resolves to more than one current owner.",
  };
  if (candidates.length === 1) return { node: candidates[0].node };
  return {
    error: "GRAPH_REFERENCE_OWNER_NOT_FOUND",
    message: "The declared reference does not resolve to a current stable owner.",
  };
}

function outlineLinkedLists(outlineRows) {
  if (!outlineRows.length) return [];
  const ids = outlineRows.map((row) => row.node.id);
  return [{
    resolution: "local-current",
    nodeCount: ids.length,
    headIds: ids.slice(0, 1),
    tailIds: ids.slice(-1),
    nodeIds: ids,
  }];
}

function ownerKind(record) {
  const type = normalizedStatus(record.subtype);
  if (record.recordType === "ENTITY") {
    if (type === "FACTION") return "faction";
    if (type === "LOCATION") return "geography";
    if (type === "WORLD") return "world";
    if (type === "ARTIFACT") return "artifact";
    return "character";
  }
  if (record.recordType === "IDEA") return "idea";
  if (record.recordType === "MOTIF") return "motif";
  if (record.recordType === "SKILL") return "skill";
  if (type === "CANON") return "canon";
  if (type === "CHARACTER_REFERENCE") return "character-collection";
  if (type === "STYLE_GUIDE") return "style";
  if (type === "THREAD") return "foreshadow";
  if (type === "CHAPTER") return "chapter";
  if (["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(type)) return "outline-source";
  const sourcePath = normalizePath(record.sourceRef).toLowerCase();
  if (sourcePath.startsWith("research/") || sourcePath.startsWith("template-novels/")) {
    return "research";
  }
  return "supporting-data";
}

function resourceType(record) {
  const recordType = normalizedStatus(record.recordType);
  return normalizedStatus(
    ["DOCUMENT", "ENTITY", "PROJECT_DATA"].includes(recordType)
      ? record.subtype
      : recordType,
  ) || "SUPPORTING_DATA";
}

function resourceScope(record) {
  const scope = normalizedStatus(record.resourceScope ?? record.contentJson?.resourceScope);
  return ["GLOBAL", "AUTHOR", "PROJECT"].includes(scope) ? scope : "PROJECT";
}

function isOutlineRecord(record) {
  return record.recordType === "DOCUMENT"
    && ["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(normalizedStatus(record.subtype));
}

function isCurrent(record) {
  const sourcePath = `/${normalizePath(record?.sourceRef).toLowerCase()}/`;
  return !record?.deleted
    && !sourcePath.includes("/archive/")
    && record?.contentJson?.source?.isCurrent !== false
    && !INACTIVE_STATUSES.has(normalizedStatus(record?.status));
}

function stableOwnerIdentity(record) {
  return stringValue(record?.cloudId) || stringValue(record?.syncId);
}

function ownerNodeId(record) {
  return `owner:${String(record.recordType ?? "record").toLowerCase()}:${encodeId(stableOwnerIdentity(record))}`;
}

function ownerIdentityAliases(record, nodeId) {
  return [...new Set([
    stableOwnerIdentity(record), stringValue(record.cloudId), stringValue(record.syncId), nodeId,
  ].filter(Boolean))];
}

function makeEdge(kind, from, to, role, data = {}) {
  return {
    id: `edge:${encodeId(kind)}:${encodeId(from)}:${encodeId(to)}:${encodeId(role)}`,
    kind, from, to, role, ...data,
  };
}

function dedupeById(rows, issues, code) {
  const output = [];
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.id)) {
      issues.push(issue(code, "critical", `${code}: ${row.id}.`, { id: row.id }));
      continue;
    }
    seen.add(row.id);
    output.push(row);
  }
  return output;
}

function issue(code, severity, message, detail = {}) {
  return { code, severity, message, ...detail };
}

function compareRecords(left, right) {
  return normalizePath(left.sourceRef).localeCompare(normalizePath(right.sourceRef), "vi", { numeric: true })
    || stableOwnerIdentity(left).localeCompare(stableOwnerIdentity(right));
}

function normalizePath(value) {
  return String(value ?? "").trim().replaceAll("\\", "/").replace(/^\/+|\/+$/gu, "");
}

function normalizedStatus(value) {
  return stringValue(value).toUpperCase();
}

function normalizeRole(value) {
  return normalizedStatus(value).replace(/[-\s]+/gu, "_").toLowerCase() || "reference";
}

function stringValue(value) {
  return typeof value === "string" ? value.trim() : "";
}

function positiveInteger(value) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function encodeId(value) {
  return encodeURIComponent(String(value ?? ""));
}

function compact(value) {
  return Object.fromEntries(Object.entries(value).filter(([, child]) =>
    child !== "" && child !== null && child !== undefined));
}
