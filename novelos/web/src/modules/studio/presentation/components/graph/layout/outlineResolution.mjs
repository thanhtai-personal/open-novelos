const RESOLUTION_NAME_LEVEL = new Map([
  ["macro_story_direction", 1],
  ["major_arcs", 2],
  ["event_sequences", 3],
  ["chapter_scale_beats", 4],
  ["chapter_map", 5],
  ["deep_refinement", 6],
  ["final_refinement", 7],
]);

const LEVEL_NAMES = [
  "macro_story_direction",
  "major_arcs",
  "event_sequences",
  "chapter_scale_beats",
  "chapter_map",
  "deep_refinement",
  "final_refinement",
];

// Keep open corridors between semantic rows so cross-level edges can be read
// without sitting against adjacent node cards.
export const OUTLINE_LEVEL_GAP_Y = 270;
export const OUTLINE_NODE_GAP_X = 144;
export const OUTLINE_MAX_COLUMNS = 3;

export function outlineResolutionLevel(node) {
  const data = isRecord(node?.data) ? node.data : {};
  const explicitLevel = parseLevel(data.resolutionLevel);
  if (explicitLevel !== null) return explicitLevel;

  const resolutionName = normalizeResolutionName(data.resolutionName);
  return resolutionName ? RESOLUTION_NAME_LEVEL.get(resolutionName) ?? null : null;
}

export function outlineResolutionRows(nodes, order = new Map()) {
  const byLevel = new Map();
  const unclassified = [];

  for (const node of nodes) {
    if (node.kind !== "outline") continue;
    const level = outlineResolutionLevel(node);
    if (level === null) {
      unclassified.push(node);
      continue;
    }
    byLevel.set(level, [...(byLevel.get(level) ?? []), node]);
  }

  for (const members of byLevel.values()) {
    members.sort((a, b) => outlineRank(a.id, order) - outlineRank(b.id, order) || a.id.localeCompare(b.id, "vi"));
  }
  unclassified.sort((a, b) => outlineRank(a.id, order) - outlineRank(b.id, order) || a.id.localeCompare(b.id, "vi"));

  return {
    levels: [...byLevel.keys()].sort((a, b) => a - b).map((level) => ({ level, nodes: byLevel.get(level) ?? [] })),
    unclassified,
  };
}

export function outlineResolutionSections(nodes, order = new Map()) {
  const rows = outlineResolutionRows(nodes, order);
  const maxLevel = Math.max(7, ...rows.levels.map((row) => row.level));
  const countByLevel = new Map(rows.levels.map((row) => [row.level, row.nodes.length]));
  const sections = [];
  let top = 0;

  for (let level = 1; level <= maxLevel; level += 1) {
    const count = countByLevel.get(level) ?? 0;
    const rowCount = Math.max(1, Math.ceil(count / OUTLINE_MAX_COLUMNS));
    sections.push({ level, top, rowCount, count });
    top += rowCount * OUTLINE_LEVEL_GAP_Y;
  }

  const unclassifiedRows = Math.ceil(rows.unclassified.length / OUTLINE_MAX_COLUMNS);
  const unclassifiedSection = rows.unclassified.length
    ? { top, rowCount: unclassifiedRows, count: rows.unclassified.length }
    : null;

  return { ...rows, sections, unclassifiedSection, contentHeight: top + unclassifiedRows * OUTLINE_LEVEL_GAP_Y };
}

export function outlineResolutionLane(level, language = "vi") {
  const name = LEVEL_NAMES[level - 1];
  if (!name) return language === "vi" ? `L${level} · Cấp mở rộng` : `L${level} · Extended resolution`;
  return `L${level} · ${language === "vi" ? VI_LEVEL_LABELS[level - 1] : EN_LEVEL_LABELS[level - 1]}`;
}

export function outlineResolutionCounts(nodes) {
  const counts = Array(7).fill(0);
  let unclassified = 0;
  let extended = 0;
  for (const node of nodes) {
    if (node.kind !== "outline") continue;
    const level = outlineResolutionLevel(node);
    if (level === null) unclassified += 1;
    else if (level <= counts.length) counts[level - 1] += 1;
    else extended += 1;
  }
  return {
    counts,
    extended,
    unclassified,
    populatedLevels: counts.filter((count) => count > 0).length + (extended ? 1 : 0),
  };
}

export function outlineResolutionLabel(node, language = "vi") {
  const level = outlineResolutionLevel(node);
  if (level === null) return language === "vi" ? "Chưa gán cấp" : "Unclassified";
  return outlineResolutionLane(level, language);
}

function parseLevel(value) {
  if (typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 7) return value;
  if (typeof value !== "string") return null;
  const match = /^L?(\d+)$/iu.exec(value.trim());
  if (!match) return null;
  const level = Number(match[1]);
  return Number.isInteger(level) && level > 0 && level <= 7 ? level : null;
}

function normalizeResolutionName(value) {
  if (typeof value !== "string") return null;
  return value.trim().toLowerCase().replace(/[\s-]+/gu, "_");
}

function outlineRank(id, order) {
  return order.get(id) ?? Number.MAX_SAFE_INTEGER;
}

function isRecord(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

const VI_LEVEL_LABELS = ["Định hướng lớn", "Tinh luyện 2", "Tinh luyện 3", "Tinh luyện 4", "Tinh luyện 5", "Tinh luyện 6", "Tinh luyện 7"];
const EN_LEVEL_LABELS = ["Macro direction", "Refinement 2", "Refinement 3", "Refinement 4", "Refinement 5", "Refinement 6", "Refinement 7"];
