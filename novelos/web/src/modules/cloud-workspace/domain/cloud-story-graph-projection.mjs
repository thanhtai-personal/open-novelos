import { isCurrentOutlineNode } from "../../studio/domain/outline-node-lifecycle.mjs";
import { projectChapterTimelineGraph } from "../../studio/domain/chapter-projection-graph.ts";
import { canonicalizeChapterGraph } from "./chapter-graph-canonicalization.mjs";
import { parseCloudOutlineUnitsDraft } from "./cloud-outline-units.mjs";
import { embedNodeLinks, isProjectedNodeEdge, projectNodeLinks } from "../../studio/domain/story-graph-node-links.mjs";

const CHAPTER_STATUSES = new Set(["RAW", "EDIT", "DRAFT", "APPROVED", "PUBLISHED", "PUBLIC"]);
const OUTLINE_STATUSES = new Set(["ACTIVE", "APPROVED", "CURRENT", "PUBLISHED"]);
const OUTLINE_CANON_TARGET_KINDS = new Set([
  "artifact", "artifact-collection", "canon", "character", "character-collection",
  "faction", "geography", "world",
]);
const OUTLINE_RESOURCE_TARGET_KINDS = new Set(["idea", "motif", "research", "skill", "style"]);
const GRAPH_RESOURCE_RECORD_KINDS = new Map([
  ["IDEA", "idea"],
  ["MOTIF", "motif"],
  ["SKILL", "skill"],
  ["STYLE", "style"],
]);
const GRAPH_RESOURCE_STATUSES = new Set(["ACTIVE", "APPROVED", "CONSIDERED", "CURRENT", "PUBLISHED"]);

