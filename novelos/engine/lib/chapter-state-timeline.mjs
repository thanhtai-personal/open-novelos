import { applyAuthorProjectionCorrections, groupAuthorProjectionCorrectionsByChapter } from '@novelos/root/engine/lib/chapter-projection-corrections.mjs';

const cleanString = (value) => String(value ?? "").trim();

export function normalizeOutlineNodeIds(values) {
  return [...new Set((Array.isArray(values) ? values : []).map(cleanString).filter(Boolean))];
}

export function mergeCharacterState(previousState = {}, updates = []) {
  const next = { ...(previousState && typeof previousState === "object" ? previousState : {}) };
  for (const row of Array.isArray(updates) ? updates : []) {
    const name = cleanString(row?.name);
    if (!name) continue;
    const previous = next[name] && typeof next[name] === "object" ? next[name] : {};
    const patch = {};
    for (const [key, value] of Object.entries(row)) {
      if (key === "name" || value === null || value === undefined) continue;
      if (typeof value === "string" && !value.trim()) continue;
      patch[key] = value;
    }
    next[name] = { ...previous, ...patch };
  }
  return next;
}

export function characterRowsFromState(state = {}) {
  return Object.entries(state && typeof state === "object" ? state : {})
    .map(([name, value]) => ({ name, ...(value && typeof value === "object" ? value : { stateSummary: cleanString(value) }) }))
    .sort((a, b) => a.name.localeCompare(b.name, "vi"));
}

export function characterStateFromRows(rows = []) {
  return Object.fromEntries((Array.isArray(rows) ? rows : [])
    .filter((row) => cleanString(row?.name))
    .map(({ name, ...state }) => [cleanString(name), state]));
}

export function chapterPointFromNarrativeSnapshot(snapshot) {
  const state = snapshot?.bundle?.currentState;
  if (!state || typeof state.characters !== "object" || Array.isArray(state.characters)) return null;
  return state.characters;
}

export function createChapterTimelinePoint({
  chapter,
  title,
  outlineNodeIds = [],
  sourceFiles = [],
  sourceHash = "",
  sourceStatus = "draft",
  characters = {},
  projections = [],
  projectionStatus = "missing",
  unresolvedCharacters = [],
  unresolvedCorrections = [],
  summary = "",
  derivedFrom = "ai-projection",
  updatedAt = null,
} = {}) {
  const number = Math.trunc(Number(chapter));
  if (!Number.isInteger(number) || number <= 0) throw new Error("Timeline chapter must be a positive integer.");
  return {
    chapter: number,
    title: cleanString(title) || `Chương ${number}`,
    outlineNodeIds: normalizeOutlineNodeIds(outlineNodeIds),
    sourceFiles: [...new Set((Array.isArray(sourceFiles) ? sourceFiles : []).map(cleanString).filter(Boolean))],
    sourceHash: cleanString(sourceHash),
    sourceStatus: cleanString(sourceStatus) || "draft",
    isCurrent: false,
    summary: cleanString(summary),
    characters: characterRowsFromState(characters),
    projections: Array.isArray(projections) ? projections : [],
    projectionIds: (Array.isArray(projections) ? projections : [])
      .map((projection) => cleanString(projection?.id)).filter(Boolean),
    projectionStatus: sourceStatus === "planned" ? "missing" : projectionStatus,
    unresolvedCharacters: Array.isArray(unresolvedCharacters) ? unresolvedCharacters : [],
    unresolvedCorrections: Array.isArray(unresolvedCorrections) ? unresolvedCorrections : [],
    derivedFrom: cleanString(derivedFrom) || "ai-projection",
    updatedAt,
  };
}

export function markCurrentChapter(points = []) {
  const latestChapter = Math.max(0, ...(Array.isArray(points) ? points : [])
    .filter((point) => point?.sourceStatus !== "planned")
    .map((point) => Number(point?.chapter) || 0));
  return {
    latestChapter,
    points: (Array.isArray(points) ? points : [])
      .map((point) => ({ ...point, isCurrent: Number(point?.chapter) === latestChapter && latestChapter > 0 }))
      .sort((a, b) => Number(a.chapter) - Number(b.chapter)),
  };
}

