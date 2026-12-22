import { Injectable, Optional } from '@nestjs/common';
import type { PrepareStoryContextDto } from '@server/root/modules/story-workflow/dto/prepare-story-context.dto';
import type { PrepareOutlineContextDto } from '@server/root/modules/story-workflow/dto/prepare-outline-context.dto';
import type { SearchStoryDto } from '@server/root/modules/story-workflow/dto/search-story.dto';
import type { SearchStoryGraphDto } from '@server/root/modules/story-workflow/dto/search-story-graph.dto';
import {
  StoryProjectDataAccess,
  type StoryGptReadReceiptRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import {
  documentProposalOwnerRevision,
  StoryRecordsDataAccess,
} from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { formatKnowledgeVersion } from '@server/root/modules/story-workflow/knowledge-version.util';
import { metadataTags } from '@server/root/modules/story-workflow/story-tags.util';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import {
  chapterManuscriptAuthority,
  isCurrentApprovedChapterManuscript,
  publicStoryData,
  storyChapterNumber,
  visibleStoryMarkdown,
} from '@server/root/modules/story-workflow/story-content-visibility.util';
import {
  boundedInt,
  boundedSourcePath,
  chapterNumber,
  compactStoryData,
  CHAPTER_PAGE_BYTE_BUDGET,
  excerpt,
  fitContextActionBudget,
  fitMarkdownActionResponse,
  focusedMarkdownExcerpt,
  sourcePath,
} from '@server/root/modules/story-workflow/story-context-content.util';
import {
  buildPreparedStoryContext,
  matchesRequestedStoryType,
  rankStoryKnowledge,
} from '@server/root/modules/story-workflow/story-context-projection.util';
import {
  chapterMapStableIdsForChapter,
  currentAiChapterMapRowsForChapter,
  currentAiChapterNumbers,
  currentChapterNumbers,
  selectCurrentChapterMapRows,
} from '@server/root/modules/story-workflow/story-current-chapter-map.policy';
import {
  currentApprovedArcOutlines,
  currentArcOutlineRoleViolation,
  evaluateOutlineSufficiency,
  isUsableStoryDocument,
  selectCurrentOutline,
} from '@server/root/modules/story-workflow/story-outline-workflow.policy';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import { CANON_READ_BUDGET } from '@server/root/modules/story-workflow/story-canon-read-budget.policy';
import {
  StoryGraphReadPlannerService,
  type StoryGraphReadPlan,
} from '@server/root/modules/story-workflow/story-graph-read-planner.service';
import { parseAuthorCreativeDirection } from '@server/root/modules/story-workflow/author-creative-direction.policy';
import type { ChapterContentSource } from '@server/root/modules/story-workflow/chapter-content-source.policy';
import { textRelevanceScore } from '@server/root/modules/story-workflow/resource-ranking.util';
import { pageResourceMarkdown } from '@server/root/modules/story-workflow/story-resource-query.util';
import {
  buildChapterIndex,
  buildOutlineTree,
} from '@server/root/modules/story-workflow/outline-tree.util';
import type { GetOutlineTreeDto } from '@server/root/modules/story-workflow/dto/get-outline-tree.dto';

type ActiveStoryRecords = {
  documents: Awaited<ReturnType<StoryRecordsDataAccess['listActiveDocuments']>>;
  entities: Awaited<ReturnType<StoryRecordsDataAccess['listActiveEntities']>>;
};

@Injectable()
export class StoryContextService {
  constructor(
    private readonly projects: StoryProjectDataAccess,
    private readonly records: StoryRecordsDataAccess,
    private readonly worldState: StoryWorldStateService,
    @Optional() private readonly graphPlanner?: StoryGraphReadPlannerService,
  ) {}

  async prepare(
    projectRef: string,
    dto: PrepareStoryContextDto,
    captureLoadedRecords?: (records: ActiveStoryRecords) => void,
  ) {
    const project = await this.projects.resolve(projectRef);
    const targetChapter = storyChapterNumber(dto.chapterId);
    const chapterWriting =
      /^(?:write_chapter|chapter_write|chapter_draft|continue_chapter)$/iu.test(
        dto.taskType.trim(),
      );
    const chapterRevision = /^prose_revise$/iu.test(dto.taskType.trim());
    const chapterPlanning = /scene_plan|beat_plan/iu.test(dto.taskType.trim());
    const authorDirection = parseAuthorCreativeDirection(dto.authorDirection);
    if (authorDirection && !(chapterWriting || chapterRevision)) {
      throw storyError(
        'VALIDATION_ERROR',
        'authorDirection is only valid for chapter prose context',
      );
    }
    const skipOutline =
      authorDirection?.skippedSteps.includes('OUTLINE') ?? false;
    if (dto.chapterBranch === 'APPROVED' && !chapterRevision) {
      throw storyError(
        'VALIDATION_ERROR',
        'APPROVED chapterBranch is only valid when revising chapter prose',
      );
    }
    if (
      (chapterWriting || chapterRevision || chapterPlanning) &&
      targetChapter === null
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'AI chapter prose or scene planning context requires an exact chapterId',
      );
    }
    const [documents, entities] = await Promise.all([
      this.records.listActiveDocuments(project.id),
      this.records.listActiveEntities(project.id),
    ]);
    captureLoadedRecords?.({ documents, entities });
    let targetChapterSource: {
      documentId: string;
      versionId: string;
      versionKind: string;
      chapterBranch: 'CURRENT' | 'APPROVED';
      sourceBranch?: 'PUBLIC' | 'EDIT' | 'RAW';
      provisional?: boolean;
      chapterNumber?: number;
      requiredNextAction: 'getStoryDocument';
    } | null = null;
    let chapterGraphAnchorStableIds: string[] = [];
    if (
      targetChapter !== null &&
      (chapterWriting || chapterRevision || chapterPlanning)
    ) {
      if (!skipOutline) {
        const roleViolation =
          currentApprovedArcOutlines(documents).length <= 1
            ? currentArcOutlineRoleViolation(documents)
            : null;
        if (roleViolation)
          throw storyError(roleViolation.code, roleViolation.message, {
            ...roleViolation.details,
            authorDirectWritingBlocked: false,
          });
        if (!currentAiChapterNumbers(documents).has(targetChapter)) {
          throw storyError(
            'INVALID_CHAPTER_OUTLINE_LINEAGE',
            'AI chapter prose requires the target chapter in an approved chapter map bound to the exact CURRENT arc outline version',
            {
              requiredNextAction:
                'Approve a chapter map with sourceOutlineVersionId matching the CURRENT approved arc outline.',
              authorDirectWritingBlocked: false,
            },
          );
        }
        const chapterMapRows = currentAiChapterMapRowsForChapter(
          documents,
          targetChapter,
        );
        if (chapterMapRows.length > 1) {
          throw storyError(
            'INVALID_CHAPTER_OUTLINE_LINEAGE',
            'AI cannot choose between multiple current approved chapter maps for the same chapter.',
            {
              targetChapter,
              mapOwnerIds: chapterMapRows.map((row) => row.document.id),
              requiredNextAction:
                'Have the author select one current chapter map owner before AI writes this chapter.',
              authorDirectWritingBlocked: false,
            },
          );
        }
        if (
          !chapterMapRows.some(
            (row) =>
              chapterMapStableIdsForChapter(row, targetChapter).length > 0,
          )
        ) {
          throw storyError(
            'INVALID_CHAPTER_OUTLINE_LINEAGE',
            'AI chapter prose requires an approved outline node explicitly bound to the target chapter',
            {
              requiredNextAction:
                'Bind each chapterNumber to its own approved outline unit stable ID before AI writes prose.',
              authorDirectWritingBlocked: false,
            },
          );
        }
        chapterGraphAnchorStableIds = chapterMapRows.flatMap((row) =>
          chapterMapStableIdsForChapter(row, targetChapter),
        );
      }
      if (chapterWriting || chapterRevision) {
        const owners = await this.records.findChapterOwners(
          project.id,
          targetChapter,
        );
        if (owners.length > 1) {
          throw storyError(
            'VERSION_CONFLICT',
            'Multiple Cloud chapter owners match this chapter number; AI cannot choose an author Working source.',
          );
        }
        const chapter =
          owners.length === 1
            ? await this.records.getDocument(
                project.id,
                owners[0].id,
                dto.chapterBranch !== 'APPROVED',
              )
            : null;
        if (
          dto.chapterBranch === 'APPROVED' &&
          (!chapter ||
            chapter.version.version_kind !== 'APPROVED' ||
            chapter.version.status !== 'APPROVED' ||
            chapter.document.current_approved_version_id !== chapter.version.id)
        ) {
          throw storyError(
            'VALIDATION_ERROR',
            'APPROVED chapterBranch requires a current Approved chapter manuscript',
          );
        }
        if (chapter) {
          const source =
            'source' in chapter
              ? (chapter.source as ChapterContentSource | undefined)
              : undefined;
          targetChapterSource = {
            documentId: chapter.document.id,
            versionId: chapter.version.id,
            versionKind: chapter.version.version_kind,
            ...(source
              ? {
                  sourceBranch: source.branch,
                  provisional: source.provisional,
                  chapterNumber: targetChapter,
                }
              : {}),
            chapterBranch:
              dto.chapterBranch === 'APPROVED' ? 'APPROVED' : 'CURRENT',
            requiredNextAction: 'getStoryDocument',
          };
        }
        if (
          !skipOutline &&
          chapter?.version.version_kind === 'WORKING' &&
          chapter.version.created_by_type === 'AUTHOR'
        ) {
          await this.records.reconcileChapterGraphFromDraft(
            project.id,
            targetChapter,
            true,
          );
        } else if (
          !skipOutline &&
          chapter?.version.version_kind !== 'APPROVED'
        ) {
          await this.records.reconcileChapterGraphFromDraft(
            project.id,
            targetChapter,
          );
        }
      }
    }
    if (
      targetChapter !== null &&
      !(chapterWriting || chapterRevision || chapterPlanning)
    ) {
      const owners = await this.records.findChapterOwners(
        project.id,
        targetChapter,
      );
      if (owners.length > 1) {
        throw storyError(
          'VERSION_CONFLICT',
          'Multiple Cloud chapter owners match the requested chapter',
        );
      }
      const chapter =
        owners.length === 1
          ? await this.records.getCreativeChapter(project.id, owners[0].id)
          : null;
      if (chapter) {
        targetChapterSource = {
          documentId: chapter.document.id,
          versionId: chapter.version.id,
          versionKind: chapter.version.version_kind,
          chapterBranch: 'CURRENT',
          sourceBranch: chapter.source.branch,
          provisional: chapter.source.provisional,
          chapterNumber: targetChapter,
          requiredNextAction: 'getStoryDocument',
        };
      }
    }
    let creativePredecessor:
      | Awaited<ReturnType<StoryRecordsDataAccess['getCreativeChapter']>>
      | undefined;
    if (targetChapter !== null && targetChapter > 1) {
      creativePredecessor = null;
      const predecessors = await this.records.findChapterOwners(
        project.id,
        targetChapter - 1,
      );
      if (predecessors.length > 1) {
        throw storyError(
          'VERSION_CONFLICT',
          'Multiple Cloud chapter owners match the immediately preceding chapter',
        );
      }
      if (predecessors.length === 1) {
        creativePredecessor = await this.records.getCreativeChapter(
          project.id,
          predecessors[0].id,
        );
      }
    }
    const convergence = await this.worldState.convergence(
      project.id,
      documents,
      targetChapter ?? undefined,
      dto.povCharacterIds ?? [],
      creativePredecessor === undefined
        ? undefined
        : (creativePredecessor?.version.id ?? null),
    );
    const query = dto.query?.trim() || dto.taskType;

    await this.projects.auditGpt(
      project.id,
      'story.gpt.context.read',
      'PROJECT',
      project.id,
      {
        taskType: dto.taskType,
        chapterId: dto.chapterId ?? null,
        query,
        knowledgeVersion: project.active_knowledge_version,
        worldStateConverged: convergence.converged,
        worldStateSettledThroughChapter: convergence.settledThroughChapter,
      },
    );
    const preparedContext = buildPreparedStoryContext(
      project,
      documents,
      entities,
      dto,
      convergence,
      targetChapterSource,
      creativePredecessor,
    );
    if (!this.graphPlanner || !chapterGraphAnchorStableIds.length) {
      return preparedContext;
    }
    const graphPlan = await this.graphPlanner.plan(project.id, {
      anchorStableIds: chapterGraphAnchorStableIds,
      documents,
      entities,
    });
    return {
      ...preparedContext,
      contextSourcePolicy: {
        priority: 'PARENT_LINKS_FIRST' as const,
        fallbackRouting: 'ONLY_WHEN_NO_LINKED_CONTEXT' as const,
        additionalDiscovery: 'ON_DEMAND_PROJECT_KNOWLEDGE_OR_WEB' as const,
        canonRole: 'CONSISTENCY_CONSTRAINT_NOT_SCRIPT' as const,
        externalResearchRole: 'REFERENCE_ONLY_NOT_CANON' as const,
        recordOnlyActuallyUsedReferences: true,
        creativityBoundary: 'NOT_LIMITED_TO_LINKED_CANON' as const,
      },
      graphReadPlan: {
        ...graphPlan,
        rule: 'Read parent-linked owners/resources first. Search other NovelOS knowledge or external references only for a concrete gap, and persist only links actually used by the chapter artifact.',
      },
    };
  }

  async prepareOutlineContext(
    projectRef: string,
    dto: PrepareOutlineContextDto,
    readSession?: { chatSessionHash: string; oauthClientId: string },
  ) {
    let graphDocuments: ActiveStoryRecords['documents'] = [];
    let graphEntities: ActiveStoryRecords['entities'] = [];
    const context = await this.prepare(
      projectRef,
      {
        taskType: 'OUTLINE',
        query: dto.query?.trim() || dto.scope,
        povCharacterIds: dto.povCharacterIds,
        outputLanguage: dto.outputLanguage,
        conversationLanguage: dto.conversationLanguage,
        authorLanguage: dto.authorLanguage,
        projectDefaultLanguage: dto.projectDefaultLanguage,
        projectStyleProfile: dto.projectStyleProfile,
      },
      (records) => {
        graphDocuments = records.documents;
        graphEntities = records.entities;
      },
    );
    const rawRoutingSources = context.routingSources ?? [];
    const routingReadPlan = context.routingReadPlan ?? {
      ...CANON_READ_BUDGET,
      requiredRoutingSourceCount: rawRoutingSources.length,
      deferredRoutingSourceCount: 0,
    };
    const readReceipts = readSession
      ? await this.projects.listGptReadReceipts(context.project.id, readSession)
      : [];
    // Caller-selected Graph anchors outrank active-outline discovery defaults.
    // Otherwise unrelated cold-open units can leak into a Thiên Nam packet.
    const explicitAnchorNodeIds = (dto.anchorNodeIds ?? []).filter(
      (id) => id.trim().length > 0,
    );
    const scopeQuery = dto.query?.trim() || dto.scope;
    const inferredStableIds = explicitAnchorNodeIds.length
      ? []
      : scopedOutlineAnchorStableIds(
          context.activeOutline?.outlineUnits,
          scopeQuery,
        );
    const graphPlan = this.graphPlanner
      ? await this.graphPlanner.plan(context.project.id, {
          anchorNodeIds: explicitAnchorNodeIds,
          anchorStableIds: inferredStableIds,
          documents: graphDocuments,
          entities: graphEntities,
        })
      : unavailableGraphPlan();
    const primaryGraphOwners = graphPlan.primaryOwners?.length
      ? graphPlan.primaryOwners
      : graphPlan.requiredOwners;
    const primaryGraphResources = graphPlan.primaryResources?.length
      ? graphPlan.primaryResources
      : graphPlan.requiredResources;
    const hasLinkedContext =
      graphPlan.status === 'ACTIVE' &&
      (primaryGraphOwners.length > 0 || primaryGraphResources.length > 0);
    const routingRequired = !hasLinkedContext;
    const routingSources = rawRoutingSources.map((source) => ({
      ...source,
      read: this.hasCurrentReadReceipt(
        readReceipts,
        'DOCUMENT',
        source.id,
        source.baseVersionId,
        source.baseOwnerRevision,
      ),
    }));
    const unreadRoutingSources = routingSources.filter(
      (source) => source.read !== true,
    );
    const routingRead =
      routingSources.length > 0 && unreadRoutingSources.length === 0;
    const requiredGraphOwners = graphPlan.requiredOwners.map((owner) => ({
      ...owner,
      read: this.hasCurrentReadReceipt(
        readReceipts,
        owner.ownerType,
        owner.ownerId,
        owner.baseVersionId,
        owner.baseOwnerRevision,
      ),
    }));
    const retrievedGraphOwners = requiredGraphOwners.filter(
      (owner) => owner.read,
    );
    const missingGraphOwners = requiredGraphOwners.filter(
      (owner) => !owner.read,
    );
    const currentSemanticLevel =
      Number(context.activeOutline?.resolutionLevel) || null;
    const currentPlannedResolutionDepth =
      Number(context.activeOutline?.plannedResolutionDepth) || null;
    const {
      routingSources: _routingSources,
      routingReadPlan: _routingReadPlan,
      responseBudget: _responseBudget,
      ...preparedContext
    } = context;
    void _routingSources;
    void _routingReadPlan;
    void _responseBudget;
    const routingGaps = !routingRequired
      ? []
      : routingSources.length
        ? unreadRoutingSources.map((source) => ({
            code: 'CANON_ROUTING_NOT_READ',
            sourcePath: source.sourcePath,
            documentId: source.id,
            action: 'getStoryDocument',
            query: dto.query?.trim() || dto.scope,
            maxChars: CANON_READ_BUDGET.maxCharsPerRoutingRead,
          }))
        : [
            {
              code: 'CANON_ROUTING_SOURCE_NOT_FOUND',
              action: 'searchStoryKnowledge',
            },
          ];
    const graphGaps = [
      ...missingGraphOwners.map((owner) => ({
        code: 'GRAPH_REQUIRED_OWNER_NOT_READ',
        sourcePath: owner.sourcePath,
        ownerId: owner.ownerId,
        action:
          owner.ownerType === 'DOCUMENT'
            ? 'getStoryDocument'
            : 'getStoryEntity',
      })),
      ...graphPlan.unresolvedRequiredSourcePaths.map((sourcePath) => ({
        code: 'GRAPH_REQUIRED_OWNER_NOT_INDEXED',
        sourcePath,
        action: 'searchStoryKnowledge',
      })),
    ];
    const retrievalGaps = [...graphGaps, ...routingGaps];
    const gapResolution = {
      type: 'RETRIEVABLE_GAP' as const,
      canAutoRetrieve: true,
      requiresAuthorChoice: false,
      suggestedQuestion: null,
      suggestedOperations: [
        ...missingGraphOwners.map((owner) =>
          owner.ownerType === 'DOCUMENT'
            ? {
                type: 'getStoryDocument',
                documentId: owner.sourcePath,
                query: dto.query?.trim() || dto.scope,
                maxChars: 4000,
              }
            : { type: 'getStoryEntity', entityId: owner.ownerId },
        ),
        ...graphPlan.unresolvedRequiredSourcePaths.map((sourcePath) => ({
          type: 'searchStoryKnowledge',
          query: sourcePath,
        })),
        ...(routingRequired
          ? routingSources.length
            ? unreadRoutingSources.map((source) => ({
                type: 'getStoryDocument',
                documentId: source.sourcePath,
                query: dto.query?.trim() || dto.scope,
                maxChars: CANON_READ_BUDGET.maxCharsPerRoutingRead,
              }))
            : [
                {
                  type: 'searchStoryKnowledge',
                  query: dto.query?.trim() || dto.scope,
                },
              ]
          : []),
      ],
    };

    const majorEventOwnerCandidates = context.relevantKnowledge
      .filter((owner) => /EVENT|EVENTS|HISTORY/iu.test(owner.type))
      .map((owner) => owner.id);
    const mechanismOwnerCandidates = context.relevantKnowledge
      .filter((owner) =>
        /MECHANISM|TECHNIQUE|CULTIVATION|SYSTEM/iu.test(owner.type),
      )
      .map((owner) => owner.id);

    return fitContextActionBudget({
      ...preparedContext,
      scope: dto.scope,
      contextSourcePolicy: {
        priority: 'PARENT_LINKS_FIRST' as const,
        fallbackRouting: 'ONLY_WHEN_NO_LINKED_CONTEXT' as const,
        additionalDiscovery: 'ON_DEMAND_PROJECT_KNOWLEDGE_OR_WEB' as const,
        canonRole: 'CONSISTENCY_CONSTRAINT_NOT_SCRIPT' as const,
        externalResearchRole: 'REFERENCE_ONLY_NOT_CANON' as const,
        recordOnlyActuallyUsedReferences: true,
        creativityBoundary: 'NOT_LIMITED_TO_LINKED_CANON' as const,
      },
      canonCoverage: {
        routingRequired,
        routingRead,
        routingSources,
        requiredOwnerIds: requiredGraphOwners.map((owner) => owner.ownerId),
        retrievedOwnerIds: retrievedGraphOwners.map((owner) => owner.ownerId),
        missingOwnerIds: missingGraphOwners.map((owner) => owner.ownerId),
        ownerSnapshots: retrievedGraphOwners.map((owner) => ({
          ownerId: owner.ownerId,
          baseVersionId: owner.baseVersionId,
          baseOwnerRevision: owner.baseOwnerRevision,
        })),
        ...(graphPlan.status === 'ACTIVE' && graphPlan.graphSnapshotId
          ? {
              graphEvidence: {
                policyVersion: graphPlan.policyVersion,
                snapshotId: graphPlan.graphSnapshotId,
                anchorNodeIds: graphPlan.anchorNodeIds,
                requiredEdgeIds: graphPlan.requiredEdgeIds,
                requiredOwnerIds: requiredGraphOwners.map(
                  (owner) => owner.ownerId,
                ),
                requiredResourceNodeIds: (
                  graphPlan.requiredResources ?? []
                ).map((resource) => resource.graphNodeId),
              },
            }
          : {}),
        ownerSetStatus: hasLinkedContext
          ? missingGraphOwners.length
            ? 'LINKED_CONTEXT_NOT_READ'
            : 'LINKED_CONTEXT_READ_REQUIRED_OWNERS_NOT_DECLARED'
          : routingRead
            ? 'ROUTING_READ_REQUIRED_OWNERS_NOT_DECLARED'
            : 'UNKNOWN_UNTIL_ROUTING_READ',
        coverageComplete: false,
        reason: hasLinkedContext
          ? 'Parent-linked owners are the primary context. Read them first; the proposal must persist only owner/resource links actually used by each new node.'
          : routingRead
            ? 'The fallback routing anchor was read in this ChatGPT session. Only owners actually used by the current batch still need exact reads before authoritative outline creation.'
            : 'No linked parent context was available. Ranked excerpts do not prove that the fallback routing anchor or owners used by the current batch were read.',
        readTracking: {
          sessionScoped: Boolean(readSession),
          receiptCount: readReceipts.length,
        },
      },
      ownerCandidateIds: {
        majorEvents: majorEventOwnerCandidates,
        characters: context.characters.map((owner) => owner.id),
        mechanisms: mechanismOwnerCandidates,
      },
      readPlan: {
        ...routingReadPlan,
        requiredRoutingSourceCount: routingRequired
          ? routingReadPlan.requiredRoutingSourceCount
          : 0,
        rule: hasLinkedContext
          ? 'Read parent-linked graph owners/resources first. Use routing and project search only for a concrete gap; never read the whole canon library by default.'
          : 'No parent-linked context is available. Read the selected routing anchor, then only exact owners used by the current outline batch.',
      },
      graphReadPlan: {
        policyVersion: graphPlan.policyVersion,
        status: graphPlan.status,
        graphSnapshotId: graphPlan.graphSnapshotId,
        anchorNodeIds: graphPlan.anchorNodeIds,
        requiredEdgeIds: graphPlan.requiredEdgeIds,
        primaryOwners: primaryGraphOwners,
        primaryResources: primaryGraphResources,
        requiredOwners: requiredGraphOwners,
        requiredResources: graphPlan.requiredResources ?? [],
        recommendedOwners: graphPlan.recommendedOwners,
        unresolvedRequiredSourcePaths: graphPlan.unresolvedRequiredSourcePaths,
        deferredNodeCount: graphPlan.deferredNodeCount,
        rule: 'Read primary parent links first, then explicit semantic context. Recommended owners and additional searches are optional and should be used only for a concrete creative or factual need.',
      },
      retrievalGaps,
      gapResolution,
      authorIntentGaps: [],
      authorIntentGapStatus: 'NOT_ASSESSED',
      currentSemanticLevel,
      currentPlannedResolutionDepth,
      requestedSemanticLevel: dto.requestedResolutionLevel ?? null,
      outlineDepthAuthority: 'AI_AFTER_CONTEXT_RETRIEVAL' as const,
      outlineDepthDecisionPolicy: 'REEVALUATE_AFTER_EACH_LEVEL' as const,
      plannedResolutionDepthRole: 'AI_FORECAST_NOT_QUOTA' as const,
      chapterReadiness: context.outlineSufficiency,
      recommendedNextAction: graphGaps.length
        ? 'READ_GRAPH_REQUIRED_OWNERS'
        : routingRequired
          ? routingSources.length
            ? !routingRead
              ? 'READ_CANON_ROUTING'
              : 'VERIFY_REQUIRED_OWNERS'
            : 'RESOLVE_CANON_ROUTING_SOURCE'
          : 'VERIFY_REQUIRED_OWNERS',
      warnings: context.warnings,
    });
  }

  async searchGraph(projectRef: string, dto: SearchStoryGraphDto) {
    const project = await this.projects.resolve(projectRef);
    if (!this.graphPlanner) {
      return {
        items: [],
        pagination: {
          page: dto.page ?? 1,
          pageSize: dto.pageSize ?? 20,
          total: 0,
          totalPages: 0,
          hasNext: false,
        },
        graphSnapshotId: null,
        sourceKnowledgeVersion: null,
        searchStatus: 'GRAPH_NOT_SYNCHRONIZED' as const,
      };
    }
    const graphResult = await this.graphPlanner.searchNodes(project.id, dto);
    const items = await Promise.all(
      graphResult.items.map(async (node) => {
        const match =
          node.kind === 'chapter' ? /^CHAPTER-([0-9]+)$/iu.exec(node.id) : null;
        if (!match) return node;
        const owners = await this.records.findChapterOwners(
          project.id,
          Number(match[1]),
        );
        const chapter =
          owners.length === 1
            ? await this.records.getCreativeChapter(
                project.id,
                owners[0].id,
                false,
              )
            : null;
        return {
          ...node,
          contentVersionId: chapter?.version.id ?? null,
          chapterSource: chapter
            ? {
                documentId: chapter.document.id,
                versionId: chapter.version.id,
                sourceBranch: chapter.source.branch,
                provisional: chapter.source.provisional,
              }
            : null,
          chapterSourceStatus:
            owners.length > 1
              ? 'AMBIGUOUS'
              : chapter
                ? 'RESOLVED'
                : 'NO_CONTENT',
        };
      }),
    );
    await this.projects.auditGpt(
      project.id,
      'story.gpt.graph.search',
      'PROJECT',
      project.id,
      {
        query: dto.query,
        kinds: dto.kinds ?? [],
        statuses: dto.statuses ?? [],
        page: dto.page ?? 1,
        pageSize: dto.pageSize ?? 20,
        resultCount: items.length,
        searchStatus: graphResult.searchStatus,
      },
    );
    return { ...graphResult, items };
  }

  async search(projectRef: string, dto: SearchStoryDto) {
    const project = await this.projects.resolve(projectRef);
    // Discovery must not materialize every canon/outline/chapter and character.
    // Keep ranking and authority projection over only SQL-matched current owners.
    const candidateLimit = Math.max(40, Math.min(120, (dto.limit ?? 12) * 6));
    const [documents, entities] = await Promise.all([
      this.records.searchActiveDocuments(project.id, dto.query, candidateLimit),
      this.records.searchActiveEntities(project.id, dto.query, candidateLimit),
    ]);
    const requested = new Set<string>(
      (dto.types ?? []).map((value) => value.toUpperCase()),
    );
    const limit = dto.limit ?? 12;
    const targetChapter = storyChapterNumber(dto.chapterId);
    const searchChapters =
      !requested.size ||
      requested.has('CHAPTER') ||
      requested.has('MANUSCRIPT');
    const creativeChapters = searchChapters
      ? await this.searchCreativeChapters(
          project.id,
          dto.query,
          documents,
          candidateLimit,
        )
      : [];
    const usableDocuments = [
      ...documents.filter(
        ({ document }) => document.document_type !== 'CHAPTER',
      ),
      ...creativeChapters,
    ].filter(isUsableStoryDocument);
    const currentChapterMapIds = new Set(
      selectCurrentChapterMapRows(usableDocuments).map(
        ({ document }) => document.id,
      ),
    );
    const searchableDocuments = usableDocuments.filter(
      ({ document }) =>
        document.document_type !== 'CHAPTER_OUTLINE' ||
        currentChapterMapIds.has(document.id),
    );
    const results = rankStoryKnowledge(
      searchableDocuments.filter(({ document }) =>
        matchesRequestedStoryType(document.document_type, requested),
      ),
      entities.filter(({ entity }) =>
        matchesRequestedStoryType(entity.entity_type, requested),
      ),
      dto.query,
      limit,
      targetChapter,
    );
    await this.projects.auditGpt(
      project.id,
      'story.gpt.search',
      'PROJECT',
      project.id,
      {
        query: dto.query,
        chapterId: dto.chapterId ?? null,
        types: dto.types ?? [],
        resultCount: results.length,
      },
    );
    return {
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
      results,
      candidateLimit,
      searchStatus: results.length
        ? 'MATCHED'
        : 'NO_MATCHES_IN_CANDIDATE_WINDOW',
      completeness: 'BOUNDED_CANDIDATES',
      nextAction: results.length
        ? 'Read only exact returned owner IDs'
        : 'Broaden or refine query; an empty bounded candidate window is not proof a resource does not exist',
    };
  }

  private async searchCreativeChapters(
    projectId: string,
    query: string,
    matchedDocuments: Awaited<
      ReturnType<StoryRecordsDataAccess['searchActiveDocuments']>
    >,
    limit: number,
  ) {
    const owners = await this.records.listChapterOwners(projectId);
    const matchedIds = new Set(
      matchedDocuments
        .filter(({ document }) => document.document_type === 'CHAPTER')
        .map(({ document }) => document.id),
    );
    const candidates = owners
      .filter(
        (owner) =>
          matchedIds.has(owner.id) ||
          !query.trim() ||
          textRelevanceScore(query, [
            owner.title,
            owner.slug,
            sourcePath(owner.metadata_json),
          ]) > 0,
      )
      .slice(0, limit);
    const chapters = await Promise.all(
      candidates.map((owner) =>
        this.records.getCreativeChapter(projectId, owner.id),
      ),
    );
    return chapters.filter((chapter): chapter is NonNullable<typeof chapter> =>
      Boolean(chapter),
    );
  }

  async getDocument(
    projectRef: string,
    documentId: string,
    chapterId?: string,
    query?: string,
    maxChars?: number,
    readSession?: { chatSessionHash: string; oauthClientId: string },
    chapterBranch: 'CURRENT' | 'APPROVED' | 'ORIGINAL' = 'CURRENT',
    contentOffset?: number,
    auditGraph = false,
    contentJsonOffset?: number,
  ) {
    const project = await this.projects.resolve(projectRef);
    const jsonPage = contentJsonOffset !== undefined;
    const pagedDocument = contentOffset !== undefined;
    const useDatabasePage =
      (jsonPage || pagedDocument) &&
      !auditGraph &&
      typeof this.records.readDocumentPage === 'function';
    // CURRENT resolves the creative chapter source (PUBLIC, EDIT, RAW).
    // APPROVED remains an explicit compatibility read for legacy callers.
    const current = await this.records.getDocument(
      project.id,
      documentId,
      chapterBranch === 'CURRENT',
      !useDatabasePage,
      chapterBranch,
    );
    if (!current) throw storyError('NOT_FOUND', 'Story document was not found');
    let row = current;
    if (chapterBranch === 'ORIGINAL') {
      const originalId =
        current.document.metadata_json?.importOriginalVersionId;
      if (
        current.document.document_type !== 'CHAPTER' ||
        typeof originalId !== 'string'
      ) {
        throw storyError(
          'NOT_FOUND',
          'Imported original chapter was not found',
        );
      }
      const original = await this.records.getDocumentVersion(
        project.id,
        originalId,
        !useDatabasePage,
      );
      if (
        !original ||
        original.document.id !== current.document.id ||
        original.version.version_kind !== 'RELEASE' ||
        original.version.created_by_type !== 'IMPORT'
      ) {
        throw storyError(
          'NOT_FOUND',
          'Imported original chapter was not found',
        );
      }
      row = original;
    }
    if (auditGraph && !row.document.document_type.includes('OUTLINE')) {
      throw storyError(
        'VALIDATION_ERROR',
        'auditGraph is only available for outline documents',
      );
    }
    const units = row.version.content_json?.outlineUnits;
    const sourceKnowledgeVersion = formatKnowledgeVersion(
      project.active_knowledge_version,
    );
    const graphAudit =
      auditGraph && this.graphPlanner
        ? await this.graphPlanner.auditOutlineReferences(
            project.id,
            row.document.id,
            row.version.id,
            Array.isArray(units) ? (units as Record<string, unknown>[]) : [],
            sourceKnowledgeVersion,
          )
        : null;
    // Source owners—not the Graph itself—provide the expected L1–LN links.
    // Use only current approved lineage: stale or orphaned descendants are
    // historical data, not missing nodes in the ACTIVE snapshot.
    const relationAuditAvailable = Boolean(
      auditGraph &&
      this.graphPlanner &&
      typeof this.graphPlanner.auditStoryGraphRelations === 'function' &&
      typeof this.records.listActiveDocuments === 'function',
    );
    const relationAuditSources = relationAuditAvailable
      ? await this.records.listActiveDocuments(project.id, {
          documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
          contentDocumentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
        })
      : [];
    const currentArcVersions = new Set(
      currentApprovedArcOutlines(relationAuditSources).map(
        (candidate) => candidate.version.id,
      ),
    );
    const relationAudit =
      relationAuditAvailable && this.graphPlanner
        ? await this.graphPlanner.auditStoryGraphRelations(project.id, {
            sourceKnowledgeVersion,
            outlines: relationAuditSources
              .filter(
                (candidate) =>
                  candidate.version.status === 'APPROVED' &&
                  isUsableStoryDocument(candidate) &&
                  (candidate.document.document_type !== 'ARC_OUTLINE' ||
                    currentArcVersions.has(candidate.version.id)),
              )
              .map((candidate) => {
                const json = candidate.version.content_json;
                return {
                  documentId: candidate.document.id,
                  versionId: candidate.version.id,
                  resolutionLevel: Number(json?.resolutionLevel) || 0,
                  status: candidate.version.status,
                  units: Array.isArray(json?.outlineUnits)
                    ? (json.outlineUnits as Record<string, unknown>[])
                    : [],
                };
              }),
          })
        : null;

    // Chapter prose pages are large enough to read a typical chapter in one
    // call; repeated small pages cost more than one larger page.
    const chapterPage =
      pagedDocument && row.document.document_type === 'CHAPTER';
    const requestedLimit = jsonPage
      ? boundedInt(maxChars, 4000, 1200, 4000)
      : chapterPage
        ? boundedInt(
            maxChars,
            CHAPTER_PAGE_MAX_CHARS,
            1200,
            CHAPTER_PAGE_MAX_CHARS,
          )
        : pagedDocument
          ? boundedInt(maxChars, 5000, 1200, 5000)
          : boundedInt(maxChars, 8000, 1200, 64000);
    const targetChapter = storyChapterNumber(chapterId);
    const jsonOffset = contentJsonOffset ?? 0;
    if (
      jsonPage &&
      (!Number.isSafeInteger(contentJsonOffset) ||
        jsonOffset < 0 ||
        contentOffset !== undefined)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'contentJsonOffset must be a valid JSON offset and cannot be combined with contentOffset',
      );
    }
    if (
      pagedDocument &&
      (!Number.isSafeInteger(contentOffset) || contentOffset < 0)
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'contentOffset must be a valid offset in the selected story document',
      );
    }
    let databasePage = useDatabasePage
      ? await this.records.readDocumentPage(
          project.id,
          row.version.id,
          jsonPage ? 'JSON' : 'MARKDOWN',
          jsonPage ? jsonOffset : contentOffset!,
          requestedLimit,
        )
      : null;
    if (
      databasePage &&
      (databasePage.versionId !== row.version.id ||
        databasePage.ownerRevision !==
          documentProposalOwnerRevision(row.document, row.version.id))
    ) {
      throw storyError(
        'VERSION_CONFLICT',
        'Story document changed while reading its pages',
      );
    }
    if (databasePage?.requiresVisibilityFiltering) {
      const complete = await this.records.getDocumentVersion(
        project.id,
        row.version.id,
      );
      if (
        !complete ||
        complete.document.id !== row.document.id ||
        documentProposalOwnerRevision(
          complete.document,
          complete.version.id,
        ) !== documentProposalOwnerRevision(row.document, row.version.id)
      ) {
        throw storyError(
          'VERSION_CONFLICT',
          'Story document changed while reading its pages',
        );
      }
      row = complete;
      databasePage = null;
    }
    const serializedJson =
      jsonPage && !databasePage ? JSON.stringify(row.version.content_json) : '';
    if (
      jsonPage &&
      (!Number.isSafeInteger(contentJsonOffset) ||
        jsonOffset > (databasePage?.totalChars ?? serializedJson.length))
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'contentJsonOffset must be a valid JSON offset and cannot be combined with contentOffset',
      );
    }
    const visible =
      jsonPage || databasePage
        ? ''
        : visibleStoryMarkdown(row.version.content_md, targetChapter);
    if (
      pagedDocument &&
      (!Number.isSafeInteger(contentOffset) ||
        contentOffset < 0 ||
        contentOffset > (databasePage?.totalChars ?? visible.length))
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'contentOffset must be a valid offset in the selected story document',
      );
    }
    const documentReadReceipt = readSession
      ? {
          chatSessionHash: readSession.chatSessionHash,
          oauthClientId: readSession.oauthClientId,
          baseVersionId: row.version.id,
          baseOwnerRevision: documentProposalOwnerRevision(
            row.document,
            row.version.id,
          ),
          sourcePath: boundedSourcePath(row.document.metadata_json),
        }
      : {};
    await this.projects.auditGpt(
      project.id,
      'story.gpt.document.read',
      'DOCUMENT',
      row.document.id,
      {
        chapterId: chapterId ?? null,
        query: query?.trim() || null,
        maxChars: requestedLimit,
        contentOffset: contentOffset ?? null,
        contentJsonOffset: contentJsonOffset ?? null,
        chapterBranch,
        auditGraph,
        ...documentReadReceipt,
      },
    );
    const pageCharacters = databasePage
      ? Array.from(databasePage.contentPage ?? '')
      : null;
    const pageOffset = jsonPage ? jsonOffset : (contentOffset ?? 0);
    const databaseChunk = (appliedLimit: number) =>
      pageCharacters?.slice(0, appliedLimit).join('') ?? '';
    const databaseNextOffset = (appliedLimit: number) =>
      pageCharacters && pageCharacters.length > appliedLimit
        ? pageOffset + appliedLimit
        : (databasePage?.nextOffset ?? null);

    return fitMarkdownActionResponse(
      requestedLimit,
      (appliedLimit) => ({
        id: row.document.id,
        slug: row.document.slug,
        type: row.document.document_type,
        title: excerpt(row.document.title, 240),
        sourcePath: boundedSourcePath(row.document.metadata_json),
        tags: metadataTags(row.document.metadata_json),
        status: row.version.status,
        versionKind: row.version.version_kind,
        ...('source' in row && row.source
          ? {
              sourceBranch: row.source.branch,
              sourceVersionId: row.source.versionId,
              provisional: row.source.provisional,
            }
          : {}),
        authority:
          chapterBranch === 'ORIGINAL'
            ? 'IMPORTED_ORIGINAL'
            : chapterManuscriptAuthority(row.document, row.version),
        version: row.version.version_number,
        baseVersionId: row.version.id,
        baseOwnerRevision: documentProposalOwnerRevision(
          row.document,
          row.version.id,
        ),
        contentMd: jsonPage
          ? ''
          : pagedDocument
            ? databasePage
              ? databaseChunk(appliedLimit)
              : visible.slice(contentOffset, contentOffset + appliedLimit)
            : focusedMarkdownExcerpt(visible, [chapterId, query], appliedLimit),
        ...(jsonPage
          ? {
              contentJsonPage: databasePage
                ? databaseChunk(appliedLimit)
                : serializedJson.slice(jsonOffset, jsonOffset + appliedLimit),
              contentJsonOffset: jsonOffset,
              contentJsonTotalChars:
                databasePage?.totalChars ?? serializedJson.length,
              nextContentJsonOffset: databasePage
                ? databaseNextOffset(appliedLimit)
                : jsonOffset + appliedLimit < serializedJson.length
                  ? jsonOffset + appliedLimit
                  : null,
            }
          : {}),
        ...(pagedDocument
          ? {
              contentOffset,
              contentTotalChars: databasePage?.totalChars ?? visible.length,
              nextContentOffset: databasePage
                ? databaseNextOffset(appliedLimit)
                : contentOffset + appliedLimit < visible.length
                  ? contentOffset + appliedLimit
                  : null,
            }
          : {}),
        ...(!jsonPage && row.document.document_type.includes('OUTLINE')
          ? {
              contentJson: databasePage
                ? {
                    truncated: true,
                    readWith: 'getStoryDocument(contentJsonOffset=0)',
                  }
                : outlineContentJsonPreview(row.version.content_json),
            }
          : {}),
        ...(graphAudit
          ? {
              graphAudit: {
                ...graphAudit,
                ...(relationAudit ? { relations: relationAudit } : {}),
              },
            }
          : {}),
        truncated: jsonPage
          ? databasePage
            ? databaseNextOffset(appliedLimit) !== null
            : jsonOffset + appliedLimit < serializedJson.length
          : pagedDocument
            ? databasePage
              ? databaseNextOffset(appliedLimit) !== null
              : contentOffset + appliedLimit < visible.length
            : visible.trim().length > appliedLimit,
        knowledgeVersion: formatKnowledgeVersion(
          project.active_knowledge_version,
        ),
        ...(readSession
          ? {
              readReceipt: {
                recorded: true,
                sessionScoped: true,
                ownerType: 'DOCUMENT',
                ownerId: row.document.id,
                baseVersionId: row.version.id,
                baseOwnerRevision: documentProposalOwnerRevision(
                  row.document,
                  row.version.id,
                ),
                sourcePath: boundedSourcePath(row.document.metadata_json),
              },
            }
          : {}),
      }),
      jsonPage
        ? (response) =>
            typeof response.nextContentJsonOffset === 'number'
              ? `Continue reading this JSON with contentJsonOffset=${response.nextContentJsonOffset}; verify the version and revision are unchanged, then concatenate pages before parsing.`
              : null
        : pagedDocument
          ? (response) =>
              typeof response.nextContentOffset === 'number'
                ? `Continue reading this document with contentOffset=${response.nextContentOffset}; verify the version and revision are unchanged.`
                : null
          : undefined,
      row.document.document_type === 'CHAPTER' && !jsonPage
        ? CHAPTER_PAGE_BYTE_BUDGET
        : undefined,
    );
  }

  async getEntity(
    projectRef: string,
    entityId: string,
    readSession?: { chatSessionHash: string; oauthClientId: string },
    options: {
      contentOffset?: number;
      dataJsonOffset?: number;
      maxChars?: number;
      expectedRevision?: string;
    } = {},
  ) {
    const project = await this.projects.resolve(projectRef);
    const row = await this.records.getEntity(project.id, entityId);
    if (!row) throw storyError('NOT_FOUND', 'Story entity was not found');
    const entityReadReceipt = readSession
      ? {
          chatSessionHash: readSession.chatSessionHash,
          oauthClientId: readSession.oauthClientId,
          baseVersionId: row.version.id,
          baseOwnerRevision: row.entity.sync_revision,
          sourcePath: sourcePath(row.entity.metadata_json),
        }
      : {};
    await this.projects.auditGpt(
      project.id,
      'story.gpt.entity.read',
      'ENTITY',
      row.entity.id,
      entityReadReceipt,
    );
    const visible = visibleStoryMarkdown(row.version.content_md);
    const contentRevision = `${row.version.id}:${row.entity.sync_revision}`;
    if (
      options.contentOffset !== undefined &&
      options.dataJsonOffset !== undefined
    ) {
      throw storyError(
        'VALIDATION_ERROR',
        'Read entity Markdown and structured data in separate page requests',
      );
    }
    const jsonPage = options.dataJsonOffset !== undefined;
    const paged = jsonPage || options.contentOffset !== undefined;
    const content = pageResourceMarkdown(
      jsonPage
        ? JSON.stringify(publicStoryData(row.version.data_json))
        : visible,
      {
        contentOffset: jsonPage
          ? options.dataJsonOffset
          : options.contentOffset,
        maxChars: options.maxChars ?? 8000,
        expectedRevision: options.expectedRevision,
      },
      8000,
      contentRevision,
    );
    return {
      id: row.entity.id,
      type: row.entity.entity_type,
      name: excerpt(row.entity.canonical_name, 240),
      slug: row.entity.slug,
      sourcePath: sourcePath(row.entity.metadata_json),
      tags: metadataTags(row.entity.metadata_json),
      status: row.version.status,
      authority: 'APPROVED_STATE',
      version: row.version.version_number,
      baseVersionId: row.version.id,
      baseOwnerRevision: row.entity.sync_revision,
      data: jsonPage
        ? undefined
        : compactStoryData(publicStoryData(row.version.data_json), 6000),
      dataTruncated:
        JSON.stringify(publicStoryData(row.version.data_json)).length > 6000,
      ...(jsonPage
        ? {
            contentMd: '',
            dataJsonPage: content.contentMd,
            dataJsonOffset: content.contentOffset,
            dataJsonTotalChars: content.contentTotalChars,
            nextDataJsonOffset: content.nextContentOffset,
            truncated: content.truncated,
          }
        : paged
          ? content
          : {
              contentMd: focusedMarkdownExcerpt(
                visible,
                [],
                options.maxChars ?? 8000,
              ),
              truncated: visible.trim().length > (options.maxChars ?? 8000),
            }),
      contentRevision,
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
      ...(readSession
        ? {
            readReceipt: {
              recorded: true,
              sessionScoped: true,
              ownerType: 'ENTITY',
              ownerId: row.entity.id,
              baseVersionId: row.version.id,
              baseOwnerRevision: row.entity.sync_revision,
              sourcePath: sourcePath(row.entity.metadata_json),
            },
          }
        : {}),
    };
  }

  private hasCurrentReadReceipt(
    receipts: StoryGptReadReceiptRow[],
    targetType: 'DOCUMENT' | 'ENTITY',
    targetId: string,
    baseVersionId: string,
    baseOwnerRevision: number | null,
  ): boolean {
    return receipts.some((receipt) => {
      if (
        receipt.story_target_type !== targetType ||
        receipt.story_target_id !== targetId
      )
        return false;
      const payload = receipt.payload_json ?? {};
      if (payload.baseVersionId !== baseVersionId) return false;
      if (baseOwnerRevision === null) return payload.baseOwnerRevision === null;
      return Number(payload.baseOwnerRevision) === baseOwnerRevision;
    });
  }

  // One-call view of the CURRENT outline lineage plus the manuscript index,
  // so callers do not page Story Graph search to reconstruct the tree.
  async getOutlineTree(projectRef: string, dto: GetOutlineTreeDto) {
    const project = await this.projects.resolve(projectRef);
    const outlineTypes = ['ARC_OUTLINE', 'CHAPTER_OUTLINE'];
    const documents = await this.records.listActiveDocuments(project.id, {
      documentTypes: outlineTypes,
      contentDocumentTypes: outlineTypes,
    });
    const currentRows = [
      ...currentApprovedArcOutlines(documents),
      ...selectCurrentChapterMapRows(documents),
    ];
    const outline = buildOutlineTree(currentRows, {
      rootStableId: dto.rootStableId,
      maxDepth: dto.maxDepth,
      includeSummaries: dto.includeSummaries,
      levels: dto.levels,
      outlineTypes: dto.outlineTypes,
    });
    // The chapter index can be long; return it only when asked for.
    const chapters =
      dto.includeChapters !== true
        ? null
        : buildChapterIndex(
            (
              await this.records.listActiveDocuments(project.id, {
                documentTypes: ['CHAPTER'],
                chapterPayload: 'METADATA',
              })
            ).map(({ document }) => document),
          );
    await this.projects.auditGpt(
      project.id,
      'story.gpt.outline.tree',
      'PROJECT',
      project.id,
      {
        rootStableId: dto.rootStableId ?? null,
        maxDepth: dto.maxDepth ?? null,
        levels: dto.levels ?? null,
        outlineTypes: dto.outlineTypes ?? null,
        nodeCount: outline.nodeCount,
        chapterCount: chapters?.length ?? null,
      },
    );
    return {
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
      outlines: currentRows.map(({ document, version }) => ({
        documentId: document.id,
        versionId: version.id,
        type: document.document_type,
        level: Number.isInteger(version.content_json?.resolutionLevel)
          ? version.content_json?.resolutionLevel
          : null,
        title: excerpt(document.title, 240),
        status: version.status,
      })),
      ...outline,
      ...(chapters ? { chapters, chapterCount: chapters.length } : {}),
      ...(outline.truncated
        ? {
            continuationHint:
              'Tree was limited; call again with rootStableId of a subtree or a smaller maxDepth.',
          }
        : {}),
    };
  }

  async getActiveOutline(
    projectRef: string,
    chapterId?: string,
    query?: string,
    maxChars?: number,
  ) {
    const project = await this.projects.resolve(projectRef);
    const documents = await this.records.listActiveDocuments(project.id, {
      chapterPayload: 'METADATA',
      contentDocumentTypes: ['ARC_OUTLINE'],
    });
    const row = selectCurrentOutline(documents);
    if (!row) {
      await this.projects.auditGpt(
        project.id,
        'story.gpt.outline.read',
        'PROJECT',
        project.id,
        { status: 'NO_CURRENT_OUTLINE' },
      );
      return null;
    }

    const targetChapter = storyChapterNumber(chapterId);
    const requestedLimit = boundedInt(maxChars, 8000, 1200, 16000);
    const visible = visibleStoryMarkdown(row.version.content_md, targetChapter);
    const outlineSufficiency = evaluateOutlineSufficiency(
      row,
      chapterId?.trim() || row.document.id,
    );
    const [updateWarnings, storedCanonRemaps, graphLinkState] =
      await Promise.all([
        this.records.listOutlineUpdateWarnings?.(
          project.id,
          row.document.id,
          row.version.id,
        ) ?? Promise.resolve([]),
        this.records.listOutlineCanonRemaps?.(row.version.id) ??
          Promise.resolve([]),
        this.resolveCurrentOutlineGraphLinks(
          project.id,
          row.version.content_json?.outlineUnits,
          documents,
        ),
      ]);
    const canonRemaps = [...storedCanonRemaps, ...graphLinkState.remaps];
    await this.projects.auditGpt(
      project.id,
      'story.gpt.outline.read',
      'DOCUMENT',
      row.document.id,
      {
        chapterId: chapterId ?? null,
        query: query?.trim() || null,
        maxChars: requestedLimit,
        outlineDepth: outlineSufficiency.depth,
        readyForChapterMap: outlineSufficiency.readyForChapterMap,
      },
    );
    return fitMarkdownActionResponse(requestedLimit, (appliedLimit) => ({
      id: row.document.id,
      type: row.document.document_type,
      title: excerpt(row.document.title, 240),
      sourcePath: boundedSourcePath(row.document.metadata_json),
      version: row.version.version_number,
      baseVersionId: row.version.id,
      baseOwnerRevision: row.document.sync_revision,
      status: row.version.status,
      resolutionLevel: row.version.content_json?.resolutionLevel ?? null,
      resolutionName: row.version.content_json?.resolutionName ?? null,
      plannedResolutionDepth:
        row.version.content_json?.plannedResolutionDepth ?? null,
      resolutionPolicyVersion:
        row.version.content_json?.resolutionPolicyVersion ?? null,
      outlineSufficiency,
      updateWarnings,
      canonRemaps,
      needsCanonReview:
        updateWarnings.length > 0 ||
        graphLinkState.issues.length > 0 ||
        canonRemaps.some(
          (remap: { needs_review?: boolean }) => remap.needs_review === true,
        ),
      graphLinkIssues: graphLinkState.issues,
      outlineUnits: structuredOutlineUnits(graphLinkState.outlineUnits),
      outlineUnitsCount: Array.isArray(row.version.content_json?.outlineUnits)
        ? row.version.content_json.outlineUnits.length
        : 0,
      outlineUnitsTruncated:
        Array.isArray(row.version.content_json?.outlineUnits) &&
        row.version.content_json.outlineUnits.length > 120,
      contentMd: focusedMarkdownExcerpt(
        visible,
        [chapterId, query],
        appliedLimit,
      ),
      truncated: visible.trim().length > appliedLimit,
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
    }));
  }

  private async resolveCurrentOutlineGraphLinks(
    projectId: string,
    value: unknown,
    documents: Awaited<
      ReturnType<StoryRecordsDataAccess['listActiveDocuments']>
    >,
  ) {
    if (!Array.isArray(value) || !this.graphPlanner?.resolveOutlineReferences) {
      return {
        outlineUnits: value,
        remaps: [] as Record<string, unknown>[],
        issues: [] as Record<string, unknown>[],
      };
    }
    const indexed = value.flatMap((candidate, unitIndex) => {
      if (
        !candidate ||
        typeof candidate !== 'object' ||
        Array.isArray(candidate)
      )
        return [];
      const unit = candidate as Record<string, unknown>;
      return Array.isArray(unit.references)
        ? unit.references.flatMap((reference, referenceIndex) => {
            if (
              !reference ||
              typeof reference !== 'object' ||
              Array.isArray(reference)
            )
              return [];
            return [
              {
                unitIndex,
                referenceIndex,
                reference: reference as Record<string, unknown>,
              },
            ];
          })
        : [];
    });
    if (!indexed.length) {
      return {
        outlineUnits: value,
        remaps: [] as Record<string, unknown>[],
        issues: [] as Record<string, unknown>[],
      };
    }
    const entities = await this.records.listActiveEntities(projectId);
    const resolved = await this.graphPlanner.resolveOutlineReferences(
      projectId,
      {
        references: indexed.map((item) => item.reference),
        documents,
        entities,
      },
    );
    if (resolved.issues.length) {
      return {
        outlineUnits: value,
        remaps: [] as Record<string, unknown>[],
        issues: resolved.issues.map((issue) => ({
          ...issue,
          needsReview: true,
        })),
      };
    }
    let cursor = 0;
    const remaps: Record<string, unknown>[] = [];
    const outlineUnits = value.map((candidate) => {
      if (
        !candidate ||
        typeof candidate !== 'object' ||
        Array.isArray(candidate)
      )
        return candidate;
      const unit = candidate as Record<string, unknown>;
      const sourceReferences = Array.isArray(unit.references)
        ? unit.references
        : [];
      const references = sourceReferences.map((reference) => {
        const effective = resolved.references[cursor++];
        const original =
          reference &&
          typeof reference === 'object' &&
          !Array.isArray(reference)
            ? (reference as Record<string, unknown>)
            : {};
        const originalNodeId =
          typeof original.graphNodeId === 'string'
            ? original.graphNodeId
            : typeof original.id === 'string'
              ? original.id
              : null;
        if (
          effective &&
          originalNodeId &&
          originalNodeId !== effective.graphNodeId
        ) {
          remaps.push({
            original_graph_node_id: originalNodeId,
            effective_graph_node_id: effective.graphNodeId,
            owner_id: effective.ownerId ?? null,
            verification: 'OWNER_STABLE_GRAPH_REMAP',
            needs_review: false,
          });
        }
        return effective ?? original;
      });
      return sourceReferences.length ? { ...unit, references } : unit;
    });
    return { outlineUnits, remaps, issues: [] as Record<string, unknown>[] };
  }

  async getOutlineRefinementChildren(
    projectRef: string,
    parentDocumentId: string,
    parentVersionId: string,
    parentStableId: string,
    includeStale = false,
  ) {
    const project = await this.projects.resolve(projectRef);
    const stableId = parentStableId.trim();
    if (!stableId || stableId.length > 160) {
      throw storyError(
        'VALIDATION_ERROR',
        'parentStableId must be 1–160 characters',
      );
    }
    // Children are read by NODE identity: resolve the parent to its current
    // active version first. A caller-supplied parentVersionId is accepted
    // for backward compatibility but never trusted for the lookup — a
    // proposal-snapshot id (contentVersionId) matches no live edge.
    const current = await this.records.getDocument(
      project.id,
      parentDocumentId,
    );
    const effectiveVersionId = current?.version.id ?? parentVersionId;
    const children = await this.records.listOutlineRefinementChildren({
      projectId: project.id,
      parentDocumentId,
      parentVersionId: effectiveVersionId,
      parentStableId: stableId,
      includeStale,
    });
    await this.projects.auditGpt(
      project.id,
      'story.gpt.outline.refinement.read',
      'DOCUMENT',
      parentDocumentId,
      {
        parentVersionId: effectiveVersionId,
        parentStableId: stableId,
        includeStale,
        resultCount: children.length,
      },
    );
    return {
      projectId: project.id,
      parent: {
        outlineId: parentDocumentId,
        versionId: effectiveVersionId,
        stableId,
      },
      children,
      truncated: children.length === 200,
      limit: 200,
    };
  }

  async getRecentManuscript(
    projectRef: string,
    limit = 2,
    chapterId?: string,
    maxChars?: number,
  ) {
    const project = await this.projects.resolve(projectRef);
    const owners = await this.records.listChapterOwners(project.id);
    const targetChapter = storyChapterNumber(chapterId);
    const resultLimit = boundedInt(limit, 2, 1, 3);
    const contentLimit = boundedInt(maxChars, 5000, 1200, 12000);
    const selected = owners
      .filter((owner) => {
        const number = chapterNumber(owner.metadata_json);
        return number > 0 && (targetChapter === null || number < targetChapter);
      })
      .sort(
        (a, b) =>
          chapterNumber(b.metadata_json) - chapterNumber(a.metadata_json) ||
          a.id.localeCompare(b.id),
      );
    if (
      selected.some(
        (owner, index) =>
          index > 0 &&
          chapterNumber(selected[index - 1].metadata_json) ===
            chapterNumber(owner.metadata_json),
      )
    ) {
      throw storyError(
        'VERSION_CONFLICT',
        'Multiple Cloud chapter owners match the same chapter number',
      );
    }
    const rows: Array<
      NonNullable<
        Awaited<ReturnType<StoryRecordsDataAccess['getCreativeChapter']>>
      >
    > = [];
    for (const owner of selected) {
      if (rows.length >= resultLimit) break;
      const row = await this.records.getCreativeChapter(project.id, owner.id);
      if (row) rows.push(row);
    }

    await this.projects.auditGpt(
      project.id,
      'story.gpt.manuscript.read',
      'PROJECT',
      project.id,
      {
        resultCount: rows.length,
        chapterId: chapterId ?? null,
        maxChars: contentLimit,
      },
    );
    return {
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
      chapters: rows.map(({ document, version, source }) => {
        const visible = visibleStoryMarkdown(version.content_md, targetChapter);
        return {
          id: document.id,
          slug: document.slug,
          title: excerpt(document.title, 240),
          sourcePath: sourcePath(document.metadata_json),
          chapterNumber: chapterNumber(document.metadata_json),
          version: version.version_number,
          baseVersionId: version.id,
          baseOwnerRevision: documentProposalOwnerRevision(
            document,
            version.id,
          ),
          status: version.status,
          sourceBranch: source.branch,
          sourceVersionKind: source.sourceVersionKind,
          provisional: source.provisional,
          contentMd: focusedMarkdownExcerpt(
            visible,
            [chapterId],
            contentLimit,
            'tail',
          ),
          truncated: visible.trim().length > contentLimit,
        };
      }),
    };
  }

  /**
   * Lightweight CURRENT outline/chapter-map summary for the Studio Home screen.
   * Read-only, no GPT audit, no world-state convergence, no prose: counts and outline depth only.
   */
  async getAuthorHomeProgress(projectId: string) {
    const documents = await this.records.listActiveDocuments(projectId, {
      chapterPayload: 'NO_MARKDOWN',
      contentDocumentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
    const usableDocuments = documents.filter(isUsableStoryDocument);
    const activeOutline = selectCurrentOutline(usableDocuments);
    const sufficiency = evaluateOutlineSufficiency(
      activeOutline,
      activeOutline?.document.id ?? 'story',
    );
    const chapterMapRows = selectCurrentChapterMapRows(usableDocuments);
    // Count the chapters that actually exist, not the numbers listed in
    // the CURRENT chapter map: a story can hold many written chapters
    // while no current map covers them (legacy/imported manuscripts, or
    // an outline reset), and gating on the map reported "no chapters"
    // for such a story. The map size is reported separately below.
    // Distinct chapter numbers, so duplicate documents for one chapter
    // count once; unnumbered chapter documents count individually.
    const countChapters = (rows: typeof usableDocuments): number => {
      const numbered = new Set<number>();
      let unnumbered = 0;
      for (const { document } of rows) {
        const number = chapterNumber(document.metadata_json);
        if (number > 0) numbered.add(number);
        else unnumbered += 1;
      }
      return numbered.size + unnumbered;
    };
    const chapters = usableDocuments.filter(
      ({ document }) => document.document_type === 'CHAPTER',
    );
    const approvedChapters = chapters.filter(({ document, version }) =>
      isCurrentApprovedChapterManuscript(document, version),
    );
    return {
      scope: 'CURRENT' as const,
      outline: activeOutline
        ? {
            id: activeOutline.document.id,
            title: activeOutline.document.title,
            depth: sufficiency.depth,
            status: activeOutline.version.status,
            version: activeOutline.version.version_number,
            readyForChapterMap: sufficiency.readyForChapterMap,
            gapCount: sufficiency.missingResolution.length,
          }
        : null,
      chapterMapCount: chapterMapRows.length,
      chapterCount: countChapters(chapters),
      approvedChapterCount: countChapters(approvedChapters),
    };
  }

  async getProgress(projectRef: string) {
    const project = await this.projects.resolve(projectRef);
    const documents = await this.records.listActiveDocuments(project.id, {
      chapterPayload: 'NO_MARKDOWN',
      contentDocumentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE', 'THREAD'],
    });
    const usableDocuments = documents.filter(isUsableStoryDocument);
    const activeOutline = selectCurrentOutline(usableDocuments);
    // Historical/filtered outline records are evidence of work, not CURRENT authority.
    // An absent CURRENT outline does not prove that L1/L2 were never completed.
    const observedOutlineRows = documents.filter(
      ({ document }) => document.document_type === 'ARC_OUTLINE',
    );
    const observedApprovedOutlineLevels = [
      ...new Set(
        observedOutlineRows
          .filter(({ version }) => version.status === 'APPROVED')
          .map(({ version }) => Number(version.content_json?.resolutionLevel))
          .filter(
            (level) => Number.isInteger(level) && level >= 1 && level <= 7,
          ),
      ),
    ].sort((a, b) => a - b);
    const outlineSufficiency = evaluateOutlineSufficiency(
      activeOutline,
      activeOutline?.document.id ?? 'story',
    );
    const currentMapRows = selectCurrentChapterMapRows(usableDocuments);
    const currentMapIds = new Set(
      currentMapRows.map(({ document }) => document.id),
    );
    const currentNumbers = currentChapterNumbers(usableDocuments);
    const approvedManuscriptsOutsideCurrentMap = documents.filter(
      ({ document, version }) =>
        document.document_type === 'CHAPTER' &&
        isCurrentApprovedChapterManuscript(document, version) &&
        !currentNumbers.has(chapterNumber(document.metadata_json)),
    ).length;
    const currentDocuments = usableDocuments.filter(({ document }) => {
      if (document.document_type === 'CHAPTER') {
        return currentNumbers.has(chapterNumber(document.metadata_json));
      }
      if (document.document_type === 'CHAPTER_OUTLINE') {
        return currentMapIds.has(document.id);
      }
      return true;
    });
    const chapters = currentDocuments
      .filter(({ document }) => document.document_type === 'CHAPTER')
      .sort(
        (a, b) =>
          chapterNumber(b.document.metadata_json) -
          chapterNumber(a.document.metadata_json),
      );
    const approvedChapters = chapters.filter(({ document, version }) =>
      isCurrentApprovedChapterManuscript(document, version),
    );
    const latest = approvedChapters[0] ?? null;
    const creativeOwners = (await this.records.listChapterOwners(project.id))
      .filter(
        (owner) =>
          (owner.current_public_version_id ||
            owner.current_edit_version_id ||
            owner.current_raw_version_id ||
            owner.current_active_version_id ||
            owner.current_approved_version_id) &&
          chapterNumber(owner.metadata_json) > 0,
      )
      .sort(
        (a, b) =>
          chapterNumber(b.metadata_json) - chapterNumber(a.metadata_json),
      );
    let latestCreative: Awaited<
      ReturnType<StoryRecordsDataAccess['getCreativeChapter']>
    > = null;
    for (const owner of creativeOwners) {
      latestCreative = await this.records.getCreativeChapter(
        project.id,
        owner.id,
        false,
      );
      if (latestCreative) break;
    }
    const convergence = await this.worldState.convergence(
      project.id,
      currentDocuments,
    );
    const openThreads = currentDocuments
      .filter(({ document }) => document.document_type === 'THREAD')
      .slice(0, 12)
      .map(({ document, version }) => ({
        id: document.id,
        title: document.title,
        excerpt: excerpt(visibleStoryMarkdown(version.content_md), 500),
      }));

    const byType = currentDocuments.reduce<Record<string, number>>(
      (counts, row) => {
        const type = row.document.document_type;
        counts[type] = (counts[type] ?? 0) + 1;
        return counts;
      },
      {},
    );
    const latestNumber = latest
      ? chapterNumber(latest.document.metadata_json)
      : -1;
    const latestCreativeNumber = latestCreative
      ? chapterNumber(latestCreative.document.metadata_json)
      : -1;

    await this.projects.auditGpt(
      project.id,
      'story.gpt.progress.read',
      'PROJECT',
      project.id,
      {
        latestApprovedChapter: latestNumber >= 0 ? latestNumber : null,
        activeChapterCount: chapters.length,
        approvedChapterCount: approvedChapters.length,
        worldStateConverged: convergence.converged,
        worldStateSettledThroughChapter: convergence.settledThroughChapter,
        outlineReadyForChapterMap: outlineSufficiency.readyForChapterMap,
      },
    );

    return {
      knowledgeVersion: formatKnowledgeVersion(
        project.active_knowledge_version,
      ),
      project: { id: project.id, slug: project.slug, name: project.name },
      latestApprovedChapter: latest
        ? {
            id: latest.document.id,
            slug: latest.document.slug,
            title: latest.document.title,
            chapterNumber: latestNumber,
            version: latest.version.version_number,
            status: latest.version.status,
          }
        : null,
      latestCreativeChapter: latestCreative
        ? {
            id: latestCreative.document.id,
            chapterNumber: latestCreativeNumber,
            title: latestCreative.document.title,
            versionId: latestCreative.version.id,
            sourceBranch: latestCreative.source.branch,
            provisional: latestCreative.source.provisional,
          }
        : null,
      nextSuggestedChapterNumber:
        Math.max(latestCreativeNumber, latestNumber) >= 0
          ? Math.max(latestCreativeNumber, latestNumber) + 1
          : null,
      chapterization:
        currentNumbers.size > 0
          ? {
              level: 'CURRENT',
              status: 'CHAPTERIZED',
              chapterCount: currentNumbers.size,
            }
          : {
              level: 'LV0',
              status: 'UNCHAPTERIZED',
              chapterCount: 0,
            },
      chapterProgress: {
        active: chapters.length,
        approvedOrPublished: approvedChapters.length,
      },
      progressScope: {
        outline: 'CURRENT_PROJECTION_ONLY',
        chapters: 'CURRENT_CHAPTER_MAP_ONLY',
        historicalCompletion: 'NOT_DETERMINED',
      },
      outlineHistoryEvidence: {
        observedOutlineRecordCount: observedOutlineRows.length,
        observedApprovedSemanticLevels: observedApprovedOutlineLevels,
        // Readable records may omit archived/deleted versions: never infer an all-time total.
        allTimeHistoryComplete: false,
      },
      manuscriptHistoryEvidence: {
        observedApprovedOutsideCurrentMap: approvedManuscriptsOutsideCurrentMap,
        allTimeHistoryComplete: false,
      },
      worldStateProgress: {
        ...convergence,
        gate: 'DIAGNOSTIC',
        authorPolicy: 'WARN_ONLY',
        authorDirectWritingBlocked: false,
      },
      activeOutline: activeOutline
        ? {
            id: activeOutline.document.id,
            title: activeOutline.document.title,
            type: activeOutline.document.document_type,
            version: activeOutline.version.version_number,
            status: activeOutline.version.status,
          }
        : null,
      outlineSufficiency,
      openThreads,
      documentCountsByType: byType,
      note:
        currentNumbers.size === 0
          ? 'LV0 — UNCHAPTERIZED in the CURRENT chapter map only. Historical outline/chapter completion is not determined here; a null activeOutline does NOT mean L1/L2 were never completed. Check earlier outline records before reporting total writing progress.'
          : convergence.converged
            ? 'Progress reflects only CURRENT chapter-map/manuscript state, not all-time writing progress. Pending proposals are not completed prose.'
            : 'Derived world state trails the selected chapter source. Continue RAW writing with provisional continuity and review downstream projections when PUBLIC changes.',
    };
  }
}

function structuredOutlineUnits(value: unknown) {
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
          ? {
              references: compactOutlineReferences(unit.references),
              referenceCount: unit.references.length,
            }
          : {}),
      },
    ];
  });
}

