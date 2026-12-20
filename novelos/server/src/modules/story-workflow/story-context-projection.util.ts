import type { PrepareStoryContextDto } from '@server/root/modules/story-workflow/dto/prepare-story-context.dto';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { ChapterContentSource } from '@server/root/modules/story-workflow/chapter-content-source.policy';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { formatKnowledgeVersion } from '@server/root/modules/story-workflow/knowledge-version.util';
import { textRelevanceScore } from '@server/root/modules/story-workflow/resource-ranking.util';
import { planAiStoryWorkflow } from '@server/root/modules/story-workflow/ai-story-workflow.policy';
import { resolveAuthorConversation } from '@server/root/modules/story-workflow/author-conversation.policy';
import {
  normalizeChapterWorldDelta,
  type AiWorldStateConvergence,
} from '@server/root/modules/story-workflow/ai-world-state.policy';
import { isJsonObject } from '@server/root/modules/story-workflow/story-world-state-projection.util';
import type {
  KnownCharacterProjectionContext,
  chapterWorldStateBeforeChapter,
  replayProvisionalChapterWorldState,
} from '@server/root/modules/story-workflow/story-world-state-projection.util';
import {
  currentAiChapterMapRowsForChapter,
  selectAiCurrentChapterMapRows,
} from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import {
  currentApprovedArcOutlineByVersionId,
  evaluateOutlineSufficiency,
  isCanonRoutingDocument as isCanonRoutingSource,
  isUsableStoryDocument,
  selectCurrentOutline,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import {
  chapterManuscriptAuthority,
  isAuthoritativeSource,
  isCurrentApprovedChapterManuscript,
  publicStoryData,
  storyChapterNumber,
  visibleStoryMarkdown,
} from '@server/root/modules/story-workflow/story-content-visibility.util';
import {
  chapterNumber,
  compactStoryData,
  excerpt,
  fitContextActionBudget,
  focusedMarkdownExcerpt,
  sourcePath,
} from '@server/root/modules/story-workflow/story-context-content.util';
import {
  CANON_READ_BUDGET,
  selectCanonRoutingPlan,
} from '@server/root/modules/story-workflow/story-canon-read-budget.policy';

type ActiveDocuments = Awaited<
  ReturnType<StoryRecordsDataAccess['listActiveDocuments']>
>;
type ActiveEntities = Awaited<
  ReturnType<StoryRecordsDataAccess['listActiveEntities']>
>;
type StoryProject = Awaited<ReturnType<StoryProjectDataAccess['resolve']>>;
type CreativeChapter = Awaited<
  ReturnType<StoryRecordsDataAccess['getCreativeChapter']>
>;

function authorityRank(authority: string): number {
  switch (authority) {
    case 'ACTIVE_CANON':
      return 6;
    case 'APPROVED_STATE':
      return 5;
    case 'PROJECT_RULE':
      return 4;
    case 'APPROVED_OUTLINE':
      return 3;
    case 'PUBLISHED_MANUSCRIPT':
      return 2;
    case 'APPROVED_MANUSCRIPT':
      return 1;
    default:
      return 0;
  }
}

export function rankStoryKnowledge(
  documents: ActiveDocuments,
  entities: ActiveEntities,
  query: string,
  limit: number,
  targetChapter: number | null = null,
) {
  const documentRows = documents.map((row) => {
    const { document, version } = row;
    const creativeSource =
      'source' in row ? (row.source as ChapterContentSource) : null;
    const content = visibleStoryMarkdown(version.content_md, targetChapter);
    const authority = chapterManuscriptAuthority(document, version);
    return {
      kind: 'DOCUMENT',
      id: document.id,
      type: document.document_type,
      status: version.status,
      authority,
      sourcePath: sourcePath(document.metadata_json),
      version: version.version_number,
      versionId: version.id,
      ...(creativeSource
        ? {
            sourceBranch: creativeSource.branch,
            provisional: creativeSource.provisional,
          }
        : {}),
      title: excerpt(document.title, 240),
      excerpt: excerpt(content, 800),
      relatedIds: [],
      relevanceScore: textRelevanceScore(query, [
        document.title,
        document.slug,
        content,
      ]),
      authorityRank: authorityRank(authority),
    };
  });
  const entityRows = entities.map(({ entity, version }) => {
    const content = visibleStoryMarkdown(version.content_md, targetChapter);
    const data = publicStoryData(version.data_json);
    return {
      kind: 'ENTITY',
      id: entity.id,
      type: entity.entity_type,
      status: version.status,
      authority: 'APPROVED_STATE',
      sourcePath: sourcePath(entity.metadata_json),
      version: version.version_number,
      title: excerpt(entity.canonical_name, 240),
      excerpt: excerpt(content || JSON.stringify(data), 800),
      relatedIds: [],
      relevanceScore: textRelevanceScore(query, [
        entity.canonical_name,
        entity.slug,
        content,
        JSON.stringify(data),
      ]),
      authorityRank: authorityRank('APPROVED_STATE'),
    };
  });
  return [...documentRows, ...entityRows]
    .filter((row) => row.relevanceScore > 0 || !query.trim())
    .sort(
      (a, b) =>
        b.relevanceScore - a.relevanceScore ||
        b.authorityRank - a.authorityRank,
    )
    .slice(0, limit)
    .map(({ authorityRank, ...row }) => {
      void authorityRank;
      return row;
    });
}

function entityContext(
  entities: ActiveEntities,
  types: string[],
  targetChapter: number | null,
  query: string,
  preferredIds: string[] = [],
  limit = 10,
) {
  return entities
    .filter(({ entity }) => types.includes(entity.entity_type))
    .map(({ entity, version }) => {
      const content = visibleStoryMarkdown(version.content_md, targetChapter);
      const data = publicStoryData(version.data_json);
      const preferred =
        preferredIds.includes(entity.id) || preferredIds.includes(entity.slug);
      return {
        id: entity.id,
        name: excerpt(entity.canonical_name, 240),
        sourcePath: sourcePath(entity.metadata_json),
        type: entity.entity_type,
        version: version.version_number,
        data: compactStoryData(data, 1200),
        excerpt: excerpt(content, 500),
        relevance: preferred
          ? Number.POSITIVE_INFINITY
          : textRelevanceScore(query, [
              entity.canonical_name,
              entity.slug,
              content,
              JSON.stringify(data),
            ]),
      };
    })
    .filter((row) => row.relevance > 0 || !query.trim())
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, limit)
    .map(({ relevance, ...row }) => {
      void relevance;
      return row;
    });
}

