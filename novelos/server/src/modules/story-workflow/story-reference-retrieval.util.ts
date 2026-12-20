import type {
  PrepareWritingToolsetDto,
  StoryReferenceStage,
} from '@server/root/modules/story-workflow/dto/prepare-writing-toolset.dto';
import { textRelevanceScore } from '@server/root/modules/story-workflow/resource-ranking.util';

export type StoryReferenceLibraryType =
  | 'SKILL'
  | 'IDEA'
  | 'MOTIF'
  | 'STYLE_PROFILE'
  | 'SCENE_DESCRIPTION';

export type StoryReferenceCandidate = {
  itemId: string;
  libraryType: StoryReferenceLibraryType;
  summary: string;
  referenceContent: string;
  relevance: number;
  similarityToRecent: number;
  taxonomy: {
    key: string;
    ancestors: string[];
    indexTerms: string[];
    facets: string[];
  };
  usageHints: string[];
  source: {
    kind: 'INTERNAL_LIBRARY';
    sourceRef: string | null;
    scope: string | null;
  };
  referenceOnly: true;
};

export function normalizeReferenceStage(
  input: PrepareWritingToolsetDto,
): StoryReferenceStage {
  if (input.stage) return input.stage;
  const task = input.taskType.toUpperCase();
  if (task.includes('CRIT')) return 'CRITIC';
  if (task.includes('REVIS') || task.includes('REWRITE')) return 'REVISER';
  if (task.includes('PLAN') || task.includes('OUTLINE')) return 'SCENE_PLANNER';
  return 'WRITER';
}

export function buildReferenceQuery(input: PrepareWritingToolsetDto): string {
  return [
    input.query,
    input.sceneIntent,
    input.setting,
    input.requestReason,
    ...(input.writingFacets ?? []),
    ...(input.characters ?? []),
    ...(input.issueTypes ?? []),
  ]
    .filter((value): value is string => Boolean(value?.trim()))
    .join(' ');
}

const planningReferencePolicy = {
  includeSkills: true,
  includeIdeas: true,
  includeMotifs: true,
  includeStyleProfiles: false,
  includeSceneDescriptions: false,
};
const writingReferencePolicy = {
  includeSkills: true,
  includeIdeas: true,
  includeMotifs: true,
  includeStyleProfiles: true,
  includeSceneDescriptions: true,
};
const referenceStagePolicies = {
  CONTEXT_COMPILE: planningReferencePolicy,
  SCENE_PLANNER: planningReferencePolicy,
  CRITIC: {
    includeSkills: true,
    includeIdeas: false,
    includeMotifs: false,
    includeStyleProfiles: false,
    includeSceneDescriptions: false,
  },
  REVISER: writingReferencePolicy,
  WRITER: writingReferencePolicy,
} satisfies Record<StoryReferenceStage, typeof writingReferencePolicy>;

export function referenceStagePolicy(stage: StoryReferenceStage) {
  const policy = Object.prototype.hasOwnProperty.call(
    referenceStagePolicies,
    stage,
  )
    ? referenceStagePolicies[stage]
    : writingReferencePolicy;
  return { ...policy };
}

export function recentSimilarityScore(
  candidateText: string,
  recentUsage: string[] = [],
): number {
  if (!recentUsage.length) return 0;
  return textRelevanceScore(recentUsage.join(' '), [candidateText]);
}

export function adjustedReferenceRelevance(input: {
  relevance: number;
  similarityToRecent: number;
  recentlyUsed: boolean;
  intentionallyRecurring: boolean;
}): number {
  const similarityPenalty =
    input.similarityToRecent >= 0.8
      ? 0.5
      : input.similarityToRecent >= 0.6
        ? 0.3
        : input.similarityToRecent >= 0.4
          ? 0.15
          : 0;
  const recentPenalty =
    input.recentlyUsed && !input.intentionallyRecurring ? 0.35 : 0;
  return Math.max(0, input.relevance - similarityPenalty - recentPenalty);
}

export function referenceFallbackPlan(references: StoryReferenceCandidate[]) {
  const best = references[0]?.relevance ?? 0;
  const needsFallback = !references.length || best < 0.25;
  return {
    order: ['INTERNAL_LIBRARY', 'PROJECT_SOURCES', 'WEB_REFERENCE'] as const,
    needsFallback,
    nextSource: needsFallback ? ('PROJECT_SOURCES' as const) : null,
    webAllowedAfterProjectSources: true,
    summarizeAndAdaptBeforeUse: true,
    referenceOnly: true as const,
    canonMutation: 'FORBIDDEN_WITHOUT_EXPLICIT_OWNER_UPDATE' as const,
    reasons: needsFallback
      ? [
          references.length
            ? 'Internal candidates are below the relevance threshold.'
            : 'Internal library returned no usable candidates.',
          'Use project sources next; use web reference only when project sources remain insufficient.',
        ]
      : [],
  };
}

export const CRITIC_REFERENCE_REUSE_CHECKS = [
  'REPEATED_DESCRIPTION',
  'REPEATED_IMAGE_OR_METAPHOR',
  'MOTIF_OVERDENSITY',
  'REUSED_GESTURE_OR_ACTION_BEAT',
  'SCENE_TOO_SIMILAR_TO_RECENT_PROSE_OR_REFERENCE',
  'NEAR_VERBATIM_LIBRARY_COPY',
] as const;

export const REVISER_REFERENCE_PRIORITY = [
  'TRANSFORM_EXISTING_EXPRESSION',
  'RETRIEVE_ALTERNATE_CANDIDATE',
  'COMBINE_MULTIPLE_REFERENCES',
  'CREATE_FROM_CURRENT_CONTEXT',
] as const;