// A cut JSON excerpt cannot be parsed; point to the paged JSON read instead.
function outlineContentJsonPreview(value: unknown) {
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length <= 8000) return value;
  const json =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  return {
    truncated: true,
    readWith: 'getStoryDocument(contentJsonOffset=0)',
    contentJsonTotalChars: serialized.length,
    ...(Number.isInteger(json.resolutionLevel)
      ? { resolutionLevel: json.resolutionLevel }
      : {}),
    ...(Array.isArray(json.outlineUnits)
      ? { outlineUnitCount: json.outlineUnits.length }
      : {}),
  };
}

const OUTLINE_REFERENCE_ID_FIELDS = [
  'type',
  'graphNodeId',
  'ownerId',
  'sourcePath',
  'resourceId',
  'id',
] as const;

// A cut JSON excerpt of references is unusable; keep each reference's role and
// exact identifiers. Full reference objects stay readable via contentJsonOffset.
function compactOutlineReferences(references: unknown[]) {
  return references.slice(0, 20).flatMap((candidate) => {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate))
      return [];
    const reference = candidate as Record<string, unknown>;
    const compact: Record<string, string> = {};
    for (const field of OUTLINE_REFERENCE_ID_FIELDS) {
      const value = reference[field];
      if (typeof value === 'string' && value) compact[field] = value;
    }
    return [compact];
  });
}

