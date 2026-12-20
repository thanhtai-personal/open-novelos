import * as z from 'zod/v4';

// Input schemas for focused Author MCP tools. Each tool declares only the
// payload fields its operation reads, so tools/list no longer repeats every
// operation's parameters on every tool. Payload objects keep catchall so
// older clients that send extra fields still reach the server validators.

export const chapterWorldDeltaSchema = z
  .object({
    summary: z.string().min(1).max(6000),
    characters: z
      .array(
        z.object({
          name: z.string().min(1),
          relevance: z
            .enum([
              'appears',
              'state_changed_off_page',
              'plot_relevant_reference',
            ])
            .optional()
            .describe(
              'Optional classification: appears, state_changed_off_page, or plot_relevant_reference. Defaults to appearance-based inference when omitted.',
            ),
          evidence: z
            .array(z.string().min(1))
            .min(1)
            .max(12)
            .optional()
            .describe(
              'Optional 1–12 verbatim excerpts from the final contentMd proving the character state; every supplied excerpt must occur in the prose. Leave absent if no precise excerpt can be cited.',
            ),
          cultivation: z.string().optional(),
          location: z.string().optional(),
          condition: z.string().optional(),
          currentActivity: z.string().optional(),
          goal: z.string().optional(),
          stateSummary: z.string().optional(),
          relationships: z.array(z.string()).optional(),
          knownSecrets: z.array(z.string()).optional(),
        }),
      )
      .max(120),
    worldChanges: z.array(z.record(z.string(), z.unknown())).max(120),
    threads: z.array(z.record(z.string(), z.unknown())).max(120),
  })
  .describe(
    'Chapter-end world state extracted from the final contentMd: summary, character states, world changes, and open threads. The chapter checkpoint is the timeline unit; do not create a separate event list. A character requires name; relevance and evidence are optional. When supplied, evidence quotes must appear verbatim in final contentMd. Never invent evidence or omit the worldDelta object to evade validation.',
  );

export const proseReviewSchema = z
  .object({
    cycles: z
      .array(
        z.object({
          criticMode: z.literal('DIAGNOSE'),
          reviserMode: z.literal('REWRITE'),
          inputVersion: z.string().regex(/^V\d+$/u),
          outputVersion: z.string().regex(/^V\d+$/u),
          diagnosisSummary: z.string().min(1),
          rewriteApplied: z.literal(true),
        }),
      )
      .min(0),
    finalCritic: z
      .object({
        mode: z.literal('DIAGNOSE'),
        pass: z.boolean(),
        issues: z.array(z.string()),
        severity: z.string().optional(),
      })
      .optional(),
    proseVersions: z
      .array(z.string().min(1).max(900000))
      .min(1)
      .describe(
        'V0 initial prose, followed by one snapshot per actual rewrite. With zero rewrites supply [contentMd]; the final value must match contentMd.',
      ),
    criticalIssuesRemaining: z.array(z.string()).optional(),
    publicationReady: z.boolean().optional(),
  })
  .describe(
    'Real Critic diagnosis with zero or more actual rewrites. finalCritic is required for 0–2 rewrites; old 3-pass evidence remains supported. Never fabricate revisions.',
  );

export const authorCreativeDirectionSchema = z
  .object({
    mode: z.literal('AUTHOR_DIRECTED'),
    authorInstruction: z.string().min(1).max(1000),
    skippedSteps: z
      .array(
        z.enum([
          'SKILLS',
          'CANON_CONTEXT',
          'OUTLINE',
          'SCENE_PLAN',
          'WORLD_STATE',
          'CRITIC_REVISER',
          'WRITING_EVAL',
          'WORLD_DELTA',
        ]),
      )
      .min(1)
      .max(8),
  })
  .strict()
  .describe(
    'Use only when the author explicitly asks to skip named creative steps for this chapter. The result is a reviewable RAW with skipped checks disclosed; author approval remains separate.',
  );

export const creativeWorkflowStatusSchema = z.object({
  mode: z.enum(['STANDARD', 'AUTHOR_DIRECTED']),
  skippedSteps: z.array(z.string()),
  authorInstruction: z.string().optional(),
  authorInstructionSource: z.literal('MODEL_REPORTED').optional(),
  continuityStatus: z.enum(['UNVERIFIED', 'DELTA_SUBMITTED']),
  qualityStatus: z.enum(['UNREVIEWED', 'SELF_REPORTED_REVIEW']),
});

export const chapterOutlineLineageSchema = z
  .object({
    level1: z.array(z.string().min(1).max(160)).max(50).optional(),
    level2: z.array(z.string().min(1).max(160)).max(50).optional(),
    level3: z.array(z.string().min(1).max(160)).max(50).optional(),
    level4: z.array(z.string().min(1).max(160)).max(50).optional(),
    level5: z.array(z.string().min(1).max(160)).max(50).optional(),
    level6: z.array(z.string().min(1).max(160)).max(50).optional(),
    level7: z.array(z.string().min(1).max(160)).max(50).optional(),
  })
  .strict()
  .describe(
    'Optional chapter-to-outline lineage. Use stableIds from the exact outline nodes used by the chapter, grouped by semantic level; never guess or infer IDs from titles or graph depth.',
  );

