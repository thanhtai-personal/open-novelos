import { Injectable } from '@nestjs/common';
import type { PrepareWritingToolsetDto } from '@server/root/modules/story-workflow/dto/prepare-writing-toolset.dto';
import {
  StoryResourceCandidatesDataAccess,
  type StoryResourceCandidateFilter,
  type StoryResourceIndexFields,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-resource-candidates.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import {
  contextualRankingScore,
  motifRankingScore,
  textRelevanceScore,
} from '@server/root/modules/story-workflow/resource-ranking.util';
import {
  contextText,
  EMPTY_USAGE,
  usageIndex,
} from '@server/root/modules/story-workflow/story-resource-query.util';
import {
  storyResourceApiScope,
  storyResourceScopeBoost,
} from '@server/root/modules/story-workflow/story-resource-scope.util';
import {
  adjustedReferenceRelevance,
  buildReferenceQuery,
  CRITIC_REFERENCE_REUSE_CHECKS,
  normalizeReferenceStage,
  recentSimilarityScore,
  referenceFallbackPlan,
  referenceStagePolicy,
  REVISER_REFERENCE_PRIORITY,
  type StoryReferenceCandidate,
  type StoryReferenceLibraryType,
} from '@server/root/modules/story-workflow/story-reference-retrieval.util';
import { buildReferenceIndexHints } from '@server/root/modules/story-workflow/story-reference-taxonomy.util';

type CandidateInput = {
  itemId: string;
  libraryType: StoryReferenceLibraryType;
  summary: string;
  candidateText: string;
  relevance: number;
  taxonomy: StoryResourceIndexFields;
  sourceRef?: string | null;
  scope?: string | null;
  lastUsedAt?: string | null;
  recurringKeys?: string[];
};

@Injectable()
export class StoryReferenceRetrievalService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly resourceData: StoryResourcesDataAccess,
    private readonly candidates: StoryResourceCandidatesDataAccess,
  ) {}

  async retrieve(projectRef: string, input: PrepareWritingToolsetDto) {
    const project = await this.projects.resolve(projectRef);
    const stage = normalizeReferenceStage(input);
    const policy = referenceStagePolicy(stage);
    const query = buildReferenceQuery(input);
    const contextQuery = contextText(input);
    const limit = input.limit ?? 8;
    const hints = buildReferenceIndexHints(input);
    const categoryHints = this.categoriesForTask(input.taskType);
    const ideaScopes = this.ideaScopesForStage(stage);

    const [skillRows, ideaRows, motifRows, styleRows] = await Promise.all([
      policy.includeSkills
        ? this.candidates.skills(
            project.id,
            this.filterForPrefixes(hints, ['skill.']),
          )
        : Promise.resolve([]),
      policy.includeIdeas
        ? this.candidates.ideas(
            project.id,
            this.filterForPrefixes(hints, ['idea.']),
          )
        : Promise.resolve([]),
      policy.includeMotifs
        ? this.candidates.motifs(
            project.id,
            this.filterForPrefixes(hints, ['motif.']),
          )
        : Promise.resolve([]),
      policy.includeStyleProfiles || policy.includeSceneDescriptions
        ? this.candidates.styles(
            project.id,
            this.filterForPrefixes(hints, ['scene.', 'style.']),
          )
        : Promise.resolve([]),
    ]);

    const filteredSkills = skillRows.filter(
      (row) => !categoryHints.length || categoryHints.includes(row.category),
    );
    const filteredIdeas = ideaRows.filter(
      (row) =>
        ['ACTIVE', 'CONSIDERED'].includes(row.status) &&
        (!ideaScopes.length || ideaScopes.includes(row.creative_scope)),
    );
    const filteredStyles = styleRows.filter(
      (row) =>
        !row.avoid_contexts?.includes('AUTOMATIC_APPLICATION') &&
        ((policy.includeStyleProfiles &&
          row.resource_kind === 'STYLE_PROFILE') ||
          (policy.includeSceneDescriptions &&
            row.resource_kind === 'SCENE_DESCRIPTION')),
    );

    const [
      skillUsage,
      skillFeedback,
      ideaUsage,
      ideaFeedback,
      motifUsage,
      motifFeedback,
      styleUsage,
      styleFeedback,
    ] = await Promise.all([
      this.candidates.usageForResources(
        project.id,
        'SKILL',
        filteredSkills.map((row) => row.id),
      ),
      this.candidates.feedbackForResources(
        project.id,
        'SKILL',
        filteredSkills.map((row) => row.id),
      ),
      this.candidates.usageForResources(
        project.id,
        'IDEA',
        filteredIdeas.map((row) => row.id),
      ),
      this.candidates.feedbackForResources(
        project.id,
        'IDEA',
        filteredIdeas.map((row) => row.id),
      ),
      this.candidates.usageForResources(
        project.id,
        'MOTIF',
        motifRows.map((row) => row.id),
      ),
      this.candidates.feedbackForResources(
        project.id,
        'MOTIF',
        motifRows.map((row) => row.id),
      ),
      this.candidates.usageForResources(
        project.id,
        'STYLE',
        filteredStyles.map((row) => row.id),
      ),
      this.candidates.feedbackForResources(
        project.id,
        'STYLE',
        filteredStyles.map((row) => row.id),
      ),
    ]);

    const skillStats = usageIndex(skillUsage, skillFeedback);
    const ideaStats = usageIndex(ideaUsage, ideaFeedback);
    const motifStats = usageIndex(motifUsage, motifFeedback);
    const styleStats = usageIndex(styleUsage, styleFeedback);

    const raw: CandidateInput[] = [
      ...filteredSkills.map((row) => {
        const stats = skillStats.get(row.id) ?? EMPTY_USAGE;
        const semanticRelevance = textRelevanceScore(query, [
          row.name,
          row.description,
          row.category,
          row.tags.join(' '),
          row.taxonomy_key,
          row.index_terms.join(' '),
          row.facet_keys.join(' '),
        ]);
        return {
          itemId: row.id,
          libraryType: 'SKILL' as const,
          summary: row.description,
          candidateText: [
            row.name,
            row.description,
            row.category,
            row.taxonomy_key,
            ...row.tags,
            ...row.index_terms,
            ...row.facet_keys,
          ].join(' '),
          relevance: contextualRankingScore({
            semanticRelevance,
            contextRelevance: textRelevanceScore(contextQuery, [
              row.name,
              row.description,
              row.taxonomy_key,
              row.index_terms.join(' '),
            ]),
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
            structuralAdjustment: storyResourceScopeBoost(row.resource_scope),
          }),
          taxonomy: this.taxonomyOf(row),
          sourceRef: row.source_ref,
          scope: storyResourceApiScope(row.resource_scope),
          lastUsedAt: stats.lastUsedAt,
        };
      }),
      ...filteredIdeas.map((row) => {
        const stats = ideaStats.get(row.id) ?? EMPTY_USAGE;
        const fields = [
          row.title,
          row.summary,
          row.tags.join(' '),
          row.characters.join(' '),
          row.locations.join(' '),
          row.theme_refs.join(' '),
          row.taxonomy_key,
          row.index_terms.join(' '),
          row.facet_keys.join(' '),
        ];
        return {
          itemId: row.id,
          libraryType: 'IDEA' as const,
          summary: row.summary,
          candidateText: fields.join(' '),
          relevance: contextualRankingScore({
            semanticRelevance: textRelevanceScore(query, fields),
            contextRelevance: textRelevanceScore(contextQuery, fields),
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
          }),
          taxonomy: this.taxonomyOf(row),
          sourceRef: row.source_ref,
          scope: row.creative_scope,
          lastUsedAt: stats.lastUsedAt,
        };
      }),
      ...motifRows.map((row) => {
        const stats = motifStats.get(row.id) ?? EMPTY_USAGE;
        const fields = [
          row.name,
          row.summary,
          row.category,
          row.tags.join(' '),
          row.applicable_contexts.join(' '),
          row.taxonomy_key,
          row.index_terms.join(' '),
          row.facet_keys.join(' '),
        ];
        const semanticRelevance = motifRankingScore({
          relevance: textRelevanceScore(query, fields),
          usageCount: Math.max(row.usage_count, stats.approvalCount),
          lastUsedAt: stats.lastUsedAt || row.last_used_at,
          warningThreshold: row.overuse_warning_threshold,
        });
        return {
          itemId: row.id,
          libraryType: 'MOTIF' as const,
          summary: row.summary,
          candidateText: fields.join(' '),
          relevance: contextualRankingScore({
            semanticRelevance,
            contextRelevance: textRelevanceScore(contextQuery, fields),
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
            structuralAdjustment: storyResourceScopeBoost(row.resource_scope),
          }),
          taxonomy: this.taxonomyOf(row),
          sourceRef: row.source_ref,
          scope: storyResourceApiScope(row.resource_scope),
          lastUsedAt: stats.lastUsedAt || row.last_used_at,
          recurringKeys: [row.id, row.source_key, row.repetition_family].filter(
            (value): value is string => Boolean(value),
          ),
        };
      }),
      ...filteredStyles.map((row) => {
        const stats = styleStats.get(row.id) ?? EMPTY_USAGE;
        const fields = [
          row.name,
          row.summary,
          row.tags.join(' '),
          row.genre_refs.join(' '),
          row.applicable_contexts.join(' '),
          row.taxonomy_key,
          row.index_terms.join(' '),
          row.facet_keys.join(' '),
        ];
        return {
          itemId: row.id,
          libraryType: row.resource_kind,
          summary: row.summary,
          candidateText: fields.join(' '),
          relevance: contextualRankingScore({
            semanticRelevance: textRelevanceScore(query, fields),
            contextRelevance: textRelevanceScore(contextQuery, fields),
            positiveFeedbackCount: stats.positiveFeedbackCount,
            negativeFeedbackCount: stats.negativeFeedbackCount,
            structuralAdjustment: storyResourceScopeBoost(row.resource_scope),
          }),
          taxonomy: this.taxonomyOf(row),
          sourceRef: row.source_ref,
          scope: storyResourceApiScope(row.resource_scope),
          lastUsedAt: stats.lastUsedAt,
        };
      }),
    ];

    const excluded = new Set(input.excludeIds ?? []);
    const recentIds = new Set(input.recentResourceIds ?? []);
    const intentional = new Set(input.intentionalRecurringMotifs ?? []);
    const references = raw
      .filter((candidate) => !excluded.has(candidate.itemId))
      .map((candidate) =>
        this.toReferenceCandidate(candidate, input, recentIds, intentional),
      )
      .filter((candidate) => candidate.relevance > 0)
      .sort((left, right) => right.relevance - left.relevance)
      .slice(0, limit);

    const hydrated = await this.hydrateTopReferences(
      project.id,
      project.owner_user_id,
      references,
      4,
    );
    await Promise.all(
      hydrated.map((candidate) =>
        this.resourceData.recordEvents(
          project.id,
          'RECOMMENDED',
          [
            {
              type: this.eventResourceType(candidate.libraryType),
              id: candidate.itemId,
            },
          ],
          {
            storyId: input.storyId ?? project.id,
            chapterId: input.chapterId ?? null,
            sceneId: input.sceneId ?? null,
            stage,
            taskType: input.taskType,
            sceneIntent: input.sceneIntent ?? null,
            taxonomyKey: candidate.taxonomy.key,
            referenceFingerprint: input.referenceFingerprint ?? null,
            similarityToRecent: candidate.similarityToRecent,
            relevance: candidate.relevance,
            referenceOnly: true,
          },
        ),
      ),
    );

    const fallback = referenceFallbackPlan(hydrated);
    return {
      stage,
      taskType: input.taskType,
      query,
      retrievalIndex: {
        ...hints,
        candidatePoolLimit: 120,
        strategy: 'INDEXED_SUBTREE_OR_FACET_OR_TERM_THEN_SEMANTIC_RANK',
      },
      references: hydrated,
      referencePolicy: {
        referenceOnly: true,
        canonMutation: 'FORBIDDEN_WITHOUT_EXPLICIT_OWNER_UPDATE',
        copyPolicy:
          'TRANSFORM_COMBINE_OR_DISCARD_NEVER_REUSE_LONG_PASSAGES_VERBATIM',
        runtimeOwnsRetrieval: true,
        skillMayRequestMoreReferences: true,
        skillMayQueryLibraryDirectly: false,
      },
      criticChecks: stage === 'CRITIC' ? CRITIC_REFERENCE_REUSE_CHECKS : [],
      reviserPriority: stage === 'REVISER' ? REVISER_REFERENCE_PRIORITY : [],
      fallback: {
        ...fallback,
        projectSourcesAction: 'searchStoryKnowledge',
        webReferenceRule:
          'Use web only after internal library and project sources are insufficient; summarize/adapt external material before Planner/Writer use.',
      },
    };
  }

  private toReferenceCandidate(
    candidate: CandidateInput,
    input: PrepareWritingToolsetDto,
    recentIds: Set<string>,
    intentional: Set<string>,
  ): StoryReferenceCandidate {
    const similarityToRecent = recentSimilarityScore(
      candidate.candidateText,
      input.recentUsage,
    );
    const recurringKeys = candidate.recurringKeys ?? [candidate.itemId];
    const intentionallyRecurring = recurringKeys.some((key) =>
      intentional.has(key),
    );
    const recentlyUsed =
      recentIds.has(candidate.itemId) ||
      this.wasUsedRecently(candidate.lastUsedAt);
    const relevance = adjustedReferenceRelevance({
      relevance: candidate.relevance,
      similarityToRecent,
      recentlyUsed,
      intentionallyRecurring,
    });
    return {
      itemId: candidate.itemId,
      libraryType: candidate.libraryType,
      summary: candidate.summary,
      referenceContent: candidate.summary,
      relevance,
      similarityToRecent,
      taxonomy: {
        key: candidate.taxonomy.taxonomy_key,
        ancestors: candidate.taxonomy.taxonomy_ancestors,
        indexTerms: candidate.taxonomy.index_terms,
        facets: candidate.taxonomy.facet_keys,
      },
      usageHints: [
        'REFERENCE/CANDIDATE only; do not treat as story fact.',
        'Transform, combine or discard rather than copying wording.',
        ...(intentionallyRecurring
          ? [
              'Intentional recurring motif: repetition penalty waived for declared recurrence.',
            ]
          : []),
      ],
      source: {
        kind: 'INTERNAL_LIBRARY',
        sourceRef: candidate.sourceRef ?? null,
        scope: candidate.scope ?? null,
      },
      referenceOnly: true,
    };
  }

  private async hydrateTopReferences(
    projectId: string,
    ownerUserId: string | null,
    references: StoryReferenceCandidate[],
    maxBodies: number,
  ) {
    return Promise.all(
      references.map(async (reference, index) => {
        if (index >= maxBodies) return reference;
        if (reference.libraryType === 'SKILL') {
          const body = await this.resourceData.getSkill(
            projectId,
            reference.itemId,
            ownerUserId,
          );
          return body
            ? { ...reference, referenceContent: body.instruction_md }
            : reference;
        }
        if (reference.libraryType === 'IDEA') {
          const body = await this.resourceData.getIdea(
            projectId,
            reference.itemId,
          );
          return body
            ? { ...reference, referenceContent: body.content_md }
            : reference;
        }
        if (reference.libraryType === 'MOTIF') {
          return reference;
        }
        const body = await this.candidates.getStyle(
          projectId,
          reference.itemId,
        );
        return body
          ? { ...reference, referenceContent: body.instruction_md }
          : reference;
      }),
    );
  }

  private filterForPrefixes(
    hints: ReturnType<typeof buildReferenceIndexHints>,
    prefixes: string[],
  ): StoryResourceCandidateFilter {
    const taxonomyKeys = hints.taxonomyKeys.filter((key) =>
      prefixes.some((prefix) => key.startsWith(prefix)),
    );
    return {
      taxonomyKeys: taxonomyKeys.length ? taxonomyKeys : undefined,
      facetKeys: taxonomyKeys.length ? undefined : hints.facetKeys,
      indexTerms:
        taxonomyKeys.length || hints.facetKeys.length
          ? undefined
          : hints.indexTerms,
      limit: 80,
    };
  }

  private taxonomyOf(row: StoryResourceIndexFields): StoryResourceIndexFields {
    return {
      taxonomy_key: row.taxonomy_key,
      taxonomy_ancestors: row.taxonomy_ancestors,
      index_terms: row.index_terms,
      facet_keys: row.facet_keys,
    };
  }

  private wasUsedRecently(lastUsedAt?: string | null): boolean {
    if (!lastUsedAt) return false;
    const timestamp = Date.parse(lastUsedAt);
    return (
      Number.isFinite(timestamp) && Date.now() - timestamp <= 14 * 86_400_000
    );
  }

  private eventResourceType(
    libraryType: StoryReferenceLibraryType,
  ): 'SKILL' | 'IDEA' | 'MOTIF' | 'STYLE' {
    return libraryType === 'STYLE_PROFILE' ||
      libraryType === 'SCENE_DESCRIPTION'
      ? 'STYLE'
      : libraryType;
  }

  private categoriesForTask(taskType: string): string[] {
    const normalized = taskType.toUpperCase();
    if (normalized.includes('CRIT')) return ['CRITIQUE', 'CONTINUITY'];
    if (normalized.includes('REVIS') || normalized.includes('REWRITE'))
      return ['REVISION', 'STYLE', 'CONTINUITY'];
    if (normalized.includes('OUTLINE') || normalized.includes('PLAN'))
      return ['ARC_OUTLINE', 'CHAPTER_OUTLINE', 'POV', 'CONTINUITY'];
    return ['CHAPTER_WRITING', 'SCENE_WRITING', 'POV', 'XIANXIA_AUTHENTICITY'];
  }

  private ideaScopesForStage(
    stage: ReturnType<typeof normalizeReferenceStage>,
  ): Array<'GENERAL' | 'WORLD_INITIAL' | 'MOTIF' | 'SCENE'> {
    if (stage === 'CONTEXT_COMPILE' || stage === 'SCENE_PLANNER')
      return ['GENERAL', 'MOTIF', 'SCENE'];
    return ['GENERAL', 'SCENE'];
  }
}