function unavailableGraphPlan(): StoryGraphReadPlan {
  return {
    policyVersion: 1,
    status: 'GRAPH_UNAVAILABLE',
    graphSnapshotId: null,
    graphKnowledgeVersion: null,
    anchorNodeIds: [],
    requiredEdgeIds: [],
    primaryOwners: [],
    primaryResources: [],
    requiredOwners: [],
    requiredResources: [],
    recommendedOwners: [],
    unresolvedRequiredSourcePaths: [],
    deferredNodeCount: 0,
    coverageComplete: false,
  };
}

const CHAPTER_PAGE_MAX_CHARS = 64_000;

const OUTLINE_SCOPE_STOP_WORDS = new Set([
  'and',
  'the',
  'for',
  'from',
  'with',
  'general',
  'outline',
  'discovery',
  'current',
  'story',
  'dan',
  'y',
  'truyen',
  'tuyen',
  'nhanh',
  'scope',
  'refine',
  'first',
  'major',
  'arc',
  'level',
  'node',
  'branch',
]);

function outlineScopeTokens(value: string): string[] {
  return [
    ...new Set(
      value
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/[đĐ]/gu, 'd')
        .toLocaleLowerCase('en-US')
        .match(/[\p{L}\p{N}]{3,}/gu) ?? [],
    ),
  ].filter((token) => !OUTLINE_SCOPE_STOP_WORDS.has(token));
}