function epistemicContext(entities: ActiveEntities, ids: string[]) {
  return entities
    .filter(
      ({ entity }) => ids.includes(entity.id) || ids.includes(entity.slug),
    )
    .slice(0, 4)
    .map(({ entity, version }) => ({
      characterId: entity.id,
      sourcePath: sourcePath(entity.metadata_json),
      state: compactStoryData(
        {
          knows: version.data_json.knows ?? [],
          suspects: version.data_json.suspects ?? [],
          incorrectBeliefs: version.data_json.incorrectBeliefs ?? [],
          unknown: version.data_json.unknown ?? [],
        },
        1800,
      ),
    }));
}

export function matchesRequestedStoryType(
  type: string,
  requested: Set<string>,
): boolean {
  if (!requested.size || requested.has(type)) return true;
  if (requested.has('OUTLINE') && type.includes('OUTLINE')) return true;
  if (requested.has('MANUSCRIPT') && type === 'CHAPTER') return true;
  if (requested.has('CHARACTER') && type === 'CHARACTER_REFERENCE') return true;
  return requested.has('WORLD') && ['WORLD', 'LOCATION'].includes(type);
}

export function buildPreparedStoryContext(
  project: StoryProject,
  documents: ActiveDocuments,
  entities: ActiveEntities,
  dto: PrepareStoryContextDto,
  worldState: AiWorldStateConvergence & {
    knownCharacterStates?: KnownCharacterProjectionContext;
    previousChapterWorldState?: ReturnType<
      typeof chapterWorldStateBeforeChapter
    >;
    provisionalChapterWorldState?: ReturnType<
      typeof replayProvisionalChapterWorldState
    >;
  },
  targetChapterSource: {
    documentId: string;
    versionId: string;
    versionKind: string;
    chapterBranch: 'CURRENT' | 'APPROVED';
    sourceBranch?: 'PUBLIC' | 'EDIT' | 'RAW';
    provisional?: boolean;
    chapterNumber?: number;
    requiredNextAction: 'getStoryDocument';
  } | null,
  creativePredecessor?: CreativeChapter,
) {
  const query = dto.query?.trim() || dto.taskType;
  const targetChapter = storyChapterNumber(dto.chapterId);
  const projectionDocuments = creativePredecessor
    ? [
        ...documents.filter(
          ({ document }) => document.id !== creativePredecessor.document.id,
        ),
        creativePredecessor,
      ]
    : documents;
  const baseUsableDocuments = projectionDocuments.filter(isUsableStoryDocument);
  const targetMap =
    targetChapter === null
      ? null
      : (currentAiChapterMapRowsForChapter(
          baseUsableDocuments,
          targetChapter,
        )[0] ?? null);
  const targetSourceVersionId = [
    targetMap?.version.content_json?.sourceOutlineVersionId,
    targetMap?.document.metadata_json?.sourceOutlineVersionId,
    targetMap?.version.content_json?.outlineVersionId,
    targetMap?.document.metadata_json?.outlineVersionId,
  ].find(
    (value): value is string =>
      typeof value === 'string' && Boolean(value.trim()),
  );
  const currentOutlineCandidate =
    typeof targetSourceVersionId === 'string'
      ? currentApprovedArcOutlineByVersionId(
          baseUsableDocuments,
          targetSourceVersionId.trim(),
        )
      : selectCurrentOutline(baseUsableDocuments);
  const activeOutline =
    currentOutlineCandidate?.version.status === 'APPROVED'
      ? currentOutlineCandidate
      : null;
  const currentChapterMapIds = new Set(
    selectAiCurrentChapterMapRows(baseUsableDocuments).map(
      ({ document }) => document.id,
    ),
  );
  const usableDocuments = baseUsableDocuments.filter(({ document }) => {
    if (document.document_type === 'ARC_OUTLINE') {
      return document.id === activeOutline?.document.id;
    }
    return (
      document.document_type !== 'CHAPTER_OUTLINE' ||
      currentChapterMapIds.has(document.id)
    );
  });
  const relevantKnowledge = rankStoryKnowledge(
    usableDocuments.filter(
      ({ document, version }) =>
        isAuthoritativeSource(document.metadata_json) &&
        (document.document_type !== 'CHAPTER' ||
          document.id === creativePredecessor?.document.id ||
          isCurrentApprovedChapterManuscript(document, version)),
    ),
    entities,
    query,
    6,
    targetChapter,
  );
  const canonLocks = rankStoryKnowledge(
    usableDocuments.filter(
      ({ document }) =>
        ['CANON', 'PROMPT_RULE'].includes(document.document_type) &&
        isAuthoritativeSource(document.metadata_json),
    ),
    [],
    query,
    4,
    targetChapter,
  );
  const timeline = rankStoryKnowledge(
    usableDocuments.filter(
      ({ document }) => document.document_type === 'TIMELINE',
    ),
    [],
    query,
    2,
    targetChapter,
  );
  const openThreads = rankStoryKnowledge(
    usableDocuments.filter(
      ({ document }) => document.document_type === 'THREAD',
    ),
    [],
    query,
    4,
    targetChapter,
  );
  const isOutlineTask = /OUTLINE/iu.test(dto.taskType);
  const routingPlan = selectCanonRoutingPlan(
    usableDocuments.filter(({ document }) =>
      isCanonRoutingDocument(document.metadata_json),
    ),
  );
  const routingSources = isOutlineTask
    ? routingPlan.required.map(({ document, version }) => ({
        id: document.id,
        title: excerpt(document.title, 240),
        sourcePath: sourcePath(document.metadata_json),
        version: version.version_number,
        baseVersionId: version.id,
        baseOwnerRevision: document.sync_revision,
        read: false,
      }))
    : [];
  const outlineSufficiency = evaluateOutlineSufficiency(
    activeOutline,
    dto.chapterId?.trim() || activeOutline?.document.id || 'story',
  );
  const recentApprovedManuscript = usableDocuments
    .filter(
      ({ document, version }) =>
        document.id === creativePredecessor?.document.id ||
        isCurrentApprovedChapterManuscript(document, version),
    )
    .filter(
      ({ document }) =>
        targetChapter === null ||
        chapterNumber(document.metadata_json) < targetChapter,
    )
    .sort(
      (a, b) =>
        chapterNumber(b.document.metadata_json) -
        chapterNumber(a.document.metadata_json),
    )
    .slice(0, 1)
    .map(({ document, version }) => ({
      id: document.id,
      slug: document.slug,
      title: excerpt(document.title, 240),
      sourcePath: sourcePath(document.metadata_json),
      chapterNumber: chapterNumber(document.metadata_json),
      version: version.version_number,
      status: version.status,
      ...(document.id === creativePredecessor?.document.id
        ? {
            sourceBranch: creativePredecessor.source.branch,
            provisional: creativePredecessor.source.provisional,
          }
        : {}),
      contentMd: focusedMarkdownExcerpt(
        visibleStoryMarkdown(version.content_md, targetChapter),
        [dto.chapterId, dto.query],
        2400,
        'tail',
      ),
    }));

  const previousChapter =
    creativePredecessor !== undefined
      ? creativePredecessor
      : targetChapter && targetChapter > 1
        ? usableDocuments.find(
            ({ document, version }) =>
              chapterNumber(document.metadata_json) === targetChapter - 1 &&
              isCurrentApprovedChapterManuscript(document, version),
          )
        : null;
  const previousChapterSource = previousChapter
    ? {
        documentId: previousChapter.document.id,
        chapterNumber: targetChapter! - 1,
        versionId: previousChapter.version.id,
        chapterBranch: creativePredecessor
          ? ('CURRENT' as const)
          : ('APPROVED' as const),
        sourceBranch: creativePredecessor?.source.branch ?? ('EDIT' as const),
        provisional: creativePredecessor?.source.provisional ?? false,
        sourceVersionKind:
          creativePredecessor?.source.sourceVersionKind ??
          previousChapter.version.version_kind,
        requiredNextAction: 'getStoryDocument' as const,
        fullManuscriptReadRequired: true,
      }
    : null;
  const {
    knownCharacterStates,
    previousChapterWorldState,
    provisionalChapterWorldState,
    ...worldStateProgress
  } = worldState;
  const selectedPreviousWorldState =
    previousChapterWorldState && creativePredecessor
      ? {
          ...previousChapterWorldState,
          // Keep the confirmed snapshot usable; expose source drift separately.
          selectedSourceVersionDiffers:
            previousChapterWorldState.chapterVersionId !==
            creativePredecessor.version.id,
        }
      : previousChapterWorldState;
  const packet = {
    knowledgeVersion: formatKnowledgeVersion(project.active_knowledge_version),
    project: {
      id: project.id,
      slug: project.slug,
      name: excerpt(project.name, 240),
    },
    targetChapterSource,
    canonLocks,
    characters: entityContext(
      entities,
      ['CHARACTER'],
      targetChapter,
      query,
      dto.povCharacterIds ?? [],
      5,
    ),
    locations: entityContext(
      entities,
      ['LOCATION', 'WORLD'],
      targetChapter,
      query,
      [],
      3,
    ),
    timeline,
    activeOutline: activeOutline
      ? {
          id: activeOutline.document.id,
          title: excerpt(activeOutline.document.title, 240),
          sourcePath: sourcePath(activeOutline.document.metadata_json),
          type: activeOutline.document.document_type,
          version: activeOutline.version.version_number,
          status: activeOutline.version.status,
          baseVersionId: activeOutline.version.id,
          baseOwnerRevision: activeOutline.document.sync_revision,
          resolutionLevel:
            activeOutline.version.content_json?.resolutionLevel ?? null,
          resolutionName:
            activeOutline.version.content_json?.resolutionName ?? null,
          plannedResolutionDepth:
            activeOutline.version.content_json?.plannedResolutionDepth ?? null,
          resolutionPolicyVersion:
            activeOutline.version.content_json?.resolutionPolicyVersion ?? null,
          outlineUnits: boundedOutlineUnits(
            activeOutline.version.content_json?.outlineUnits,
          ),
          contentMd: focusedMarkdownExcerpt(
            visibleStoryMarkdown(
              activeOutline.version.content_md,
              targetChapter,
            ),
            [dto.chapterId, dto.query],
            3600,
          ),
        }
      : null,
    outlineSufficiency,
    recentApprovedManuscript,
    previousChapterSource,
    ...(creativePredecessor?.source.provisional || provisionalChapterWorldState
      ? {
          provisionalWorldState: {
            status:
              provisionalChapterWorldState?.status === 'unavailable'
                ? ('UNAVAILABLE' as const)
                : ('PROVISIONAL' as const),
            afterChapter: targetChapter! - 1,
            sourceBranch: creativePredecessor?.source.branch ?? null,
            sourceVersionId: creativePredecessor?.version.id ?? null,
            worldDelta: compactStoryData(
              normalizeChapterWorldDelta(
                isJsonObject(
                  creativePredecessor?.version.content_json?.aiWorldDelta,
                )
                  ? creativePredecessor.version.content_json.aiWorldDelta
                  : null,
              ),
              2600,
            ),
            ...(provisionalChapterWorldState?.status === 'provisional'
              ? {
                  characters: compactStoryData(
                    provisionalChapterWorldState.characters,
                    2600,
                  ),
                  recentWorldChanges: compactStoryData(
                    provisionalChapterWorldState.recentWorldChanges,
                    1200,
                  ),
                  worldChangeHistory: compactStoryData(
                    provisionalChapterWorldState.worldChangeHistory,
                    2600,
                  ),
                  threads: compactStoryData(
                    provisionalChapterWorldState.threads,
                    1000,
                  ),
                  threadHistory: compactStoryData(
                    provisionalChapterWorldState.threadHistory,
                    1600,
                  ),
                  sourceVersions: compactStoryData(
                    provisionalChapterWorldState.sourceVersions,
                    2600,
                  ),
                  settledBase: provisionalChapterWorldState.settledBase ?? null,
                }
              : {}),
            ...(provisionalChapterWorldState?.status === 'unavailable'
              ? {
                  firstUnavailableChapter:
                    provisionalChapterWorldState.firstUnavailableChapter,
                  reason: provisionalChapterWorldState.reason,
                  sourceVersions: compactStoryData(
                    provisionalChapterWorldState.sourceVersions,
                    2600,
                  ),
                }
              : {}),
          },
        }
      : {}),
    openThreads,
    relevantKnowledge,
    ...(selectedPreviousWorldState
      ? {
          previousChapterWorldState: {
            ...selectedPreviousWorldState,
            ...('characters' in selectedPreviousWorldState
              ? {
                  characters: compactStoryData(
                    selectedPreviousWorldState.characters,
                    2600,
                  ),
                  recentWorldChanges: compactStoryData(
                    selectedPreviousWorldState.recentWorldChanges,
                    1200,
                  ),
                  threads: compactStoryData(
                    selectedPreviousWorldState.threads,
                    1000,
                  ),
                  worldChangeHistory: compactStoryData(
                    selectedPreviousWorldState.worldChangeHistory,
                    2600,
                  ),
                  threadHistory: compactStoryData(
                    selectedPreviousWorldState.threadHistory,
                    1600,
                  ),
                }
              : {}),
          },
        }
      : {}),
    epistemicLimits: epistemicContext(entities, dto.povCharacterIds ?? []),
    worldStateProgress: {
      ...worldStateProgress,
      gate: 'DIAGNOSTIC',
      authorPolicy: 'WARN_ONLY',
      authorDirectWritingBlocked: false,
      settlementAction: 'settleChapterWorldState',
    },
    ...(knownCharacterStates
      ? {
          knownCharacterStates: {
            ...knownCharacterStates,
            characters: knownCharacterStates.characters.map((row) => ({
              ...row,
              stateAfterChapter: compactStoryData(row.stateAfterChapter, 1000),
            })),
          },
        }
      : {}),
    authorConversation: resolveAuthorConversation({
      latestAuthorMessage: dto.query,
      conversationLanguage: dto.conversationLanguage,
      authorLanguage: dto.authorLanguage,
      projectDefaultLanguage: dto.projectDefaultLanguage,
    }),
    aiWorkflow: planAiStoryWorkflow({
      taskType: dto.taskType,
      documentTypes: usableDocuments.map(
        ({ document }) => document.document_type,
      ),
      entityTypes: entities.map(({ entity }) => entity.entity_type),
      worldStateConverged: worldState.converged,
      outlineSufficiency,
      outputLanguage: dto.outputLanguage,
      projectSlug: project.slug,
      projectName: project.name,
      projectStyleProfile: dto.projectStyleProfile,
      targetDocumentType: dto.targetDocumentType,
      query,
      authorDirection: dto.authorDirection,
    }),
    workflowEnforcement: {
      authority: 'aiWorkflow.requiredSteps + runtime/system policy',
      authorCreativeWaiver: dto.authorDirection
        ? {
            skippedSteps: dto.authorDirection.skippedSteps,
            source: 'MODEL_REPORTED',
            rule: 'Skipped creative steps do not gate RAW storage. Preserve auth, ownership, source freshness, and separate author EDIT/PUBLIC content.',
          }
        : null,
      orchestrationGuide: 'CAPABILITY_AUDIT_ONLY',
      outlineResolution: {
        policyVersion: 3,
        adaptive: true,
        minLevel: 1,
        maxLevel: 7,
        graphDepthIsNotResolution: true,
        levelMeaning:
          'L1 is the broadest direction within this scope. Each L(k+1) decomposes selected Lk nodes and adds story material; short child nodes are valid. Level number fixes neither narrative role, node length, node count, nor chapter count. Never reject L2 merely for resembling smaller L1 phases.',
        refinementReview:
          'For each child, name the exact parent portion refined and the new situation, relationship, pressure, choice, or consequence. Flag children that only rename or repeat the parent; revise those with the author, without imposing a fixed level taxonomy.',
        plannedResolutionDepth:
          activeOutline?.version.content_json?.plannedResolutionDepth ?? null,
        activeLevel:
          activeOutline?.version.content_json?.resolutionLevel ?? null,
        selectionFactors: [
          'expected story span',
          'cultivation/progression-system length and complexity',
          'number of independently moving story lines',
          'desired pacing density',
        ],
        traversalPolicy: {
          mode: 'INCREMENTAL_DEPTH_FIRST_BATCH',
          startResolutionLevel: 3,
          minNodesPerBatch: 1,
          maxNodesPerBatch: 2,
          chapterizeReadyBranchImmediately: true,
          rule: 'From L3 onward, refine the first 1-2 ordered nodes down the required semantic levels and build a chapter list for each chapter-ready branch before returning to later siblings. Do not require full same-level coverage first.',
        },
        chapterMapRule:
          'Use the deepest required LN for the current branch when outlineSufficiency is chapter-ready; do not assume L5 is the chapter map. Split scope instead of adding L8+.',
      },
      reuseBeforeInvent: {
        required: !dto.authorDirection?.skippedSteps.includes('CANON_CONTEXT'),
        sequence: [
          'SEARCH_LIVE_PROJECT_RESOURCES',
          'REUSE_MATCHING_CAUSAL_OWNER',
          'PROPOSE_ONLY_CONFIRMED_FUNCTIONAL_GAP',
        ],
      },
      majorNamedEvents: {
        requireLiveOwnerVerificationBeforePlacement:
          !dto.authorDirection?.skippedSteps.includes('CANON_CONTEXT'),
        shorthandNamesAreNotIdentityProof: true,
      },
      upstreamInvalidation: {
        chain: [
          'OWNER',
          'SELECTED_ROUTE',
          'OUTLINE_1_TO_N',
          'CHAPTER_MAP',
          'SCENE_PLAN',
          'PROSE_CANDIDATE',
          'PUBLICATION_PACKAGE',
        ],
        provisionalDependentsBecome: 'STALE',
      },
      proseReview: {
        minimumCriticReviserCycles: 0,
        criticDiagnosisRequired:
          !dto.authorDirection?.skippedSteps.includes('CRITIC_REVISER'),
        reviserPolicy: 'ONLY_WHEN_MATERIAL_FINDINGS',
        criticMode: 'DIAGNOSE',
        reviserMode: 'REWRITE',
        publicationBlockedWhileCriticalIssuesRemain: true,
      },
    },
    retrievalPolicy: {
      packetRole:
        'Routing context only. Runtime/Context Compiler owns retrieval; skills consume supplied references or request a narrower refresh.',
      nextActions: [
        ...(previousChapterSource
          ? [
              'Read the entire immediately preceding chapter from its source version (editor Active → current Public → highest-numbered RAW) with getStoryDocument (follow nextContentOffset).',
            ]
          : []),
        ...(!dto.authorDirection?.skippedSteps.includes('WORLD_STATE')
          ? [
              'When world state is unsettled, mark continuity provisional and review the gap; RAW writing remains available.',
            ]
          : []),
        ...(!dto.authorDirection?.skippedSteps.includes('CANON_CONTEXT')
          ? [
              'searchStoryKnowledge before inventing story resources; surface reuse candidates first',
              'getStoryDocument/getStoryEntity for exact owner detail and major named-event verification',
            ]
          : []),
        ...(!dto.authorDirection?.skippedSteps.includes('SCENE_PLAN')
          ? [
              'retrieveStoryReferences(stage=CONTEXT_COMPILE or SCENE_PLANNER) only after hard owner context is sufficient',
            ]
          : []),
        'retrieveStoryReferences(stage=WRITER) only when useful for the requested prose',
        ...(!dto.authorDirection?.skippedSteps.includes('CRITIC_REVISER')
          ? [
              'retrieveStoryReferences(stage=CRITIC) for diagnose/reuse checks',
              'retrieveStoryReferences(stage=REVISER, issueTypes/requestReason) only for errors being repaired',
            ]
          : []),
      ],
      referenceFallbackOrder: [
        'INTERNAL_LIBRARY',
        'PROJECT_SOURCES',
        'WEB_REFERENCE',
      ],
      referenceOwnership: {
        owner: 'RUNTIME_CONTEXT_COMPILER',
        skillMayQueryLibraryDirectly: false,
        skillMayRequestMoreReferences: true,
      },
      nonCanonRule:
        'Library and web material are REFERENCE/CANDIDATE only and do not become canon through retrieval. Canon changes require an explicit authoritative owner update.',
    },
    ...(isOutlineTask
      ? {
          routingSources,
          routingReadPlan: {
            ...CANON_READ_BUDGET,
            requiredRoutingSourceCount: routingPlan.required.length,
            deferredRoutingSourceCount: routingPlan.deferred.length,
          },
        }
      : {}),
    warnings: [
      ...(targetChapter !== null && targetChapter > 1 && !previousChapterSource
        ? [
            'The immediately preceding chapter has no selectable editor Active, current Public, or RAW content; do not substitute a different chapter.',
          ]
        : []),
      ...(previousChapterWorldState?.status === 'unavailable'
        ? [
            'The previous chapter end-state is not settled; mark continuity provisional and review it before publication.',
          ]
        : []),
      ...(usableDocuments.length
        ? []
        : ['No usable current story documents are indexed yet.']),
      ...(!worldState.converged
        ? [
            `Derived world state is behind chapters ${worldState.unsettledApprovedChapters.join(', ')}. Continue RAW writing with provisional continuity and review the gap before publication.`,
          ]
        : []),
      ...(!outlineSufficiency.readyForChapterMap &&
      documents.some(({ document }) =>
        document.document_type.startsWith('CHAPTER_LIST'),
      )
        ? [
            'A chapter list already exists while the current outline branch is not chapter-ready. Under incremental L3+ batching this can be valid for an earlier ready branch; verify chapter-list outline lineage and owner freshness before reuse, and refresh only affected or stale descendants.',
          ]
        : []),
      'This GPT Action response is intentionally bounded. Missing detail means retrieve the exact owner; do not infer omitted canon.',
    ],
  };

  return fitContextActionBudget(packet);
}

function isCanonRoutingDocument(
  metadata: Record<string, unknown> | null,
): boolean {
  return isCanonRoutingSource(metadata);
}

function boundedOutlineUnits(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 120).flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
      return [];
    const unit = candidate as Record<string, unknown>;
    return [
      {
        stableId:
          typeof unit.stableId === 'string' ? excerpt(unit.stableId, 160) : '',
        type: typeof unit.type === 'string' ? excerpt(unit.type, 40) : '',
        title: typeof unit.title === 'string' ? excerpt(unit.title, 300) : '',
        summary:
          typeof unit.summary === 'string' ? excerpt(unit.summary, 1200) : '',
        order: Number.isInteger(unit.order) ? unit.order : null,
        parentId:
          typeof unit.parentId === 'string'
            ? excerpt(unit.parentId, 160)
            : null,
        ...(Array.isArray(unit.references)
          ? { references: compactStoryData(unit.references, 1600) }
          : {}),
      },
    ];
  });
}
