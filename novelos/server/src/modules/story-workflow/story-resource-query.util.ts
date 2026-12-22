import { BadRequestException } from '@nestjs/common';
import { PrepareWritingToolsetDto } from '@server/root/modules/story-workflow/dto/prepare-writing-toolset.dto';
import {
  IdeaRow,
  MotifRow,
  SkillCatalogRow,
  StoryResourceFeedbackRow,
  StoryResourceUsageRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { storyResourceScopePriority } from '@server/root/modules/story-workflow/story-resource-scope.util';

export type StoryResourceListOptions = {
  page?: number;
  pageSize?: number;
  statuses?: string[];
  categories?: string[];
  tags?: string[];
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
};

export type RankingContext = Pick<
  PrepareWritingToolsetDto,
  | 'chapterId'
  | 'sceneId'
  | 'sceneIntent'
  | 'writingFacets'
  | 'characters'
  | 'setting'
  | 'arcIds'
  | 'entityIds'
  | 'threadIds'
  | 'capabilityIds'
  | 'recentResourceIds'
  | 'recentUsage'
>;

export type UsageStats = {
  usedIn: Array<{
    artifactType: string;
    artifactId: string;
    outcome: string | null;
    usedAt: string;
  }>;
  usageCount: number;
  approvalCount: number;
  rejectionCount: number;
  positiveFeedbackCount: number;
  negativeFeedbackCount: number;
  neutralFeedbackCount: number;
  unknownFeedbackCount: number;
  lastUsedAt: string | null;
};

export type CanonicalGroup<T> = {
  canonicalId: string;
  row: T;
  aliases: string[];
  resourceIds: string[];
};

type CanonicalResourceRow = {
  id: string;
  source_key: string | null;
  source_ref: string | null;
  updated_at: string;
  resource_scope?: MotifRow['resource_scope'];
  metadata_json?: IdeaRow['metadata_json'];
};

export const EMPTY_USAGE: UsageStats = {
  usedIn: [],
  usageCount: 0,
  approvalCount: 0,
  rejectionCount: 0,
  positiveFeedbackCount: 0,
  negativeFeedbackCount: 0,
  neutralFeedbackCount: 0,
  unknownFeedbackCount: 0,
  lastUsedAt: null,
};

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function resourceId(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (!value || typeof value !== 'object') return null;
  const id = (value as Record<string, unknown>).id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export type ResourceContentPageOptions = {
  contentOffset?: number;
  maxChars?: number;
  expectedRevision?: string;
};

export function pageResourceMarkdown(
  value: string,
  options: ResourceContentPageOptions = {},
  defaultMaxChars = 16_000,
  contentRevision?: string,
) {
  const contentOffset = options.contentOffset ?? 0;
  const maxChars = options.maxChars ?? defaultMaxChars;
  if (
    !Number.isSafeInteger(contentOffset) ||
    contentOffset < 0 ||
    !Number.isSafeInteger(maxChars) ||
    maxChars < 1 ||
    maxChars > 64_000
  ) {
    throw new BadRequestException('Invalid story resource content page range');
  }
  if (options.expectedRevision && options.expectedRevision !== contentRevision)
    throw new BadRequestException(
      'Story resource changed between content pages',
    );
  const contentMd = value.slice(contentOffset, contentOffset + maxChars);
  const next = contentOffset + contentMd.length;
  return {
    contentMd,
    contentOffset,
    contentTotalChars: value.length,
    nextContentOffset: next < value.length ? next : null,
    truncated: next < value.length,
  };
}

export function compactMarkdown(value: string, maxChars: number) {
  const content = value.trim();
  if (content.length <= maxChars)
    return { contentMd: content, truncated: false };
  return {
    contentMd: `${content.slice(0, Math.max(0, maxChars - 2)).trim()}
…`,
    truncated: true,
  };
}

export function canonicalId(row: CanonicalResourceRow): string {
  const metadataId = row.metadata_json?.canonicalId;
  if (typeof metadataId === 'string' && metadataId.trim())
    return metadataId.trim();
  const explicit = row.source_key?.match(/(?:IDEA|MOTIF)-\d+/iu)?.[0];
  if (explicit) return explicit.toUpperCase();
  const source = row.source_ref?.match(/(?:IDEA|MOTIF)-\d+/iu)?.[0];
  return source?.toUpperCase() || row.source_key || row.id;
}

export function canonicalGroups<T extends CanonicalResourceRow>(
  rows: T[],
): Array<CanonicalGroup<T>> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = canonicalId(row);
    groups.set(id, [...(groups.get(id) ?? []), row]);
  }
  return Array.from(groups, ([id, candidates]) => {
    const ordered = [...candidates].sort((left, right) => {
      const leftCanonical = left.source_key === id ? 1 : 0;
      const rightCanonical = right.source_key === id ? 1 : 0;
      const leftScope = left.resource_scope
        ? storyResourceScopePriority(left.resource_scope)
        : 0;
      const rightScope = right.resource_scope
        ? storyResourceScopePriority(right.resource_scope)
        : 0;
      return (
        rightScope - leftScope ||
        rightCanonical - leftCanonical ||
        Date.parse(right.updated_at) - Date.parse(left.updated_at)
      );
    });
    return {
      canonicalId: id,
      row: ordered[0],
      aliases: ordered.slice(1).map((candidate) => candidate.id),
      resourceIds: ordered.map((candidate) => candidate.id),
    };
  });
}