export const reverseEvidenceSchema = z
  .array(
    z.object({
      chapterDocumentId: z.string().uuid(),
      originalVersionId: z.string().uuid(),
      excerpt: z.string().min(1).max(2000),
      claimKind: z.enum([
        'EXPLICIT_FACT',
        'CHARACTER_CLAIM',
        'INFERENCE',
        'CONTRADICTION',
      ]),
    }),
  )
  .max(20)
  .describe(
    'Optional import-first citations. Quote an exact passage from the immutable imported original version; claimKind describes interpretation, and no claim becomes canon until review.',
  );

export const nodeSkillProvenanceSchema = z
  .array(
    z
      .object({
        stableId: z.string().min(1).max(160),
        skillId: z.string().uuid(),
        version: z.number().int().positive(),
        usageStage: z.enum([
          'GENERATION',
          'REVISION',
          'CRITIQUE',
          'VALIDATION',
        ]),
        appliedReported: z.boolean().optional(),
      })
      .strict(),
  )
  .max(400)
  .describe(
    'Declare skill relevance separately for each outline unit stableId. A matching getStorySkill read in this conversation is recorded as LOADED; appliedReported is only the AI claim. The server never infers EXECUTED from either.',
  );

const scalar = z.union([z.string(), z.number(), z.boolean()]);

