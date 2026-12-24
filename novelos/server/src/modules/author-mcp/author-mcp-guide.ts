import {
  OUTLINE_PROPOSAL_NOTE,
  PAYLOAD_FIELDS,
  authorCreativeDirectionSchema,
  chapterWorldDeltaSchema,
  proseReviewSchema,
} from '@server/root/modules/author-mcp/author-mcp-input-schemas';
import { RULE_WAIVER_PERMISSION } from '@server/root/modules/author-mcp/author-mcp-rule-waiver';

// Task guidance returned on demand instead of being repeated in every tool
// description. Topic text reuses the schema descriptions so the two never drift.

const describe = (schema: { description?: string }) => schema.description ?? '';

export const GUIDE_TOPICS = {
  'outline-lineage': [
    OUTLINE_PROPOSAL_NOTE,
    `refinesFrom: ${describe(PAYLOAD_FIELDS.contentJson.unwrap().shape.refinesFrom)}`,
    `outlineUnits: ${describe(PAYLOAD_FIELDS.outlineUnits)}`,
    'Find parents with getOutlineTree(levels=[k-1]); each node returns documentId, versionId and stableId for refinesFrom.',
  ],
  'outline-depth': [
    `resolutionLevel: ${describe(PAYLOAD_FIELDS.resolutionLevel)}`,
    `plannedResolutionDepth: ${describe(PAYLOAD_FIELDS.contentJson.unwrap().shape.plannedResolutionDepth)}`,
    `outlineSufficiency: ${describe(PAYLOAD_FIELDS.contentJson.unwrap().shape.outlineSufficiency)}`,
    `majorEventVerifications: ${describe(PAYLOAD_FIELDS.contentJson.unwrap().shape.majorEventVerifications)}`,
  ],
  'chapter-write': [
    'Call prepareChapterWrite, read every skill in checklist.requiredSkills with getStorySkill, then save with createChapterDraft (new chapter) or createRevision (existing chapter).',
    'Chapter block (khối văn): size = chapters you reliably remember minus 10-20; count per block and, at block end, consolidate the graph (timeline/world state, prose-evidenced entities/relations/threads, verified links, projections) before writing the next block. Per-chapter settle/link is never deferred to block end. Context budget: graph/timeline/projections are long-term memory instead of dozens of verbatim chapters — query state, relations, open threads there; read only near prose and exact owners needed. Start ~10 nearest chapters verbatim when context allows (full N-1 mandatory floor; shrink only when tight, never below); deep-read further, sometimes the whole block, along graph pointers for long open threads, long-absent characters, or emotion/foreshadowing from the block start. After reading, summarize working state (resources, cultivation/injuries, place/time, relations, who knows which secret, open threads, unfinished emotion, voice/rhythm), then drop settled graph-requeryable detail, closed scenes, irrelevant characters to reserve budget for motif/idea/canon; never drop unsettled/prose-only unconsolidated detail — keep or settle first. Motif/idea only after that compression, for a concrete creative gap. Detail: novelos-chapter-continuity reference chapter-block-graph.md.',
    `worldDelta: ${describe(chapterWorldDeltaSchema)}`,
    `proseReview: ${describe(proseReviewSchema)}`,
    `outlineLineage: ${describe(PAYLOAD_FIELDS.outlineLineage)}`,
    `authorDirection: ${describe(authorCreativeDirectionSchema)}`,
  ],
  'rule-waiver': [
    'Satisfy every NovelOS rule you can. A save that breaks a waivable rule returns AUTHOR_CONFIRMATION_REQUIRED and nothing is written.',
    `Ask the author once whether to skip NovelOS rules for this session. Yes: call grant_author_action_permission with permission ${RULE_WAIVER_PERMISSION}, then retry; later saves record the skipped rules without asking again. No: read or search the exact owners, or create the missing outline or canon proposal, until the rule holds.`,
    'Chapter saves under a waiver become author-directed RAW versions that the author must approve personally.',
    'Never waivable: permissions and grants, base/knowledge version checks, verbatim evidence, project access, protected internals and finalize_author_response.',
  ],
  review: [
    'listPendingReviews → getPendingReview (current expectedBaseVersionId) → approveReview or rejectReview.',
    'approveReview needs a live review.approve grant for this project and chat session; if the author already granted it, do not ask again. It never mints a grant and does not publish.',
    'rejectReview needs review.reject; softDeleteStoryRecord needs story.soft_delete. A grant is permission, not an instruction to act.',
  ],
  'long-reads': [
    'getStoryDocument: start at contentOffset=0 and follow nextContentOffset until null; there is no read size cap; full content returns unless maxChars pages it. Pages after the first carry only id, version, revision and offsets; stop and restart if baseVersionId changes.',
    'Outline JSON: read with contentJsonOffset=0, follow nextContentJsonOffset, join contentJsonPage fragments, then parse.',
    'getIdea/getMotif/getStoryEntity: follow nextContentOffset and pass contentRevision as expectedRevision on continuation.',
  ],
} as const;

export type GuideTopic = keyof typeof GUIDE_TOPICS;

const CHAPTER_SAVE_FIELDS: Array<{ field: string; skippedBy: string }> = [
  {
    field: 'worldDelta (derived from the final prose)',
    skippedBy: 'WORLD_DELTA',
  },
  {
    field: 'proseReview (finalCritic and proseVersions)',
    skippedBy: 'CRITIC_REVISER',
  },
  {
    field: 'outlineLineage (stableIds from the approved chapter map)',
    skippedBy: 'OUTLINE',
  },
];

// Compact task checklist added to prepare* responses: what to read, what the
// save must contain, and whether skipping a rule still needs the author.
export function prepareChecklist(
  operation: 'prepareStoryContext' | 'prepareOutlineContext',
  payload: Record<string, unknown>,
  response: Record<string, unknown>,
  ruleWaiver: unknown,
) {
  const workflow = response.aiWorkflow as
    | { requiredSkillChecks?: Array<{ skillId: string; version: number }> }
    | undefined;
  const requiredSkills = (workflow?.requiredSkillChecks ?? []).map(
    ({ skillId, version }) => ({ skillId, version }),
  );
  const direction = payload.authorDirection as
    | { skippedSteps?: string[] }
    | undefined;
  const skipped = new Set(direction?.skippedSteps ?? []);
  const outlineTask =
    operation === 'prepareOutlineContext' ||
    /outline|chapter_map|chapter_list/iu.test(
      typeof payload.taskType === 'string' ? payload.taskType : '',
    );
  return {
    requiredSkills: skipped.has('SKILLS') ? [] : requiredSkills,
    saveWith: outlineTask
      ? [
          'outlineId, outlineType, resolutionLevel, title, contentMd, summary, knowledgeVersion, outlineUnits',
          'refinesFrom to the APPROVED parent at L(k-1) on every L2+ unit (getOutlineTree levels=[k-1])',
          'idempotencyKey',
        ]
      : [
          ...CHAPTER_SAVE_FIELDS.filter(
            ({ skippedBy }) => !skipped.has(skippedBy),
          ).map(({ field }) => field),
          'knowledgeVersion',
          'idempotencyKey',
          ...(skipped.size ? ['authorDirection (same skippedSteps)'] : []),
        ],
    ruleWaiver,
    guideTopics: outlineTask
      ? ['outline-lineage', 'outline-depth', 'rule-waiver']
      : ['chapter-write', 'long-reads', 'rule-waiver'],
    finalReply:
      'Finalize the reply that reports results with finalize_author_response.',
  };
}