// Read-only reconciliation keeps the chapter rail current without invoking AI.
// Derived projections remain explicitly missing or stale until a later sync.
export function reconcileChapterTimeline({ existingPoints = [], sources = [], cards = new Map(), profilePaths = null } = {}) {
  const oldByChapter = new Map(existingPoints.map((point) => [Number(point.chapter), point]));
  const sourceByChapter = new Map();
  const priority = { raw: 1, draft: 2, ready: 3, approved: 4, published: 5 };
  for (const source of sources) {
    const chapter = Number(source?.chapter);
    if (!Number.isInteger(chapter) || chapter <= 0) continue;
    const previous = sourceByChapter.get(chapter);
    if (!previous || (priority[source.status] ?? 0) > (priority[previous.status] ?? 0)) sourceByChapter.set(chapter, source);
  }
  const chapters = [...new Set([...sourceByChapter.keys(), ...cards.keys()].map(Number))]
    .filter((chapter) => Number.isInteger(chapter) && chapter > 0).sort((a, b) => a - b);
  let stale = false;
  let downstreamStale = false;
  const points = chapters.map((chapter) => {
    const source = sourceByChapter.get(chapter);
    const card = cards.get(chapter) ?? {};
    const old = oldByChapter.get(chapter);
    if (!source) {
      const title = cleanString(card.title ?? card.data?.title) || `Chương ${chapter}`;
      if (!old || old.sourceStatus !== "planned" || old.title !== title) stale = true;
      return createChapterTimelinePoint({ chapter, title, outlineNodeIds: card.outlineNodeIds, sourceStatus: "planned" });
    }
    const sourceFiles = [source.path].filter(Boolean);
    const changed = !old || old.sourceStatus !== source.status
      || (source.path && !old.sourceFiles?.includes(source.path))
      || !old.updatedAt || (source.modifiedAt && new Date(source.modifiedAt) > new Date(old.updatedAt));
    if (changed) stale = true;
    downstreamStale ||= changed;
    const brokenProfile = profilePaths instanceof Set && (old?.projections ?? []).some((projection) =>
      projection.characterSourcePath && !profilePaths.has(projection.characterSourcePath));
    if (brokenProfile) {
      downstreamStale = true;
      stale = true;
    }
    const projectionStatus = brokenProfile ? "failed" : downstreamStale
      ? old?.projectionStatus === "current" ? "stale" : old?.projectionStatus ?? "missing"
      : old.projectionStatus ?? "missing";
    return {
      ...(old ?? createChapterTimelinePoint({ chapter })),
      chapter,
      title: cleanString(card.title ?? card.data?.title ?? old?.title) || `Chương ${chapter}`,
      outlineNodeIds: normalizeOutlineNodeIds(card.outlineNodeIds ?? old?.outlineNodeIds),
      sourceStatus: source.status,
      sourceFiles,
      projectionStatus,
      projections: (Array.isArray(old?.projections) ? old.projections : []).map((projection) => ({ ...projection, stale: downstreamStale || projection.stale === true })),
    };
  });
  if (existingPoints.some((point) => !chapters.includes(Number(point.chapter)))) stale = true;
  return { ...markCurrentChapter(points), stale };
}

