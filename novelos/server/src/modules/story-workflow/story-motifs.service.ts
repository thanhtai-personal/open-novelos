import { Injectable } from '@nestjs/common';
import {
  IndexedMotifRow,
  StoryResourceCandidatesDataAccess,
  StoryResourceCandidateFilter,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resource-candidates.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import {
  MotifRow,
  MotifSummaryRow,
  StoryResourcesDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  contextualRankingScore,
  motifOveruseRisk,
  motifRankingScore,
  textRelevanceScore,
} from '@server/root/modules/story-workflow/resource-ranking.util';
import {
  canonicalGroups,
  CanonicalGroup,
  canonicalId,
  pageResourceMarkdown,
  type ResourceContentPageOptions,
  contextText,
  mergedUsage,
  RankingContext,
  StoryResourceListOptions,
  UsageStats,
  usageIndex,
} from '@server/root/modules/story-workflow/story-resource-query.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  storyResourceApiScope,
  storyResourceScopeBoost,
} from '@server/root/modules/story-workflow/story-resource-scope.util';
import {
  buildMotifIndexHints,
  StoryReferenceIndexHints,
} from '@server/root/modules/story-workflow/story-reference-taxonomy.util';

const MAX_SEARCH_CANDIDATES = 96;
const MIN_SEARCH_CANDIDATES = 24;
const CANDIDATES_PER_RESULT = 8;

type MotifRetrievalMode = 'taxonomy' | 'facet' | 'index-term' | 'generic';

type MotifCandidateRetrieval = {
  rows: IndexedMotifRow[];
  mode: MotifRetrievalMode;
  fallback: boolean;
  candidatePoolLimit: number;
};

type StructuralMotifRow = MotifRow | MotifSummaryRow | IndexedMotifRow;

