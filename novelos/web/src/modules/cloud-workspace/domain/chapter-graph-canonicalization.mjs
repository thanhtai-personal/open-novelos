// One timeline position is one chapter point. Manuscript owners and their
// RAW/EDIT/PUBLIC revisions are document data, never independent graph nodes.
const positiveChapter = (value) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
};

function chapterNumberFromRecord(record) {
  const declared = positiveChapter(record.chapterNumber ?? record.contentJson?.chapterNumber);
  if (declared) return declared;
  for (const value of [record.sourceRef, record.title, record.syncId]) {
    const match = String(value ?? "").match(/(?:chapter|chương)[-_/\\s]*(?:0*)([1-9][0-9]{0,5})/iu);
    if (match) return positiveChapter(match[1]);
  }
  return null;
}

function manuscriptReference(record) {
  const documentId = record.cloudId ?? record.documentId ?? null;
  // Reading the version history of this document resolves *all* its revisions,
  // including future versions, without copying chapter prose into the Graph.
  return {
    documentId,
    activeVersionId: record.authorActiveVersionId ?? record.currentAuthorViewVersionId
      ?? record.current_author_view_version_id ?? record.versionId ?? null,
    publicVersionId: record.activePublicVersionId ?? record.publicVersionId
      ?? record.current_public_version_id ?? null,
    versionHistoryOwnerId: documentId,
  };
}

export function canonicalizeChapterGraph(nodes, edges, manuscriptRecords = []) {
  const manuscripts = manuscriptRecords.filter((record) =>
    record && record.subtype === "CHAPTER" && !record.deleted);
  const manuscriptsByChapter = new Map();
  const manuscriptByDocument = new Map();
  const manuscriptBySync = new Map();
  for (const record of manuscripts) {
    const chapter = chapterNumberFromRecord(record);
    if (chapter) manuscriptsByChapter.set(chapter, [...(manuscriptsByChapter.get(chapter) ?? []), record]);
    if (record.cloudId) manuscriptByDocument.set(record.cloudId, chapter);
    if (record.syncId) manuscriptBySync.set(record.syncId, chapter);
  }

  const chapterOfNode = (node) => {
    if (node.kind !== "chapter") return null;
    const direct = positiveChapter(node.data?.chapter ?? node.data?.chapterNumber);
    if (direct) return direct;
    const documentId = node.data?.documentId ?? node.data?.ownerId
      ?? (node.id.startsWith("owner:document:") ? node.id.slice("owner:document:".length) : null);
    if (documentId && manuscriptByDocument.has(documentId)) return manuscriptByDocument.get(documentId);
    if (node.id.startsWith("cloud-chapter:")) {
      const syncId = node.id.slice("cloud-chapter:".length);
      if (manuscriptBySync.has(syncId)) return manuscriptBySync.get(syncId);
    }
    const match = node.id.match(/^CHAPTER-([0-9]+)$/u)
      ?? String(node.label ?? "").match(/^(?:Chương|Chapter)\s+([0-9]+)/iu);
    return match ? positiveChapter(match[1]) : null;
  };

  const groups = new Map();
  for (const node of nodes) {
    const chapter = chapterOfNode(node);
    if (!chapter) continue;
    groups.set(chapter, [...(groups.get(chapter) ?? []), node]);
  }
  const aliases = new Map();
  const canonical = new Map();
  const preference = (node) =>
    /^CHAPTER-[0-9]+$/u.test(node.id) ? 0
      : node.subtype === "chapter-point" ? 1
        : node.id.startsWith("cloud-chapter-plan:") ? 2
          : node.id.startsWith("cloud-chapter:") ? 3
            : node.id.startsWith("owner:document:") ? 99 : 4;
  for (const [chapter, group] of groups) {
    const sorted = [...group].sort((a, b) => preference(a) - preference(b) || a.id.localeCompare(b.id));
    const first = sorted[0];
    const anchor = first.id.startsWith("owner:document:")
      ? { id: `CHAPTER-${String(chapter).padStart(4, "0")}`, kind: "chapter",
          subtype: "chapter-point", label: first.label, status: "planned",
          provenance: { source: "chapter-point" }, data: { chapter } }
      : { ...first, subtype: "chapter-point", data: { ...(first.data ?? {}), chapter } };
    const candidates = [...new Set(group.flatMap((node) =>
      Array.isArray(node.data?.candidateOutlines) ? node.data.candidateOutlines : []))];
    const plans = [...new Set(group.flatMap((node) =>
      Array.isArray(node.data?.plannedOutlineNodeIds) ? node.data.plannedOutlineNodeIds : []))];
    if (candidates.length) anchor.data.candidateOutlines = candidates;
    if (plans.length) anchor.data.plannedOutlineNodeIds = plans;
    const owners = manuscriptsByChapter.get(chapter) ?? [];
    if (owners.length === 1) {
      anchor.data.documentId = owners[0].cloudId ?? owners[0].documentId ?? null;
      anchor.data.chapterContent = { ...(anchor.data.chapterContent ?? {}), ...manuscriptReference(owners[0]) };
    } else if (owners.length > 1) {
      anchor.data.chapterContent = null;
      anchor.data.manuscriptAmbiguous = true;
    }
    canonical.set(chapter, anchor);
    for (const node of group) aliases.set(node.id, anchor.id);
  }

  const resultNodes = nodes.filter((node) => !aliases.has(node.id));
  resultNodes.push(...canonical.values());
  const actualIds = new Set(resultNodes.map((node) => node.id));
  const normalizedEdges = [];
  const seen = new Set();
  for (const edge of edges) {
    // A version switch cannot leave a second, version-specific chapter chain.
    if (edge.kind === "sequence_next" && edge.scope === "chapter") continue;
    const from = aliases.get(edge.from) ?? edge.from;
    const to = aliases.get(edge.to) ?? edge.to;
    if (from === to || !actualIds.has(from) || !actualIds.has(to)) continue;
    const signature = JSON.stringify([edge.kind, from, to, edge.scope ?? null, edge.role ?? null]);
    if (seen.has(signature)) continue;
    seen.add(signature);
    normalizedEdges.push({ ...edge, from, to });
  }
  const ordered = [...canonical.entries()].sort(([a], [b]) => a - b).map(([, node]) => node);
  for (let i = 0; i < ordered.length; i++) {
    ordered[i].data.next = ordered[i + 1]?.id ?? null;
    if (ordered[i + 1]) normalizedEdges.push({
      id: `chapter-sequence:${ordered[i].id}:${ordered[i + 1].id}`,
      kind: "sequence_next", from: ordered[i].id, to: ordered[i + 1].id, scope: "chapter",
    });
  }
  return { nodes: resultNodes, edges: normalizedEdges, aliases,
    chapterIds: ordered.map((node) => node.id) };
}