function buildChapterProjections(rows, { chapter, source, previous, characters, resolveCharacter, derivedFrom }) {
  const projections = [];
  const unresolvedCharacters = [];
  const seen = new Set();
  for (const row of rows) {
    const name = cleanString(row?.name);
    if (!name) continue;
    if (!Array.isArray(row.evidence) || !row.evidence.length) {
      unresolvedCharacters.push(name);
      continue;
    }
    const resolved = resolveCharacter(name);
    const characterId = cleanString(typeof resolved === "string" ? resolved : resolved?.id);
    if (!characterId) {
      unresolvedCharacters.push(name);
      continue;
    }
    if (seen.has(characterId)) continue;
    seen.add(characterId);
    const canonicalName = cleanString(resolved?.canonicalName) || name;
    const currentState = characters[canonicalName] && typeof characters[canonicalName] === "object"
      ? characters[canonicalName] : characters[name] && typeof characters[name] === "object" ? characters[name] : row;
    const stateAfterChapter = Object.fromEntries(Object.entries(currentState).filter(([key, value]) =>
      !["name", "relevance", "evidence"].includes(key) && value != null && value !== ""));
    const before = previous[canonicalName] && typeof previous[canonicalName] === "object" ? previous[canonicalName] : {};
    projections.push({
      id: `chapter-${String(chapter).padStart(4, "0")}::${characterId}`,
      chapterId: `chapter-${String(chapter).padStart(4, "0")}`,
      characterId,
      ...(resolved?.sourcePath ? { characterSourcePath: resolved.sourcePath } : {}),
      name,
      canonicalName,
      sourceHash: source.hash,
      relevance: row.relevance || "appears",
      stateAfterChapter,
      changedFields: [...new Set([...Object.keys(before), ...Object.keys(stateAfterChapter)])]
        .filter((key) => stateAfterChapter[key] !== before[key]),
      evidence: row.evidence,
      derivedFrom,
      reviewStatus: "derived",
      stale: false,
    });
  }
  return { projections, unresolvedCharacters, projectionStatus: unresolvedCharacters.length ? "failed" : "current" };
}

function normalizeCharacterIdentity(characters, previous, relevantCharacters, resolveCharacter) {
  if (!Array.isArray(relevantCharacters)) return characters;
  const next = { ...characters };
  for (const row of relevantCharacters) {
    const name = cleanString(row?.name);
    const canonicalName = cleanString(resolveCharacter(name)?.canonicalName);
    if (!name || !canonicalName || name === canonicalName || !next[name]) continue;
    next[canonicalName] = { ...(previous[canonicalName] ?? {}), ...(next[canonicalName] ?? {}), ...next[name] };
    delete next[name];
  }
  return next;
}

function clearUnestablishedActivity(characters, relevantCharacters, resolveCharacter) {
  if (!Array.isArray(relevantCharacters)) return characters;
  const next = { ...characters };
  for (const row of relevantCharacters) {
    const name = cleanString(resolveCharacter(cleanString(row?.name))?.canonicalName) || cleanString(row?.name);
    if (!name || !next[name] || cleanString(row.currentActivity)) continue;
    next[name] = { ...next[name] };
    delete next[name].currentActivity;
  }
  return next;
}