export function usageIndex(
  rows: StoryResourceUsageRow[],
  feedbackRows: StoryResourceFeedbackRow[] = [],
): Map<string, UsageStats> {
  const index = new Map<string, UsageStats>();
  for (const row of rows) {
    const current = index.get(row.resource_id) ?? {
      ...EMPTY_USAGE,
      usedIn: [],
    };
    const usedAt = row.reviewed_at || row.approved_at || row.created_at;
    current.usedIn.push({
      artifactType: row.artifact_type,
      artifactId: row.artifact_id,
      outcome: row.review_outcome,
      usedAt,
    });
    current.usageCount += 1;
    if (row.review_outcome === 'APPROVED' || row.approved_at)
      current.approvalCount += 1;
    if (row.review_outcome === 'REJECTED') current.rejectionCount += 1;
    if (
      !current.lastUsedAt ||
      Date.parse(usedAt) > Date.parse(current.lastUsedAt)
    )
      current.lastUsedAt = usedAt;
    index.set(row.resource_id, current);
  }
  for (const row of feedbackRows) {
    const current = index.get(row.resource_id) ?? {
      ...EMPTY_USAGE,
      usedIn: [],
    };
    if (row.effect === 'POSITIVE') current.positiveFeedbackCount += 1;
    if (row.effect === 'NEGATIVE') current.negativeFeedbackCount += 1;
    if (row.effect === 'NEUTRAL') current.neutralFeedbackCount += 1;
    if (row.effect === 'UNKNOWN') current.unknownFeedbackCount += 1;
    index.set(row.resource_id, current);
  }
  return index;
}

export type SkillLoadCounts = Map<
  string,
  { loadCount: number; lastLoadedAt: string | null }
>;

/**
 * Merge skill-load events (LOADED rows from story_resource_events) into the
 * usage stats built from story_resource_usage rows.
 *
 * A skill load is a real use: the agent read the skill to guide its work.
 * Artifact-attached usage rows are only created when a client declares
 * usedResources in a proposal DTO, which most clients never do, so counting
 * usage rows alone leaves every skill at 0. Load events are recorded by the
 * server itself on every getStorySkill call, so they are the reliable signal.
 * usedIn stays artifact-only (events carry no artifact); only usageCount and
 * lastUsedAt are merged.
 */
