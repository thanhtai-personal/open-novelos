const OUTLINE_LEVEL_KEYS = new Set([
  'level1',
  'level2',
  'level3',
  'level4',
  'level5',
  'level6',
  'level7',
]);
const MAX_OUTLINE_STABLE_IDS_PER_LEVEL = 50;
const MAX_OUTLINE_STABLE_ID_LENGTH = 160;

export type ChapterOutlineLineage = Partial<
  Record<
    'level1' | 'level2' | 'level3' | 'level4' | 'level5' | 'level6' | 'level7',
    string[]
  >
>;

export function parseChapterOutlineLineage(value: unknown): {
  lineage: ChapterOutlineLineage | undefined;
  error?: string;
} {
  if (value === undefined || value === null) return { lineage: undefined };
  if (typeof value !== 'object' || Array.isArray(value)) {
    return {
      lineage: undefined,
      error: 'outlineLineage must be an object keyed by level1 through level7',
    };
  }

  const lineage: ChapterOutlineLineage = {};
  for (const [level, rawIds] of Object.entries(value)) {
    if (!OUTLINE_LEVEL_KEYS.has(level)) {
      return {
        lineage: undefined,
        error: `outlineLineage contains unsupported resolution ${level}`,
      };
    }
    if (
      !Array.isArray(rawIds) ||
      rawIds.length > MAX_OUTLINE_STABLE_IDS_PER_LEVEL
    ) {
      return {
        lineage: undefined,
        error: `${level} must contain at most ${MAX_OUTLINE_STABLE_IDS_PER_LEVEL} stable IDs`,
      };
    }

    const stableIds: string[] = [];
    for (const rawId of rawIds) {
      if (typeof rawId !== 'string') {
        return {
          lineage: undefined,
          error: `${level} stable IDs must be strings`,
        };
      }
      const stableId = rawId.trim();
      if (!stableId || stableId.length > MAX_OUTLINE_STABLE_ID_LENGTH) {
        return {
          lineage: undefined,
          error: `${level} stable IDs must contain 1 to ${MAX_OUTLINE_STABLE_ID_LENGTH} characters`,
        };
      }
      if (!stableIds.includes(stableId)) stableIds.push(stableId);
    }
    if (stableIds.length)
      lineage[level as keyof ChapterOutlineLineage] = stableIds;
  }

  return { lineage: Object.keys(lineage).length ? lineage : undefined };
}