export async function rebuildChapterTimeline({
  sources = [],
  cards = new Map(),
  existingPoints = [],
  historyForChapter = async () => null,
  projectChapter,
  projectSnapshot = null,
  correctionsDocument = null,
  resolveCharacter = () => null,
  titleForSource = ({ chapter, card }) => card.title || `Chương ${chapter}`,
  force = false,
  updatedAt = () => null,
} = {}) {
  if (typeof projectChapter !== "function") throw new Error("Timeline chapter projector is required.");

  const oldByChapter = new Map(existingPoints.map((point) => [Number(point.chapter), point]));
  const sourceByChapter = new Map(sources.map((source) => [Number(source.chapter), source]));
  const cardByChapter = new Map([...cards.entries()].map(([chapter, card]) => [Number(chapter), card]));
  const chapterNumbers = [...new Set([...sourceByChapter.keys(), ...cardByChapter.keys()])]
    .filter((chapter) => Number.isInteger(chapter) && chapter > 0)
    .sort((a, b) => a - b);
  const points = [];
  const correctionsByChapter = groupAuthorProjectionCorrectionsByChapter(correctionsDocument);
  let carried = {};
  let dirty = false;
  let upstreamStale = false;
  let updated = 0;

  for (const chapter of chapterNumbers) {
    const source = sourceByChapter.get(chapter);
    const old = oldByChapter.get(chapter);
    const card = cardByChapter.get(chapter) ?? {};
    const outlineNodeIds = [...(card.outlineNodeIds ?? [])];
    if (!source) {
      points.push(createChapterTimelinePoint({
        chapter,
        title: cleanString(card.title ?? card.data?.title) || `Chương ${chapter}`,
        outlineNodeIds,
        sourceStatus: "planned",
        characters: carried,
        derivedFrom: Object.keys(carried).length ? "carried-forward" : "planned-no-state",
        updatedAt: updatedAt(),
      }));
      continue;
    }

    const title = titleForSource({ source, chapter, card });
    const history = await historyForChapter(chapter);
    const historyCharacters = chapterPointFromNarrativeSnapshot(history);
    const sourceChanged = old?.sourceHash !== source.hash;
    let characters;
    let summary = "";
    let derivedFrom = "ai-projection";
    let projections = [];
    let projectionStatus = "missing";
    let unresolvedCharacters = [];
    let unresolvedCorrections = [];

    if (!force && !dirty && !sourceChanged && old?.projectionStatus === "current") {
      characters = characterStateFromRows(old.characters);
      summary = cleanString(old.summary);
      derivedFrom = cleanString(old.derivedFrom) || "ai-projection";
      projections = Array.isArray(old.projections) ? old.projections : [];
      projectionStatus = cleanString(old.projectionStatus) || "missing";
      unresolvedCharacters = Array.isArray(old.unresolvedCharacters) ? old.unresolvedCharacters : [];
      carried = { ...characters };
    } else if (historyCharacters && !dirty && (!old || !sourceChanged)) {
      const previous = carried;
      characters = historyCharacters;
      derivedFrom = "settled-narrative-snapshot";
      const historySummary = (history.bundle?.summaries?.rows ?? [])
        .find((row) => Number(row.chapter) === chapter)?.summary;
      summary = cleanString(historySummary);
      carried = { ...characters };
      dirty = false;
      // A cumulative snapshot supplies the final state, but prose still decides relevance.
      if (typeof projectSnapshot === "function") {
        const extraction = await projectSnapshot({ chapter: source, source, previous });
        if (Array.isArray(extraction.relevantCharacters)) {
          characters = clearUnestablishedActivity(
            normalizeCharacterIdentity(characters, previous, extraction.relevantCharacters, resolveCharacter),
            extraction.relevantCharacters, resolveCharacter);
          ({ projections, unresolvedCharacters, projectionStatus } = buildChapterProjections(extraction.relevantCharacters, {
            chapter, source, previous, characters, resolveCharacter, derivedFrom: "settled_narrative_snapshot",
          }));
        }
        updated += 1;
      }
      carried = { ...characters };
    } else {
      const previous = carried;
      const projection = await projectChapter({ chapter: source, source, previous });
      characters = clearUnestablishedActivity(
        normalizeCharacterIdentity(projection.characters ?? {}, previous, projection.relevantCharacters, resolveCharacter),
        projection.relevantCharacters, resolveCharacter);
      summary = cleanString(projection.summary);
      carried = { ...characters };
      if (Array.isArray(projection.relevantCharacters)) {
        ({ projections, unresolvedCharacters, projectionStatus } = buildChapterProjections(projection.relevantCharacters, {
          chapter, source, previous, characters, resolveCharacter, derivedFrom: "ai",
        }));
      }
      dirty = true;
      updated += 1;
    }

    const beforeCorrection = characters;
    const corrected = applyAuthorProjectionCorrections({
      chapter, sourceHash: source.hash, projections, characters, projectionStatus,
      document: correctionsByChapter.get(chapter) ?? null,
    });
    ({ projections, characters, projectionStatus, unresolvedCorrections } = corrected);
    if (JSON.stringify(beforeCorrection) !== JSON.stringify(characters)) dirty = true;
    if (upstreamStale && projectionStatus === "current") projectionStatus = "stale";
    if (projectionStatus !== "current") {
      upstreamStale = true;
      dirty = true;
      projections = projections.map((projection) => ({ ...projection, stale: true }));
    }
    carried = { ...characters };

    points.push(createChapterTimelinePoint({
      chapter,
      title,
      outlineNodeIds,
      sourceFiles: source.paths,
      sourceHash: source.hash,
      sourceStatus: source.status,
      characters,
      projections,
      projectionStatus,
      unresolvedCharacters,
      unresolvedCorrections,
      summary,
      derivedFrom,
      updatedAt: updatedAt(),
    }));
  }

  return { ...markCurrentChapter(points), updated };
}