export function mergeLoadEvents(
  index: Map<string, UsageStats>,
  loadCounts: SkillLoadCounts,
): void {
  for (const [skillId, loads] of loadCounts) {
    const current = index.get(skillId) ?? { ...EMPTY_USAGE, usedIn: [] };
    current.usageCount += loads.loadCount;
    if (
      loads.lastLoadedAt &&
      (!current.lastUsedAt ||
        Date.parse(loads.lastLoadedAt) > Date.parse(current.lastUsedAt))
    )
      current.lastUsedAt = loads.lastLoadedAt;
    index.set(skillId, current);
  }
}

export function mergedUsage(
  index: Map<string, UsageStats>,
  resourceIds: string[],
): UsageStats {
  return resourceIds.reduce<UsageStats>(
    (total, id) => {
      const current = index.get(id) ?? EMPTY_USAGE;
      total.usedIn.push(...current.usedIn);
      total.usageCount += current.usageCount;
      total.approvalCount += current.approvalCount;
      total.rejectionCount += current.rejectionCount;
      total.positiveFeedbackCount += current.positiveFeedbackCount;
      total.negativeFeedbackCount += current.negativeFeedbackCount;
      total.neutralFeedbackCount += current.neutralFeedbackCount;
      total.unknownFeedbackCount += current.unknownFeedbackCount;
      if (
        current.lastUsedAt &&
        (!total.lastUsedAt ||
          Date.parse(current.lastUsedAt) > Date.parse(total.lastUsedAt))
      )
        total.lastUsedAt = current.lastUsedAt;
      return total;
    },
    { ...EMPTY_USAGE, usedIn: [] },
  );
}

export function paginate<T>(rows: T[], options: StoryResourceListOptions) {
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
  const total = rows.length;
  const totalPages = total ? Math.ceil(total / pageSize) : 0;
  const start = (page - 1) * pageSize;
  return {
    items: rows.slice(start, start + pageSize),
    pagination: {
      page,
      pageSize,
      total,
      totalPages,
      hasNext: page < totalPages,
    },
  };
}

export function compareValues(
  left: string | number | null | undefined,
  right: string | number | null | undefined,
  order: 'asc' | 'desc',
): number {
  const direction = order === 'desc' ? -1 : 1;
  if (typeof left === 'number' && typeof right === 'number')
    return (left - right) * direction;
  return (
    String(left ?? '').localeCompare(String(right ?? ''), 'vi', {
      numeric: true,
    }) * direction
  );
}

export function priorityWeight(priority: string): number {
  return { LOW: 1, MEDIUM: 2, HIGH: 3, CRITICAL: 4 }[priority] ?? 0;
}

export function contextText(context?: RankingContext): string {
  if (!context) return '';
  return [
    context.chapterId,
    context.sceneId,
    context.sceneIntent,
    context.setting,
    ...(context.writingFacets ?? []),
    ...(context.characters ?? []),
    ...(context.arcIds ?? []),
    ...(context.entityIds ?? []),
    ...(context.threadIds ?? []),
    ...(context.capabilityIds ?? []),
  ]
    .filter(Boolean)
    .join(' ');
}

export function skillIndexing(row: SkillCatalogRow) {
  const root =
    row.retrieval_json && typeof row.retrieval_json === 'object'
      ? row.retrieval_json
      : {};
  const indexing =
    root.indexing && typeof root.indexing === 'object'
      ? (root.indexing as Record<string, unknown>)
      : {};
  const strings = (value: unknown) =>
    Array.isArray(value)
      ? value.filter((item): item is string => typeof item === 'string')
      : [];
  return {
    keywords: strings(indexing.keywords),
    triggerPhrases: strings(indexing.triggerPhrases),
    negativeTriggers: strings(indexing.negativeTriggers),
    taskTypes: strings(indexing.taskTypes),
    writingFacets: strings(indexing.writingFacets),
  };
}

export function ideaStatusMatches(row: IdeaRow, statuses: string[]): boolean {
  if (!statuses.length || statuses.includes(row.status)) return true;
  const sourceStatus = row.metadata_json.sourceStatus;
  return typeof sourceStatus === 'string' && statuses.includes(sourceStatus);
}