export function buildUnifiedCloudStoryGraph(snapshotGraph, records = [], reviewRows = [], timelinePoints = [], profiles = [], generation = null) {
  const active = records.filter((record) => !record.deleted);
  const liveOutlineRecords = active.filter((record) =>
    ["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(record.subtype));
  const liveOutlineDocumentIds = new Set(liveOutlineRecords.map((record) => record.cloudId).filter(Boolean));
  const liveOutlineSyncIds = new Set(liveOutlineRecords.map((record) => record.syncId).filter(Boolean));
  const liveOutlineVersionByDocumentId = new Map(liveOutlineRecords
    .filter((record) => record.cloudId && record.versionId)
    .map((record) => [record.cloudId, record.versionId]));
  const liveOutlineSkillSourceByDocumentId = new Map(liveOutlineRecords
    .filter((record) => record.cloudId)
    .map((record) => [record.cloudId, record.skillProvenanceSourceVersionId ?? null]));
  const chapterOwners = active.filter((record) => record.subtype === "CHAPTER" && CHAPTER_STATUSES.has(record.status));
  const chapters = chapterOwners
    .filter((record) => CHAPTER_STATUSES.has(record.status))
    .map((record) => ({ record, chapter: recordOrdinal(record) }))
    .sort(compareOrdinalThenTitle);
  const arcOutlines = active
    .filter(
      (record) =>
        record.subtype === "ARC_OUTLINE" &&
        OUTLINE_STATUSES.has(String(record.status ?? "").toUpperCase()) &&
        isCurrentOutlineNode({
          kind: "outline",
          status: record.status,
          data: record.contentJson,
        }),
    )
    .map((record) => ({ record, chapter: recordOrdinal(record) }))
    .sort((left, right) => left.record.sourceRef.localeCompare(right.record.sourceRef, "vi", { numeric: true })
      || left.record.syncId.localeCompare(right.record.syncId));
  const chapterOutlines = active
    .filter((record) => record.subtype === "CHAPTER_OUTLINE")
    .filter((record) =>
      OUTLINE_STATUSES.has(String(record.status ?? "").toUpperCase()) &&
      isCurrentOutlineNode({
        kind: "outline",
        status: record.status,
        data: record.contentJson,
      }),
    )
    .map((record) => ({ record, chapter: recordOrdinal(record) }))
    .sort(compareOrdinalThenTitle);
  const threads = active
    .filter((record) => record.subtype === "THREAD")
    .map((record) => ({ record, chapter: recordOrdinal(record) }))
    .sort(compareOrdinalThenTitle);
  const resources = active.filter((record) =>
    GRAPH_RESOURCE_RECORD_KINDS.has(record.recordType)
    && GRAPH_RESOURCE_STATUSES.has(String(record.status ?? "").toUpperCase()));

  const derivedNodes = [];
  const derivedEdges = [];
  const chapterIds = [];

  for (const row of chapters) {
    const chapterId = `cloud-chapter:${row.record.syncId}`;
    chapterIds.push(chapterId);
    const chapterNode = recordNode(row.record, chapterId, "chapter", "CHAPTER", row.chapter);
    chapterNode.data.outlineLineage = row.record.contentJson?.outlineLineage ?? null;
    derivedNodes.push(chapterNode);
  }

  const explicitOutlineIds = arcOutlines.flatMap(({ record, chapter }) =>
    projectOutlineUnits(record, chapter, derivedNodes, derivedEdges),
  );

  const chapterPlans = chapterOutlines.flatMap(({ record, chapter }) =>
    chapterPlanRows(record, chapter));
  chapterPlans.sort((left, right) =>
    (left.chapter ?? Number.MAX_SAFE_INTEGER) - (right.chapter ?? Number.MAX_SAFE_INTEGER)
      || left.node.label.localeCompare(right.node.label, "vi"));
  const chapterOutlineIds = chapterPlans.map(({ id, node }) => {
    derivedNodes.push(node);
    return id;
  });

  const representedChapters = new Map();
  for (const node of (snapshotGraph?.nodes ?? []).filter((item) => !isCloudCurrentProjectionNode(item))) {
    if (node.kind !== "chapter") continue;
    const chapter = positiveChapter(node.data?.chapter);
    if (chapter) representedChapters.set(chapter, node.id);
  }
  for (const { id, chapter } of chapterPlans) {
    if (chapter && !representedChapters.has(chapter)) {
      representedChapters.set(chapter, id);
    }
  }
  for (const { record, chapter } of chapters) {
    if (chapter && !representedChapters.has(chapter)) {
      representedChapters.set(chapter, `cloud-chapter:${record.syncId}`);
    }
  }
  const draftChapterIds = projectCurrentChapterDraft(
    active, representedChapters, derivedNodes, derivedEdges,
  );
  const chapterById = new Map(derivedNodes.filter((node) => node.kind === "chapter")
    .map((node) => [node.id, node.data?.chapter]));
  const chapterRankByOutline = new Map();
  for (const edge of derivedEdges.filter((row) => row.kind === "chapter_candidate_outline")) {
    const chapter = chapterById.get(edge.from);
    if (Number.isInteger(chapter) && chapter > 0) {
      chapterRankByOutline.set(edge.to, Math.min(chapterRankByOutline.get(edge.to) ?? Infinity, chapter));
    }
  }
  const outlineIds = explicitOutlineIds.every((id) => chapterRankByOutline.has(id))
    ? [...explicitOutlineIds].sort((left, right) => chapterRankByOutline.get(left) - chapterRankByOutline.get(right)
      || explicitOutlineIds.indexOf(left) - explicitOutlineIds.indexOf(right))
    : explicitOutlineIds;
  appendSequenceEdges(derivedEdges, outlineIds, "outline");
  const outlineNodeById = new Map(derivedNodes.filter((node) => node.kind === "outline")
    .map((node) => [node.id, node]));
  for (const [index, id] of outlineIds.entries()) {
    const node = outlineNodeById.get(id);
    node.data = { ...node.data, next: outlineIds[index + 1] ?? null };
  }

  for (const { record, chapter } of threads) {
    derivedNodes.push(recordNode(record, `cloud-thread:${record.syncId}`, "foreshadow", "THREAD", chapter));
    // A registry is a source owner, not a substitute for its declared stable
    // foreshadow nodes. Do not invent placement/payoff links when set to NONE.
    derivedNodes.push(...foreshadowRegistryNodes(record));
  }
  for (const record of resources) {
    const kind = GRAPH_RESOURCE_RECORD_KINDS.get(record.recordType);
    const id = `owner:${kind}:${record.cloudId ?? record.syncId}`;
    const node = recordNode(record, id, kind, record.subtype ?? record.recordType, null);
    node.provenance.sourceFile = record.sourceRef;
    node.provenance.resourceId = record.cloudId ?? null;
    node.provenance.resourceType = record.recordType;
    node.provenance.resourceScope = record.contentJson?.resourceScope ?? "PROJECT";
    node.data.resourceId = record.cloudId ?? null;
    node.data.resourceType = record.recordType;
    node.data.canonicalId = record.contentJson?.canonicalId ?? null;
    node.data.resourceScope = record.contentJson?.resourceScope ?? node.data.resourceScope ?? "PROJECT";
    derivedNodes.push(node);
  }

  projectOutlineReviewNodes(reviewRows, derivedNodes, derivedEdges, liveOutlineDocumentIds);

  appendSequenceEdges(derivedEdges, chapterIds, "chapter");
  appendSequenceEdges(derivedEdges, chapterOutlineIds, "chapter-plan");
  appendSequenceEdges(derivedEdges, draftChapterIds, "chapter-draft");

  const outlineAliases = currentOutlineSnapshotAliases(snapshotGraph?.nodes ?? [], derivedNodes);
  const skillSnapshotByUnit = new Map((snapshotGraph?.nodes ?? [])
    .filter((node) => node.kind === 'outline' && node.provenance?.source === 'cloud-outline-current'
      && typeof node.provenance?.documentId === 'string'
      && typeof node.provenance?.versionId === 'string'
      && typeof node.data?.stableId === 'string')
    .map((node) => [`${node.provenance.documentId}:${node.provenance.versionId}:${node.data.stableId}`, node]));
  const existingNodes = (snapshotGraph?.nodes ?? [])
    .filter(isCurrentOutlineNodeOrOther)
    .filter((node) => !isCloudCurrentProjectionNode(node))
    .filter((node) => !outlineAliases.has(node.id))
    .filter((node) => node.provenance?.source !== 'cloud-outline-current'
      || !node.provenance?.versionId
      || !liveOutlineVersionByDocumentId.has(node.provenance?.documentId)
      || liveOutlineVersionByDocumentId.get(node.provenance?.documentId) === node.provenance?.versionId)
    .map((node) => node.provenance?.source === 'cloud-outline-current'
      && liveOutlineSkillSourceByDocumentId.has(node.provenance?.documentId)
      && liveOutlineSkillSourceByDocumentId.get(node.provenance?.documentId) !== node.provenance?.contentVersionId
      ? { ...node, provenance: { ...node.provenance, contentVersionId: null },
        data: { ...node.data, skillProvenance: undefined } }
      : node)
    .filter((node) => isLiveSnapshotOutlineNode(node, liveOutlineDocumentIds, liveOutlineSyncIds));
  const retiredOutlineIds = new Set(
    (snapshotGraph?.nodes ?? [])
      .filter((node) => node.kind === "outline" && !isCurrentOutlineNode(node))
      .map((node) => node.id),
  );
  const existingEdges = (snapshotGraph?.edges ?? [])
    .filter((edge) =>
      !String(edge.id ?? "").startsWith("cloud-") &&
      !retiredOutlineIds.has(edge.from) &&
      !retiredOutlineIds.has(edge.to),
    )
    .map((edge) => ({
      ...edge,
      from: outlineAliases.get(edge.from) ?? edge.from,
      to: outlineAliases.get(edge.to) ?? edge.to,
    }));
  // The same approved semantic unit can appear in multiple reviewed versions,
  // the active Cloud owner and an immutable snapshot, each with a different ID.
  // Drop alias nodes and redirect their outgoing links to the one source owner.
  const canonicalDerivedNodes = derivedNodes
    .filter((node) => !outlineAliases.has(node.id))
    .map((node) => {
      const skillSnapshot = node.kind === 'outline'
        ? skillSnapshotByUnit.get(`${node.data?.documentId}:${node.provenance?.versionId}:${node.data?.stableId}`)
        : null;
      const trustedSkillSnapshot = skillSnapshot
        && liveOutlineSkillSourceByDocumentId.get(node.data?.documentId) === skillSnapshot.provenance?.contentVersionId
        ? skillSnapshot : null;
      return {
        ...node,
        provenance: trustedSkillSnapshot?.provenance?.contentVersionId
          ? { ...node.provenance, contentVersionId: trustedSkillSnapshot.provenance.contentVersionId }
          : node.provenance,
        data: node.data && typeof node.data === "object" && !Array.isArray(node.data)
          ? { ...node.data, parentId: outlineAliases.get(node.data.parentId) ?? node.data.parentId,
            ...(Array.isArray(trustedSkillSnapshot?.data?.skillProvenance)
              ? { skillProvenance: trustedSkillSnapshot.data.skillProvenance } : {}) }
          : node.data,
      };
    });
  const canonicalDerivedEdges = derivedEdges
    // An old approved review must not restore an obsolete hierarchy edge.
    .filter((edge) => !(outlineAliases.has(edge.from) && edge.kind === "outline_parent"))
    .map((edge) => ({
      ...edge,
      from: outlineAliases.get(edge.from) ?? edge.from,
      to: outlineAliases.get(edge.to) ?? edge.to,
    }));
  let nodes = mergeById(existingNodes, canonicalDerivedNodes);
  const nodeIds = new Set(nodes.map((node) => node.id));
  const seenEdgeSemantics = new Set();
  let edges = mergeById(existingEdges, [
    ...canonicalDerivedEdges,
    ...projectOutlineRefinementEdges(nodes),
    ...projectOutlineRealizationEdges(nodes),
    ...projectOutlineReferenceEdges(nodes),
  ]).filter((edge) => {
    if (edge.from === edge.to || !nodeIds.has(edge.from) || !nodeIds.has(edge.to)) return false;
    const signature = JSON.stringify([edge.kind, edge.from, edge.to, edge.scope ?? null, edge.role ?? null]);
    if (seenEdgeSemantics.has(signature)) return false;
    seenEdgeSemantics.add(signature);
    return true;
  });
  if (!snapshotGraph && !nodes.length) return null;

  const canonicalChapters = canonicalizeChapterGraph(nodes, edges, chapterOwners);
  nodes = canonicalChapters.nodes;
  edges = canonicalChapters.edges;
  // A chapter map and its manuscript now resolve to the *same* point.
  const allChapterIds = canonicalChapters.chapterIds;
  const activeChapterPlanIds = [...new Set([...chapterOutlineIds, ...draftChapterIds]
    .map((id) => canonicalChapters.aliases.get(id) ?? id))]
    .filter((id) => nodes.some((node) => node.id === id && node.kind === "chapter"));
  const snapshotLinkedLists = snapshotGraph?.linkedLists ?? {};
  // Store chronological chapter traversal separately from typed semantic edges.
  const nextByChapter = new Map();
  // Separate lists may describe approved prose, draft chapters, and chapter plans.
  // Never substitute a character or outline-reference edge for a chapter successor.
  for (const scope of ["chapter-plan", "chapter-draft"]) {
    for (const edge of edges.filter((row) =>
      row.kind === "sequence_next" && row.scope === scope)) {
      nextByChapter.set(edge.from, edge.to);
    }
  }
  for (const node of nodes.filter((row) => row.kind === "chapter")) {
    if (!Object.hasOwn(node.data ?? {}, "next")) {
      node.data = { ...(node.data ?? {}), next: nextByChapter.get(node.id) ?? null };
    }
  }
  const linkedNodes = embedNodeLinks(nodes, edges);
  const visualEdges = [
    ...edges.filter((edge) => !isProjectedNodeEdge(edge)),
    ...projectNodeLinks(linkedNodes),
  ];
  const result = {
    ...(snapshotGraph ?? {}),
    schemaVersion: snapshotGraph?.schemaVersion ?? "cloud-current-projection/1.0",
    generatedAt: snapshotGraph?.generatedAt ?? null,
    status: snapshotGraph?.status ?? "ACTIVE_DERIVED",
    projectionSource: snapshotGraph ? "SNAPSHOT_PLUS_CLOUD_CURRENT" : "CLOUD_CURRENT",
    counts: {
      ...(snapshotGraph?.counts ?? {}),
      nodes: nodes.length,
      edges: visualEdges.length,
      sourceNodes: Number(snapshotGraph?.counts?.sourceNodes ?? 0),
      outlineNodes: nodes.filter((node) => node.kind === "outline").length,
      chapterNodes: nodes.filter((node) => node.kind === "chapter").length,
      foreshadowNodes: nodes.filter((node) => node.kind === "foreshadow").length,
      pendingOutlineNodes: nodes.filter((node) => node.provenance?.source === "cloud-outline-review-proposal").length,
      canonLikeNodes: Number(snapshotGraph?.counts?.canonLikeNodes ?? 0),
      criticalIssues: Number(snapshotGraph?.counts?.criticalIssues ?? 0),
      warnings: Number(snapshotGraph?.counts?.warnings ?? 0),
    },
    coverage: snapshotGraph?.coverage ?? {
      indexedSourceFiles: 0,
      sourceNodes: 0,
      ungraphedSourceFiles: [],
      pendingSemanticMigrations: [],
    },
    linkedLists: {
      ...snapshotLinkedLists,
      outline: outlineIds.length
        ? [{
            resolution: "cloud-current",
            nodeCount: outlineIds.length,
            headIds: outlineIds.slice(0, 1),
            tailIds: outlineIds.slice(-1),
            nodeIds: outlineIds,
          }]
        : (snapshotLinkedLists.outline ?? []).map((list) => {
            const survivingIds = (list.nodeIds ?? []).filter((id) => nodeIds.has(id));
            return {
              ...list,
              nodeIds: survivingIds,
              nodeCount: survivingIds.length,
              headIds: survivingIds.slice(0, 1),
              tailIds: survivingIds.slice(-1),
            };
          }).filter((list) => list.nodeCount > 0),
      chapterPlan: {
        nodeCount: activeChapterPlanIds.length,
        headIds: activeChapterPlanIds.slice(0, 1),
        tailIds: activeChapterPlanIds.slice(-1),
        nodeIds: activeChapterPlanIds,
      },
      chapter: allChapterIds.length
        ? {
            nodeCount: allChapterIds.length,
            headIds: allChapterIds.slice(0, 1),
            tailIds: allChapterIds.slice(-1),
            nodeIds: allChapterIds,
          }
        : snapshotLinkedLists.chapter ?? {
            nodeCount: 0,
            headIds: [],
            tailIds: [],
            nodeIds: [],
          },
    },
    issues: snapshotGraph?.issues ?? [],
    nodes: linkedNodes,
    edges: visualEdges,
  };
  if (!timelinePoints.length) return result;
  return layerTimelineProjectionsOntoCloudGraph(result, timelinePoints, profiles, generation);
}

// Character Projections are ACTIVE Story Graph nodes projected from the
// versioned chapter-state timeline checkpoint (spec §4); the checkpoint —
// not the snapshot — is their authority. The overlay is idempotent, so
// re-running it over a graph that already carries the nodes is a no-op:
// projectChapterTimelineGraph drops nodes with provenance.source
// 'chapter-state-timeline' and re-derives them from the points, and skips
// any projection id already present — so a snapshot node and a checkpoint
// node with the same id (§9.8: writer ids match by design) never duplicate.
// Re-embed links so the new projection edges round-trip into node.links
// like every other edge in this builder. CloudStoryGraphView is the caller:
// the Local path derives the points from the workspace records, the paged
// Cloud path fetches them from the chapter timeline (see below).
export function layerTimelineProjectionsOntoCloudGraph(graph, timelinePoints = [], profiles = [], generation = null) {
  if (!graph || !timelinePoints.length) return graph;
  const overlaid = projectChapterTimelineGraph(graph, timelinePoints, profiles, generation);
  const overlaidLinked = embedNodeLinks(overlaid.nodes, overlaid.edges);
  const overlaidVisualEdges = [
    ...overlaid.edges.filter((edge) => !isProjectedNodeEdge(edge)),
    ...projectNodeLinks(overlaidLinked),
  ];
  return {
    ...overlaid,
    nodes: overlaidLinked,
    edges: overlaidVisualEdges,
    counts: { ...overlaid.counts, nodes: overlaidLinked.length, edges: overlaidVisualEdges.length },
  };
}

// Paged Cloud graphs load one bounded page (at most 30 nodes of one kind),
// never the full snapshot — see CloudStoryGraphView. Layering the whole
// timeline onto a page must therefore keep the page's scope: the overlay
// creates chapter/profile nodes for chapters outside the page (its chapter
// sequencing spans the timeline), and those must not leak into the page.
// Only page nodes plus projection nodes attached to a page chapter (and the
// character nodes those projections point at) survive. The page's own
// linkedLists and chapter `next` pointers are authoritative and are
// restored, because the overlay sequences across the whole timeline, which
// spans pages.
export function layerTimelineProjectionsOntoPagedCloudGraph(pageGraph, timelinePoints = [], profiles = [], generation = null) {
  if (!pageGraph || !timelinePoints.length) return pageGraph;
  const overlaid = layerTimelineProjectionsOntoCloudGraph(pageGraph, timelinePoints, profiles, generation);
  const pageNodes = new Map(pageGraph.nodes.map((node) => [node.id, node]));
  const pageChapterNumbers = new Set(
    [...pageNodes.values()]
      .filter((node) => node.kind === "chapter")
      .map((node) => chapterNumberOfNode(node))
      .filter((chapter) => chapter !== null),
  );
  const projectionChapter = new Map();
  for (const edge of overlaid.edges) {
    if (edge.kind !== "projection_at_chapter") continue;
    const target = overlaid.nodes.find((node) => node.id === edge.to);
    const chapter = target ? chapterNumberOfNode(target) : null;
    if (chapter !== null) projectionChapter.set(edge.from, chapter);
  }
  const keptProjectionIds = new Set(
    [...projectionChapter.entries()]
      .filter(([, chapter]) => pageChapterNumbers.has(chapter))
      .map(([id]) => id),
  );
  const keptProfileIds = new Set(
    overlaid.edges
      .filter((edge) => edge.kind === "projection_of_character" && keptProjectionIds.has(edge.from))
      .map((edge) => edge.to),
  );
  const keptIds = new Set([...pageNodes.keys(), ...keptProjectionIds, ...keptProfileIds]);
  const nodes = overlaid.nodes
    .filter((node) => keptIds.has(node.id))
    .map((node) => {
      const original = pageNodes.get(node.id);
      if (!original || node.kind !== "chapter") return node;
      const originalData = original.data && typeof original.data === "object" && !Array.isArray(original.data)
        ? original.data : {};
      const data = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data : {};
      // The page's own `next` is authoritative — including an explicit null
      // (end of the page's chapter list), which ?? would mistake for missing.
      return { ...node, data: { ...data, next: originalData.next !== undefined ? originalData.next : (data.next ?? null) } };
    });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const edges = overlaid.edges.filter((edge) => nodeIds.has(edge.from) && nodeIds.has(edge.to));
  const linked = embedNodeLinks(nodes, edges);
  const visualEdges = [
    ...edges.filter((edge) => !isProjectedNodeEdge(edge)),
    ...projectNodeLinks(linked),
  ];
  return {
    ...overlaid,
    linkedLists: pageGraph.linkedLists,
    nodes: linked,
    edges: visualEdges,
    counts: {
      ...overlaid.counts,
      nodes: linked.length,
      edges: visualEdges.length,
      chapterNodes: linked.filter((node) => node.kind === "chapter").length,
      projectionNodes: keptProjectionIds.size,
    },
  };
}

function chapterNumberOfNode(node) {
  const direct = Number(node?.data?.chapter);
  if (Number.isInteger(direct) && direct > 0) return direct;
  const match = /^CHAPTER-(\d+)$/u.exec(node?.id ?? "");
  const parsed = match ? Number(match[1]) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

function chapterPlanRows(record, fallbackChapter) {
  const content = record.contentJson ?? {};
  const nestedMap = content.chapterMap && typeof content.chapterMap === "object"
    && !Array.isArray(content.chapterMap) ? content.chapterMap : null;
  const sourceRows = [content.rows, content.chapters, content.chapterMap, nestedMap?.rows]
    .filter(Array.isArray).flat();
  if (!sourceRows.length) sourceRows.push(...markdownChapterRows(record.contentMd));
  const byChapter = new Map();
  for (const row of sourceRows) {
    const chapter = positiveChapter(row?.chapterNumber ?? row?.chapter);
    if (chapter && !byChapter.has(chapter)) byChapter.set(chapter, row);
  }
  if (!byChapter.size) {
    const id = `cloud-chapter-plan:${record.syncId}`;
    return [{ id, chapter: fallbackChapter, node: recordNode(record, id, "chapter", "CHAPTER_OUTLINE", fallbackChapter) }];
  }
  return [...byChapter.entries()].map(([chapter, row]) => {
    const id = byChapter.size === 1
      ? `cloud-chapter-plan:${record.syncId}`
      : `cloud-chapter-plan:${record.syncId}:${chapter}`;
    const title = typeof row.title === "string" && row.title.trim()
      ? row.title.trim() : `Chương ${chapter}`;
    const node = recordNode(record, id, "chapter", "CHAPTER_OUTLINE", chapter);
    node.label = title;
    node.data = {
      ...node.data,
      chapter,
      ...(Array.isArray(row.outlineUnitStableIds)
        ? { outlineUnitStableIds: row.outlineUnitStableIds.filter((value) => typeof value === "string") }
        : {}),
      ...(row.outlineLineage && typeof row.outlineLineage === "object"
        ? { outlineLineage: row.outlineLineage }
        : {}),
    };
    return { id, chapter, node };
  });
}

function markdownChapterRows(markdown) {
  const lines = String(markdown ?? "").split(/\r?\n/u);
  const rows = [];
  for (let index = 0; index < lines.length - 1; index += 1) {
    if (!/^\s*\|/u.test(lines[index]) || !/^\s*\|?\s*:?-{3,}/u.test(lines[index + 1])) continue;
    const headers = markdownCells(lines[index]).map((value) => value.normalize("NFD")
      .replace(/\p{Diacritic}/gu, "").replaceAll("đ", "d").toLowerCase());
    const chapterIndex = headers.findIndex((value) => ["chuong", "chapter", "stt"].includes(value));
    if (chapterIndex < 0) continue;
    const titleIndex = headers.findIndex((value) => ["tieu de", "title"].includes(value));
    for (let row = index + 2; row < lines.length && /^\s*\|/u.test(lines[row]); row += 1) {
      const cells = markdownCells(lines[row]);
      const chapter = positiveChapter(String(cells[chapterIndex] ?? "").match(/\d{1,5}/u)?.[0]);
      if (chapter) rows.push({ chapterNumber: chapter, title: titleIndex >= 0 ? cells[titleIndex] : "" });
    }
  }
  return rows;
}

function markdownCells(line) {
  return line.trim().replace(/^\|/u, "").replace(/\|$/u, "")
    .split("|").map((value) => value.trim().replace(/^\*\*|\*\*$/gu, ""));
}

function projectCurrentChapterDraft(records, representedChapters, nodes, edges) {
  const draft = records.find((record) => record.recordType === "PROJECT_DATA"
    && record.subtype === "CHAPTER_LIST_DRAFT"
    && String(record.sourceRef ?? "").replaceAll("\\", "/") === ".novelos/plans/chapter-list/draft.json");
  if (!Array.isArray(draft?.contentJson?.rows)) return [];

  const rows = [];
  const seen = new Set();
  const availableOutlineIds = new Set(nodes.filter((node) => node.kind === "outline").map((node) => node.id));
  for (const row of draft.contentJson.rows) {
    // Explicit Cloud outline references to soft-deleted documents are no
    // longer valid chapter-plan anchors. Preserve chapter-first rows without
    // outline links; skip only rows whose Cloud anchors all disappeared.
    const declaredOutlineIds = Array.isArray(row?.outlineNodeIds)
      ? row.outlineNodeIds.filter((id) => typeof id === "string" && id.trim())
      : [];
    if (declaredOutlineIds.length > 0 &&
      declaredOutlineIds.every((id) => /^(?:cloud-outline-unit:|cloud-outline-approved:|cloud-outline-proposal:)/u.test(id)) &&
      !declaredOutlineIds.some((id) => availableOutlineIds.has(id))) continue;
    const chapter = positiveChapter(row?.chapter);
    const title = typeof row?.title === "string" ? row.title.trim() : "";
    if (!chapter || !title || seen.has(chapter)) continue;
    seen.add(chapter);
    rows.push({ chapter, title, row });
  }
  rows.sort((left, right) => left.chapter - right.chapter);

  return rows.map(({ chapter, title, row }) => {
    const existingId = representedChapters.get(chapter);
    const id = existingId ?? `CHAPTER-${String(chapter).padStart(4, "0")}`;
    const outlineNodeIds = [...new Set((Array.isArray(row.outlineNodeIds) ? row.outlineNodeIds : [])
      .filter((value) => typeof value === "string" && value.trim())
      .map((value) => value.trim()))];
    if (!existingId) {
      representedChapters.set(chapter, id);
      nodes.push({
        id,
        kind: "chapter",
        subtype: "planned",
        label: `Chương ${chapter} — ${title}`,
        status: "planned",
        provenance: { source: "cloud-chapter-list-draft", syncId: draft.syncId },
        data: {
          chapter,
          title,
          summary: typeof row.summary === "string" ? row.summary : "",
          plannedOutlineNodeIds: outlineNodeIds,
        },
      });
    }
    for (const outlineId of outlineNodeIds) {
      edges.push({
        id: `cloud-draft-chapter-outline:${id}:${encodeURIComponent(outlineId)}`,
        kind: "chapter_candidate_outline",
        from: id,
        to: outlineId,
        scope: "chapter-outline",
      });
    }
    return id;
  });
}

function positiveChapter(value) {
  const chapter = Number(value);
  return Number.isInteger(chapter) && chapter > 0 ? chapter : null;
}

function projectOutlineReferenceEdges(nodes) {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const genericEdges = [];
  const foreshadowCandidates = [];

  const normalizeRole = (value) => String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[-\s]+/gu, "_");
  const foreshadowKind = (role) => role === "FORESHADOW_PLACEMENT"
    ? "foreshadow_outline_placement"
    : role === "FORESHADOW_PAYOFF"
      ? "foreshadow_outline_payoff"
      : null;

  for (const node of nodes) {
    if (node.kind !== "outline" || !Array.isArray(node.data?.references)) continue;
    node.data.references.forEach((reference, index) => {
      const targetId = typeof reference?.id === "string" ? reference.id.trim() : "";
      const role = typeof reference?.type === "string" ? reference.type.trim() : "";
      if (!targetId || !role || targetId === node.id) return;
      const target = nodeById.get(targetId);
      if (!target) return;

      const normalizedRole = normalizeRole(role);
      const specializedKind = foreshadowKind(normalizedRole);
      const isPendingProposal = node.provenance?.source === "cloud-outline-review-proposal";
      if (specializedKind && target.kind === "foreshadow" && !isPendingProposal) {
        const resolutionLevel = Number(node.data?.resolutionLevel);
        foreshadowCandidates.push({
          node,
          target,
          kind: specializedKind,
          role: normalizedRole,
          index,
          resolutionLevel: Number.isInteger(resolutionLevel) ? resolutionLevel : 0,
        });
        return;
      }

      if (["CHARACTER", "CHARACTER_APPEARS"].includes(normalizedRole)
        && target.kind === "character") {
        genericEdges.push({
          id: `cloud-outline-character:${encodeURIComponent(node.id)}:${index}:${encodeURIComponent(targetId)}`,
          kind: "outline_character_appears",
          from: node.id,
          to: targetId,
          scope: "outline",
          role: "character",
        });
        return;
      }

      if (OUTLINE_CANON_TARGET_KINDS.has(target.kind)) {
        genericEdges.push({
          id: `cloud-outline-canon:${encodeURIComponent(node.id)}:${index}:${encodeURIComponent(targetId)}`,
          kind: "outline_links_canon",
          from: node.id,
          to: targetId,
          scope: "outline",
          role: normalizedRole.toLowerCase(),
        });
        return;
      }
      if (OUTLINE_RESOURCE_TARGET_KINDS.has(target.kind)) {
        genericEdges.push({
          id: `cloud-outline-resource:${encodeURIComponent(node.id)}:${index}:${encodeURIComponent(targetId)}`,
          kind: "outline_uses_resource",
          from: node.id,
          to: targetId,
          scope: "outline",
          role: normalizedRole.toLowerCase(),
        });
        return;
      }

      genericEdges.push({
        id: `cloud-outline-reference:${encodeURIComponent(node.id)}:${index}:${encodeURIComponent(targetId)}`,
        kind: "references",
        from: node.id,
        to: targetId,
        scope: "outline",
        role,
      });
    });
  }

  // A foreshadow keeps one stable node while its outline endpoint moves down the
  // semantic refinement chain. Current/approved outline units at the deepest
  // known resolution own the primary edge. Shallower parent references remain
  // in source history but are not materialized as competing primary endpoints.
  const deepestByEndpoint = new Map();
  for (const candidate of foreshadowCandidates) {
    const key = `${candidate.target.id}\u0000${candidate.kind}`;
    const existing = deepestByEndpoint.get(key) ?? [];
    const existingLevel = existing[0]?.resolutionLevel ?? -1;
    if (candidate.resolutionLevel > existingLevel) {
      deepestByEndpoint.set(key, [candidate]);
    } else if (candidate.resolutionLevel === existingLevel) {
      existing.push(candidate);
      deepestByEndpoint.set(key, existing);
    }
  }

  const foreshadowEdges = [];
  for (const candidates of deepestByEndpoint.values()) {
    for (const candidate of candidates) {
      foreshadowEdges.push({
        id: `cloud-${candidate.kind}:${encodeURIComponent(candidate.target.id)}:${encodeURIComponent(candidate.node.id)}`,
        kind: candidate.kind,
        from: candidate.target.id,
        to: candidate.node.id,
        scope: "outline",
        role: candidate.role,
      });
    }
  }

  return [...genericEdges, ...foreshadowEdges];
}

function projectOutlineRefinementEdges(nodes) {
  const outlineNodes = nodes.filter((node) => node.kind === "outline");
  const byStableId = new Map();
  for (const node of outlineNodes) {
    const stableId = typeof node.data?.stableId === "string" ? node.data.stableId.trim() : "";
    if (!stableId) continue;
    const candidates = byStableId.get(stableId) ?? [];
    candidates.push(node);
    byStableId.set(stableId, candidates);
  }

  const edges = [];
  for (const child of outlineNodes) {
    const childLevel = Number(child.data?.resolutionLevel);
    if (!Number.isInteger(childLevel) || childLevel < 2 || childLevel > 7) continue;
    const references = refinementReferences(child.data?.refinesFrom, childLevel);
    for (const reference of references) {
      const candidates = byStableId.get(reference.stableId) ?? [];
      const isReferencedParent = (candidate) => {
        if (Number(candidate.data?.resolutionLevel) !== childLevel - 1) return false;
        if (reference.outlineId && !matchesOutlineReference(candidate, reference.outlineId)) return false;
        return candidate.id !== child.id;
      };
      let parents = candidates.filter((candidate) =>
        isReferencedParent(candidate) &&
        (!reference.sourceVersionId || candidate.data?.versionId === reference.sourceVersionId),
      );
      // A parent proposal is applied to the existing WORKING version on approval,
      // so its proposal UUID is no longer the active graph node's version UUID.
      // Rebind only when the exact source version is gone and one current or
      // approved lineage node uniquely preserves the same stableId + resolution.
      if (parents.length === 0 && reference.sourceVersionId) {
        parents = candidates.filter((candidate) =>
          isReferencedParent(candidate) &&
          ["cloud-current-record", "cloud-outline-approved-lineage"].includes(candidate.provenance?.source),
        );
      }
      // Ambiguous or missing references are intentionally omitted rather than inferred.
      if (parents.length !== 1) continue;
      const parent = parents[0];
      edges.push({
        id: `cloud-refines-parent:${encodeURIComponent(child.id)}:${encodeURIComponent(parent.id)}`,
        kind: "outline_refines_parent",
        from: child.id,
        to: parent.id,
        scope: "outline",
        role: "semantic-refinement",
      });
    }
  }
  return edges;
}

function refinementReferences(value, childLevel) {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeRefinementReference(item, childLevel)).filter(Boolean);
  }
  const normalized = normalizeRefinementReference(value, childLevel);
  if (normalized) return [normalized];
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const stableId = value[`l${childLevel - 1}StableId`];
  if (typeof stableId !== "string" || !stableId.trim()) return [];
  return [{
    stableId: stableId.trim(),
    outlineId: typeof value[`l${childLevel - 1}OutlineId`] === "string"
      ? value[`l${childLevel - 1}OutlineId`].trim()
      : "",
  }];
}