export function chapterPointsForOutline(points = [], outlineNodeId = null) {
  if (!outlineNodeId) return Array.isArray(points) ? points : [];
  if (outlineNodeId === "__unassigned__") return (Array.isArray(points) ? points : []).filter((point) => !point.outlineNodeIds?.length);
  return (Array.isArray(points) ? points : []).filter((point) => point.outlineNodeIds?.includes(outlineNodeId));
}

export function chapterTimelineMatchesChapterList(points = [], cards = new Map()) {
  const pointByChapter = new Map((Array.isArray(points) ? points : []).map((point) => [Number(point.chapter), point]));
  const cardByChapter = new Map([...cards.entries()].map(([chapter, card]) => [Number(chapter), card]));
  for (const [chapter, card] of cardByChapter) {
    const point = pointByChapter.get(chapter);
    if (!point) return false;
    const cardOutlineIds = normalizeOutlineNodeIds(card.outlineNodeIds ?? card.data?.plannedOutlineNodeIds).sort();
    const pointOutlineIds = normalizeOutlineNodeIds(point.outlineNodeIds).sort();
    if (cardOutlineIds.join("\u0000") !== pointOutlineIds.join("\u0000")) return false;
    if (point.sourceStatus === "planned" && cleanString(card.title ?? card.data?.title) !== cleanString(point.title)) return false;
  }
  for (const point of pointByChapter.values()) {
    if (point.sourceStatus === "planned" && !cardByChapter.has(Number(point.chapter))) return false;
  }
  return true;
}

// Spec ACTIVE_TIMELINE_CHARACTER_PROJECTION_CORE_VALUE.md §4:
// Character Projection is a real Story Graph node (kind 'character-projection'),
// projected from the versioned timeline checkpoint — never a second source of
// truth. The checkpoint stays the owner; this helper only derives nodes/edges
// from it, pinned to the timeline owner's generation when provided.
const PROJECTION_DERIVED_FROM = {
  "ai-projection": "ai",
  ai: "ai",
  "settled-narrative-snapshot": "settled_narrative_snapshot",
  settled_narrative_snapshot: "settled_narrative_snapshot",
  author: "author",
  "carried-forward": "ai",
  "planned-no-state": "ai",
};

export function normalizeProjectionDerivedFrom(value) {
  return PROJECTION_DERIVED_FROM[cleanString(value)] ?? "ai";
}

export function normalizeProjectionEvidence(evidence, { sourceHash = "" } = {}) {
  if (!Array.isArray(evidence)) return [];
  return evidence.map((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      return {
        ...(cleanString(row.sourceRef) ? { sourceRef: cleanString(row.sourceRef) } : {}),
        ...(cleanString(row.chapterVersionId) ? { chapterVersionId: cleanString(row.chapterVersionId) } : {}),
        ...(cleanString(row.sourceHash ?? sourceHash) ? { sourceHash: cleanString(row.sourceHash ?? sourceHash) } : {}),
        ...(cleanString(row.excerptOrRange) ? { excerptOrRange: cleanString(row.excerptOrRange) } : {}),
      };
    }
    const excerpt = cleanString(row);
    if (!excerpt) return null;
    return { ...(cleanString(sourceHash) ? { sourceHash: cleanString(sourceHash) } : {}), excerptOrRange: excerpt };
  }).filter(Boolean);
}

function projectionNodeEffectiveStale(projection, point) {
  return projection?.stale === true || !["current", "partial"].includes(cleanString(point?.projectionStatus ?? "missing"));
}

