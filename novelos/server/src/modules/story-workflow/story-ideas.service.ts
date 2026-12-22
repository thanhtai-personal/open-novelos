import { Injectable } from '@nestjs/common';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import {
  IdeaRow,
  StoryResourcesDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  contextualRankingScore,
  textRelevanceScore,
} from '@server/root/modules/story-workflow/resource-ranking.util';
import {
  canonicalGroups,
  canonicalId,
  CanonicalGroup,
  pageResourceMarkdown,
  type ResourceContentPageOptions,
  contextText,
  ideaStatusMatches,
  mergedUsage,
  RankingContext,
  StoryResourceListOptions,
  UsageStats,
  usageIndex,
} from '@server/root/modules/story-workflow/story-resource-query.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

@Injectable()
export class StoryIdeasService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly resources: StoryResourcesDataAccess,
  ) {}

  async search(
    projectRef: string,
    query: string,
    tags: string[] = [],
    statuses: string[] = ['ACTIVE', 'CONSIDERED'],
    limit = 10,
    context?: RankingContext,
    scopes: Array<'GENERAL' | 'WORLD_INITIAL' | 'MOTIF' | 'SCENE'> = [],
  ) {
    const project = await this.projects.resolve(projectRef);
    const rows = await this.resources.searchIdeaCatalog(
      project.id,
      query,
      tags,
      scopes,
      Math.max(60, limit * 8),
    );
    const ids = rows.map((row) => row.id);
    const [usages, feedback] = await Promise.all([
      this.resources.usageForIdeaIds(project.id, ids),
      this.resources.feedbackForIdeaIds(project.id, ids),
    ]);
    const usage = usageIndex(usages, feedback);
    const contextQuery = contextText(context);
    const ideas = canonicalGroups(rows)
      .filter(({ row }) => ideaStatusMatches(row, statuses))
      .filter(
        ({ row }) => !scopes.length || scopes.includes(row.creative_scope),
      )
      .filter(
        ({ row }) => !tags.length || tags.some((tag) => row.tags.includes(tag)),
      )
      .map((group) => {
        const row = group.row;
        const stats = mergedUsage(usage, group.resourceIds);
        const semanticRelevance = textRelevanceScore(query, [
          row.title,
          row.summary,
          row.content_md,
          row.tags.join(' '),
        ]);
        const contextRelevance = textRelevanceScore(contextQuery, [
          row.title,
          row.summary,
          row.tags.join(' '),
          row.characters.join(' '),
          row.locations.join(' '),
          row.arc_refs.join(' '),
          row.theme_refs.join(' '),
        ]);
        return {
          ...this.summary(group, stats),
          excerpt: row.content_md.slice(0, 600),
          relevanceScore: contextualRankingScore({
            semanticRelevance,
            contextRelevance,
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
          }),
          matched: semanticRelevance > 0 || contextRelevance > 0,
        };
      })
      .filter((row) => row.matched || !query.trim())
      .sort((left, right) => right.relevanceScore - left.relevanceScore)
      .slice(0, limit)
      .map((candidate) => {
        const { matched, ...row } = candidate;
        void matched;
        return row;
      });
    await this.resources.recordEvents(
      project.id,
      'RETRIEVED',
      ideas.map((idea) => ({ type: 'IDEA' as const, id: idea.id })),
      { query },
    );
    return { ideas };
  }

  async list(projectRef: string, options: StoryResourceListOptions = {}) {
    const project = await this.projects.resolve(projectRef);
    // Canonical dedupe, dynamic usage ordering and pagination all happen in SQL.
    const inventory = await this.resources.pageIdeaCatalog(project.id, options);
    const resourceIds = Array.from(
      new Set(inventory.rows.flatMap((row) => row.resource_ids)),
    );
    const [usages, feedback] = await Promise.all([
      this.resources.usageForIdeaIds(project.id, resourceIds),
      this.resources.feedbackForIdeaIds(project.id, resourceIds),
    ]);
    const usage = usageIndex(usages, feedback);
    const ideas = inventory.rows.map((row) =>
      this.summary(
        {
          canonicalId: row.canonical_id,
          row,
          aliases: row.aliases,
          resourceIds: row.resource_ids,
        },
        mergedUsage(usage, row.resource_ids),
      ),
    );
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
    const totalPages = Math.ceil(inventory.total / pageSize);
    return {
      ideas,
      pagination: {
        page,
        pageSize,
        total: inventory.total,
        totalPages,
        hasNext: page < totalPages,
      },
    };
  }

  async get(
    projectRef: string,
    ideaId: string,
    options: ResourceContentPageOptions = {},
  ) {
    const project = await this.projects.resolve(projectRef);
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
        ideaId,
      );
    const exact = isUuid
      ? await this.resources.getIdea(project.id, ideaId)
      : null;
    if (isUuid && !exact)
      throw storyError('NOT_FOUND', 'Story idea was not found');
    const key = exact ? canonicalId(exact) : ideaId;
    const row = await this.resources.getCanonicalIdeaGroup(project.id, key);
    if (!row) throw storyError('NOT_FOUND', 'Story idea was not found');
    const group: CanonicalGroup<IdeaRow> = {
      canonicalId: row.canonical_id,
      row,
      aliases: row.aliases,
      resourceIds: row.resource_ids,
    };
    const [usages, feedback] = await Promise.all([
      this.resources.usageForIdeaIds(project.id, group.resourceIds),
      this.resources.feedbackForIdeaIds(project.id, group.resourceIds),
    ]);
    const usage = mergedUsage(usageIndex(usages, feedback), group.resourceIds);
    const content = pageResourceMarkdown(
      row.content_md,
      options,
      Number.MAX_SAFE_INTEGER,
      row.updated_at,
    );
    const result = {
      ...this.summary(group, usage),
      canonRule:
        'Use as creative/research material only. Canon must be confirmed by an authoritative current owner source.',
      ...content,
      contentRevision: row.updated_at,
      characters: row.characters,
      locations: row.locations,
      arcRefs: row.arc_refs,
      themeRefs: row.theme_refs,
      metadata: row.metadata_json,
    };
    const selectedIdea = [{ type: 'IDEA' as const, id: row.id }];
    await Promise.all([
      this.resources.recordEvents(project.id, 'SELECTED', selectedIdea),
      this.resources.recordEvents(project.id, 'LOADED', selectedIdea),
    ]);
    return result;
  }

  private summary(group: CanonicalGroup<IdeaRow>, usage: UsageStats) {
    const row = group.row;
    const sourceStatus =
      typeof row.metadata_json.sourceStatus === 'string'
        ? row.metadata_json.sourceStatus
        : row.status;
    return {
      canonicalId: group.canonicalId,
      id: row.id,
      aliases: group.aliases,
      title: row.title,
      summary: row.summary,
      authority: 'NON_CANON_MATERIAL',
      status: row.status,
      priority: row.priority,
      creativeScope: row.creative_scope,
      type:
        typeof row.metadata_json.type === 'string'
          ? row.metadata_json.type
          : null,
      tags: row.tags,
      lifecycle: {
        sourceStatus,
        runtimeStatus: row.status,
        authorStatus: sourceStatus,
        workflowStatus: row.status,
      },
      provenance: {
        source: row.source,
        origin: row.origin,
        sourceRef: row.source_ref,
        syncId: row.sync_id,
        syncChannel:
          typeof row.metadata_json.syncChannel === 'string'
            ? row.metadata_json.syncChannel
            : null,
      },
      source: row.source,
      origin: row.origin,
      relatedEntities: [...row.characters, ...row.locations],
      usedIn: usage.usedIn,
      usageCount: usage.usageCount,
      approvalCount: usage.approvalCount,
      rejectionCount: usage.rejectionCount,
      positiveFeedbackCount: usage.positiveFeedbackCount,
      negativeFeedbackCount: usage.negativeFeedbackCount,
      neutralFeedbackCount: usage.neutralFeedbackCount,
      unknownFeedbackCount: usage.unknownFeedbackCount,
      lastUsedAt: usage.lastUsedAt,
      updatedAt: row.updated_at,
    };
  }
}