function scopedOutlineAnchorStableIds(units: unknown, scope: string): string[] {
  if (!Array.isArray(units)) return [];
  const queryTokens = outlineScopeTokens(scope);
  if (queryTokens.length < 2) return [];

  const queryPhrase = queryTokens.join(' ');
  const candidates = units.flatMap((candidate, index) => {
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      Array.isArray(candidate)
    ) {
      return [];
    }
    const unit = candidate as Record<string, unknown>;
    const stableId =
      typeof unit.stableId === 'string' ? unit.stableId.trim() : '';
    if (!stableId) return [];
    const title = typeof unit.title === 'string' ? unit.title.trim() : '';
    const titleTokens = new Set(outlineScopeTokens(title));
    const titleOverlap = queryTokens.filter((token) =>
      titleTokens.has(token),
    ).length;
    const normalizedTitle = outlineScopeTokens(title).join(' ');
    const exactTitleMatch =
      normalizedTitle.length > 0 &&
      (queryPhrase.includes(normalizedTitle) ||
        normalizedTitle.includes(queryPhrase));
    return [
      {
        stableId,
        exactTitleMatch,
        titleOverlap,
        score: (exactTitleMatch ? 100 : 0) + titleOverlap * 4,
        order:
          typeof unit.order === 'number' && Number.isFinite(unit.order)
            ? unit.order
            : index + 1,
      },
    ];
  });

  // A clear title match is authoritative; summary text can mention other
  // branches and must never pull those branches into the current read scope.
  const exactMatches = candidates.filter((row) => row.exactTitleMatch);
  const selected = exactMatches.length
    ? exactMatches
    : candidates.filter(
        (row) =>
          row.titleOverlap >= Math.max(2, Math.ceil(queryTokens.length * 0.6)),
      );

  return selected
    .sort((left, right) => right.score - left.score || left.order - right.order)
    .slice(0, 2)
    .map((row) => row.stableId);
}