export function projectTimelineProjectionNodes(points = [], { generation = null, characterNodes = [] } = {}) {
  const nodes = [];
  const edges = [];
  const seenNodeIds = new Set();
  const findCharacterNode = (projection) => {
    if (cleanString(projection?.characterSourcePath)) {
      const byPath = (Array.isArray(characterNodes) ? characterNodes : []).find((node) =>
        node?.kind === "character" && node?.provenance?.sourceFile === projection.characterSourcePath);
      if (byPath) return byPath;
    }
    return (Array.isArray(characterNodes) ? characterNodes : []).find((node) =>
      node?.kind === "character" && node?.data && typeof node.data === "object"
      && !Array.isArray(node.data) && node.data.profileId === projection.characterId) ?? null;
  };
  for (const point of Array.isArray(points) ? points : []) {
    const chapter = Number(point?.chapter);
    if (!Number.isInteger(chapter) || chapter <= 0) continue;
    if (cleanString(point?.sourceStatus) === "planned") continue;
    const projectionStatus = cleanString(point?.projectionStatus ?? "missing");
    for (const projection of Array.isArray(point?.projections) ? point.projections : []) {
      if (!projection?.id || !projection?.characterId) continue;
      const id = `projection:${cleanString(projection.id)}`;
      if (seenNodeIds.has(id)) continue;
      seenNodeIds.add(id);
      const chapterId = cleanString(projection.chapterId) || `chapter-${String(chapter).padStart(4, "0")}`;
      // No fallback profile node: a projection whose character has no
      // resolvable character node is a broken link, never a link to a
      // phantom profile (spec §5, "never wrong-link"). Cloud server and web
      // overlay follow the same rule, so all three derivations agree.
      const profileNode = findCharacterNode(projection);
      const profileNodeId = profileNode?.id ?? null;
      const stale = projectionNodeEffectiveStale(projection, point);
      // Unsettled prose yields a provisional projection: Local draft/ready
      // is the Cloud RAW/EDIT equivalent.
      const provisional = ["draft", "ready", "raw", "edit"].includes(cleanString(point?.sourceStatus));
      const status = stale ? "stale" : !profileNodeId ? "broken-link" : provisional ? "PROVISIONAL" : "current";
      nodes.push({
        id,
        kind: "character-projection",
        subtype: "chapter-character-state",
        label: cleanString(projection.name) || cleanString(projection.characterId),
        status,
        provenance: {
          source: "chapter-state-timeline",
          chapterId,
          characterId: cleanString(projection.characterId),
          sourceFile: cleanString(projection.characterSourcePath) || null,
        },
        data: {
          chapter,
          characterId: cleanString(projection.characterId),
          chapterId,
          chapterVersionId: cleanString(projection.chapterVersionId) || null,
          sourceHash: cleanString(projection.sourceHash ?? point?.sourceHash) || null,
          relevance: cleanString(projection.relevance) || "appears",
          stateAfterChapter: projection.stateAfterChapter && typeof projection.stateAfterChapter === "object" && !Array.isArray(projection.stateAfterChapter)
            ? projection.stateAfterChapter : {},
          changedFields: Array.isArray(projection.changedFields) ? projection.changedFields : [],
          evidence: normalizeProjectionEvidence(projection.evidence, { sourceHash: cleanString(projection.sourceHash ?? point?.sourceHash) }),
          derivedFrom: normalizeProjectionDerivedFrom(projection.derivedFrom),
          reviewStatus: cleanString(projection.reviewStatus) || "derived",
          stale,
          ...(generation ? { generation } : {}),
        },
      });
      edges.push({ kind: "projection_at_chapter", from: id, to: `CHAPTER-${String(chapter).padStart(4, "0")}` });
      if (profileNodeId) edges.push({ kind: "projection_of_character", from: id, to: profileNodeId });
    }
  }
  return { nodes, edges };
}

// Known-state lookup over materialized projection nodes (never creates any).
// Same semantics as latestProjectionBeforeChapter, but reads graph nodes:
// newest chapter first, first non-stale node per character, evidence required.
export function latestProjectionNodesBeforeChapter(nodes = [], targetChapter, { characterIds = [], limit = 24 } = {}) {
  const rows = (Array.isArray(nodes) ? nodes : [])
    .filter((node) => node?.kind === "character-projection")
    .filter((node) => node?.status !== "stale" && node?.data?.stale !== true)
    .filter((node) => Array.isArray(node?.data?.evidence) && node.data.evidence.length > 0)
    .filter((node) => Number(node?.data?.chapter) < Number(targetChapter))
    .sort((a, b) => Number(b.data.chapter) - Number(a.data.chapter));
  const seen = new Set();
  const out = [];
  for (const node of rows) {
    const characterId = cleanString(node?.data?.characterId);
    if (!characterId || seen.has(characterId)) continue;
    if (characterIds.length && !characterIds.includes(characterId)) continue;
    seen.add(characterId);
    out.push({
      nodeId: node.id,
      characterId,
      name: node.label,
      sourceChapter: Number(node.data.chapter),
      chapterId: node.data.chapterId ?? null,
      chapterVersionId: node.data.chapterVersionId ?? null,
      sourceHash: node.data.sourceHash ?? null,
      stateAfterChapter: node.data.stateAfterChapter ?? {},
      stale: false,
    });
    if (out.length >= Math.max(1, Number(limit) || 24)) break;
  }
  return out;
}