function normalizeRefinementReference(value, childLevel) {
  if (typeof value === "string" && value.trim()) {
    return { stableId: value.trim(), outlineId: "" };
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const declaredLevel = Number(value.resolutionLevel ?? value.level ?? childLevel - 1);
  const stableId = typeof value.stableId === "string"
    ? value.stableId.trim()
    : typeof value.refinesFromStableId === "string"
      ? value.refinesFromStableId.trim()
      : "";
  if (!stableId || declaredLevel !== childLevel - 1) return null;
  return {
    stableId,
    outlineId: typeof value.outlineId === "string"
      ? value.outlineId.trim()
      : typeof value.sourceOutlineId === "string"
        ? value.sourceOutlineId.trim()
        : "",
    sourceVersionId: typeof value.sourceVersionId === "string" ? value.sourceVersionId.trim() : "",
  };
}

function matchesOutlineReference(node, outlineId) {
  return [node.data?.ownerDocumentSyncId, node.data?.documentId, node.data?.targetDocumentId, node.data?.sourceRef, node.data?.outlineId]
    .some((value) => typeof value === "string" && value.trim() === outlineId);
}

function projectOutlineReviewNodes(reviewRows, nodes, edges, liveOutlineDocumentIds) {
  for (const review of reviewRows) {
    const proposal = review?.proposalOutline;
    const reviewStatus = String(review.status ?? "").toUpperCase();
    const versionStatus = String(proposal?.versionStatus ?? "").toUpperCase();
    if (!proposal || reviewStatus === "STALE" ||
      !["APPROVED", "PENDING_REVIEW", "REJECTED", "SUPERSEDED"].includes(reviewStatus)) continue;
    // Approved reviews are history, not independent active owners. Once their
    // document is soft-deleted, they must not resurrect its semantic units.
    if (reviewStatus === "APPROVED" && !liveOutlineDocumentIds.has(review.targetId)) continue;
    if (["STALE", "DELETED", "SOFT_DELETED", "SYNC_DELETED"].includes(versionStatus)) continue;
    const nodeStatus = ["PENDING_REVIEW", "REJECTED", "SUPERSEDED"].includes(versionStatus)
      ? versionStatus
      : reviewStatus;
    if (!Array.isArray(proposal.outlineUnits)) continue;
    const units = proposal.outlineUnits.filter((unit) =>
      unit && typeof unit === "object" && unit.deleted !== true &&
      typeof unit.stableId === "string" && unit.stableId.trim(),
    );
    if (!units.length) continue;
    const approvedLineage = reviewStatus === "APPROVED" && nodeStatus === "APPROVED";
    const nodePrefix = approvedLineage ? "cloud-outline-approved" : "cloud-outline-proposal";
    const existingByStableId = new Map();
    if (approvedLineage) {
      for (const unit of units) {
        const existing = nodes.find((node) =>
          node.kind === "outline" &&
          node.provenance?.source === "cloud-current-record" &&
          node.data?.stableId === unit.stableId &&
          Number(node.data?.resolutionLevel) === Number(proposal.resolutionLevel) &&
          matchesOutlineReference(node, String(review.targetId ?? "")),
        );
        if (existing) existingByStableId.set(unit.stableId, existing);
      }
    }
    const idByStableId = new Map(units.map((unit) => [
      unit.stableId,
      existingByStableId.get(unit.stableId)?.id ?? `${nodePrefix}:${review.id}:${unit.stableId}`,
    ]));
    for (const unit of units) {
      const id = idByStableId.get(unit.stableId);
      const parentId = typeof unit.parentId === "string" ? idByStableId.get(unit.parentId) ?? null : null;
      if (existingByStableId.has(unit.stableId)) continue;
      nodes.push({
        id,
        kind: "outline",
        subtype: String(unit.type ?? "outline"),
        label: String(unit.title ?? review.title ?? unit.stableId),
        status: nodeStatus,
        provenance: {
          source: approvedLineage ? "cloud-outline-approved-lineage" : "cloud-outline-review-proposal",
          reviewId: review.id,
          sourceVersionId: proposal.versionId ?? null,
          reviewedAt: review.reviewedAt ?? review.createdAt ?? null,
        },
        data: {
          ...unit,
          stableId: unit.stableId,
          parentId,
          resolutionLevel: proposal.resolutionLevel ?? null,
          resolutionName: proposal.resolutionName ?? null,
          resolutionPolicyVersion: proposal.resolutionPolicyVersion ?? null,
          refinesFrom: unit.refinesFrom ?? proposal.refinesFrom ?? null,
          reviewId: review.id,
          reviewStatus,
          proposalVersionStatus: proposal.versionStatus ?? null,
          targetDocumentId: review.targetId ?? null,
          versionId: proposal.versionId ?? null,
        },
      });
      if (parentId) {
        edges.push({
          id: `cloud-outline-proposal-parent:${review.id}:${unit.stableId}:${unit.parentId}`,
          kind: "outline_parent",
          from: id,
          to: parentId,
          scope: "outline",
          role: "hierarchy",
        });
      }
    }
  }
}

function projectOutlineRealizationEdges(nodes) {
  const outlinesByStableId = new Map();
  for (const node of nodes) {
    if (node.kind !== "outline") continue;
    const stableId = typeof node.data?.stableId === "string" ? node.data.stableId.trim() : "";
    if (!stableId) continue;
    const candidates = outlinesByStableId.get(stableId) ?? [];
    candidates.push(node);
    outlinesByStableId.set(stableId, candidates);
  }

  const edges = [];
  for (const chapter of nodes) {
    if (chapter.kind !== "chapter") continue;
    const lineage = chapter.data?.outlineLineage;
    if (!lineage || typeof lineage !== "object" || Array.isArray(lineage)) continue;
    for (const [levelKey, values] of Object.entries(lineage)) {
      if (!/^level[1-7]$/u.test(levelKey) || !Array.isArray(values)) continue;
      for (const value of values) {
        const stableId = typeof value === "string" ? value.trim() : "";
        if (!stableId) continue;
        const candidates = (outlinesByStableId.get(stableId) ?? []).filter(
          (candidate) => Number(candidate.data?.resolutionLevel) === Number(levelKey.slice(5)),
        );
        if (candidates.length !== 1) continue;
        edges.push({
          id: `cloud-realized-by:${encodeURIComponent(candidates[0].id)}:${encodeURIComponent(chapter.id)}`,
          kind: "realized_by",
          from: candidates[0].id,
          to: chapter.id,
          scope: "outline-chapter",
          role: levelKey,
        });
      }
    }
  }
  return edges;
}

function projectOutlineUnits(record, chapter, nodes, edges) {
  const units = Array.isArray(record.contentJson?.outlineUnits)
    ? record.contentJson.outlineUnits
    : [];
  const validated = parseCloudOutlineUnitsDraft(JSON.stringify(units));
  if (!validated.units) {
    const id = `cloud-arc-outline:${record.syncId}`;
    const placeholder = recordNode(
      record,
      id,
      "outline",
      "ARC_OUTLINE_UNSTRUCTURED",
      chapter,
    );
    nodes.push({
      ...placeholder,
      status: "NEEDS_STRUCTURE",
      data: {
        ...placeholder.data,
        requiresStructure: true,
        structureSource: "MARKDOWN_ONLY",
        structureIssue: validated.error,
      },
    });
    return [id];
  }

  const normalized = validated.units;
  const currentUnits = normalized.filter((unit) =>
    isCurrentOutlineNode({
      kind: "outline",
      status: typeof unit.status === "string" ? unit.status : record.status,
      data: unit,
    }),
  );
  if (!currentUnits.length) return [];
  const idByStableId = new Map(
    currentUnits.map((unit) => [unit.stableId, `cloud-outline-unit:${record.syncId}:${unit.stableId}`]),
  );
  const projectedUnits = currentUnits.map((unit) => ({
    ...unit,
    parentId: unit.parentId && idByStableId.has(unit.parentId) ? unit.parentId : null,
  }));
  for (const unit of projectedUnits) {
    const id = idByStableId.get(unit.stableId);
    const parentStableId = unit.parentId ?? "";
    const parentId = parentStableId ? idByStableId.get(parentStableId) ?? null : null;
    nodes.push({
      id,
      kind: "outline",
      subtype: String(unit.type ?? "outline"),
      label: String(unit.title ?? record.title),
      status: typeof unit.status === "string" ? unit.status : record.status,
      provenance: {
        source: "cloud-current-record",
        syncId: record.syncId,
        versionId: record.versionId ?? null,
        outlineUnitStableId: unit.stableId,
      },
      data: {
        ...unit,
        refinesFrom: unit.refinesFrom ?? record.contentJson?.refinesFrom ?? null,
        resolutionLevel: record.contentJson?.resolutionLevel ?? null,
        resolutionName: record.contentJson?.resolutionName ?? null,
        resolutionPolicyVersion: record.contentJson?.resolutionPolicyVersion ?? null,
        stableId: unit.stableId,
        resolution: String(unit.type ?? "outline"),
        order: unit.order,
        parentId,
        ownerDocumentSyncId: record.syncId,
        documentId: record.cloudId ?? null,
        sourceRef: record.sourceRef,
        versionId: record.versionId ?? null,
        chapter,
      },
    });
    if (parentId) {
      edges.push({
        id: `cloud-outline-parent:${record.syncId}:${unit.stableId}->${parentStableId}`,
        kind: "outline_parent",
        from: id,
        to: parentId,
        scope: "outline",
        role: "hierarchy",
      });
    }
  }

  return projectedUnits.map((unit) => idByStableId.get(unit.stableId));
}

// Mirror the explicit FORESHADOW-NODE declarations used by the local graph.
// Only approved CURRENT registry sources can create these derived nodes.
function foreshadowRegistryNodes(record) {
  if (!String(record.sourceRef ?? "").startsWith("canon/07-phuc-but/") ||
      !["APPROVED", "CURRENT", "ACTIVE", "PUBLISHED"].includes(
        String(record.status ?? "").toUpperCase())) return [];
  const content = String(record.contentMd ?? "");
  const declarations = [...content.matchAll(
    /^#{2,5}\s+\[FORESHADOW-NODE:([A-Za-z0-9._-]+)\]\s+(.+?)\s*$/gmi,
  )];
  const seen = new Set();
  return declarations.flatMap((match, index) => {
    const stableId = match[1];
    if (seen.has(stableId)) return [];
    seen.add(stableId);
    const block = content.slice(
      (match.index ?? 0) + match[0].length,
      declarations[index + 1]?.index ?? content.length,
    );
    const field = (name) => {
      const line = block.split(/\r?\n/u).find((value) =>
        value.trimStart().toLowerCase().startsWith(`**${name.toLowerCase()}:**`));
      return line?.replace(/^\s*\*\*[^*]+:\*\*\s*/u, "").trim() ?? "";
    };
    const declaredStatus = field("Status").toUpperCase() || "OPEN";
    const placementOutline = field("Placement outline");
    const payoffOutline = field("Payoff outline");
    const node = recordNode(record, stableId, "foreshadow", "FORESHADOW_NODE", null);
    node.label = match[2].trim();
    node.status = declaredStatus;
    node.provenance.sourceFile = record.sourceRef;
    node.data = {
      ...node.data,
      stableId,
      declaredStatus,
      placementOutline: placementOutline || "NONE",
      payoffOutline: payoffOutline || "NONE",
    };
    return [node];
  });
}

function recordNode(record, id, kind, subtype, chapter) {
  return {
    id,
    kind,
    subtype,
    label: record.title,
    status: record.status,
    provenance: {
      source: "cloud-current-record",
      syncId: record.syncId,
      documentId: record.cloudId ?? null,
      versionId: record.versionId ?? null,
    },
    data: {
      chapter,
      sourceRef: record.sourceRef,
      syncId: record.syncId,
      documentId: record.cloudId ?? null,
      versionId: record.versionId ?? null,
    },
  };
}

function recordOrdinal(record) {
  const values = [
    record.contentJson?.chapterNumber,
    record.contentJson?.chapter,
    record.sourceRef,
    record.title,
  ];
  for (const value of values) {
    if (Number.isInteger(value) && Number(value) > 0) return Number(value);
    const match = String(value ?? "").match(/(?:chapter|chuong|chương)[-_\s]*(\d+)|(?:^|\D)(\d{1,5})(?:\D|$)/iu);
    const parsed = Number(match?.[1] ?? match?.[2] ?? 0);
    if (Number.isInteger(parsed) && parsed > 0) return parsed;
  }
  return null;
}

function compareOrdinalThenTitle(left, right) {
  const leftOrdinal = left.chapter ?? Number.MAX_SAFE_INTEGER;
  const rightOrdinal = right.chapter ?? Number.MAX_SAFE_INTEGER;
  return leftOrdinal - rightOrdinal || left.record.title.localeCompare(right.record.title, "vi");
}

function appendSequenceEdges(edges, ids, scope) {
  for (let index = 1; index < ids.length; index += 1) {
    edges.push({
      id: `cloud-sequence:${scope}:${ids[index - 1]}:${ids[index]}`,
      kind: "sequence_next",
      from: ids[index - 1],
      to: ids[index],
      scope,
    });
  }
}

function mergeById(existing, derived) {
  const byId = new Map(existing.map((row) => [row.id, row]));
  for (const row of derived) {
    const existingRow = byId.get(row.id);
    byId.set(
      row.id,
      existingRow
        ? {
            ...existingRow,
            ...row,
            provenance: { ...existingRow.provenance, ...row.provenance },
            data: {
              ...(existingRow.data && typeof existingRow.data === "object" && !Array.isArray(existingRow.data)
                ? existingRow.data
                : {}),
              ...(row.data && typeof row.data === "object" && !Array.isArray(row.data)
                ? row.data
                : {}),
            },
          }
        : row,
    );
  }
  return [...byId.values()];
}

function isLiveSnapshotOutlineNode(node, liveDocumentIds, liveSyncIds) {
  if (node.kind !== "outline") return true;
  const ownerDocumentId = node.provenance?.documentId ?? node.data?.documentId ?? node.data?.targetDocumentId;
  const projectedSyncId = node.provenance?.syncId ?? node.data?.ownerDocumentSyncId
    ?? /^cloud-outline-unit:([^:]+):/u.exec(node.id ?? "")?.[1];
  if (ownerDocumentId || projectedSyncId) {
    // A local workspace may retain a live syncId without a Cloud document ID.
    return liveDocumentIds.has(ownerDocumentId) || liveSyncIds.has(projectedSyncId);
  }
  // Genuine manually-created graph nodes have no owning document.
  return true;
}

function isCurrentOutlineNodeOrOther(node) {
  if (node.kind === "outline") return isCurrentOutlineNode(node);
  return node.data?.deleted !== true &&
    !["STALE", "DELETED", "SOFT_DELETED", "SYNC_DELETED"].includes(String(node.status ?? "").toUpperCase());
}

function isCloudCurrentProjectionNode(node) {
  return ["cloud-current-record", "cloud-current-chapter"].includes(
    node?.provenance?.source,
  );
}

// CURRENT Cloud owners and an active graph snapshot sometimes carry the same
// outline unit with different IDs. The Cloud unit owns the visible node; any
// snapshot links to its older ID must follow the unit instead of disappearing.
function currentOutlineSnapshotAliases(snapshotNodes, cloudNodes) {
  const authoritative = new Map();
  const candidates = [...cloudNodes, ...snapshotNodes];
  const sourceRank = new Map([
    ["cloud-current-record", 0],
    ["cloud-outline-current", 1],
    ["cloud-outline-approved-lineage", 2],
  ]);
  const identityOf = (node) => {
    if (node?.kind !== "outline" || !sourceRank.has(node.provenance?.source)) return null;
    const owner = node.data?.documentId ?? node.data?.targetDocumentId ?? node.provenance?.documentId;
    const stableId = node.data?.stableId ?? node.provenance?.outlineUnitStableId;
    const level = Number(node.data?.resolutionLevel);
    // Never dedupe manually authored nodes, separate owners, or ambiguous IDs.
    if (!owner || !stableId || !Number.isInteger(level) || level < 1 || level > 7) return null;
    return JSON.stringify([owner, stableId, level]);
  };
  const preferred = (candidate, current) => {
    const rankA = sourceRank.get(candidate.provenance.source);
    const rankB = sourceRank.get(current.provenance.source);
    if (rankA !== rankB) return rankA < rankB;
    const reviewedA = String(candidate.provenance?.reviewedAt ?? "");
    const reviewedB = String(current.provenance?.reviewedAt ?? "");
    return reviewedA > reviewedB;
  };
  for (const node of candidates) {
    const identity = identityOf(node);
    if (!identity) continue;
    const current = authoritative.get(identity);
    if (!current || preferred(node, current)) authoritative.set(identity, node);
  }
  const aliases = new Map();
  for (const node of candidates) {
    const identity = identityOf(node);
    const canonical = identity && authoritative.get(identity);
    if (canonical && canonical.id !== node.id) aliases.set(node.id, canonical.id);
  }
  return aliases;
}