export const PAYLOAD_FIELDS = {
  action: z
    .enum([
      'status',
      'prepare',
      'complete',
      'listPendingReviews',
      'getPendingReview',
      'getPermissionStatus',
      'approveReview',
      'rejectReview',
      'revokeApproval',
      'revokeActionPermission',
    ])
    .optional(),
  reviewId: z.string().uuid().optional(),
  permission: z
    .enum(['review.reject', 'story.soft_delete', 'workflow.rule_waiver'])
    .optional(),
  reasonCode: z
    .enum([
      'CANON_CONFLICT',
      'VOICE_MISMATCH',
      'LOW_ATTRACTION',
      'OVERTECHNICAL',
      'PACING',
      'CHARACTER_OOC',
      'POV_ERROR',
      'REPETITION',
      'STRUCTURE_WEAK',
      'WRONG_DIRECTION',
      'RESOURCE_MISMATCH',
      'AUTHOR_DIRECTION_CHANGE',
      'OTHER',
    ])
    .optional(),
  reasonText: z.string().max(4000).optional(),
  reviewNote: z.string().max(4000).optional(),
  targetType: z.enum(['DOCUMENT', 'ENTITY', 'IDEA', 'SKILL']).optional(),
  targetId: z.string().uuid().optional(),
  expectedBaseVersionId: z.string().uuid().nullable().optional(),
  outlineId: z.string().min(1).max(160).optional(),
  chapters: z
    .array(
      z.object({
        sourceId: z.string().min(1).max(160),
        chapterNumber: z.number().int().min(1).max(999999),
        title: z.string().min(1).max(500),
        contentMd: z.string().max(2000000),
        sourcePath: z.string().min(1).max(2000).optional(),
      }),
    )
    .min(1)
    .max(100)
    .optional()
    .describe(
      'For importStoryChapters. Use a stable sourceId per original chapter and preserve the full unmodified prose. Rerun with the same sourceId to detect an unchanged import or a conflict.',
    ),
  outlineType: z.enum(['ARC_OUTLINE', 'CHAPTER_OUTLINE']).optional(),
  resolutionLevel: z
    .number()
    .int()
    .min(1)
    .max(7)
    .optional()
    .describe(
      'Required for type=createOutlineProposal. Adaptive semantic refinement level 1..N, with N capped at 7 and independent from graph depth. Choose only the depth the story actually needs; do not default N to 5.',
    ),
  inheritValidationManifestFrom: z
    .string()
    .uuid()
    .optional()
    .describe(
      'Optional version UUID from the same outline. Carries forward canon coverage and major-event verification, then rechecks every routing/owner snapshot against current Cloud state.',
    ),
  requestedResolutionLevel: z
    .number()
    .int()
    .min(1)
    .max(7)
    .optional()
    .describe(
      'Optional for type=prepareOutlineContext. Omit during discovery so AI can gather live evidence first; provide 1..7 only after AI has decided the semantic level for the current proposal. NovelOS does not choose outline depth.',
    ),
  anchorNodeIds: z
    .array(z.string().min(1).max(300))
    .max(2)
    .optional()
    .describe(
      'Optional exact Story Graph node IDs for the current 1-2-node outline batch. Use IDs returned by NovelOS; never guess them.',
    ),
  scope: z
    .string()
    .min(1)
    .max(1000)
    .optional()
    .describe(
      'Required for type=prepareOutlineContext. State the narrative scope being planned. Follow the returned gapResolution: retrieve its exact suggested sources first, classify stale/conflicting/author-intent gaps without silently choosing, and ask/create a minimal canon proposal only after search confirms no suitable owner exists.',
    ),
  query: z
    .string()
    .max(4000)
    .optional()
    .describe(
      'Required search phrase in payload.query for searchStorySkills/searchIdeas/searchMotifs/searchStoryKnowledge/searchStoryGraph; also optional for prepareOutlineContext. Never send a search query via query.page or request inventory pages merely to find one name.',
    ),
  page: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe(
      'For listSkills/listIdeas/listMotifs and searchStoryGraph: 1-based pagination page. Send in payload; old query.page remains accepted by list operations.',
    ),
  pageSize: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe(
      'For listSkills/listIdeas/listMotifs and searchStoryGraph: number of results per page (1..50). Return pagination.total/hasNext; request another page only as needed.',
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(30)
    .optional()
    .describe(
      'For search APIs that support a bounded result limit; searchStorySkills has a stricter server limit of 20.',
    ),
  statuses: z
    .array(z.string().max(80))
    .max(20)
    .optional()
    .describe(
      'Statuses filter for listSkills/listIdeas/listMotifs/searchStoryGraph; only values allowed by the operation will be accepted.',
    ),
  categories: z
    .array(z.string().max(80))
    .max(20)
    .optional()
    .describe(
      'Category filter for searchStorySkills, searchMotifs and resource list operations.',
    ),
  tags: z
    .array(z.string().max(120))
    .max(100)
    .optional()
    .describe(
      'Classification tags as dimension:value strings from the canon tag taxonomy (for example chang:U1+U4); or a tag filter for searchIdeas and resource list operations.',
    ),
  status: z
    .union([z.string().max(80), z.array(z.string().max(80)).max(20)])
    .optional()
    .describe(
      'Status filter: string for listStoryChapters (query.status); string array for searchIdeas (payload.status).',
    ),
  kinds: z
    .array(z.string().max(80))
    .max(20)
    .optional()
    .describe(
      'For searchStoryGraph only: filter node kinds in the current ACTIVE snapshot.',
    ),
  fields: z
    .array(z.enum(['skillProvenance', 'provenance', 'resourceType']))
    .max(3)
    .optional()
    .describe('For searchStoryGraph: extra per-node detail fields.'),
  verbose: z
    .boolean()
    .optional()
    .describe('For searchStoryGraph: return every node detail field.'),
  types: z
    .array(z.string().max(80))
    .max(20)
    .optional()
    .describe(
      'For searchStoryKnowledge only: types such as CANON, CHARACTER, OUTLINE, MANUSCRIPT.',
    ),
  sortBy: z
    .enum([
      'name',
      'title',
      'category',
      'status',
      'priority',
      'version',
      'updatedAt',
      'usageCount',
      'lastUsedAt',
    ])
    .optional()
    .describe(
      'Resource inventory sort field. Searching is relevance-first; do not use this to reorder retrieval.',
    ),
  sortOrder: z
    .enum(['asc', 'desc'])
    .optional()
    .describe(
      'Sort order for list operations. Stable database tie-breakers prevent page overlaps.',
    ),
  excludeRecentlyUsed: z
    .boolean()
    .optional()
    .describe(
      'For searchMotifs: exclude recently used motifs when appropriate.',
    ),
  outputLanguage: z
    .string()
    .max(24)
    .optional()
    .describe(
      'Optional outline output language override (for example vi or en); otherwise inferred from project and request.',
    ),
  conversationLanguage: z
    .string()
    .max(24)
    .optional()
    .describe('Current author conversation language, if known.'),
  authorLanguage: z
    .string()
    .max(24)
    .optional()
    .describe('Saved author language preference, if available.'),
  projectDefaultLanguage: z
    .string()
    .max(24)
    .optional()
    .describe('Project default language, if available.'),
  projectStyleProfile: z
    .string()
    .max(120)
    .optional()
    .describe(
      'Current project writing profile; this overrides generic style defaults.',
    ),
  targetDocumentType: z
    .enum(['ARC_OUTLINE', 'CHAPTER_OUTLINE'])
    .optional()
    .describe(
      'For createRevision, set when the target document is an outline.',
    ),
  povCharacterIds: z.array(z.string().min(1).max(120)).max(4).optional(),
  missingItems: z
    .array(z.string().min(1).max(300))
    .max(12)
    .optional()
    .describe(
      'Required for type=classifyStoryGap. State the exact unresolved facts or decisions after performing the relevant retrieval steps.',
    ),
  candidateSources: z
    .array(
      z.object({
        kind: z.enum(['DOCUMENT', 'ENTITY']),
        id: z.string().min(1).max(1000),
        sourcePath: z.string().max(1000).optional(),
        label: z.string().max(300).optional(),
      }),
    )
    .max(30)
    .optional()
    .describe(
      'Exact current owner candidates that still need reading; use sourcePath or IDs returned by NovelOS, never guessed values.',
    ),
  staleSources: z
    .array(
      z.object({
        kind: z.enum(['DOCUMENT', 'ENTITY']),
        id: z.string().min(1).max(1000),
        sourcePath: z.string().max(1000).optional(),
        label: z.string().max(300).optional(),
      }),
    )
    .max(30)
    .optional()
    .describe('Exact owners known to have changed since the previous read.'),
  conflicts: z
    .array(
      z.object({
        id: z.string().min(1).max(1000),
        label: z.string().min(1).max(300),
      }),
    )
    .max(10)
    .optional()
    .describe(
      'Two or more current owner records that disagree about the same fact. NovelOS will ask the author which authority governs.',
    ),
  searchCompleted: z
    .boolean()
    .optional()
    .describe(
      'Set true only after searchStoryKnowledge completed for the missing item.',
    ),
  suitableOwnerFound: z
    .boolean()
    .optional()
    .describe(
      'Set false only when completed retrieval/search found no suitable current owner.',
    ),
  authorIntentQuestion: z
    .string()
    .max(1200)
    .optional()
    .describe(
      'A single narrow question for a creative choice that no current canon source can answer.',
    ),
  title: z.string().min(1).max(300).optional(),
  sourcePath: z
    .string()
    .min(1)
    .max(1000)
    .optional()
    .describe(
      'Required for type=createCanonDocumentProposal. Choose an explicit relative canon/*.md path without empty, dot, or parent segments only after the author confirms a new owner and retrieval finds no existing owner. The server validates the complete path.',
    ),
  ownerScope: z.string().max(160).optional(),
  reason: z.string().min(1).max(4000).optional(),
  proposedContentMd: z.string().max(900000).optional(),
  proposedData: z.record(z.string(), z.unknown()).optional(),
  reverseEvidence: reverseEvidenceSchema.optional(),
  contentMd: z.string().max(900000).optional(),
  contentJson: z
    .object({
      plannedResolutionDepth: z
        .number()
        .int()
        .min(1)
        .max(7)
        .optional()
        .describe(
          'Planned adaptive outline depth N for this narrative scope. AI should estimate it from story span, cultivation/progression complexity, independently moving story lines, and pacing. N must be >= resolutionLevel and <= 7. The deepest required LN is determined by outline sufficiency, not hard-coded to L5.',
        ),
      outlineSufficiency: z
        .object({
          readyForChapterMap: z
            .boolean()
            .describe(
              'AI decision for this exact branch. May be true at any semantic depth L1-L7; never infer chapter readiness from the level number.',
            ),
          missingResolution: z.array(z.string().min(1).max(160)).max(24),
          reasoningSummary: z.string().min(1).max(4000),
          evaluatedBy: z.literal('AI').optional(),
        })
        .optional()
        .describe(
          'AI semantic sufficiency assessment for this exact outline branch using live NovelOS canon/context. Judge causality, motivation, pacing, state change, and chapter-packaging readiness from meaning, not keyword presence. Server-side rules only enforce objective integrity/version/canon guards. At L7, never request L8 or another semantic refinement pass; remaining partitioning must move into chapter-map construction once objective blockers are clear.',
        ),
      majorEventVerifications: z
        .array(
          z
            .object({
              name: z.string().min(1).max(300),
              verified: z.literal(true),
              ownerId: z.string().uuid().optional(),
              ownerDocumentId: z.string().uuid().optional(),
              ownerEntityId: z.string().uuid().optional(),
            })
            .catchall(z.unknown()),
        )
        .max(100)
        .optional()
        .describe(
          'For every major named event detected in contentMd, include one row with the exact event name, verified:true, and an exact current ownerId, ownerDocumentId, or ownerEntityId from a live Cloud read. Include each owner in canonCoverage snapshots. Never guess an owner; if none exists after search, ask the author before proposing new canon.',
        ),
      refinesFrom: z
        .array(
          z.object({
            outlineId: z.string().min(1).max(160),
            stableId: z.string().min(1).max(160),
            resolutionLevel: z.number().int().min(1).max(6).optional(),
            sourceVersionId: z.string().uuid().optional(),
          }),
        )
        .max(500)
        .optional()
        .describe(
          'Required for semantic outline proposals. ARC_OUTLINE L2-L7 references exact parents at the immediately previous resolution level (Lk→L(k−1)). Max-depth CHAPTER_OUTLINE packaging is the only same-level exception: when the selected CURRENT/APPROVED ARC source is L7, create the chapter map at L7 and reference exact L7 source units with that sourceOutlineVersionId; never invent L8. A link names the parent NODE (outlineId + stableId); the server always resolves it to the parent\'s current approved version. Do not pin a version in the link: a sourceVersionId, when supplied, is accepted for backward compatibility but ignored for resolution — the resolved version is recorded by the server for audit. Never infer lineage from title, parentId, sibling order, or graph depth.',
        ),
    })
    .catchall(z.unknown())
    .optional(),
  worldDelta: chapterWorldDeltaSchema
    .optional()
    .describe(
      'Required for a standard chapter draft/revision; derive it from the final prose. Character relevance/evidence are optional; supplied evidence quotes must appear verbatim in contentMd. Omit the worldDelta object only when the author explicitly skips WORLD_DELTA in authorDirection.',
    ),
  proseReview: proseReviewSchema
    .optional()
    .describe(
      'Required for a standard chapter draft/revision. Provide finalCritic diagnosis and actual prose snapshots, with rewriting only where findings justify it; omit only for explicit author skip.',
    ),
  authorDirection: authorCreativeDirectionSchema.optional(),
  outlineLineage: chapterOutlineLineageSchema
    .optional()
    .describe(
      'Required for a standard chapter draft. Use stableIds from the outline nodes in the current approved chapter map. Omit only when the author explicitly skips OUTLINE in authorDirection; never invent lineage.',
    ),
  outlineUnits: z
    .array(
      z
        .object({
          stableId: z
            .string()
            .min(1)
            .max(160)
            .describe(
              'Persistent identity within this ARC_OUTLINE. Preserve it when revising the same unit; never derive it from the title.',
            ),
          type: z
            .string()
            .min(1)
            .max(40)
            .describe(
              'Outline node subtype/resolution, such as spine, phase, arc, sequence, or chapter-map; this is not an edge kind.',
            ),
          title: z.string().min(1).max(300),
          summary: z.string().max(4000).optional(),
          parentId: z
            .string()
            .max(160)
            .nullable()
            .optional()
            .describe(
              'Null for a root, otherwise the stableId of another unit in this same ARC_OUTLINE. Never use a graph node ID, title, slug, or document ID.',
            ),
          order: z
            .number()
            .int()
            .positive()
            .describe(
              'One-based position, unique among units with the same parentId; NovelOS derives sibling sequence_next edges from this order.',
            ),
          references: z
            .array(
              z
                .object({
                  type: z.string().min(1),
                  id: z.string().min(1).optional(),
                  graphNodeId: z.string().min(1).optional(),
                  ownerId: z.string().min(1).optional(),
                  resourceId: z.string().min(1).optional(),
                  sourcePath: z.string().min(1).optional(),
                })
                .catchall(z.unknown())
                .describe(
                  'Required structured story relationship. type becomes the edge role. Prefer an exact current ownerId/sourcePath for canon and entities, or resourceId for a motif/idea/skill; NovelOS resolves it to the active graph node. id/graphNodeId may be used only when returned by NovelOS. Never guess an ID.',
                ),
            )
            .max(100)
            .optional(),
        })
        .catchall(z.unknown()),
    )
    .max(500)
    .optional()
    .describe(
      'Required for ARC_OUTLINE and every semantic L2-L7 outline so each level has real graph nodes. Read getActiveOutline first and preserve stableIds. ARC_OUTLINE refinement uses only the current APPROVED owner from L(k-1); pending/rejected/stale versions are invalid parents. The sole same-level exception is an L7 CHAPTER_OUTLINE packaging the exact CURRENT/APPROVED L7 ARC source via sourceOutlineVersionId; it must not invent L8. Each unit becomes an outline graph node; parentId derives outline_parent and sibling order derives sequence_next. references[].id must be an exact existing graph node id returned by NovelOS; if the target id is unavailable, omit the reference instead of guessing. Markdown is only the readable companion; do not send graph nodes or edges.',
    ),
  nodeSkillProvenance: nodeSkillProvenanceSchema.optional(),
  summary: z.string().max(4000).optional(),
  baseVersionId: z.string().uuid().nullable().optional(),
  baseOwnerRevision: z.number().int().positive().optional(),
  knowledgeVersion: z.string().max(80).optional(),
  // Fields read by operation DTOs that the shared schema only passed through.
  entityType: z.string().min(1).max(80).optional(),
  targetEntityId: z.string().min(1).max(160).optional(),
  canonicalName: z.string().min(1).max(300).optional(),
  usedResources: z.record(z.string(), z.unknown()).optional(),
  relatedIds: z.array(z.string().max(160)).max(50).optional(),
  chapterId: z.string().min(1).max(120).optional(),
  chapterNumber: z
    .number()
    .int()
    .min(1)
    .max(999999)
    .optional()
    .describe('For assignChapterNumber: the chapter number to give the owner.'),
  chapterVersionId: z.string().uuid().optional(),
  refreshExistingTimeline: z.boolean().optional().describe(
    'Set true only when the author explicitly asks to update the existing World Timeline for this exact chapter. Omit for normal build/backfill; existing checkpoints are never overwritten by default.',
  ),
  priority: z.string().max(40).optional(),
  origin: z.string().max(200).optional(),
  name: z.string().min(1).max(200).optional(),
  descriptionMd: z.string().max(200000).optional(),
  // Style Profile body for proposeProjectStyleUpdate.
  instructionMd: z.string().min(1).max(40000).optional(),
  category: z.string().max(80).optional(),
  applicableContexts: z.array(z.string().max(200)).max(30).optional(),
  avoidContexts: z.array(z.string().max(200)).max(30).optional(),
  note: z.string().max(4000).optional(),
  resourceFeedback: z
    .array(z.record(z.string(), z.unknown()))
    .max(50)
    .optional(),
  type: z
    .string()
    .max(80)
    .optional()
    .describe(
      'For dispatchGptTask: one GPT task type, for example PREPARE_WRITING_TOOLSET or GET_STORY_STYLE_CHUNK.',
    ),
  payload: z
    .record(z.string(), z.unknown())
    .optional()
    .describe('For dispatchGptTask: the task-specific payload.'),
  direction: z.enum(['CLOUD_TO_GITHUB', 'GITHUB_TO_CLOUD']).optional(),
  handoffId: z.string().uuid().optional(),
  commitSha: z.string().min(7).max(64).optional(),
  files: z.record(z.string(), z.unknown()).optional(),
  dryRun: z
    .boolean()
    .optional()
    .describe('Preview additions without writing; default executes.'),
  contentOffset: z.number().int().nonnegative().optional(),
  maxChars: z.number().int().min(1).max(16000).optional(),
  expectedRevision: z.string().min(1).optional(),
} as const;

type PayloadField = keyof typeof PAYLOAD_FIELDS;

type FocusedToolInput = {
  payload?: readonly PayloadField[];
  payloadDescription?: string;
  query?: Record<string, z.ZodType>;
  queryDescription?: string;
  pathParams?: Record<string, z.ZodType>;
  idempotencyKey?: boolean;
};

const DOCUMENT_PROPOSAL_NOTE =
  'Read the active owner first and pass both baseVersionId and baseOwnerRevision; the WORKING UUID stays stable across ordinary edits.';

const ENTITY_PROPOSAL_NOTE =
  'For an existing owner, read getStoryEntity first and pass targetEntityId plus its baseVersionId/baseOwnerRevision. For a character profile without an original source file, pass sourcePath under characters/*.md; the approved entity owner stores this source identity alongside its Markdown content. To create a new owner, omit targetEntityId; NovelOS derives its stable slug from canonicalName. Both paths create a pending review and do not activate or publish the owner.';

export const OUTLINE_PROPOSAL_NOTE =
  'Pass outlineId, outlineType, adaptive semantic resolutionLevel (1..7), title, contentMd, summary, knowledgeVersion, and structured outlineUnits. L1 is a root; ARC_OUTLINE L2-L7 uses a new outlineId and contentJson.refinesFrom to the current APPROVED immediately previous level L(k-1). AI evaluates each branch independently: a CHAPTER_OUTLINE may be created from any sufficiently resolved CURRENT/APPROVED L1-L6 branch at the next resolution level, or from L7 as packaging at resolutionLevel=7; always use exact sourceOutlineVersionId and exact current approved lineage. Never impose L3 as a minimum, force sibling branches to equal depth, or build on a pending proposal. Missing or unapproved lineage is refused with AUTHOR_CONFIRMATION_REQUIRED unless the author waived NovelOS rules for this session; never invent an approved parent or link. Level means narrative resolution, never graph nesting depth; NovelOS derives resolutionName. Keep refinesFrom cross-document and separate from outlineUnits[].parentId, which is only same-document hierarchy; sibling order derives sequence_next. References may use exact current ownerId/sourcePath; unresolved targets are not linked. Never infer lineage from title/order or send raw graph nodes/edges. ARC_OUTLINE must not contain chapter-shaped nodes; chapter mappings belong to CHAPTER_OUTLINE. Proposal creation does not update the active graph until review approval. If the author granted the current session approval permission, AI may approve the valid current proposal and continue; each approval still validates its review and base version.';

const OUTLINE_PROPOSAL_FIELDS = [
  'outlineId',
  'outlineType',
  'resolutionLevel',
  'title',
  'contentMd',
  'contentJson',
  'outlineUnits',
  'nodeSkillProvenance',
  'reverseEvidence',
  'inheritValidationManifestFrom',
  'summary',
  'baseVersionId',
  'baseOwnerRevision',
  'knowledgeVersion',
  'usedResources',
] as const;

const RESOURCE_LIST_FIELDS = [
  'page',
  'pageSize',
  'statuses',
  'categories',
  'tags',
  'sortBy',
  'sortOrder',
] as const;

// Legacy list callers send paging in query; payload is canonical.
const LEGACY_PAGE_QUERY = {
  page: z.number().int().min(1).optional(),
  pageSize: z.number().int().min(1).max(50).optional(),
};

const RESOURCE_PAGE_QUERY = {
  contentOffset: z.number().int().nonnegative().optional(),
  maxChars: z.number().int().min(1).max(16000).optional(),
  expectedRevision: z.string().min(1).optional(),
};

const LANGUAGE_FIELDS = [
  'outputLanguage',
  'conversationLanguage',
  'authorLanguage',
  'projectDefaultLanguage',
  'projectStyleProfile',
] as const;

export const FOCUSED_TOOL_INPUTS: Record<string, FocusedToolInput> = {
  prepareOutlineContext: {
    payload: [
      'requestedResolutionLevel',
      'scope',
      'query',
      'anchorNodeIds',
      'povCharacterIds',
      ...LANGUAGE_FIELDS,
    ],
  },
  classifyStoryGap: {
    payload: [
      'query',
      'missingItems',
      'candidateSources',
      'staleSources',
      'conflicts',
      'searchCompleted',
      'suitableOwnerFound',
      'authorIntentQuestion',
    ],
  },
  searchStoryKnowledge: { payload: ['query', 'chapterId', 'types', 'limit'] },
  searchStoryGraph: {
    payload: [
      'query',
      'kinds',
      'statuses',
      'page',
      'pageSize',
      'fields',
      'verbose',
    ],
  },
  completeStoryGraphLinks: { payload: ['dryRun'] },
  reconcileStoryGraph: {},
  getStoryProgress: {},
  listStoryChapters: {
    query: {
      ...LEGACY_PAGE_QUERY,
      status: z.string().max(80).optional(),
      sortOrder: z.enum(['asc', 'desc']).optional(),
    },
    queryDescription:
      'Paging and filters for listStoryChapters go in query, not payload.',
  },
  getActiveOutline: {
    query: {
      chapterId: z.string().min(1).max(120).optional(),
      query: z.string().max(4000).optional(),
      maxChars: z.number().int().positive().optional(),
    },
  },
  getOutlineRefinementChildren: {
    query: {
      parentDocumentId: z.string().uuid(),
      parentVersionId: z.string().uuid(),
      parentStableId: z.string().min(1).max(160),
      includeStale: z.boolean().optional(),
    },
    queryDescription:
      'parentDocumentId and parentVersionId are UUIDs from a NovelOS outline response; parentStableId comes from that exact version. includeStale=true is optional; default excludes stale/rejected/superseded edges. Returns direct children only; expand one node at a time.',
  },
  getRecentManuscript: {
    query: {
      limit: z.number().int().min(1).max(3).optional(),
      chapterId: z.string().min(1).max(120).optional(),
      maxChars: z.number().int().positive().optional(),
    },
  },
  importStoryChapters: { payload: ['chapters'] },
  assignChapterNumber: {
    payload: ['targetId', 'chapterNumber', 'dryRun'],
    payloadDescription:
      'targetId is the CHAPTER owner document id or its admin record ID (sync_id). chapterNumber is the number to give it. dryRun=true previews.',
  },
  createChapterDraft: {
    payload: [
      'chapterId',
      'title',
      'contentMd',
      'summary',
      'worldDelta',
      'proseReview',
      'authorDirection',
      'outlineLineage',
      'baseVersionId',
      'baseOwnerRevision',
      'knowledgeVersion',
      'usedResources',
      'relatedIds',
    ],
    idempotencyKey: true,
  },
  settleChapterWorldState: {
    payload: [
      'chapterId',
      'chapterVersionId',
      'knowledgeVersion',
      'worldDelta',
      'refreshExistingTimeline',
    ],
    idempotencyKey: true,
  },
  createOutlineProposal: {
    payload: OUTLINE_PROPOSAL_FIELDS,
    payloadDescription: OUTLINE_PROPOSAL_NOTE,
    idempotencyKey: true,
  },
  validateOutlineCandidate: {
    payload: OUTLINE_PROPOSAL_FIELDS,
    payloadDescription: OUTLINE_PROPOSAL_NOTE,
  },
  createEntityProposal: {
    payload: [
      'entityType',
      'sourcePath',
      'canonicalName',
      'reason',
      'proposedData',
      'reverseEvidence',
      'proposedContentMd',
      'baseVersionId',
      'baseOwnerRevision',
      'knowledgeVersion',
      'tags',
      'usedResources',
    ],
    payloadDescription: ENTITY_PROPOSAL_NOTE,
    idempotencyKey: true,
  },
  createIdea: {
    payload: [
      'title',
      'summary',
      'contentMd',
      'priority',
      'tags',
      'origin',
      'usedResources',
    ],
    idempotencyKey: true,
  },
  createMotifProposal: {
    payload: [
      'name',
      'summary',
      'descriptionMd',
      'category',
      'tags',
      'applicableContexts',
      'avoidContexts',
    ],
    idempotencyKey: true,
  },
  createProjectMotif: {
    payload: [
      'name',
      'summary',
      'descriptionMd',
      'category',
      'tags',
      'applicableContexts',
      'avoidContexts',
    ],
    idempotencyKey: true,
  },
  searchStorySkills: { payload: ['query', 'categories', 'limit'] },
  listProjectStyles: { payload: RESOURCE_LIST_FIELDS, query: LEGACY_PAGE_QUERY },
  getProjectStyle: { pathParams: { styleId: z.string().uuid() } },
  selectProjectStyle: { pathParams: { styleId: z.string().uuid() } },
  proposeProjectStyleUpdate: {
    pathParams: { styleId: z.string().uuid() },
    payload: ['name', 'summary', 'instructionMd', 'tags'],
  },
  archiveProjectSkill: { pathParams: { skillId: z.string().uuid() } },
  requestProjectSkillPromotion: {
    pathParams: { skillId: z.string().uuid() },
    payload: ['note'],
  },
  listSkills: { payload: RESOURCE_LIST_FIELDS, query: LEGACY_PAGE_QUERY },
  getStorySkill: {
    pathParams: { skillId: z.string().min(1) },
    query: {
      referencePath: z.string().min(1).max(500).optional(),
      purpose: z.enum(['CREATIVE', 'ADMIN']).optional(),
    },
    queryDescription:
      'referencePath must be copied from the referencePaths list of this skill to read that file. purpose is CREATIVE by default (the load counts toward usageCount); pass ADMIN when loading for statistics, audit, or skill editing so the load does not count.',
  },
  dispatchGptTask: { payload: ['type', 'payload'] },
  searchIdeas: { payload: ['query', 'tags', 'status', 'limit'] },
  listIdeas: { payload: RESOURCE_LIST_FIELDS, query: LEGACY_PAGE_QUERY },
  getIdea: {
    pathParams: { ideaId: z.string().min(1) },
    query: RESOURCE_PAGE_QUERY,
    payload: ['contentOffset', 'maxChars', 'expectedRevision'],
  },
  searchMotifs: {
    payload: ['query', 'categories', 'excludeRecentlyUsed', 'limit'],
  },
  listMotifs: { payload: RESOURCE_LIST_FIELDS, query: LEGACY_PAGE_QUERY },
  getMotif: {
    pathParams: { motifId: z.string().min(1) },
    query: RESOURCE_PAGE_QUERY,
    payload: ['contentOffset', 'maxChars', 'expectedRevision'],
  },
  getGithubSyncStatus: {},
  prepareGithubSync: { payload: ['direction'] },
  completeGithubSync: { payload: ['handoffId', 'commitSha', 'files'] },
  listPendingReviews: {},
  getPendingReview: { payload: ['reviewId'] },
  approveReview: { payload: ['reviewId', 'expectedBaseVersionId'] },
  rejectReview: {
    payload: [
      'reviewId',
      'reasonCode',
      'reasonText',
      'reviewNote',
      'resourceFeedback',
    ],
  },
  revokeApprovalPermission: {},
  revokeAuthorActionPermission: { payload: ['permission'] },
  softDeleteStoryRecord: {
    payload: ['targetType', 'targetId', 'reason'],
    payloadDescription: 'Supply targetType, targetId, and reason.',
  },
};

export function focusedToolInputSchema(name: string, activityTracked: boolean) {
  const spec = FOCUSED_TOOL_INPUTS[name];
  if (!spec) throw new Error(`No input schema for Author MCP tool ${name}`);
  const shape: Record<string, z.ZodType> = { projectId: z.string().min(1) };
  if (spec.pathParams) shape.pathParams = z.object(spec.pathParams);
  if (spec.query) {
    const query = z.object(spec.query).catchall(scalar);
    shape.query = (
      spec.queryDescription ? query.describe(spec.queryDescription) : query
    ).optional();
  }
  if (spec.payload?.length) {
    const payload = z
      .object(
        Object.fromEntries(
          spec.payload.map((field) => [field, PAYLOAD_FIELDS[field]]),
        ),
      )
      .catchall(z.unknown());
    shape.payload = (
      spec.payloadDescription
        ? payload.describe(spec.payloadDescription)
        : payload
    ).optional();
  }
  if (spec.idempotencyKey)
    shape.idempotencyKey = z
      .string()
      .min(1)
      .max(200)
      .describe(
        'Unique key for this write; reuse it only to retry the same write.',
      );
  if (activityTracked) shape.activityId = z.string().uuid().optional();
  return shape;
}