export function latestProjectionBeforeChapter(points = [], targetChapter, { relevantNames = [], characterIds = [], limit = 24, requireFresh = false } = {}) {
  const written = (Array.isArray(points) ? points : [])
    .filter((point) => point?.sourceStatus !== "planned" && Number(point?.chapter) < Number(targetChapter))
    .sort((a, b) => Number(b.chapter) - Number(a.chapter));
  if (requireFresh && written.some((point) => point.projectionStatus !== "current")) return null;
  if (written.some((point) => point.projectionStatus === "current" || point.projectionStatus === "failed" || point.projectionStatus === "stale")) {
    const seen = new Set();
    const names = relevantNames.map((name) => cleanString(name).normalize("NFKD").toLowerCase());
    const rows = [];
    for (const point of written) {
      if (point.projectionStatus !== "current") continue;
      for (const projection of point.projections ?? []) {
        if (!projection.characterId || seen.has(projection.characterId)) continue;
        if (characterIds.length && !characterIds.includes(projection.characterId)) continue;
        if (names.length && ![projection.name, projection.canonicalName]
          .some((name) => names.includes(cleanString(name).normalize("NFKD").toLowerCase()))) continue;
        seen.add(projection.characterId);
        rows.push({
          name: projection.name,
          characterId: projection.characterId,
          sourceChapter: point.chapter,
          ...projection.stateAfterChapter,
        });
        if (rows.length >= Math.max(1, Number(limit) || 24)) break;
      }
      if (rows.length >= Math.max(1, Number(limit) || 24)) break;
    }
    return rows.length ? { chapter: written[0]?.chapter, title: written[0]?.title, sourceStatus: written[0]?.sourceStatus, characters: rows } : null;
  }
  if (characterIds.length) return null;
  const reference = (Array.isArray(points) ? points : [])
    .filter((point) => point?.sourceStatus !== "planned")
    .filter((point) => Number(point?.chapter) < Number(targetChapter))
    .sort((a, b) => Number(b.chapter) - Number(a.chapter))[0];
  if (!reference) return null;

  const normalizedNames = relevantNames.map((name) => cleanString(name).normalize("NFKD").toLowerCase());
  let characters = Array.isArray(reference.characters) ? reference.characters : [];
  if (normalizedNames.length) {
    const matched = characters.filter((character) => {
      const searchable = [character.name, ...(Array.isArray(character.aliases) ? character.aliases : [])]
        .map((value) => cleanString(value).normalize("NFKD").toLowerCase());
      return searchable.some((value) => normalizedNames.some((wanted) => value && (value.includes(wanted) || wanted.includes(value))));
    });
    if (matched.length) characters = matched;
  }
  return {
    chapter: reference.chapter,
    title: reference.title,
    sourceStatus: reference.sourceStatus,
    provisional: true,
    sourceKind: "legacy-cumulative-state",
    characters: characters.slice(0, Math.max(1, Number(limit) || 24)).map((character) => ({
      name: character.name,
      cultivation: character.cultivation ?? null,
      location: character.location ?? null,
      condition: character.condition ?? character.physicalCondition ?? null,
      otherState: Object.fromEntries(Object.entries(character).filter(([key, value]) =>
        !["name", "aliases", "cultivation", "location", "condition", "physicalCondition"].includes(key) && value != null
      ).slice(0, 12)),
    })),
  };
}