@Injectable()
export class StoryMotifsService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly resources: StoryResourcesDataAccess,
    private readonly candidates?: StoryResourceCandidatesDataAccess,
  ) {}

  async search(
    projectRef: string,
    query: string,
    categories: string[] = [],
    excludeRecentlyUsed = true,
    limit = 10,
    context?: RankingContext,
  ) {
    const project = await this.projects.resolve(projectRef);
    const candidateData = this.requireCandidates();
    const contextQuery = contextText(context);
    const normalizedCategories = Array.from(
      new Set(
        categories
          .map((category) => category.trim().toUpperCase())
          .filter(Boolean),
      ),
    );
    const hints = buildMotifIndexHints(
      query,
      normalizedCategories,
      contextQuery,
    );
    const candidatePoolLimit = Math.max(
      MIN_SEARCH_CANDIDATES,
      Math.min(
        MAX_SEARCH_CANDIDATES,
        Math.max(1, limit) * CANDIDATES_PER_RESULT,
      ),
    );
    const retrieval = await this.retrieveCandidates(
      candidateData,
      project.id,
      normalizedCategories,
      hints,
      candidatePoolLimit,
    );
    const candidateIds = retrieval.rows.map((row) => row.id);
    const recentIds = new Set(context?.recentResourceIds ?? []);

    const [usages, feedback, recentRows] = await Promise.all([
      candidateData.usageForResources(project.id, 'MOTIF', candidateIds),
      candidateData.feedbackForResources(project.id, 'MOTIF', candidateIds),
      recentIds.size
        ? candidateData.motifsByReferences(project.id, Array.from(recentIds))
        : Promise.resolve([]),
    ]);
    const usage = usageIndex(usages, feedback);
    const recentFamilies = new Set(
      [...recentRows, ...retrieval.rows]
        .filter(
          (row) =>
            recentIds.has(row.id) ||
            recentIds.has(canonicalId(row)) ||
            (row.source_key ? recentIds.has(row.source_key) : false),
        )
        .map((row) => row.repetition_family)
        .filter((family): family is string => Boolean(family)),
    );
    const indexedMatch = retrieval.mode !== 'generic';

    const motifs = canonicalGroups(retrieval.rows)
      .filter(({ row }) => row.status === 'ACTIVE')
      .filter(
        ({ row }) =>
          !normalizedCategories.length ||
          normalizedCategories.includes(row.category.toUpperCase()),
      )
      .map((group) => {
        const row = group.row;
        const stats = mergedUsage(usage, group.resourceIds);
        const searchableFields = [
          row.name,
          row.summary,
          row.category,
          row.tags.join(' '),
          row.applicable_contexts.join(' '),
          row.taxonomy_key,
          row.index_terms.join(' '),
          row.facet_keys.join(' '),
        ];
        const relevance = textRelevanceScore(query, searchableFields);
        const score = motifRankingScore({
          relevance,
          usageCount: Math.max(row.usage_count, stats.approvalCount),
          lastUsedAt: stats.lastUsedAt || row.last_used_at,
          warningThreshold: row.overuse_warning_threshold,
        });
        const structuralAdjustment =
          this.structuralAdjustment(row, recentIds, recentFamilies) +
          storyResourceScopeBoost(row.resource_scope);
        const contextRelevance = textRelevanceScore(
          contextQuery,
          searchableFields,
        );
        return {
          canonicalId: group.canonicalId,
          id: row.id,
          aliases: group.aliases,
          name: row.name,
          summary: row.summary,
          authority: 'CRAFT_MATERIAL',
          category: row.category,
          tags: row.tags,
          scope: storyResourceApiScope(row.resource_scope),
          usageCount: stats.usageCount,
          approvalCount: stats.approvalCount,
          rejectionCount: stats.rejectionCount,
          positiveFeedbackCount: stats.positiveFeedbackCount,
          negativeFeedbackCount: stats.negativeFeedbackCount,
          neutralFeedbackCount: stats.neutralFeedbackCount,
          unknownFeedbackCount: stats.unknownFeedbackCount,
          lastUsedAt: stats.lastUsedAt || row.last_used_at,
          usedIn: stats.usedIn,
          repetitionFamily: row.repetition_family,
          overuseRisk: motifOveruseRisk(
            Math.max(row.usage_count, stats.approvalCount),
            row.overuse_warning_threshold,
          ),
          relevanceScore: contextualRankingScore({
            semanticRelevance: score,
            contextRelevance,
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
            structuralAdjustment,
          }),
          matched:
            indexedMatch ||
            relevance > 0 ||
            contextRelevance > 0 ||
            structuralAdjustment > 0,
        };
      })
      .filter((row) => row.matched || !query.trim())
      .filter(
        (row) =>
          !excludeRecentlyUsed ||
          row.lastUsedAt === null ||
          Date.now() - new Date(row.lastUsedAt).getTime() > 7 * 86_400_000,
      )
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
      motifs.map((motif) => ({ type: 'MOTIF' as const, id: motif.id })),
      {
        query,
        retrieval: {
          candidateCount: retrieval.rows.length,
          candidatePoolLimit: retrieval.candidatePoolLimit,
          taxonomyKeys: hints.taxonomyKeys,
          indexTerms: hints.indexTerms,
          facetKeys: hints.facetKeys,
          filterUsed: retrieval.mode,
          fallback: retrieval.fallback,
        },
      },
    );
    return { motifs };
  }

  async list(projectRef: string, options: StoryResourceListOptions = {}) {
    const project = await this.projects.resolve(projectRef);
    // All sort modes, including dynamic usage statistics, page in PostgreSQL.
    const inventory = await this.resources.pageMotifCatalog(
      project.id,
      project.owner_user_id,
      options,
    );
    const ids = Array.from(
      new Set(inventory.rows.flatMap((row) => row.resource_ids)),
    );
    const [usages, feedback] = await Promise.all([
      this.resources.usageForMotifIds(project.id, ids),
      this.resources.feedbackForMotifIds(project.id, ids),
    ]);
    const usage = usageIndex(usages, feedback);
    const motifs = inventory.rows.map((row) =>
      this.listSummary(
        {
          canonicalId: row.canonical_id,
          row,
          aliases: row.aliases,
          resourceIds: row.resource_ids,
        },
        usage,
      ),
    );
    const page = Math.max(1, options.page ?? 1);
    const pageSize = Math.max(1, Math.min(50, options.pageSize ?? 20));
    const totalPages = Math.ceil(inventory.total / pageSize);
    return {
      motifs,
      pagination: {
        page,
        pageSize,
        total: inventory.total,
        totalPages,
        hasNext: page < totalPages,
      },
    };
  }

  private listSummary(
    group: CanonicalGroup<MotifSummaryRow>,
    usage: Map<string, UsageStats>,
  ) {
    const row = group.row;
    const stats = mergedUsage(usage, group.resourceIds);
    return {
      canonicalId: group.canonicalId,
      id: row.id,
      aliases: group.aliases,
      name: row.name,
      summary: row.summary,
      authority: 'CRAFT_MATERIAL',
      category: row.category,
      status: row.status,
      tags: row.tags,
      applicableContexts: row.applicable_contexts,
      avoidContexts: row.avoid_contexts,
      compatibleMotifs: row.compatible_motifs,
      conflictingMotifs: row.conflicting_motifs,
      repetitionFamily: row.repetition_family,
      usageCount: stats.usageCount,
      approvalCount: stats.approvalCount,
      rejectionCount: stats.rejectionCount,
      positiveFeedbackCount: stats.positiveFeedbackCount,
      negativeFeedbackCount: stats.negativeFeedbackCount,
      neutralFeedbackCount: stats.neutralFeedbackCount,
      unknownFeedbackCount: stats.unknownFeedbackCount,
      lastUsedAt: stats.lastUsedAt || row.last_used_at,
      usedIn: stats.usedIn,
      overuseRisk: motifOveruseRisk(
        Math.max(row.usage_count, stats.approvalCount),
        row.overuse_warning_threshold,
      ),
      scope: storyResourceApiScope(row.resource_scope),
      sourceRef: row.source_ref,
      updatedAt: row.updated_at,
    };
  }

  async get(
    projectRef: string,
    motifId: string,
    options: ResourceContentPageOptions = {},
  ) {
    const project = await this.projects.resolve(projectRef);
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(
        motifId,
      );
    const exact = isUuid
      ? await this.resources.getMotif(
          project.id,
          motifId,
          project.owner_user_id,
        )
      : null;
    if (isUuid && !exact)
      throw storyError('NOT_FOUND', 'Story motif was not found');
    const reference = exact ? canonicalId(exact) : motifId;
    const candidates = await this.resources.findMotifCanonicalCandidates(
      project.id,
      project.owner_user_id,
      reference,
    );
    // A UUID whose source_key is null is still an exact readable motif.
    // Do not reject that valid ID merely because aliases are looked up by key.
    const rows =
      exact && !candidates.some((row) => row.id === exact.id)
        ? [exact, ...candidates]
        : candidates;
    const group = canonicalGroups(rows).find(
      (candidate) =>
        candidate.canonicalId === reference ||
        candidate.resourceIds.includes(motifId),
    );
    if (!group) throw storyError('NOT_FOUND', 'Story motif was not found');

    const row = await this.resources.getMotif(
      project.id,
      group.row.id,
      project.owner_user_id,
    );
    if (!row) throw storyError('NOT_FOUND', 'Story motif was not found');

    const [usages, feedback] = await Promise.all([
      this.resources.usageForMotifIds(project.id, group.resourceIds),
      this.resources.feedbackForMotifIds(project.id, group.resourceIds),
    ]);
    const usage = mergedUsage(usageIndex(usages, feedback), group.resourceIds);
    const description = pageResourceMarkdown(
      row.description_md,
      options,
      Number.MAX_SAFE_INTEGER,
      row.updated_at,
    );
    const result = {
      canonicalId: group.canonicalId,
      id: row.id,
      aliases: group.aliases,
      name: row.name,
      summary: row.summary,
      authority: 'CRAFT_MATERIAL',
      scope: storyResourceApiScope(row.resource_scope),
      canonRule:
        'Motifs are optional craft material, never canon requirements or quotas.',
      descriptionMd: description.contentMd,
      truncated: description.truncated,
      contentOffset: description.contentOffset,
      contentTotalChars: description.contentTotalChars,
      nextContentOffset: description.nextContentOffset,
      contentRevision: row.updated_at,
      category: row.category,
      tags: row.tags,
      applicableContexts: row.applicable_contexts,
      avoidContexts: row.avoid_contexts,
      compatibleMotifs: row.compatible_motifs,
      conflictingMotifs: row.conflicting_motifs,
      repetitionFamily: row.repetition_family,
      usedIn: usage.usedIn,
      usageCount: usage.usageCount,
      approvalCount: usage.approvalCount,
      rejectionCount: usage.rejectionCount,
      positiveFeedbackCount: usage.positiveFeedbackCount,
      negativeFeedbackCount: usage.negativeFeedbackCount,
      neutralFeedbackCount: usage.neutralFeedbackCount,
      unknownFeedbackCount: usage.unknownFeedbackCount,
      lastUsedAt: usage.lastUsedAt || row.last_used_at,
      overuseRisk: motifOveruseRisk(
        Math.max(row.usage_count, usage.approvalCount),
        row.overuse_warning_threshold,
      ),
      sourceRef: row.source_ref,
    };
    const selectedMotif = [{ type: 'MOTIF' as const, id: row.id }];
    await Promise.all([
      this.resources.recordEvents(project.id, 'SELECTED', selectedMotif),
      this.resources.recordEvents(project.id, 'LOADED', selectedMotif),
    ]);
    return result;
  }

  private async retrieveCandidates(
    candidateData: StoryResourceCandidatesDataAccess,
    projectId: string,
    categories: string[],
    hints: StoryReferenceIndexHints,
    candidatePoolLimit: number,
  ): Promise<MotifCandidateRetrieval> {
    const base = { categories, limit: candidatePoolLimit };
    const filters: Array<{
      mode: Exclude<MotifRetrievalMode, 'generic'>;
      filter: StoryResourceCandidateFilter;
    }> = [
      ...(hints.taxonomyKeys.length
        ? [
            {
              mode: 'taxonomy' as const,
              filter: { ...base, taxonomyKeys: hints.taxonomyKeys },
            },
          ]
        : []),
      ...(hints.facetKeys.length
        ? [
            {
              mode: 'facet' as const,
              filter: { ...base, facetKeys: hints.facetKeys },
            },
          ]
        : []),
      ...(hints.indexTerms.length
        ? [
            {
              mode: 'index-term' as const,
              filter: { ...base, indexTerms: hints.indexTerms },
            },
          ]
        : []),
    ];

    for (const candidateFilter of filters) {
      const rows = await candidateData.motifs(
        projectId,
        candidateFilter.filter,
      );
      if (rows.length) {
        return {
          rows,
          mode: candidateFilter.mode,
          fallback: false,
          candidatePoolLimit,
        };
      }
    }

    return {
      rows: await candidateData.motifs(projectId, base),
      mode: 'generic',
      fallback: true,
      candidatePoolLimit,
    };
  }

  private requireCandidates(): StoryResourceCandidatesDataAccess {
    if (!this.candidates) {
      throw new Error('Story motif candidate retrieval is not configured');
    }
    return this.candidates;
  }

  private structuralAdjustment(
    row: StructuralMotifRow,
    recentIds: Set<string>,
    recentFamilies: Set<string>,
  ): number {
    let adjustment = 0;
    if (recentIds.has(row.id) || recentIds.has(canonicalId(row)))
      adjustment -= 0.35;
    if (row.compatible_motifs.some((id) => recentIds.has(id)))
      adjustment += 0.08;
    if (row.conflicting_motifs.some((id) => recentIds.has(id)))
      adjustment -= 0.2;
    if (row.repetition_family && recentFamilies.has(row.repetition_family))
      adjustment -= 0.18;
    return adjustment;
  }
}
