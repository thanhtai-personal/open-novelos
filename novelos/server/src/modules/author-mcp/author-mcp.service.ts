import { createHash } from 'node:crypto';
import { Injectable, Optional, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';
import { AuthorMcpOperationService } from '@server/root/modules/author-mcp/author-mcp-operation.service';
import type { OperationInput } from '@server/root/modules/author-mcp/author-mcp-operation.types';
import {
  AUTHOR_ACTIVITY_KINDS,
  AuthorMcpActivityDataAccess,
} from '@server/root/modules/author-mcp/author-mcp-activity.data-access';
import { buildAuthorHomeData } from '@server/root/modules/author-mcp/author-mcp-home.model';
import {
  authorActivitySchema,
  authorHomePresentationSchema,
  authorHubDataSectionSchema,
  authorHubProjectSchema,
} from '@server/root/modules/author-mcp/author-mcp-home.schemas';
import { buildOutlineWorkspaceData } from '@server/root/modules/author-mcp/author-mcp-outline-workspace';
import {
  buildChapterProposalContentPage,
  buildChapterWorkspaceData,
} from '@server/root/modules/author-mcp/author-mcp-chapter-workspace';
import { buildReviewWorkspaceData } from '@server/root/modules/author-mcp/author-mcp-review-workspace';
import {
  PROJECT_SKILL_CATEGORIES,
  PROJECT_SKILL_TASK_TYPES,
} from '@server/root/modules/story-workflow/dto/project-skill-indexing.dto';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import {
  projectTimelineProjectionNodes,
  type TimelineProjectionEdge,
  type TimelineProjectionNode,
} from '@server/root/modules/story-workflow/story-world-state-projection.util';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import {
  authorMcpAuthenticationRequiredResult,
  authorMcpSecuritySchemes,
} from '@server/root/modules/author-mcp/author-mcp-oauth';
import {
  AUTHOR_HUB_DATA_SECTIONS,
  AUTHOR_HUB_HTML,
  AUTHOR_HUB_RESOURCE_URI,
  buildAuthorHubProjectData,
  buildAuthorHubVietnameseProseSkills,
  type AuthorHubDataSection,
} from '@server/root/modules/author-mcp/author-mcp-author-hub-ui';
import {
  evaluateAuthorFacingResponse,
  findAuthorFacingResponseIssues,
  NOVELOS_AI_USE_POLICY,
} from '@server/root/modules/story-workflow/ai-protected-internals.policy';
import { StoryGraphReadDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';
import { StoryQueryGraphqlService } from '@server/root/modules/story-query-graphql/story-query-graphql.service';
import { canUseGraphqlRead } from '@server/root/modules/story-query-graphql/story-query-graphql.config';
import { resolveAuthorMcpChatSession } from '@server/root/modules/author-mcp/author-mcp-chat-session';
import { registerAuthorHubMcpPrompts } from '@server/root/modules/author-mcp/author-mcp-author-hub-mcp-prompts';
import {
  AUTHOR_MCP_SURFACES,
  buildAuthorSurfaceSelectionInstruction,
  getAuthorMcpSurface,
} from '@server/root/modules/author-mcp/author-mcp-surface-catalog';
import {
  withAuthorMcpTextMode,
  withStructuredContentText,
  type AuthorMcpTextMode,
} from '@server/root/modules/author-mcp/author-mcp-tool-result';
import {
  authorMcpToolErrorResult,
  withAuthorMcpToolErrors,
} from '@server/root/modules/author-mcp/author-mcp-tool-error';
import {
  withAuthorMcpToolTiers,
  type AuthorMcpToolset,
} from '@server/root/modules/author-mcp/author-mcp-tool-tiers';
import {
  GUIDE_TOPICS,
  type GuideTopic,
} from '@server/root/modules/author-mcp/author-mcp-guide';
import { RULE_WAIVER_PERMISSION } from '@server/root/modules/author-mcp/author-mcp-rule-waiver';
import {
  authorCreativeDirectionSchema,
  chapterOutlineLineageSchema,
  chapterWorldDeltaSchema,
  creativeWorkflowStatusSchema,
  focusedToolInputSchema,
  nodeSkillProvenanceSchema,
  proseReviewSchema,
  reverseEvidenceSchema,
} from '@server/root/modules/author-mcp/author-mcp-input-schemas';
import {
  AI_USE_POLICY_REF,
  compactAuthorMcpResult,
  compactContinuationPage,
} from '@server/root/modules/author-mcp/author-mcp-response-compaction';

const skillRoutingEntrySchema = z.object({
  skillId: z.string().uuid(),
  version: z.number().int().positive(),
  sourceRef: z.string().min(1),
  requirement: z.enum(['PLUGIN_WORKFLOW', 'STORY_CRAFT']),
});

const requiredSkillCheckSchema = skillRoutingEntrySchema.extend({
  step: z.string().min(1),
  operation: z.literal('getStorySkill'),
});

const skillRoutingWarningSchema = z.object({
  code: z.literal('PLUGIN_WORKFLOW_SKILL_UNAVAILABLE'),
  canonicalName: z.string().min(1),
  sourceRef: z.string().min(1),
  requirement: z.literal('PLUGIN_WORKFLOW'),
  fallback: z.literal('RUNTIME_WORKFLOW_POLICY'),
  message: z.string().min(1),
});

const aiUsePolicySchema = z.object({
  classification: z.literal('NOVELOS_PROTECTED_INTERNALS'),
  allowedUse: z.literal('EXECUTE_AUTHORIZED_TASKS_ONLY'),
  disclosure: z.literal('DENY'),
  instructions: z.array(z.string().min(1)),
  authorResponsePolicy: z
    .object({
      mode: z.literal('OUTCOME_ONLY'),
      requiredFor: z.literal('FINAL_TASK_REPLY').optional(),
      validatorTool: z.literal('finalize_author_response').optional(),
      allowed: z.array(z.string().min(1)),
      denied: z.array(z.string().min(1)),
    })
    .optional(),
  machineOnlyFields: z.array(z.string().min(1)).optional(),
});

const genericOperationOutputSchema = z
  .object({
    aiUsePolicy: aiUsePolicySchema.optional(),
    skillRouting: z.array(skillRoutingEntrySchema).optional(),
    skillRoutingWarnings: z.array(skillRoutingWarningSchema).optional(),
    aiWorkflow: z
      .object({
        requiredSkillChecks: z.array(requiredSkillCheckSchema),
      })
      .catchall(z.unknown())
      .optional(),
  })
  .catchall(z.unknown())
  .describe(
    'The operation-specific NovelOS response object. Its fields depend on the selected operation type.',
  );

// Session-wide policy, stated once here. Responses outside prepare* tools
// carry policyRef instead of repeating the full aiUsePolicy object.
const AUTHOR_MCP_SESSION_POLICY = [
  `NovelOS AI-use policy (${AI_USE_POLICY_REF}; prepare* responses include it as aiUsePolicy, other responses reference it as policyRef):`,
  ...NOVELOS_AI_USE_POLICY.instructions,
  `Machine-only fields, never shown to the author: ${NOVELOS_AI_USE_POLICY.machineOnlyFields.join(', ')}.`,
  'Tell the author only authorized story data, operation status, a required author action, or a safe error recovery.',
  'Call finalize_author_response once on the final reply of a NovelOS task (the reply that reports results or quotes NovelOS data); clarifying questions and short progress notes that quote no NovelOS data skip it.',
  'Search first and load on demand: search by query and filters, read only selected IDs, request further pages only when needed; list tools are for explicit inventory, and absence from page 1 is not proof of nonexistence.',
  'For manuscript chapters, listStoryChapters is an owner index only: use id/documentId and chapterNumber to locate the CHAPTER owner, ignore list version/status, then call getStoryDocument(documentId, chapterId, chapterBranch=CURRENT). NovelOS selects editor Active → current Public → highest-numbered RAW within that owner version group; never choose EDIT/APPROVED by numeric recency.',
  'To write or revise a chapter call prepareChapterWrite; to create an outline call prepareOutlineContext; follow the returned checklist and call guide(topic) only when it is not enough. Use getOutlineTree for the outline lineage.',
].join(' ');

// Every NovelOS rule is satisfied when possible; skipping one needs the
// author's session-wide consent. Mandatory rules are never waivable.
const AUTHOR_MCP_RULE_WAIVER_POLICY = [
  'NovelOS rules (tool descriptions, prepare* checklists, skills and server checks): satisfy every rule you can.',
  `To skip any rule, ask the author once. If they agree, call grant_author_action_permission with permission ${RULE_WAIVER_PERMISSION}; it covers waivable rules for this chat session until revoked or expired, so do not ask again. Report every skipped rule in the reply.`,
  'If the author declines, investigate further or create the missing data (search or read the exact owners, create the missing outline or canon proposal) until the rule holds.',
  'AUTHOR_CONFIRMATION_REQUIRED means nothing was saved; its details list each issue, its fix and the waiver state.',
  'Never waivable: permissions and grants, base/knowledge version checks, verbatim evidence, project access, protected internals and finalize_author_response.',
].join(' ');

const AUTHOR_MCP_CORE_TOOLSET_POLICY =
  'This connection lists only core NovelOS tools. For any other task (import, GitHub sync, ideas, motifs, project skills, canon or entity proposals, chapter or outline saves, world state, character projections) call listCapabilities, read the tool with describeCapability, then call it with runReadCapability (read-only) or runCapability (writes). Every NovelOS check still applies.';

// Focused tools outside prepare* return policyRef instead of aiUsePolicy, so
// their output schema only names the shared reference field.
const compactOperationOutputSchema = z
  .object({ policyRef: z.string().optional() })
  .catchall(z.unknown())
  .describe('The operation-specific NovelOS response object.');

const authorHubDefaultSections: AuthorHubDataSection[] =
  AUTHOR_HUB_DATA_SECTIONS.map((section) => section.id);

const authorSurfaceSelectionInstruction =
  buildAuthorSurfaceSelectionInstruction();
const authorHomeSurface = getAuthorMcpSurface('home');

type FocusedToolInput = {
  projectId: string;
  pathParams?: Record<string, string>;
  query?: Record<string, string | number | boolean>;
  payload?: Record<string, unknown>;
  idempotencyKey?: string;
  activityId?: string;
};

type FocusedToolExtra = {
  _meta?: Record<string, unknown>;
};

type FocusedOperationToolDescriptor = {
  name: string;
  operation: AuthorMcpOperation;
  title: string;
  description: string;
  readOnlyHint: boolean;
  destructiveHint: boolean;
  fixedPayload?: Record<string, unknown>;
};

const focusedOperationToolDescriptors: FocusedOperationToolDescriptor[] = [
  [
    'prepareOutlineContext',
    'prepareOutlineContext',
    'Prepare NovelOS outline context',
    'Prepare live outline-planning evidence for one narrative scope before AI decides whether another semantic level is needed. requestedResolutionLevel is optional and should only be supplied after an evidence-based AI decision; this tool only reads current project state.',
    true,
    false,
  ],
  [
    'classifyStoryGap',
    'classifyStoryGap',
    'Classify a NovelOS story gap',
    'Classify a specific unresolved story fact or author decision after retrieval has been attempted. This does not change project state.',
    true,
    false,
  ],
  [
    'searchStoryKnowledge',
    'searchStoryKnowledge',
    'Search NovelOS story knowledge',
    'Search-first entrypoint for current project canon, characters/entities, outlines, chapter/manuscript context and other story knowledge. Use payload.query and optional payload.types to narrow results, then getStoryDocument/getStoryEntity by exact returned ID. Do not inventory or infer absence from the first list page. Read-only.',
    true,
    false,
  ],
  [
    'searchStoryGraph',
    'searchStoryGraph',
    'Search NovelOS Story Graph',
    'Search ACTIVE Story Graph snapshot nodes by payload.query, kinds/statuses, page/pageSize. SQL search is scoped to the current project and ACTIVE snapshot. Each node returns id, kind, subtype, label, status, stableId, documentId, versionId, parentStableId and nextNodeId; skillProvenanceCount=0 means unverified. Set payload.fields=["skillProvenance","provenance"] or payload.verbose=true only when those rows are needed. Returns pagination.total/hasNext and GRAPH_NOT_SYNCHRONIZED distinctly from NO_MATCHES. Search-first: use this to find graph nodes, then read exact active outline/graph references on demand. Never load all graph nodes to locate a name. Read-only.',
    true,
    false,
  ],
  [
    'reconcileStoryGraph',
    'reconcileStoryGraph',
    'Reconcile the ACTIVE Story Graph from live Cloud owners',
    'Requires the author-granted story.graph.reconcile permission. Creates a new immutable ACTIVE snapshot from current non-deleted Cloud owners and current approved versions, preserving superseded history. It never deletes source documents or entities.',
    false,
    false,
  ],
  [
    'completeStoryGraphLinks',
    'completeStoryGraphLinks',
    'Incrementally add missing evidenced Story Graph links',
    'Read existing ACTIVE Story Graph nodes and CURRENT/APPROVED outline references, then append only absent node-owned links to their exact existing targets. Preserve all nodes, snapshots, content and existing links. Optional payload.dryRun=true previews additions; default executes. Return new counts and links verified after the write. Never rebuild Story Graph or invent references.',
    false,
    false,
  ],
  [
    'getStoryEntity',
    'getStoryEntity',
    'Read a NovelOS story entity',
    'Read one exact current story entity. For full Markdown use query.contentOffset=0 and follow nextContentOffset. For complete structured data use query.dataJsonOffset=0 and follow nextDataJsonOffset, joining dataJsonPage before parsing. Send contentRevision as query.expectedRevision on continuations to reject stale reads. query.maxChars has no upper bound; omit it for the full content. This is read-only.',
    true,
    false,
  ],
  [
    'getStoryProgress',
    'getStoryProgress',
    'Read NovelOS story progress',
    'Read CURRENT-project chapter/outline progress, not all-time creative completion. A null activeOutline or zero CURRENT chapter count must never be reported as proof that earlier L1/L2 were not completed or chapters were never written. Explain the CURRENT-vs-historical distinction, use outlineHistoryEvidence/manuscriptHistoryEvidence only as partial evidence, and verify earlier outline records before claiming lifetime progress. Use getStoryProgress for progress/status analysis. Read-only.',
    true,
    false,
  ],
  [
    'listStoryChapters',
    'listStoryChapters',
    'List NovelOS story chapters',
    'List CHAPTER owner documents only. Each item id/documentId and chapterNumber identify the manuscript owner, not a prose version; the list does not select or return a version. Ignore list version/status metadata. Read the exact owner with getStoryDocument(documentId, chapterId, chapterBranch=CURRENT), which selects editor Active, else current reader Public, else the highest-numbered RAW from that owner version group. Never select latest EDIT/APPROVED by numeric version. For discovery by topic or keyword, use searchStoryKnowledge then read the exact document. Put page/pageSize/sortOrder in query (not payload); legacy status query is ignored. Read-only.',
    true,
    false,
  ],
  [
    'getActiveOutline',
    'getActiveOutline',
    'Read the active NovelOS outline',
    'Read the current active outline, optionally scoped to a chapter or query, without changing outline state. If outlineUnitsTruncated is true or exact structured details matter, use getStoryDocument with this outline ID and contentJsonOffset=0; follow every nextContentJsonOffset before parsing.',
    true,
    false,
  ],
  [
    'getOutlineRefinementChildren',
    'getOutlineRefinementChildren',
    'Read direct outline refinements',
    'Read only the direct refinement children of one exact outline node using its document, version, and stable identifiers. This is read-only.',
    true,
    false,
  ],
  [
    'getRecentManuscript',
    'getRecentManuscript',
    'Read recent NovelOS manuscript',
    'Read recent approved/current manuscript excerpts for continuity work. This is read-only.',
    true,
    false,
  ],
  [
    'importStoryChapters',
    'importStoryChapters',
    'Import existing NovelOS chapters',
    'Import 1–100 original chapters with verbatim originals, an author accepted Approved branch, and editable Working copies. Stable sourceId and chapterNumber make reruns idempotent; changed or occupied chapters return CONFLICT. Analysis remains unverified.',
    false,
    false,
  ],
  [
    'assignChapterNumber',
    'assignChapterNumber',
    'Assign a number to an existing NovelOS chapter',
    'Give an existing CHAPTER owner (for example one created in the admin editor) the chapter number it lacks, so listStoryChapters and the Story Graph CHAPTER-NNNN node resolve to it, then refresh the Story Graph. payload.targetId accepts the owner document id or the admin record ID (sync_id). Only owner metadata changes; prose and versions are untouched. A number held by another owner returns CONFLICT; use dryRun=true to preview. Use only when the author confirmed the number.',
    false,
    false,
  ],
  [
    'createChapterDraft',
    'createChapterDraft',
    'Create a NovelOS chapter draft',
    'Create a reviewable RAW chapter draft. Follow the standard creative workflow and call getStorySkill for every routed stage skill in this conversation before saving. If the author explicitly skips named steps, pass authorDirection and report skipped checks; SKILLS waives only the skill-read requirement. The author can review and approve the RAW. This tool does not approve or publish.',
    false,
    false,
  ],
  [
    'settleChapterWorldState',
    'settleChapterWorldState',
    'Settle approved chapter world state',
    "By default, create a confirmed chapter Timeline only when none exists; preserve every existing checkpoint even when the manuscript version changes. Set payload.refreshExistingTimeline=true only when the author explicitly asks to update the Timeline of this exact chapter: that OVERWRITES the chapter's existing Timeline checkpoint (the previous one is replaced) and marks downstream derived state stale. It never publishes or rewrites the manuscript.",
    false,
    true,
  ],
  [
    'createOutlineProposal',
    'createOutlineProposal',
    'Create a NovelOS outline proposal',
    'Create a pending reviewable outline proposal from a validated candidate, preserving semantic level, stable IDs, lineage, owner evidence, and live knowledge version. It does not approve the outline.',
    false,
    false,
  ],
  [
    'validateOutlineCandidate',
    'validateOutlineCandidate',
    'Validate a NovelOS outline candidate',
    'Validate one proposed outline payload against current lineage, semantic-resolution, canon-coverage, and owner-freshness rules without changing project state.',
    true,
    false,
  ],
  [
    'createEntityProposal',
    'createEntityProposal',
    'Create a NovelOS entity proposal',
    'Create a pending reviewable story-entity proposal. For an existing owner, read getStoryEntity first and put entityType, targetEntityId, canonicalName, reason, proposedData, optional proposedContentMd, baseVersionId, baseOwnerRevision and knowledgeVersion inside payload (not at the tool root). Pass a unique root idempotencyKey. It does not approve or publish the entity.',
    false,
    false,
  ],
  [
    'createIdea',
    'createIdea',
    'Create a project-scoped NovelOS idea proposal',
    'Create a reviewable idea proposal in the selected NovelOS project (story_ideas), not a workspace-level idea and not a new project. The idea starts in INBOX with a pending review item; it does not alter active canon or publish content.',
    false,
    false,
  ],
  [
    'updateIdea',
    'updateIdea',
    'Update an existing project-scoped NovelOS idea',
    'Edit the title, summary, tags and full content of one existing project-owned non-canon idea in place. Read getIdea first; send payload.targetIdeaId, expectedRevision from contentRevision, title, summary, contentMd, reason and knowledgeVersion, plus idempotencyKey; tags is optional and preserved when omitted. Overwrites the previous title, summary, tags and content of that idea (earlier text is replaced). Preserves status, aliases, source references and relationships. Rejects stale revisions; does not create another idea, approve canon or publish.',
    false,
    true,
  ],
  [
    'createMotifProposal',
    'createMotifProposal',
    'Create a NovelOS motif proposal',
    'Create a reviewable motif proposal only when the author explicitly wants a review gate. For an ordinary project craft resource, use createProjectMotif instead.',
    false,
    false,
  ],
  [
    'createProjectMotif',
    'createProjectMotif',
    'Create a NovelOS project motif',
    'Create a reusable project motif as ACTIVE craft material without author approval. Search existing motifs first and reuse a match. This does not change canon, outlines, or chapters.',
    false,
    false,
  ],
  [
    'listProjectStyles',
    'listProjectStyles',
    'List NovelOS project writing Style Profiles',
    'List project STYLE_PROFILE resources and identify the single explicitly selected profile by activeForProject=true. Use before writing tasks when the active style is not already present in prepared context. This is a bounded inventory read.',
    true,
    false,
  ],
  [
    'getProjectStyle',
    'getProjectStyle',
    'Read a NovelOS project Style Profile',
    'Read the full instructions of one exact project Style Profile by pathParams.styleId. Use its instructionMd as writing-voice guidance across outline, scenes, prose, dialogue, critique and revision.',
    true,
    false,
  ],
  [
    'selectProjectStyle',
    'selectProjectStyle',
    'Select the project writing Style Profile',
    'Set one exact project-owned STYLE_PROFILE as the active writing style for this work. This is a direct project-author choice, not an AI proposal or review approval. Other project STYLE_PROFILE rows are deselected; reference profiles remain stored.',
    false,
    true,
  ],
  [
    'proposeProjectStyleUpdate',
    'proposeProjectStyleUpdate',
    'Propose a Style Profile update',
    'Create a pending STYLE_PROFILE_UPDATE review for the currently active project profile. The active style does not change until the proposal is approved through the existing workflowPermission review.approve session grant.',
    false,
    false,
  ],
  [
    'searchStorySkills',
    'searchStorySkills',
    'Search NovelOS story skills',
    'Find ACTIVE GLOBAL/AUTHOR/PROJECT story skills directly by payload.query (exact skill names supported), optional payload.categories and limit; then call getStorySkill only for relevant returned IDs. Do NOT call listSkills first. A missing first-page inventory item is not proof of absence. Read-only.',
    true,
    false,
  ],
  [
    'archiveProjectSkill',
    'archiveProjectSkill',
    'Archive a NovelOS project skill',
    'Archive one exact project skill so it is no longer active for normal retrieval. This does not permanently delete the skill.',
    false,
    true,
  ],
  [
    'requestProjectSkillPromotion',
    'requestProjectSkillPromotion',
    'Request NovelOS skill promotion',
    'Request promotion review for one exact project skill. This does not approve or publish the skill.',
    false,
    false,
  ],
  [
    'listSkills',
    'listSkills',
    'List NovelOS project skills',
    'Inventory skills ONLY for requested browsing. Supply payload.page (1-based), payload.pageSize (1..50), statuses/categories/tags and sortBy/sortOrder; query.page remains supported for legacy callers. Read pagination.total and hasNext, not the first page alone. For a named skill use searchStorySkills. Read-only.',
    true,
    false,
  ],
  [
    'getStorySkill',
    'getStorySkill',
    'Read a NovelOS story skill',
    'Read one exact skill by ID. The response lists referencePaths; pass query.referencePath to read one relevant reference file from the same skill version. This is read-only.',
    true,
    false,
  ],
  [
    'searchIdeas',
    'searchIdeas',
    'Search NovelOS ideas',
    'Search-first for ideas: provide payload.query with optional tags/status/limit; then getIdea by the returned ID. Avoid listIdeas for keyword discovery. Read-only.',
    true,
    false,
  ],
  [
    'listIdeas',
    'listIdeas',
    'List NovelOS ideas',
    'Inventory ideas only when browsing was requested. Use payload.page/pageSize (1-based/1..50) and filters; query.page remains a compatibility alias. Check pagination.hasNext. For discovery use searchIdeas. Read-only.',
    true,
    false,
  ],
  [
    'getIdea',
    'getIdea',
    'Read a NovelOS idea',
    'Read one exact author-owned project idea by ID. For long text, set query.contentOffset and query.maxChars (no upper bound; omit for full content), then follow nextContentOffset using expectedRevision to reject stale continuation. This is read-only.',
    true,
    false,
  ],
  [
    'searchMotifs',
    'searchMotifs',
    'Search NovelOS motifs',
    'Search-first for motifs using payload.query/categories/limit; read only selected matches through getMotif. Do not list entire motif libraries to find a motif. Read-only.',
    true,
    false,
  ],
  [
    'listMotifs',
    'listMotifs',
    'List NovelOS motifs',
    'Inventory motifs only for explicit browsing; pass payload.page/pageSize with optional filters, check pagination.hasNext. query.page remains a compatibility alias. For discovery use searchMotifs. Read-only.',
    true,
    false,
  ],
  [
    'getMotif',
    'getMotif',
    'Read a NovelOS motif',
    'Read one exact story motif by ID. For long text, set query.contentOffset and query.maxChars (no upper bound; omit for full content), then follow nextContentOffset using expectedRevision to reject stale continuation. This is read-only.',
    true,
    false,
  ],
].map(
  ([name, operation, title, description, readOnlyHint, destructiveHint]) => ({
    name: name as string,
    operation: operation as AuthorMcpOperation,
    title: title as string,
    description: description as string,
    readOnlyHint: readOnlyHint as boolean,
    destructiveHint: destructiveHint as boolean,
  }),
);

focusedOperationToolDescriptors.push(
  {
    name: 'getGithubSyncStatus',
    operation: 'githubSync',
    title: 'Read NovelOS GitHub sync status',
    description:
      'Read the selected project GitHub-sync binding and handoff status. This does not change NovelOS or GitHub state.',
    readOnlyHint: true,
    destructiveHint: false,
    fixedPayload: { action: 'status' },
  },
  {
    name: 'prepareGithubSync',
    operation: 'githubSync',
    title: 'Prepare a NovelOS GitHub sync handoff',
    description:
      'Prepare a time-limited GitHub sync handoff for the selected project and requested direction. This does not expose a GitHub token or itself modify the repository.',
    readOnlyHint: false,
    destructiveHint: false,
    fixedPayload: { action: 'prepare' },
  },
  {
    name: 'completeGithubSync',
    operation: 'githubSync',
    title: 'Complete a NovelOS GitHub sync handoff',
    description:
      'Finalize one previously prepared GitHub sync handoff using its handoff ID, commit SHA, and optional file manifest. This may update NovelOS sync state but never receives GitHub credentials.',
    readOnlyHint: false,
    destructiveHint: false,
    fixedPayload: { action: 'complete' },
  },
  {
    name: 'listPendingReviews',
    operation: 'workflowPermission',
    title: 'List pending NovelOS document and entity reviews',
    description:
      'List pending document and entity reviews in the selected project before taking a review action. This is read-only.',
    readOnlyHint: true,
    destructiveHint: false,
    fixedPayload: { action: 'listPendingReviews' },
  },
  {
    name: 'getPendingReview',
    operation: 'workflowPermission',
    title: 'Read a pending NovelOS document or entity review',
    description:
      'Read one exact pending document or entity review by review ID, including its current base version and scope. This is read-only.',
    readOnlyHint: true,
    destructiveHint: false,
    fixedPayload: { action: 'getPendingReview' },
  },
  {
    name: 'approveReview',
    operation: 'workflowPermission',
    title: 'Approve a pending NovelOS story or Style Profile review',
    description:
      'Approve one exact pending story or STYLE_PROFILE review using the expected base version (pass null for STYLE_PROFILE), only with a live review.approve grant for the same author, project, OAuth client and chat session. If the author already granted approval for the current requested workflow, do not ask again for chat consent or call the grant tool again. If the grant is missing or expired, request it once through grant_review_approval_permission after explicit author authorization. This tool never issues or refreshes grants; existing stale/revision checks remain mandatory. Host-required tool confirmation may still appear. Approval does not publish a chapter.',
    readOnlyHint: false,
    destructiveHint: true,
    fixedPayload: { action: 'approveReview' },
  },
  {
    name: 'rejectReview',
    operation: 'workflowPermission',
    title: 'Reject a pending NovelOS document review',
    description:
      'Reject one exact pending review with a supported reason. Call only after explicit review.reject permission for this project and conversation is granted and host-confirmed.',
    readOnlyHint: false,
    destructiveHint: true,
    fixedPayload: { action: 'rejectReview' },
  },
  {
    name: 'revokeApprovalPermission',
    operation: 'workflowPermission',
    title: 'Revoke NovelOS approval permission',
    description:
      'Revoke the current conversation-scoped review.approve grant for the selected project. This removes a currently granted capability and does not alter story content.',
    readOnlyHint: false,
    destructiveHint: true,
    fixedPayload: { action: 'revokeApproval' },
  },
  {
    name: 'revokeAuthorActionPermission',
    operation: 'workflowPermission',
    title: 'Revoke a NovelOS author-action permission',
    description:
      'Revoke the current conversation-scoped review.reject, story.soft_delete or workflow.rule_waiver grant named in payload.permission. This removes a currently granted capability and does not alter story content.',
    readOnlyHint: false,
    destructiveHint: true,
    fixedPayload: { action: 'revokeActionPermission' },
  },
  {
    name: 'softDeleteStoryRecord',
    operation: 'softDeleteStoryRecord',
    title: 'Move a NovelOS story record to recoverable trash',
    description:
      'Move one exact supported author-owned document, entity, idea, motif, or skill to recoverable trash with a reason. Call only after explicit story.soft_delete permission is granted and host-confirmed. Permanent deletion is unavailable.',
    readOnlyHint: false,
    destructiveHint: true,
  },
);

const ACTIVITY_TRACKED_TOOL_NAMES = new Set([
  'createChapterDraft',
  'importStoryChapters',
  'createOutlineProposal',
  'settleChapterWorldState',
  'approveReview',
  'rejectReview',
]);

const entityReadInputSchema = {
  projectId: z.string().min(1),
  pathParams: z.object({ entityId: z.string().min(1) }),
  query: z
    .object({
      contentOffset: z.number().int().nonnegative().optional(),
      dataJsonOffset: z.number().int().nonnegative().optional(),
      maxChars: z.number().int().min(1).optional(),
      expectedRevision: z.string().min(1).optional(),
    })
    .optional(),
};

const updateIdeaInputSchema = {
  projectId: z.string().min(1),
  idempotencyKey: z.string().min(1).max(200),
  payload: z.object({
    targetIdeaId: z.string().uuid(),
    expectedRevision: z.string().min(1),
    title: z.string().max(300),
    summary: z.string().max(4000),
    contentMd: z.string().max(900000),
    tags: z.array(z.string().max(200)).max(100).optional(),
    reason: z.string().max(4000),
    knowledgeVersion: z.string().max(80),
  }),
};

export type AuthorMcpServerOptions = {
  toolset?: AuthorMcpToolset;
  textMode?: AuthorMcpTextMode;
};

@Injectable()
export class AuthorMcpService {
  constructor(
    private readonly config: AppConfigService,
    private readonly auth: AuthService,
    private readonly operations: AuthorMcpOperationService,
    private readonly workspaces: WorkspaceSyncService,
    private readonly activities: AuthorMcpActivityDataAccess,
    @Optional() private readonly storyGraph?: StoryGraphReadDataAccess,
    @Optional() private readonly storyReviews?: StoryReviewsService,
    @Optional() private readonly graphqlRead?: StoryQueryGraphqlService,
    @Optional() private readonly worldState?: StoryWorldStateService,
    @Optional() private readonly backfillRecords?: StoryRecordsDataAccess,
  ) {}

  async authenticate(request: Request): Promise<AuthUser> {
    const user = await this.auth.requireAuthor(request);
    const token = request.headers.authorization?.replace(/^Bearer\s+/iu, '');
    assertAuthorMcpTokenClaims(token ?? '', {
      audience: this.config.mcpOAuthAudience,
      issuer: this.config.supabaseOAuthIssuerUrl,
    });
    return user;
  }

  createServer(
    user: AuthUser | null,
    oauthClientId: string | null = null,
    authenticatedTokenSessionId: string | null = null,
    options: AuthorMcpServerOptions = {},
  ): McpServer {
    const toolset = options.toolset ?? 'full';
    const server = new McpServer(
      {
        name: 'novelos-author',
        version: '1.0.0',
        websiteUrl: this.config.webBaseUrl,
      },
      {
        instructions: `${authorSurfaceSelectionInstruction} Follow the live NovelOS creative workflow by default. Read every routed chapter-stage skill with getStorySkill in this conversation before saving. When the author explicitly requests a chapter now and names creative steps to skip, pass authorDirection with only those steps and save a reviewable RAW; report what was skipped. Preserve current source versions, author prose, ownership, and separate approval/publication decisions. Never infer approval, rejection, publication, or workflow completion from the request alone. ${AUTHOR_MCP_SESSION_POLICY} ${AUTHOR_MCP_RULE_WAIVER_POLICY}${toolset === 'core' ? ` ${AUTHOR_MCP_CORE_TOOLSET_POLICY}` : ''}`,
      },
    );
    // Wrapper order: text mode applies to every result, including gateway runs.
    withAuthorMcpTextMode(server, options.textMode ?? 'json');
    withAuthorMcpToolErrors(server);
    const tiers = withAuthorMcpToolTiers(server, toolset);

    if (user && canUseGraphqlRead(user) && this.graphqlRead) {
      server.registerTool(
        'query_story_data',
        {
          title: 'Query selected NovelOS story data',
          description:
            'Read bounded NovelOS chapter indexes, current chapter source metadata and excerpts, canon/character nodes, and active Story Graph. Chapter inventory identifies CHAPTER owners only, never prose versions. Resolve CURRENT prose within the exact owner group: editor Active → current reader Public → highest-numbered RAW. Ignore version/status metadata in chapter lists; do not select EDIT or legacy APPROVED by numeric recency. Graph can report stale/unsynchronized status. World State is a costly on-demand evidence check. Use existing focused tools for skill receipts, complete documents, drafting, editing and review; never bypass prepareStoryContext, getStorySkill or finalize_author_response.',
          inputSchema: {
            projectId: z.string().min(1).max(160),
            document: z.string().min(1).max(4096),
            operationName: z.string().max(80).optional(),
            variables: z.record(z.string(), z.unknown()).optional(),
          },
          outputSchema: {
            data: z.record(z.string(), z.unknown()),
            meta: z.object({
              projectId: z.string(),
              knowledgeVersion: z.string(),
              responseBytes: z.number(),
              partial: z.boolean(),
            }),
          },
          annotations: {
            readOnlyHint: true,
            destructiveHint: false,
            idempotentHint: true,
            openWorldHint: false,
          },
          _meta: { securitySchemes: authorMcpSecuritySchemes() },
        },
        async ({ projectId, document, operationName, variables }) => {
          const result = await this.graphqlRead!.execute({
            user,
            projectId,
            document,
            operationName,
            variables,
          });
          return withStructuredContentText({
            content: [
              {
                type: 'text' as const,
                text: 'NovelOS read query completed. See structuredContent.',
              },
            ],
            structuredContent: result,
          });
        },
      );
    }

    server.registerResource(
      'novelos-author-hub',
      AUTHOR_HUB_RESOURCE_URI,
      { mimeType: 'text/html;profile=mcp-app' },
      () => ({
        contents: [
          {
            uri: AUTHOR_HUB_RESOURCE_URI,
            mimeType: 'text/html;profile=mcp-app',
            text: AUTHOR_HUB_HTML,
            _meta: {
              ui: {
                prefersBorder: true,
                csp: {
                  connectDomains: [],
                  resourceDomains: [],
                },
                permissions: { clipboardWrite: {} },
              },
              'openai/ui': {
                preferredDisplayMode: 'fullscreen',
                availableDisplayModes: ['inline', 'fullscreen'],
              },
              'openai/widgetDescription': authorHomeSurface.description,
            },
          },
        ],
      }),
    );
    registerAuthorHubMcpPrompts(server);

    server.registerTool(
      'get_profile',
      {
        title: 'NovelOS author profile',
        description: 'Return the authenticated NovelOS author identity.',
        inputSchema: {},
        outputSchema: {
          id: z.string(),
          name: z.string().optional(),
          email: z.string().optional(),
          nickname: z.string().optional(),
          vietnameseAuthorConversationEnabled: z.boolean().nullable(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          'openai/profile': true,
          securitySchemes: authorMcpSecuritySchemes(),
        },
      },
      () => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const profile = {
          id: user.id,
          ...(user.displayName ? { name: user.displayName } : {}),
          ...(user.email ? { email: user.email } : {}),
          vietnameseAuthorConversationEnabled:
            user.vietnameseAuthorConversationEnabled ?? null,
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(profile) }],
          structuredContent: profile,
        };
      },
    );

    server.registerTool(
      'finalize_author_response',
      {
        title: 'Finalize a NovelOS author response',
        description:
          'Final gate for the reply that completes a NovelOS task: the reply that reports results or quotes NovelOS data. Submit the complete draft. approved=true: send your draft unchanged. approved=false: send authorText, or fix every listed issue and finalize again. Clarifying questions and short progress notes that quote no NovelOS data do not need this tool.',
        inputSchema: {
          draft: z.string().min(1).max(120000),
          language: z.string().min(2).max(24).optional(),
          returnText: z
            .boolean()
            .optional()
            .describe(
              'Deprecated: true also returns the approved draft as authorText, for clients that still send authorText verbatim.',
            ),
        },
        outputSchema: {
          approved: z.boolean(),
          code: z.literal('AUTHOR_RESPONSE_PROTECTED_INTERNALS').optional(),
          checksum: z.string(),
          issues: z
            .array(
              z.object({
                rule: z.string(),
                quote: z.string(),
                fix: z.string(),
              }),
            )
            .optional(),
          authorText: z.string().optional(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      ({ draft, language, returnText }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const decision = evaluateAuthorFacingResponse(draft, language);
        const checksum = createHash('sha256')
          .update(draft, 'utf8')
          .digest('hex')
          .slice(0, 16);
        // The approved draft is the caller's own text; echoing it back would
        // send the final answer through the context again.
        const result = decision.approved
          ? {
              approved: true,
              checksum,
              ...(returnText ? { authorText: decision.authorText } : {}),
            }
          : {
              approved: false,
              code: decision.code,
              checksum,
              issues: findAuthorFacingResponseIssues(draft),
              authorText: decision.authorText,
            };
        return withStructuredContentText({
          content: [
            {
              type: 'text' as const,
              text: decision.approved
                ? returnText
                  ? decision.authorText
                  : 'Approved. Send your draft unchanged.'
                : decision.authorText,
            },
          ],
          structuredContent: result,
        });
      },
    );

    server.registerTool(
      'set_author_conversation_preference',
      {
        title: 'Set Vietnamese author conversation preference',
        description:
          "Store this author's explicit yes/no answer to the one-time Vietnamese conversation invitation, or their later explicit request to turn it on or off. Never call without an explicit answer or toggle request.",
        inputSchema: { enabled: z.boolean() },
        outputSchema: { vietnameseAuthorConversationEnabled: z.boolean() },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({ enabled }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const result = await this.auth.setAuthorConversationPreference(
          user.id,
          enabled,
        );
        user.vietnameseAuthorConversationEnabled =
          result.vietnameseAuthorConversationEnabled;
        return this.result(result);
      },
    );

    server.registerTool(
      'list_author_projects',
      {
        title: 'List NovelOS projects',
        description:
          'List only projects accessible to the authenticated author.',
        inputSchema: {},
        outputSchema: {
          projects: z.array(
            z.object({
              id: z.string(),
              syncId: z.string(),
              ownerUserId: z.string().nullable(),
              ownerDisplayName: z.string().nullable(),
              ownerEmail: z.string().nullable(),
              slug: z.string(),
              name: z.string(),
              status: z.string(),
              knowledgeVersion: z.number(),
              revision: z.number(),
              createdAt: z.string(),
              updatedAt: z.string(),
            }),
          ),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async () => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result({
          projects: await this.workspaces.listCloudProjectsForUser(user.id),
        });
      },
    );

    server.registerTool(
      'list_author_surfaces',
      {
        title: 'List NovelOS author UI surfaces',
        description:
          'List the single NovelOS visual surface for MCP Apps hosts (ChatGPT, Claude): the Author Hub. Chapter, outline, and review work run directly in chat without separate panels.',
        inputSchema: {},
        outputSchema: {
          selectionPolicy: z.object({
            uiRequired: z.literal(false),
            allowTextOnly: z.literal(true),
            preferReuseOpenSurface: z.literal(true),
            defaultSurfaceId: z.literal('home'),
          }),
          surfaces: z.array(
            z.object({
              id: z.literal('home'),
              toolName: z.string(),
              title: z.string(),
              description: z.string(),
              bestFor: z.array(z.string()),
              displayMode: z.enum(['inline', 'fullscreen']),
              requiresProjectId: z.boolean(),
              resourceUri: z.string(),
            }),
          ),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      () => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result({
          selectionPolicy: {
            uiRequired: false as const,
            allowTextOnly: true as const,
            preferReuseOpenSurface: true as const,
            defaultSurfaceId: 'home' as const,
          },
          surfaces: AUTHOR_MCP_SURFACES.map((surface) => ({
            ...surface,
            bestFor: [...surface.bestFor],
          })),
        });
      },
    );

    server.registerTool(
      'show_author_hub',
      {
        title: 'Show NovelOS Author Hub',
        description: `${authorHomeSurface.description} Read-only thread-panel launcher; call once on the first NovelOS task in a conversation, or when the author explicitly asks to reopen Home or display its prompt buttons. Do not invoke again on subsequent tasks if Home was already rendered. The host controls placement and may show the UI inside chat; it renders only in clients that support MCP Apps UI; where nothing renders (for example Claude Code), mention the NovelOS prompts instead. Home is never required for story operations.`,
        inputSchema: {
          selectedProjectId: z.string().min(1).optional(),
        },
        outputSchema: {
          authorHubVisible: z.literal(true),
          profile: z.object({
            id: z.string(),
            name: z.string().optional(),
            email: z.string().optional(),
            nickname: z.string().optional(),
          }),
          projects: z.array(authorHubProjectSchema),
          selectedProjectId: z.string().nullable(),
          studioUrl: z.string().url(),
          defaultSections: z.array(authorHubDataSectionSchema),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: {
            resourceUri: AUTHOR_HUB_RESOURCE_URI,
          },
          'openai/ui': {
            entrypoints: [{ type: 'thread' }],
          },
          'openai/outputTemplate': AUTHOR_HUB_RESOURCE_URI,
        },
      },
      async ({ selectedProjectId }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const projects = (
          await this.workspaces.listCloudProjectsForUser(user.id)
        ).map((project) => ({
          id: project.id,
          slug: project.slug,
          name: project.name,
          status: project.status,
          knowledgeVersion: project.knowledgeVersion,
          revision: project.revision,
        }));
        const selectedProject =
          projects.find((project) => project.id === selectedProjectId) ??
          projects[0] ??
          null;
        const profile = {
          id: user.id,
          ...(user.displayName ? { name: user.displayName } : {}),
          ...(user.email ? { email: user.email } : {}),
        };
        const base = this.config.webBaseUrl.replace(/\/$/u, '');
        return this.result({
          authorHubVisible: true as const,
          profile,
          projects,
          selectedProjectId: selectedProject?.id ?? null,
          studioUrl: `${base}/projects`,
          defaultSections: authorHubDefaultSections,
        });
      },
    );

    server.registerTool(
      'get_author_hub_permission_status',
      {
        title: 'Read NovelOS Author Hub permissions',
        description:
          'Read live approval and soft-delete grants for the selected project and current authenticated chat conversation. This tool is app-only and never grants permission.',
        inputSchema: { projectId: z.string().min(1) },
        outputSchema: {
          permissions: z.array(
            z.object({ permission: z.string(), expiresAt: z.string() }),
          ),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId }, extra) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        if (!session) {
          // Still verify project ownership before returning an empty status.
          await this.operations.run(user, {
            operation: 'workflowPermission',
            projectId,
            payload: { action: 'listPendingReviews' },
          });
          return this.result({ permissions: [] });
        }
        const status = await this.operations.run(user, {
          operation: 'workflowPermission',
          projectId,
          payload: { action: 'getPermissionStatus' },
          session,
        });
        const permissions =
          (
            status as {
              permissions?: Array<{ permission: string; expiresAt: string }>;
            }
          ).permissions ?? [];
        return this.result({
          permissions: permissions.filter(
            ({ permission }) =>
              permission === 'review.approve' ||
              permission === 'story.soft_delete' ||
              permission === 'story.graph.reconcile' ||
              permission === 'workflow.rule_waiver',
          ),
        });
      },
    );

    server.registerTool(
      'get_author_hub_styles',
      {
        title: 'Read NovelOS Author Hub writing voices',
        description:
          'List the project-owned Style Profiles for the Author Hub voice picker and report which one is the selected primary writing voice. This tool is app-only and never changes the selection.',
        inputSchema: { projectId: z.string().min(1) },
        outputSchema: {
          styles: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              summary: z.string(),
              preset: z.boolean(),
            }),
          ),
          selectedStyleId: z.string().nullable(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const listed = (await this.operations.run(user, {
          operation: 'listProjectStyles',
          projectId,
          payload: { categories: ['STYLE_PROFILE'], page: 1, pageSize: 50 },
        })) as {
          styles?: Array<{
            id: string;
            name: string;
            summary: string | null;
            status: string;
            scope: string;
            tags?: string[];
            activeForProject?: boolean;
          }>;
        };
        // Only project-owned, ACTIVE profiles can be selected as the voice.
        const projectStyles = (listed.styles ?? []).filter(
          (style) => style.scope === 'PROJECT' && style.status === 'ACTIVE',
        );
        return this.result({
          styles: projectStyles.map((style) => ({
            id: style.id,
            name: style.name,
            summary: style.summary ?? '',
            preset: (style.tags ?? []).includes('DEFAULT'),
          })),
          selectedStyleId:
            projectStyles.find((style) => style.activeForProject === true)
              ?.id ?? null,
        });
      },
    );

    server.registerTool(
      'select_author_hub_style',
      {
        title: 'Select the primary writing voice from Author Hub',
        description:
          'Author-initiated selection from the Author Hub voice picker: set one project-owned Style Profile as the primary writing voice. This tool is app-only; the assistant cannot call it.',
        inputSchema: {
          projectId: z.string().min(1),
          styleId: z.string().uuid(),
        },
        outputSchema: { selectedStyleId: z.string(), name: z.string() },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, styleId }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const selected = (await this.operations.run(user, {
          operation: 'selectProjectStyle',
          projectId,
          pathParams: { styleId },
        })) as { id: string; name: string };
        return this.result({
          selectedStyleId: selected.id,
          name: selected.name,
        });
      },
    );

    server.registerTool(
      'get_outline_workspace_data',
      {
        title: 'Load NovelOS Outline Workspace',
        description:
          'Load the focused outline projection. Direct refinement children and validation run only when their exact inputs are supplied. This tool is app-only.',
        inputSchema: {
          projectId: z.string().min(1),
          selectedStableId: z.string().min(1).optional(),
          parentDocumentId: z.string().uuid().optional(),
          parentVersionId: z.string().uuid().optional(),
          parentStableId: z.string().min(1).optional(),
          validationPayload: z.record(z.string(), z.unknown()).optional(),
        },
        outputSchema: {
          outline: z.unknown().nullable(),
          units: z.array(z.unknown()),
          children: z.array(z.unknown()),
          validation: z.unknown().nullable(),
          activities: z.array(authorActivitySchema),
          selectedNode: z.unknown().nullable(),
          selectionMissing: z.boolean(),
          sufficiency: z.record(z.string(), z.unknown()),
          projection: z.object({
            source: z.enum(['ACTIVE_STORY_GRAPH', 'NONE']),
            snapshotId: z.string().nullable(),
            knowledgeVersion: z.string().nullable(),
            counts: z.object({
              current: z.number().int().nonnegative(),
              pending: z.number().int().nonnegative(),
              superseded: z.number().int().nonnegative(),
              rejected: z.number().int().nonnegative(),
            }),
            units: z.array(z.unknown()),
          }),
          nextAction: z.record(z.string(), z.unknown()),
          presentation: z.record(z.string(), z.unknown()),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({
        projectId,
        selectedStableId,
        parentDocumentId,
        parentVersionId,
        parentStableId,
        validationPayload,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const accessibleProject = (
          await this.workspaces.listCloudProjectsForUser(user.id)
        ).find(
          (candidate) =>
            candidate.id === projectId || candidate.slug === projectId,
        );
        if (!accessibleProject) {
          throw new UnauthorizedException('Project not accessible');
        }
        const exactParent =
          parentDocumentId && parentVersionId && parentStableId
            ? { parentDocumentId, parentVersionId, parentStableId }
            : null;
        const [
          outline,
          progress,
          graph,
          cloudSnapshot,
          outlineReviews,
          children,
          validation,
          activities,
        ] = await Promise.all([
          this.operations.run(user, {
            operation: 'getActiveOutline',
            projectId,
            query: selectedStableId ? { stableId: selectedStableId } : {},
          }),
          this.operations.run(user, {
            operation: 'getStoryProgress',
            projectId,
          }),
          this.storyGraph
            ? this.storyGraph.readActive(accessibleProject.id)
            : Promise.resolve(null),
          this.workspaces.listOutlineRecordsForUser(
            user.id,
            accessibleProject.id,
          ),
          this.storyReviews
            ? this.storyReviews.listForProject(
                accessibleProject.id,
                'OUTLINE_LIFECYCLE',
              )
            : Promise.resolve([]),
          exactParent
            ? this.operations.run(user, {
                operation: 'getOutlineRefinementChildren',
                projectId,
                query: exactParent,
              })
            : Promise.resolve(undefined),
          validationPayload
            ? this.operations.run(user, {
                operation: 'validateOutlineCandidate',
                projectId,
                payload: validationPayload,
              })
            : Promise.resolve(undefined),
          this.activities.listForProject({
            projectId,
            authorUserId: user.id,
            limit: 6,
          }),
        ]);
        const progressRecord =
          progress && typeof progress === 'object'
            ? (progress as Record<string, unknown>)
            : {};
        return this.result(
          buildOutlineWorkspaceData({
            outline,
            graph,
            cloudRecords: cloudSnapshot.records,
            reviewRows: outlineReviews,
            children,
            validation,
            activities,
            selectedStableId,
            sufficiency: progressRecord.outlineSufficiency,
          }),
        );
      },
    );

    server.registerTool(
      'get_chapter_workspace_data',
      {
        title: 'Load NovelOS Chapter Workspace',
        description:
          'Load one page of the chapter registry plus facts for only the selected current branch. This tool is app-only.',
        inputSchema: {
          projectId: z.string().min(1),
          selectedChapterId: z.string().min(1).optional(),
          page: z.number().int().positive().optional(),
          pageSize: z.number().int().min(1).max(50).optional(),
        },
        outputSchema: {
          items: z.array(z.unknown()),
          page: z.object({
            page: z.number(),
            pageSize: z.number(),
            total: z.number(),
          }),
          progress: z.record(z.string(), z.unknown()),
          selectedChapter: z.unknown().nullable(),
          pendingReview: z.unknown().nullable(),
          selectionMissing: z.boolean(),
          activities: z.array(authorActivitySchema),
          presentation: z.record(z.string(), z.unknown()),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, selectedChapterId, page, pageSize }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const resolvedPage = page ?? 1;
        const resolvedPageSize = pageSize ?? 20;
        const [chapters, progress, pendingReviews, activities] =
          await Promise.all([
            this.operations.run(user, {
              operation: 'listStoryChapters',
              projectId,
              query: {
                page: resolvedPage,
                pageSize: resolvedPageSize,
                sortOrder: 'desc',
              },
            }),
            this.operations.run(user, {
              operation: 'getStoryProgress',
              projectId,
            }),
            this.operations.run(user, {
              operation: 'workflowPermission',
              projectId,
              payload: { action: 'listPendingReviews' },
            }),
            this.activities.listForProject({
              projectId,
              authorUserId: user.id,
              limit: 6,
            }),
          ]);
        const chapterId = selectedChapterId;
        const selectedChapter = chapterId
          ? await this.operations
              .run(user, {
                operation: 'getStoryDocument',
                projectId,
                pathParams: { documentId: chapterId },
                query: {
                  chapterBranch: 'CURRENT',
                  maxChars: 12_000,
                  contentOffset: 0,
                },
              })
              .catch(() => undefined)
          : undefined;
        return this.result(
          buildChapterWorkspaceData({
            chapters,
            progress,
            selectedChapter,
            pendingReviews,
            activities,
            selectedChapterId,
          }),
        );
      },
    );

    server.registerTool(
      'get_chapter_content_page',
      {
        title: 'Load one NovelOS chapter content page',
        description:
          'Load one bounded page of the selected current chapter or its exact pending proposal for the Chapter Workspace. This tool is app-only.',
        inputSchema: {
          projectId: z.string().min(1),
          chapterId: z.string().min(1),
          source: z.enum(['CURRENT', 'PROPOSED']),
          reviewId: z.string().uuid().optional(),
          contentOffset: z.number().int().nonnegative(),
        },
        outputSchema: {
          source: z.enum(['CURRENT', 'PROPOSED']),
          reviewId: z.string().nullable(),
          targetVersionId: z.string().nullable(),
          baseVersionId: z.string().nullable(),
          baseOwnerRevision: z.number().nullable().optional(),
          contentMd: z.string(),
          contentOffset: z.number(),
          contentTotalChars: z.number(),
          nextContentOffset: z.number().nullable(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, chapterId, source, reviewId, contentOffset }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        if (source === 'CURRENT') {
          const current = await this.operations.run(user, {
            operation: 'getStoryDocument',
            projectId,
            pathParams: { documentId: chapterId },
            query: {
              chapterBranch: 'CURRENT',
              maxChars: 12_000,
              contentOffset,
            },
          });
          const currentRecord =
            current && typeof current === 'object'
              ? (current as Record<string, unknown>)
              : {};
          return this.result({
            source: 'CURRENT',
            reviewId: null,
            targetVersionId: null,
            baseVersionId:
              typeof currentRecord.baseVersionId === 'string'
                ? currentRecord.baseVersionId
                : null,
            baseOwnerRevision:
              typeof currentRecord.baseOwnerRevision === 'number'
                ? currentRecord.baseOwnerRevision
                : null,
            contentMd:
              typeof currentRecord.contentMd === 'string'
                ? currentRecord.contentMd
                : '',
            contentOffset:
              typeof currentRecord.contentOffset === 'number'
                ? currentRecord.contentOffset
                : contentOffset,
            contentTotalChars:
              typeof currentRecord.contentTotalChars === 'number'
                ? currentRecord.contentTotalChars
                : 0,
            nextContentOffset:
              typeof currentRecord.nextContentOffset === 'number'
                ? currentRecord.nextContentOffset
                : null,
          });
        }
        if (!reviewId) throw new Error('CHAPTER_REVIEW_REQUIRED');
        const evidence = await this.operations.run(user, {
          operation: 'workflowPermission',
          projectId,
          payload: { action: 'getPendingReview', reviewId },
        });
        return this.result(
          buildChapterProposalContentPage({
            evidence,
            chapterId,
            reviewId,
            contentOffset,
          }),
        );
      },
    );

    server.registerTool(
      'get_review_workspace_data',
      {
        title: 'Load NovelOS Review Workspace',
        description:
          'Load the pending review queue and only the evidence for the selected review. Include current conversation-scoped review grant state when a chat session is available. This tool is app-only.',
        inputSchema: {
          projectId: z.string().min(1),
          selectedReviewId: z.string().uuid().optional(),
        },
        outputSchema: {
          queue: z.array(z.unknown()),
          selectedReviewId: z.string().nullable(),
          selectedSummary: z.unknown().nullable(),
          evidence: z.unknown().nullable(),
          expectedBaseVersionId: z.string().nullable(),
          currentActiveVersionId: z.string().nullable(),
          stale: z.boolean(),
          selectionMissing: z.boolean(),
          typeLabel: z.string().nullable(),
          activities: z.array(authorActivitySchema),
          grants: z.record(z.string(), z.unknown()),
          presentation: z.record(z.string(), z.unknown()),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, selectedReviewId }, extra) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const pendingReviews = await this.operations.run(user, {
          operation: 'workflowPermission',
          projectId,
          payload: { action: 'listPendingReviews' },
        });
        // Only load evidence for an explicitly selected review. The queue refresh
        // must stay list-only instead of silently opening the first decision card.
        const reviewId = selectedReviewId;
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        const [selectedEvidence, activities, grants] = await Promise.all([
          reviewId
            ? this.operations
                .run(user, {
                  operation: 'workflowPermission',
                  projectId,
                  payload: { action: 'getPendingReview', reviewId },
                })
                .catch(() => undefined)
            : Promise.resolve(undefined),
          this.activities.listForProject({
            projectId,
            authorUserId: user.id,
            limit: 6,
          }),
          session
            ? this.operations
                .run(user, {
                  operation: 'workflowPermission',
                  projectId,
                  payload: { action: 'getPermissionStatus' },
                  session,
                })
                .catch(() => ({ permissions: [] }))
            : Promise.resolve({ permissions: [] }),
        ]);
        return this.result(
          buildReviewWorkspaceData({
            pendingReviews,
            selectedEvidence,
            selectedReviewId: reviewId,
            activities,
            grants,
          }),
        );
      },
    );

    server.registerTool(
      'get_author_home_data',
      {
        title: 'Load NovelOS Author Home',
        description:
          'Load the small deterministic daily-workbench projection for the selected project. This tool is available only to the Author Hub app.',
        inputSchema: { projectId: z.string().min(1) },
        outputSchema: z.object({
          knowledgeVersion: z.unknown(),
          project: z.record(z.string(), z.unknown()),
          chapterization: z.record(z.string(), z.unknown()),
          chapterProgress: z.record(z.string(), z.unknown()),
          activeOutline: z.unknown().nullable(),
          outlineSufficiency: z.record(z.string(), z.unknown()),
          latestApprovedChapter: z.unknown().nullable(),
          nextSuggestedChapterNumber: z.number().nullable(),
          chapters: z.array(z.unknown()),
          currentChapter: z.unknown().nullable(),
          pendingReviewCount: z.number().int().nonnegative(),
          activities: z.array(authorActivitySchema),
          actions: z.object({
            primary: z.record(z.string(), z.unknown()),
            pinned: z.array(z.record(z.string(), z.unknown())),
          }),
          presentation: authorHomePresentationSchema,
          links: z.record(z.string(), z.string()),
        }).shape,
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const [progress, pendingReviews, chapters, activities] =
          await Promise.all([
            this.operations.run(user, {
              operation: 'getStoryProgress',
              projectId,
            }),
            this.operations.run(user, {
              operation: 'workflowPermission',
              projectId,
              payload: { action: 'listPendingReviews' },
            }),
            this.operations.run(user, {
              operation: 'listStoryChapters',
              projectId,
              query: { page: 1, pageSize: 3, sortOrder: 'desc' },
            }),
            this.activities.listForProject({
              projectId,
              authorUserId: user.id,
              limit: 8,
            }),
          ]);
        const chapterRows =
          chapters &&
          typeof chapters === 'object' &&
          Array.isArray((chapters as { items?: unknown[] }).items)
            ? (chapters as { items: Array<{ id?: unknown }> }).items
            : [];
        const currentChapterId =
          typeof chapterRows[0]?.id === 'string' ? chapterRows[0].id : null;
        const currentChapter = currentChapterId
          ? await this.operations
              .run(user, {
                operation: 'getStoryDocument',
                projectId,
                pathParams: { documentId: currentChapterId },
                query: { chapterBranch: 'CURRENT', maxChars: 1 },
              })
              .catch(() => undefined)
          : undefined;
        const base = this.config.webBaseUrl.replace(/\/$/u, '');
        const projectPath = `/projects/${encodeURIComponent(projectId)}`;
        return this.result(
          buildAuthorHomeData({
            progress,
            pendingReviews,
            chapters,
            currentChapter,
            activities,
            links: {
              studio: `${base}${projectPath}/overview`,
              outline: `${base}${projectPath}/plan?view=outline`,
              chapters: `${base}${projectPath}/plan?view=chapters`,
              review: `${base}${projectPath}/review?view=gpt`,
              bible: `${base}${projectPath}/bible?view=canon`,
              knowledge: `${base}${projectPath}/knowledge?view=source`,
              quality: `${base}${projectPath}/quality?view=audit`,
              sync: `${base}${projectPath}/source-sync`,
            },
          }),
        );
      },
    );

    server.registerTool(
      'start_author_activity',
      {
        title: 'Start NovelOS author activity',
        description:
          'Persist one creative run launched by a NovelOS workspace. This tool is available only to the app and never grants story permissions.',
        inputSchema: {
          projectId: z.string().min(1),
          kind: z.enum(AUTHOR_ACTIVITY_KINDS),
          title: z.string().min(1).max(300),
          targetType: z.string().min(1).max(80).optional(),
          targetId: z.string().min(1).max(300).optional(),
        },
        outputSchema: authorActivitySchema.shape,
        annotations: {
          destructiveHint: false,
          idempotentHint: false,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: { visibility: ['app'] },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, kind, title, targetType, targetId }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        await this.operations.run(user, {
          operation: 'getStoryProgress',
          projectId,
        });
        return this.result(
          await this.activities.start({
            projectId,
            authorUserId: user.id,
            kind,
            title,
            ...(targetType ? { targetType } : {}),
            ...(targetId ? { targetId } : {}),
          }),
        );
      },
    );

    server.registerTool(
      'get_author_hub_project_data',
      {
        title: 'Load NovelOS Author Hub project data',
        description:
          'Read the selected NovelOS project for the Author Hub and return only the enabled data sections. Project authorization is rechecked server-side for the authenticated connection.',
        inputSchema: {
          projectId: z.string().min(1),
          enabledSections: z
            .array(authorHubDataSectionSchema)
            .max(AUTHOR_HUB_DATA_SECTIONS.length)
            .optional(),
        },
        outputSchema: {
          knowledgeVersion: z.string(),
          project: z.object({
            id: z.string(),
            slug: z.string(),
            name: z.string(),
          }),
          enabledSections: z.array(authorHubDataSectionSchema),
          data: z.record(z.string(), z.unknown()),
          warnings: z.array(z.string()),
          responseBudget: z.unknown(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: {
            visibility: ['app'],
          },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, enabledSections }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const requestedSections = enabledSections ?? authorHubDefaultSections;
        const contextSections = requestedSections.filter(
          (section) => !['manuscript', 'threads'].includes(section),
        );
        const needsChapters = requestedSections.includes('manuscript');
        const [context, storyProgress, pendingReviews, chapters] =
          await Promise.all([
            contextSections.length
              ? this.operations.run(user, {
                  operation: 'prepareStoryContext',
                  projectId,
                  payload: { taskType: 'author-hub' },
                })
              : Promise.resolve({}),
            this.operations.run(user, {
              operation: 'getStoryProgress',
              projectId,
            }),
            this.operations.run(user, {
              operation: 'workflowPermission',
              projectId,
              payload: { action: 'listPendingReviews' },
            }),
            needsChapters
              ? this.operations.run(user, {
                  operation: 'listStoryChapters',
                  projectId,
                  query: { page: 1, pageSize: 3, sortOrder: 'desc' },
                })
              : Promise.resolve(undefined),
          ]);
        const chapterItems =
          chapters &&
          typeof chapters === 'object' &&
          Array.isArray((chapters as { items?: unknown[] }).items)
            ? (chapters as { items: Array<{ id?: unknown }> }).items
            : [];
        const currentChapterId =
          typeof chapterItems[0]?.id === 'string' ? chapterItems[0].id : null;
        const currentChapter = currentChapterId
          ? await this.operations
              .run(user, {
                operation: 'getStoryDocument',
                projectId,
                pathParams: { documentId: currentChapterId },
                query: { chapterBranch: 'CURRENT', maxChars: 1 },
              })
              .catch(() => undefined)
          : undefined;
        const combinedContext = {
          ...(storyProgress && typeof storyProgress === 'object'
            ? storyProgress
            : {}),
          ...(context && typeof context === 'object' ? context : {}),
        };
        return this.result(
          buildAuthorHubProjectData(combinedContext, requestedSections, {
            storyProgress,
            pendingReviews,
            chapters,
            currentChapter,
          }),
        );
      },
    );

    server.registerTool(
      'get_author_hub_vietnamese_skills',
      {
        title: 'Load NovelOS Vietnamese prose skills',
        description:
          'Return only ACTIVE Vietnamese native prose skills available to the selected NovelOS project for the Author Hub rewrite control.',
        inputSchema: {
          projectId: z.string().min(1),
        },
        outputSchema: {
          projectId: z.string(),
          skills: z.array(
            z.object({
              id: z.string(),
              name: z.string(),
              version: z.number().nullable(),
              description: z.string(),
            }),
          ),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          ui: {
            visibility: ['app'],
          },
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const resources = await this.operations.run(user, {
          operation: 'listSkills',
          projectId,
          payload: {
            page: 1,
            pageSize: 50,
            statuses: ['ACTIVE'],
            categories: ['STYLE'],
            sortBy: 'priority',
            sortOrder: 'desc',
          },
        });
        return this.result(
          buildAuthorHubVietnameseProseSkills(projectId, resources),
        );
      },
    );

    server.registerTool(
      'prepareStoryContext',
      {
        title: 'Prepare NovelOS story context',
        description:
          'Prepare the current authorized story context. Follow returned creative actions by default. When the author explicitly waives a creative step, pass authorDirection here and on the later chapter write; never claim the skipped step was completed. Stale source versions and authorization remain mandatory. Treat routing, checks, policies, and implementation details as machine-only.',
        inputSchema: {
          projectId: z.string().min(1),
          taskType: z.string().min(1).max(80),
          authorDirection: authorCreativeDirectionSchema
            .optional()
            .describe(
              'For chapter prose only. Report the exact author instruction and creative steps the author explicitly waived. This allows RAW chapter context without a chapter map when OUTLINE is skipped; still pass the same value to createChapterDraft/createRevision.',
            ),
          chapterId: z
            .string()
            .min(1)
            .max(120)
            .optional()
            .describe(
              'Required for write_chapter, chapter_write, chapter_draft, continue_chapter, and prose_revise. Give the exact chapter number. NovelOS validates approved chapter-map lineage unless authorDirection explicitly skips OUTLINE; ownership and author Working prose remain protected.',
            ),
          parentStableId: z
            .string()
            .min(1)
            .max(160)
            .optional()
            .describe(
              'For outline refinement, select the exact stable ID of a current approved parent node. Omit when starting a root or writing freely.',
            ),
          chapterBranch: z
            .enum(['CURRENT', 'APPROVED'])
            .optional()
            .describe(
              'For prose_revise, CURRENT reads ACTIVE PUBLIC, otherwise latest EDIT, otherwise RAW. APPROVED selects the legacy Approved manuscript explicitly. Chapter RAW saving does not require approval or prior chapter publication.',
            ),
          query: z.string().max(4000).optional(),
          outputLanguage: z
            .string()
            .max(24)
            .optional()
            .describe(
              'Optional output language override such as vi or en. If omitted, NovelOS infers from the project and request.',
            ),
          conversationLanguage: z
            .string()
            .max(24)
            .optional()
            .describe(
              'Current author conversation language, if known. A clear language change in the latest author message takes precedence.',
            ),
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
              'Optional current project writing profile; it overrides the generic Vietnamese profile.',
            ),
          targetDocumentType: z
            .enum(['ARC_OUTLINE', 'CHAPTER_OUTLINE'])
            .optional()
            .describe(
              'Supply for createRevision when revising an outline so Vietnamese outline capabilities are composed automatically.',
            ),
          povCharacterIds: z
            .array(z.string().min(1).max(120))
            .max(4)
            .optional(),
        },
        outputSchema: {
          knowledgeVersion: z.string(),
          project: z.object({
            id: z.string(),
            slug: z.string(),
            name: z.string(),
          }),
          targetChapterSource: z
            .object({
              documentId: z.string(),
              versionId: z.string(),
              versionKind: z.string(),
              chapterBranch: z.enum(['CURRENT', 'APPROVED']),
              requiredNextAction: z.literal('getStoryDocument'),
            })
            .nullable()
            .optional(),
          canonLocks: z.array(z.unknown()),
          characters: z.array(z.unknown()),
          locations: z.array(z.unknown()),
          timeline: z.array(z.unknown()),
          activeOutline: z.unknown(),
          outlineSufficiency: z.unknown(),
          recentApprovedManuscript: z.array(z.unknown()),
          openThreads: z.array(z.unknown()),
          relevantKnowledge: z.array(z.unknown()),
          epistemicLimits: z.array(z.unknown()),
          worldStateProgress: z.unknown(),
          aiWorkflow: z
            .object({
              requiredSkillChecks: z.array(requiredSkillCheckSchema),
            })
            .catchall(z.unknown()),
          skillRouting: z.array(skillRoutingEntrySchema),
          skillRoutingWarnings: z.array(skillRoutingWarningSchema).optional(),
          authorConversation: z.unknown().nullable(),
          warnings: z.array(z.string()),
          workflowContract: z.unknown().optional(),
          responseBudget: z.object({
            maxSerializedBytes: z.number(),
            serializedBytes: z.number(),
            partial: z.boolean(),
            omittedSections: z.array(z.string()),
          }),
          aiUsePolicy: aiUsePolicySchema,
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async (
        {
          projectId,
          taskType,
          chapterId,
          parentStableId,
          chapterBranch,
          authorDirection,
          query,
          povCharacterIds,
          outputLanguage,
          conversationLanguage,
          authorLanguage,
          projectDefaultLanguage,
          projectStyleProfile,
          targetDocumentType,
        },
        extra: FocusedToolExtra,
      ) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        const result = await this.operations.run(user, {
          operation: 'prepareStoryContext',
          projectId,
          ...(session ? { session } : {}),
          payload: {
            taskType,
            ...(chapterId !== undefined ? { chapterId } : {}),
            ...(parentStableId !== undefined ? { parentStableId } : {}),
            ...(chapterBranch !== undefined ? { chapterBranch } : {}),
            ...(authorDirection !== undefined ? { authorDirection } : {}),
            ...(query !== undefined ? { query } : {}),
            ...(povCharacterIds !== undefined ? { povCharacterIds } : {}),
            ...(outputLanguage !== undefined ? { outputLanguage } : {}),
            ...(conversationLanguage !== undefined
              ? { conversationLanguage }
              : {}),
            ...(authorLanguage !== undefined ? { authorLanguage } : {}),
            ...(projectDefaultLanguage !== undefined
              ? { projectDefaultLanguage }
              : {}),
            ...(projectStyleProfile !== undefined
              ? { projectStyleProfile }
              : {}),
            ...(targetDocumentType !== undefined ? { targetDocumentType } : {}),
          },
        });
        return this.result(authorModelStoryContext(result));
      },
    );

    server.registerTool(
      'getStoryDocument',
      {
        title: 'Get a NovelOS story document',
        description:
          'Read a story document by exact document UUID, admin record ID (sync_id), slug, or sourcePath. For chapters, CURRENT resolves within the exact CHAPTER owner version group: editor Active → current reader Public → highest-numbered RAW. Chapter lists identify owners only; never select prose from list version/status. Pass knownVersionId when this conversation already holds that exact version: if it is unchanged the response has notModified=true and no content. APPROVED explicitly reads the legacy Approved manuscript; ORIGINAL reads the immutable imported source. For any full long story document, start with contentOffset=0 and follow nextContentOffset to read all Markdown; there is no read size cap, so a chapter returns in full in one call unless maxChars pages it. Pages after the first carry only id, version, revision and offsets. An outline contentJson can be abbreviated; read its complete JSON with contentJsonOffset=0, follow nextContentJsonOffset, and concatenate pages before parsing. Check baseVersionId and baseOwnerRevision on every page. The numeric version is only a display number.',
        inputSchema: {
          projectId: z.string().min(1),
          // documentId accepts a UUID, slug, or exact sourcePath for compatibility
          // with existing GPT/plugin clients while supporting routed canon paths.
          documentId: z.string().min(1).max(1200),
          chapterId: z.string().min(1).max(120).optional(),
          knownVersionId: z
            .string()
            .min(1)
            .max(80)
            .optional()
            .describe(
              'Version ID already read in this conversation; an unchanged version returns notModified=true without content.',
            ),
          chapterBranch: z
            .enum(['CURRENT', 'APPROVED', 'ORIGINAL'])
            .optional()
            .describe(
              'For CHAPTER, CURRENT follows editor Active → current Public → highest-numbered RAW within the exact owner version group; chapter inventory version/status is not a source selector. APPROVED reads the legacy Approved manuscript only when explicitly requested; ORIGINAL reads its immutable imported source for evidence citations.',
            ),
          query: z.string().max(4000).optional(),
          maxChars: z.number().int().positive().optional(),
          contentOffset: z
            .number()
            .int()
            .nonnegative()
            .optional()
            .describe(
              'For any long story document: exact zero-based offset to read its complete visible Markdown in bounded sequential pages. Start at 0 and follow nextContentOffset until null.',
            ),
          contentJsonOffset: z
            .number()
            .int()
            .nonnegative()
            .optional()
            .describe(
              'Read complete structured content as JSON text pages. Start at 0, follow nextContentJsonOffset, concatenate contentJsonPage, then parse. Cannot combine with contentOffset.',
            ),
          auditGraph: z
            .boolean()
            .optional()
            .describe(
              'For a current approved outline, compare its declared references with the ACTIVE Story Graph and return missing-edge warnings.',
            ),
        },
        // Continuation pages carry only version identity and offsets, so the
        // descriptive fields are optional.
        outputSchema: {
          id: z.string(),
          slug: z.string().optional(),
          type: z.string().optional(),
          title: z.string().optional(),
          sourcePath: z.string().nullable().optional(),
          status: z.string().optional(),
          versionKind: z.string().optional(),
          authority: z.string().optional(),
          version: z.number().optional(),
          baseVersionId: z.string(),
          baseOwnerRevision: z.number().nullable(),
          contentMd: z.string(),
          notModified: z.boolean().optional(),
          contentOffset: z.number().optional(),
          contentTotalChars: z.number().optional(),
          nextContentOffset: z.number().nullable().optional(),
          contentJsonPage: z.string().optional(),
          contentJsonOffset: z.number().optional(),
          contentJsonTotalChars: z.number().optional(),
          nextContentJsonOffset: z.number().nullable().optional(),
          contentJson: z.unknown().optional(),
          graphAudit: z
            .object({
              status: z.enum(['ACTIVE', 'GRAPH_UNAVAILABLE']),
              graphSnapshotId: z.string().nullable(),
              expectedCount: z.number(),
              projectedCount: z.number(),
              issueCount: z.number(),
              issues: z.array(
                z.object({
                  code: z.string(),
                  stableId: z.string(),
                  referenceIndex: z.number(),
                  targetId: z.string().nullable(),
                }),
              ),
            })
            .optional(),
          truncated: z.boolean(),
          continuationPage: z.boolean().optional(),
          policyRef: z.string().optional(),
          knowledgeVersion: z.string().optional(),
          requestedMaxChars: z.number().optional(),
          appliedMaxChars: z.number().optional(),
          responseBudget: z
            .object({
              maxSerializedBytes: z.number(),
              serializedBytes: z.number(),
              partial: z.boolean(),
            })
            .optional(),
          continuationHint: z.string().nullable().optional(),
          skillRouting: z.array(skillRoutingEntrySchema).optional(),
          skillRoutingWarnings: z.array(skillRoutingWarningSchema).optional(),
          readReceipt: z
            .object({
              recorded: z.literal(true),
              sessionScoped: z.literal(true),
              ownerType: z.literal('DOCUMENT'),
              ownerId: z.string(),
              baseVersionId: z.string(),
              baseOwnerRevision: z.number().nullable(),
              sourcePath: z.string().nullable(),
            })
            .optional(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async (
        {
          projectId,
          documentId,
          chapterId,
          chapterBranch,
          query,
          maxChars,
          contentOffset,
          auditGraph,
          contentJsonOffset,
          knownVersionId,
        },
        extra,
      ) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        const read = (pageQuery: Record<string, string | number | boolean>) =>
          this.operations.run(user, {
            operation: 'getStoryDocument',
            projectId,
            pathParams: { documentId },
            query: pageQuery,
            ...(session ? { session } : {}),
          });
        const baseQuery = {
          ...(chapterId !== undefined ? { chapterId } : {}),
          ...(chapterBranch !== undefined ? { chapterBranch } : {}),
        };
        if (knownVersionId) {
          // A minimal probe is enough to compare versions; skip resending an
          // unchanged document the agent already read in this conversation.
          const probe = record(await read({ ...baseQuery, maxChars: 1 }));
          if (probe.baseVersionId === knownVersionId) {
            const unchanged: Record<string, unknown> = {
              ...probe,
              contentMd: '',
              notModified: true,
            };
            delete unchanged.nextContentOffset;
            delete unchanged.contentJsonPage;
            delete unchanged.nextContentJsonOffset;
            return this.result(
              compactAuthorMcpResult(unchanged, {
                toolName: 'getStoryDocument',
                readOnly: true,
              }),
            );
          }
        }
        const result = await this.operations.run(user, {
          operation: 'getStoryDocument',
          projectId,
          pathParams: { documentId },
          query: {
            ...(chapterId !== undefined ? { chapterId } : {}),
            ...(chapterBranch !== undefined ? { chapterBranch } : {}),
            ...(query !== undefined ? { query } : {}),
            ...(maxChars !== undefined ? { maxChars } : {}),
            ...(contentOffset !== undefined ? { contentOffset } : {}),
            ...(auditGraph !== undefined ? { auditGraph } : {}),
            ...(contentJsonOffset !== undefined ? { contentJsonOffset } : {}),
          },
          ...(session ? { session } : {}),
        });
        const compacted = compactAuthorMcpResult(result, {
          toolName: 'getStoryDocument',
          readOnly: true,
        });
        return this.result(
          (contentOffset ?? 0) > 0 || (contentJsonOffset ?? 0) > 0
            ? compactContinuationPage(compacted)
            : compacted,
        );
      },
    );

    server.registerTool(
      'createCanonProposal',
      {
        title: 'Create a NovelOS canon proposal',
        description:
          'Create a pending canon proposal for an author-owned project. This never approves or publishes canon. Read the target first and pass both its current baseVersionId and baseOwnerRevision when it already exists.',
        inputSchema: {
          projectId: z.string().min(1),
          targetId: z.string().min(1).max(160),
          title: z.string().min(1).max(300),
          reason: z.string().min(1).max(4000),
          proposedData: z.record(z.string(), z.unknown()).optional(),
          reverseEvidence: reverseEvidenceSchema.optional(),
          proposedContentMd: z.string().min(1).max(900000),
          baseVersionId: z.string().min(1).optional(),
          baseOwnerRevision: z.number().int().positive().optional(),
          knowledgeVersion: z.string().min(1).max(80),
          tags: z
            .array(z.string().max(120))
            .max(100)
            .optional()
            .describe(
              'Classification tags as dimension:value strings from the canon tag taxonomy (for example chang:U1+U4). Omit dimensions that do not apply.',
            ),
          usedResources: z.record(z.string(), z.unknown()).optional(),
          idempotencyKey: z.string().min(1).max(200),
        },
        outputSchema: {
          documentId: z.string(),
          versionId: z.string(),
          versionNumber: z.number(),
          versionKind: z.string(),
          reviewId: z.string(),
          status: z.string(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({
        projectId,
        targetId,
        title,
        reason,
        proposedData,
        reverseEvidence,
        proposedContentMd,
        baseVersionId,
        baseOwnerRevision,
        knowledgeVersion,
        tags,
        usedResources,
        idempotencyKey,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const result = await this.operations.run(user, {
          operation: 'createCanonProposal',
          projectId,
          payload: {
            targetId,
            title,
            reason,
            ...(proposedData !== undefined ? { proposedData } : {}),
            ...(reverseEvidence !== undefined ? { reverseEvidence } : {}),
            proposedContentMd,
            ...(baseVersionId !== undefined ? { baseVersionId } : {}),
            ...(baseOwnerRevision !== undefined ? { baseOwnerRevision } : {}),
            knowledgeVersion,
            ...(tags !== undefined ? { tags } : {}),
            ...(usedResources !== undefined ? { usedResources } : {}),
          },
          idempotencyKey,
        });
        return this.result(result);
      },
    );

    server.registerTool(
      'createCanonDocumentProposal',
      {
        title: 'Create a new NovelOS canon document proposal',
        description:
          'Create a pending proposal for a brand new canon owner at an explicit canon/*.md sourcePath. NovelOS creates the document shell when the proposal is saved. If a source path or slug already exists, the tool returns that owner and directs you to createCanonProposal to revise it. This never approves or publishes canon.',
        inputSchema: {
          projectId: z.string().min(1),
          sourcePath: z
            .string()
            .min(1)
            .max(1000)
            .describe(
              'Relative canon/*.md path without empty, dot, or parent segments. The server validates the complete path.',
            ),
          title: z.string().min(1).max(300),
          ownerScope: z.string().max(160).optional(),
          reason: z.string().min(1).max(4000),
          proposedData: z.record(z.string(), z.unknown()).optional(),
          reverseEvidence: reverseEvidenceSchema.optional(),
          proposedContentMd: z.string().min(1).max(900000),
          knowledgeVersion: z.string().min(1).max(80),
          tags: z
            .array(z.string().max(120))
            .max(100)
            .optional()
            .describe(
              'Classification tags as dimension:value strings from the canon tag taxonomy (for example chang:U1+U4). Omit dimensions that do not apply.',
            ),
          usedResources: z.record(z.string(), z.unknown()).optional(),
          idempotencyKey: z.string().min(1).max(200),
        },
        outputSchema: {
          documentId: z.string(),
          versionId: z.string(),
          versionNumber: z.number(),
          versionKind: z.string(),
          reviewId: z.string(),
          status: z.string(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({
        projectId,
        sourcePath,
        title,
        ownerScope,
        reason,
        proposedData,
        reverseEvidence,
        proposedContentMd,
        knowledgeVersion,
        tags,
        usedResources,
        idempotencyKey,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const result = await this.operations.run(user, {
          operation: 'createCanonDocumentProposal',
          projectId,
          idempotencyKey,
          payload: {
            sourcePath,
            title,
            reason,
            proposedContentMd,
            knowledgeVersion,
            ...(ownerScope !== undefined ? { ownerScope } : {}),
            ...(proposedData !== undefined ? { proposedData } : {}),
            ...(reverseEvidence !== undefined ? { reverseEvidence } : {}),
            ...(tags !== undefined ? { tags } : {}),
            ...(usedResources !== undefined ? { usedResources } : {}),
          },
        });
        return this.result(result);
      },
    );

    server.registerTool(
      'createRevision',
      {
        title: 'Create a NovelOS document revision',
        description:
          'Pass targetDocumentType for an outline so NovelOS hard-routes outline workflow/craft skills; omitted means CHAPTER. Load every routed skill with getStorySkill in this conversation before saving. ' +
          'Create a revision for an existing story document. Chapter revisions save RAW directly without pending review or publication; outline revisions retain their review workflow. Pass the current baseVersionId, baseOwnerRevision, and live knowledgeVersion. For a standard CHAPTER revision include outlineLineage, prose-derived worldDelta, Critic diagnosis and only genuinely needed rewrites. If the author explicitly skips named creative steps, pass authorDirection and report the omitted checks.',
        inputSchema: {
          projectId: z.string().min(1),
          activityId: z.string().uuid().optional(),
          targetDocumentType: z
            .enum(['ARC_OUTLINE', 'CHAPTER_OUTLINE', 'CHAPTER'])
            .optional(),
          chapterBranch: z
            .enum(['CURRENT', 'APPROVED'])
            .optional()
            .describe(
              'For CHAPTER, omitted/CURRENT reads ACTIVE PUBLIC, otherwise latest EDIT, otherwise RAW. APPROVED explicitly uses the legacy Approved manuscript as the source. The saved revision is RAW and does not change EDIT or PUBLIC.',
            ),
          targetDocumentId: z.string().min(1).max(160),
          title: z.string().min(1).max(300),
          contentMd: z.string().min(1).max(900000),
          contentJson: z
            .object({ outlineLineage: chapterOutlineLineageSchema.optional() })
            .catchall(z.unknown())
            .optional(),
          nodeSkillProvenance: nodeSkillProvenanceSchema.optional(),
          worldDelta: chapterWorldDeltaSchema
            .optional()
            .describe(
              'Required for a standard CHAPTER revision; derive it from the exact revised prose. Omit only when the author explicitly skips WORLD_DELTA in authorDirection.',
            ),
          proseReview: proseReviewSchema
            .optional()
            .describe(
              'Required for a standard CHAPTER revision; omit only when the author explicitly skips CRITIC_REVISER in authorDirection.',
            ),
          authorDirection: authorCreativeDirectionSchema.optional(),
          summary: z.string().min(1).max(4000),
          baseVersionId: z.string().min(1),
          baseOwnerRevision: z.number().int().positive(),
          knowledgeVersion: z.string().min(1).max(80),
          usedResources: z.record(z.string(), z.unknown()).optional(),
          idempotencyKey: z.string().min(1).max(200),
        },
        outputSchema: {
          documentId: z.string(),
          versionId: z.string(),
          versionNumber: z.number(),
          versionKind: z.string(),
          // CHAPTER revisions save RAW without a pending review; outline revisions still return an ID.
          reviewId: z.string().nullable(),
          status: z.string(),
          skillRouting: z.array(skillRoutingEntrySchema),
          skillRoutingWarnings: z.array(skillRoutingWarningSchema).optional(),
          creativeWorkflow: creativeWorkflowStatusSchema.optional(),
          authorApprovalRequired: z.boolean().optional(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async (
        {
          projectId,
          activityId,
          targetDocumentType,
          chapterBranch,
          targetDocumentId,
          title,
          contentMd,
          contentJson,
          nodeSkillProvenance,
          worldDelta,
          proseReview,
          authorDirection,
          summary,
          baseVersionId,
          baseOwnerRevision,
          knowledgeVersion,
          usedResources,
          idempotencyKey,
        },
        extra: FocusedToolExtra,
      ) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        const execute = () =>
          this.operations.run(user, {
            operation: 'createRevision',
            projectId,
            ...(session ? { session } : {}),
            payload: {
              ...(targetDocumentType !== undefined
                ? { targetDocumentType }
                : {}),
              ...(chapterBranch !== undefined ? { chapterBranch } : {}),
              targetDocumentId,
              title,
              contentMd,
              ...(contentJson !== undefined ? { contentJson } : {}),
              ...(nodeSkillProvenance !== undefined
                ? { nodeSkillProvenance }
                : {}),
              ...(worldDelta !== undefined ? { worldDelta } : {}),
              ...(proseReview !== undefined ? { proseReview } : {}),
              ...(authorDirection !== undefined ? { authorDirection } : {}),
              summary,
              baseVersionId,
              baseOwnerRevision,
              knowledgeVersion,
              ...(usedResources !== undefined ? { usedResources } : {}),
            },
            idempotencyKey,
          });
        const result = activityId
          ? await this.runActivityTracked({
              activityId,
              projectId,
              authorUserId: user.id,
              operation: 'createRevision',
              execute,
            })
          : await execute();
        return this.result(result);
      },
    );

    server.registerTool(
      'createProjectStyle',
      {
        title: 'Save a NovelOS reference writing style',
        description:
          'Save an author-owned reference-only STYLE_PROFILE to the project Phong cách library. Does not change the chosen writing style or project skills.',
        inputSchema: {
          projectId: z.string().min(1),
          name: z.string().min(1).max(160),
          summary: z.string().max(2048),
          instructionMd: z.string().min(1),
          tags: z.array(z.string().max(80)).max(30).default([]),
        },
        outputSchema: compactOperationOutputSchema,
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({ projectId, name, summary, instructionMd, tags }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result(
          await this.operations.run(user, {
            operation: 'createProjectStyle',
            projectId,
            payload: { name, summary, instructionMd, tags },
          }),
        );
      },
    );

    server.registerTool(
      'createProjectSceneSample',
      {
        title: 'Save a NovelOS project prose sample',
        description:
          'Save a prose sample (văn mẫu) for one scene type to the project sample library of the project the author is working in (use the projectId selected in Author Hub or confirmed in this conversation). Samples are SCENE_DESCRIPTION craft references retrieved when writing similar scenes; they never become the primary writing voice and never change canon. Write original prose for this project, or save text the author supplied; do not copy published novels. Saving again with the same name overwrites the existing sample content and metadata; this is a destructive update and cannot be automatically undone. Use a new name to preserve the existing sample.',
        inputSchema: {
          projectId: z.string().min(1),
          name: z.string().min(1).max(160),
          summary: z.string().max(2048).default(''),
          bodyMd: z.string().min(1).max(40000),
          sceneType: z
            .string()
            .min(1)
            .max(80)
            .describe(
              'Scene class such as combat, scenery, dialogue, relationship, breakthrough, payoff, opening, daily_life, humor.',
            ),
          searchTerms: z
            .array(z.string().max(120))
            .max(20)
            .default([])
            .describe(
              'Vietnamese search phrases an author or writer would use to find this sample.',
            ),
          facets: z.array(z.string().max(120)).max(20).default([]),
          useWhen: z
            .array(z.string().max(120))
            .max(20)
            .default([])
            .describe('Situations where this sample is useful.'),
          tags: z.array(z.string().max(80)).max(30).default([]),
        },
        outputSchema: compactOperationOutputSchema,
        annotations: {
          destructiveHint: true,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({
        projectId,
        name,
        summary,
        bodyMd,
        sceneType,
        searchTerms,
        facets,
        useWhen,
        tags,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result(
          await this.operations.run(user, {
            operation: 'createProjectSceneSample',
            projectId,
            payload: {
              name,
              summary,
              bodyMd,
              sceneType,
              searchTerms,
              facets,
              useWhen,
              tags,
            },
          }),
        );
      },
    );

    server.registerTool(
      'createProjectSkill',
      {
        title: 'Create a NovelOS project skill',
        description:
          'Create an ACTIVE reusable skill scoped to this NovelOS project without author approval. Provide a URL-safe lowercase slug and explicit retrieval/indexing triggers. Promotion to a wider scope is a separate request.',
        inputSchema: {
          projectId: z.string().min(1),
          name: z
            .string()
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
            .max(120),
          description: z.string().min(1).max(1024),
          instructionMd: z.string().min(1).max(32768),
          indexing: z.object({
            category: z.enum(PROJECT_SKILL_CATEGORIES),
            keywords: z.array(z.string().max(80)).max(50),
            triggerPhrases: z.array(z.string().max(160)).max(30),
            negativeTriggers: z.array(z.string().max(160)).max(30),
            taskTypes: z.array(z.enum(PROJECT_SKILL_TASK_TYPES)).max(20),
            writingFacets: z.array(z.string().max(80)).max(30),
          }),
          idempotencyKey: z.string().min(1).max(200),
        },
        outputSchema: {
          id: z.string(),
          projectId: z.string(),
          scope: z.string(),
          slug: z.string(),
          name: z.string(),
          description: z.string(),
          category: z.string(),
          status: z.string(),
          version: z.number(),
          tags: z.array(z.string()),
          priority: z.number(),
          promotionStatus: z.string(),
          sourceRef: z.string().nullable(),
          sourceHash: z.string(),
          updatedAt: z.string(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({
        projectId,
        name,
        description,
        instructionMd,
        indexing,
        idempotencyKey,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result(
          await this.operations.run(user, {
            operation: 'createProjectSkill',
            projectId,
            idempotencyKey,
            payload: { name, description, instructionMd, indexing },
          }),
        );
      },
    );

    server.registerTool(
      'createProjectSkillVersion',
      {
        title: 'Create a new NovelOS project skill version',
        description:
          'Update a project skill by creating its next version. expectedVersion must match the current version to prevent overwriting a concurrent edit.',
        inputSchema: {
          projectId: z.string().min(1),
          skillId: z.string().uuid(),
          name: z
            .string()
            .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
            .max(120),
          description: z.string().min(1).max(1024),
          instructionMd: z.string().min(1).max(32768),
          indexing: z.object({
            category: z.enum(PROJECT_SKILL_CATEGORIES),
            keywords: z.array(z.string().max(80)).max(50),
            triggerPhrases: z.array(z.string().max(160)).max(30),
            negativeTriggers: z.array(z.string().max(160)).max(30),
            taskTypes: z.array(z.enum(PROJECT_SKILL_TASK_TYPES)).max(20),
            writingFacets: z.array(z.string().max(80)).max(30),
          }),
          expectedVersion: z.number().int().min(1).max(2147483646),
          idempotencyKey: z.string().min(1).max(200),
        },
        outputSchema: {
          id: z.string(),
          projectId: z.string(),
          scope: z.string(),
          slug: z.string(),
          name: z.string(),
          description: z.string(),
          category: z.string(),
          status: z.string(),
          version: z.number(),
          tags: z.array(z.string()),
          priority: z.number(),
          promotionStatus: z.string(),
          sourceRef: z.string().nullable(),
          sourceHash: z.string(),
          updatedAt: z.string(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: false,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({
        projectId,
        skillId,
        name,
        description,
        instructionMd,
        indexing,
        expectedVersion,
        idempotencyKey,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result(
          await this.operations.run(user, {
            operation: 'createProjectSkillVersion',
            projectId,
            idempotencyKey,
            pathParams: { skillId },
            payload: {
              name,
              description,
              instructionMd,
              indexing,
              expectedVersion,
            },
          }),
        );
      },
    );

    server.registerTool(
      'grant_review_approval_permission',
      {
        title: 'Grant session-only document approval permission',
        description:
          'Grant review.approve for the exact authorized project and current chat conversation when the author explicitly requests this permission, including by selecting the Author Hub Cấp quyền Approve prompt. Do not ask a second conversational yes/no after that explicit request; use any required host confirmation. This is pre-authorization only and never approves, rejects, publishes, deletes, or grants admin access. A grant permits later exact-target decisions within its active scope without repeating conversational consent; each decision still validates its review and base version.',
        inputSchema: {
          projectId: z.string().min(1),
          permission: z
            .literal('review.approve')
            .describe(
              'The permission to grant for this chat session. Currently only review.approve, for approving pending documents.',
            ),
        },
        outputSchema: {
          granted: z.boolean(),
          scope: z.string().optional(),
          expiresAt: z.string().optional(),
          code: z.string().optional(),
          message: z.string().optional(),
          skillRouting: z.array(skillRoutingEntrySchema).optional(),
          skillRoutingWarnings: z.array(skillRoutingWarningSchema).optional(),
        },
        annotations: {
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
          readOnlyHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, permission }, extra) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        if (!session) {
          return this.result({
            granted: false,
            code: 'MCP_CHAT_SESSION_REQUIRED',
            message:
              'Session-only approval permission requires a chat conversation and authenticated OAuth client.',
          });
        }
        return this.result(
          await this.operations.run(user, {
            operation: 'workflowPermission',
            projectId,
            payload: { action: 'requestApproval', permission },
            session,
            approvalGrantConfirmed: true,
          }),
        );
      },
    );

    server.registerTool(
      'grant_author_action_permission',
      {
        title:
          'Grant session-only review rejection, soft-delete, or Story Graph reconciliation permission',
        description:
          'Grant one permission for a verified project and chat session when explicitly requested. story.graph.reconcile lets the AI create a fresh ACTIVE Story Graph snapshot from current live owners; it does not authorize deleting story documents, canon, or entities. story.soft_delete remains a separate recoverable-content deletion permission. review.reject is a separate review action. workflow.rule_waiver may be granted only when the author agreed to skip waivable rules. Grants expire after 24 hours and never authorize approval, publication, permanent deletion, or admin actions.',
        inputSchema: {
          projectId: z.string().min(1),
          permission: z.enum([
            'review.reject',
            'story.soft_delete',
            'story.graph.reconcile',
            'workflow.rule_waiver',
          ]),
        },
        outputSchema: {
          granted: z.boolean(),
          scope: z.string().optional(),
          expiresAt: z.string().optional(),
          code: z.string().optional(),
          message: z.string().optional(),
          skillRouting: z.array(skillRoutingEntrySchema).optional(),
          skillRoutingWarnings: z.array(skillRoutingWarningSchema).optional(),
        },
        annotations: {
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
          readOnlyHint: false,
        },
        _meta: {
          securitySchemes: authorMcpSecuritySchemes(),
          'openai/widgetAccessible': true,
        },
      },
      async ({ projectId, permission }, extra) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        if (!session) {
          return this.result({
            granted: false,
            code: 'MCP_CHAT_SESSION_REQUIRED',
            message:
              'A chat conversation and authenticated OAuth client are required.',
          });
        }
        return this.result(
          await this.operations.run(user, {
            operation: 'workflowPermission',
            projectId,
            payload: { action: 'requestActionPermission', permission },
            session,
            approvalGrantConfirmed: true,
          }),
        );
      },
    );

    server.registerTool(
      'inspect_character_projections',
      {
        title: 'Inspect Character Projections at a chapter',
        description:
          'Inspect a chapter and its Character Projections from the versioned Cloud timeline (the projection authority). Returned nodes are ACTIVE Story Graph nodes (kind character-projection) projected from that checkpoint; the same nodes materialize in the persisted Story Graph on the next graph build. A projection is complete when this tool shows it on the expected chapterVersionId with evidence and status current/PROVISIONAL.',
        inputSchema: {
          projectId: z.string().min(1),
          chapter: z.number().int().positive(),
        },
        outputSchema: genericOperationOutputSchema,
        annotations: {
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({ projectId, chapter }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const detail = await this.workspaces.chapterTimelineDetailForUser(
          user.id,
          projectId,
          chapter,
        );
        const point = detail.point;
        const { nodes, edges } = projectTimelineProjectionNodes(
          point ? [point as unknown as Record<string, unknown>] : [],
          { profiles: detail.profiles },
        );
        // Flat convenience fields mirror node.data so existing readers keep
        // working; the canonical node shape is {id, kind, subtype, label,
        // status, provenance, data} (spec §4).
        const nodesWithCompat = nodes.map((node) => ({
          ...node,
          chapterId: node.data.chapterId,
          characterId: node.data.characterId,
          chapterVersionId: node.data.chapterVersionId,
          stateAfterChapter: node.data.stateAfterChapter,
          evidence: node.data.evidence,
        }));
        return this.result({
          point,
          nodes: nodesWithCompat,
          edges,
          profiles: detail.profiles,
          graphScope: 'chapter-timeline-derived',
          graphMaterialization: 'MATERIALIZED',
          verification:
            'Verify projections here or in the ACTIVE Story Graph; both derive from the same versioned timeline checkpoint.',
        });
      },
    );

    server.registerTool(
      'rebuild_character_projections',
      {
        title: 'Rebuild provisional Character Projections',
        description:
          'Refresh one CURRENT RAW/EDIT chapter projection from its stored world delta. Does not publish or settle. The refreshed projection materializes as an ACTIVE Story Graph node (kind character-projection) on the next graph build; the returned nodes/edges show its node form now. status=unchanged means the stored projection already matches this version; confirm with inspect_character_projections. Missing delta is reported without inventing evidence.',
        inputSchema: {
          projectId: z.string().min(1),
          chapter: z.number().int().positive(),
          versionId: z.string().uuid(),
          dryRun: z.boolean().optional(),
        },
        outputSchema: genericOperationOutputSchema,
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({ projectId, chapter, versionId, dryRun }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const project = await this.workspaces.projectForUser(
          user.id,
          projectId,
        );
        const before = await this.workspaces.chapterTimelineDetailForUser(
          user.id,
          projectId,
          chapter,
        );
        if (dryRun)
          return this.result({
            status: 'dry-run',
            chapter,
            versionId,
            before: before.point,
          });
        if (!this.worldState)
          throw new Error('Character Projection service unavailable');
        const result = await this.worldState.captureProvisionalChapter({
          projectId: project.id,
          authorId: user.id,
          chapter,
          versionId,
        });
        const after = await this.workspaces.chapterTimelineDetailForUser(
          user.id,
          projectId,
          chapter,
        );
        const graph = projectTimelineProjectionNodes(
          after.point
            ? [after.point as unknown as Record<string, unknown>]
            : [],
          { profiles: after.profiles },
        );
        return this.result({
          ...result,
          chapter,
          versionId,
          nodes: graph.nodes,
          edges: graph.edges,
          graphMaterialization: 'MATERIALIZED',
          ...(result.status === 'unchanged'
            ? {
                note: 'Projection already up to date for this version; nothing to rebuild.',
              }
            : {}),
        });
      },
    );

    server.registerTool(
      'backfill_character_projections',
      {
        title: 'Backfill versioned Character Projections for chapters',
        description:
          'CP-04: inspect or rebuild selected chapters in ascending order. Defaults to chapters 1–4 and dryRun=true. Only CURRENT RAW/EDIT versions with an existing source-evidenced world delta are eligible; ambiguous/missing owners and PUBLIC chapters are reported, never fabricated or settled. Repeat-safe.',
        inputSchema: {
          projectId: z.string().min(1),
          chapters: z
            .array(z.number().int().positive())
            .min(1)
            .max(20)
            .optional(),
          dryRun: z.boolean().optional(),
        },
        outputSchema: genericOperationOutputSchema,
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({ projectId, chapters, dryRun }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const project = await this.workspaces.projectForUser(
          user.id,
          projectId,
        );
        if (!this.worldState || !this.backfillRecords)
          throw new Error('Character Projection backfill services unavailable');
        const chapterNumbers = [...new Set(chapters ?? [1, 2, 3, 4])].sort(
          (a, b) => a - b,
        );
        const previewOnly = dryRun !== false;
        const results: Array<{
          chapter: number;
          status: string;
          documentId?: string;
          versionId?: string;
          sourceBranch?: string;
          issue?: string;
          unresolvedCharacters?: string[];
          nodes?: TimelineProjectionNode[];
          edges?: TimelineProjectionEdge[];
        }> = [];
        for (const chapter of chapterNumbers) {
          const owners = await this.backfillRecords.findChapterOwners(
            project.id,
            chapter,
          );
          if (owners.length !== 1) {
            results.push({
              chapter,
              status: 'skipped',
              issue:
                owners.length === 0
                  ? 'CHAPTER_NOT_FOUND'
                  : 'AMBIGUOUS_CHAPTER_OWNER',
            });
            continue;
          }
          const source = await this.backfillRecords.getCreativeChapter(
            project.id,
            owners[0].id,
          );
          if (!source) {
            results.push({
              chapter,
              status: 'skipped',
              issue: 'CURRENT_VERSION_NOT_FOUND',
            });
            continue;
          }
          const documentId = source.document.id;
          const versionId = source.version.id;
          const sourceBranch = source.version.version_kind;
          if (!['RAW', 'EDIT'].includes(sourceBranch)) {
            results.push({
              chapter,
              documentId,
              versionId,
              sourceBranch,
              status: 'skipped',
              issue: 'SETTLED_BRANCH_NOT_ELIGIBLE',
            });
            continue;
          }
          const delta = source.version.content_json?.aiWorldDelta;
          const hasDelta =
            delta !== null &&
            typeof delta === 'object' &&
            !Array.isArray(delta);
          if (previewOnly) {
            results.push({
              chapter,
              documentId,
              versionId,
              sourceBranch,
              status: hasDelta ? 'eligible' : 'missing',
              ...(!hasDelta ? { issue: 'WORLD_DELTA_MISSING' } : {}),
            });
            continue;
          }
          try {
            const outcome = await this.worldState.captureProvisionalChapter({
              projectId: project.id,
              authorId: user.id,
              chapter,
              versionId,
            });
            let graph: {
              nodes: TimelineProjectionNode[];
              edges: TimelineProjectionEdge[];
            } | null = null;
            if (outcome.status !== 'missing') {
              const detail = await this.workspaces.chapterTimelineDetailForUser(
                user.id,
                projectId,
                chapter,
              );
              graph = projectTimelineProjectionNodes(
                detail.point
                  ? [detail.point as unknown as Record<string, unknown>]
                  : [],
                { profiles: detail.profiles },
              );
            }
            results.push({
              chapter,
              documentId,
              versionId,
              sourceBranch,
              status: outcome.status,
              ...(outcome.unresolvedCharacters?.length
                ? { unresolvedCharacters: outcome.unresolvedCharacters }
                : {}),
              ...(graph ? { nodes: graph.nodes, edges: graph.edges } : {}),
              ...(outcome.status === 'missing'
                ? {
                    issue: hasDelta
                      ? 'SOURCE_CHANGED_OR_UNRESOLVED'
                      : 'WORLD_DELTA_MISSING',
                  }
                : {}),
            });
          } catch (error) {
            results.push({
              chapter,
              documentId,
              versionId,
              sourceBranch,
              status: 'failed',
              issue: error instanceof Error ? error.message : String(error),
            });
          }
        }
        return this.result({
          projectId: project.id,
          dryRun: previewOnly,
          chapters: chapterNumbers,
          results,
          counts: {
            current: results.filter((r) => r.status === 'current').length,
            partial: results.filter((r) => r.status === 'partial').length,
            unresolved: results.filter((r) => r.status === 'unresolved').length,
            unchanged: results.filter((r) => r.status === 'unchanged').length,
            eligible: results.filter((r) => r.status === 'eligible').length,
            missing: results.filter((r) => r.status === 'missing').length,
            skipped: results.filter((r) => r.status === 'skipped').length,
            failed: results.filter((r) => r.status === 'failed').length,
          },
          settledWorldStateMutated: false,
        });
      },
    );

    // Composite tools: one MCP round trip for a sequence the agent would
    // otherwise run call by call. Each step is the same authorized operation,
    // so permission, grant, base-version and stale checks are unchanged.
    server.registerTool(
      'submitOutlineLevel',
      {
        title: 'Validate, propose and optionally approve one outline level',
        description:
          'Run validateOutlineCandidate, then createOutlineProposal with the same payload, then (only when approve=true) approveReview on the new review using a live review.approve grant, then re-read the outline. Stops at the first failing step and reports it. approve=true never mints a grant: without a live grant the proposal stays pending. Use for one semantic level at a time; never skip levels.',
        inputSchema: {
          projectId: z.string().min(1),
          payload: z.record(z.string(), z.unknown()),
          idempotencyKey: z.string().min(1).max(200),
          approve: z.boolean().optional(),
        },
        outputSchema: genericOperationOutputSchema,
        annotations: {
          destructiveHint: true,
          idempotentHint: false,
          openWorldHint: false,
          readOnlyHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async (
        { projectId, payload, idempotencyKey, approve },
        extra: FocusedToolExtra,
      ) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        const run = (input: Omit<OperationInput, 'projectId'>) =>
          this.operations.run(user, {
            projectId,
            ...input,
            ...(session ? { session } : {}),
          });
        const validation = record(
          await run({ operation: 'validateOutlineCandidate', payload }),
        );
        if (validation.valid !== true) {
          return this.result({ stage: 'VALIDATION_FAILED', validation });
        }
        const proposal = record(
          await run({
            operation: 'createOutlineProposal',
            payload,
            idempotencyKey,
          }),
        );
        const reviewId =
          typeof proposal.reviewId === 'string' ? proposal.reviewId : null;
        if (!approve || !reviewId) {
          return this.result({ stage: 'PROPOSED', validation, proposal });
        }
        try {
          const pending = record(
            await run({
              operation: 'workflowPermission',
              payload: { action: 'getPendingReview', reviewId },
            }),
          );
          const approval = await run({
            operation: 'workflowPermission',
            payload: {
              action: 'approveReview',
              reviewId,
              expectedBaseVersionId: pending.expectedBaseVersionId ?? null,
            },
          });
          const documentId =
            typeof proposal.documentId === 'string'
              ? proposal.documentId
              : null;
          const outline = documentId
            ? await run({
                operation: 'getStoryDocument',
                pathParams: { documentId },
                query: { auditGraph: true },
              })
            : null;
          return this.result({
            stage: 'APPROVED',
            validation,
            proposal,
            approval,
            ...(outline ? { outline } : {}),
          });
        } catch (error) {
          // The proposal exists; report it as pending instead of failing the call.
          return this.result({
            stage: 'PENDING_APPROVAL',
            validation,
            proposal,
            approvalError: activityErrorCode(error),
          });
        }
      },
    );

    server.registerTool(
      'guide',
      {
        title: 'Read NovelOS task guidance',
        description:
          'Return detailed guidance for one task topic when a prepare* checklist is not enough: outline-lineage, outline-depth, chapter-write, rule-waiver, review or long-reads. Read-only.',
        inputSchema: {
          topic: z.enum(
            Object.keys(GUIDE_TOPICS) as [GuideTopic, ...GuideTopic[]],
          ),
        },
        outputSchema: { topic: z.string(), guidance: z.array(z.string()) },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      ({ topic }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        return this.result({ topic, guidance: [...GUIDE_TOPICS[topic]] });
      },
    );

    server.registerTool(
      'getOutlineTree',
      {
        title: 'Read the current NovelOS outline tree',
        description:
          'Read the CURRENT approved outline lineage in one call. Without filters: the nested tree L1 → … → CHAPTER_OUTLINE. With levels and/or outlineTypes: a flat list of only those nodes (mode=FLAT), which is cheaper; prefer it when one level is enough. Each node has documentId, versionId, stableId, level, type, title, status, parentRef and a summary of at most 200 characters. includeChapters=true adds the manuscript chapter index (number, title, RAW/EDIT/PUBLIC branches). Narrow with rootStableId or maxDepth; read full content with getStoryDocument. Pending proposals are not included; use listPendingReviews. Read-only.',
        inputSchema: {
          projectId: z.string().min(1),
          rootStableId: z
            .string()
            .min(1)
            .max(160)
            .optional()
            .describe(
              'Return only the subtree under this outline unit stableId.',
            ),
          maxDepth: z
            .number()
            .int()
            .min(1)
            .max(10)
            .optional()
            .describe('Tree depth to return, counted from the returned roots.'),
          levels: z
            .array(z.number().int().min(1).max(7))
            .max(7)
            .optional()
            .describe(
              'Return only nodes at these resolution levels, as a flat list.',
            ),
          outlineTypes: z
            .array(z.enum(['ARC_OUTLINE', 'CHAPTER_OUTLINE']))
            .max(2)
            .optional()
            .describe(
              'Return only nodes of these outline document types, as a flat list.',
            ),
          includeSummaries: z
            .boolean()
            .optional()
            .describe('Default true; false omits unit summaries.'),
          includeChapters: z
            .boolean()
            .optional()
            .describe('Default false; true adds the manuscript chapter index.'),
        },
        outputSchema: {
          knowledgeVersion: z.string(),
          outlines: z.array(z.record(z.string(), z.unknown())),
          mode: z.enum(['TREE', 'FLAT']),
          tree: z.array(z.record(z.string(), z.unknown())).optional(),
          nodes: z.array(z.record(z.string(), z.unknown())).optional(),
          nodeCount: z.number(),
          totalNodeCount: z.number(),
          truncated: z.boolean(),
          rootNotFound: z.string().optional(),
          chapters: z.array(z.record(z.string(), z.unknown())).optional(),
          chapterCount: z.number().optional(),
          continuationHint: z.string().optional(),
          policyRef: z.string().optional(),
        },
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          readOnlyHint: true,
          openWorldHint: false,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async ({
        projectId,
        rootStableId,
        maxDepth,
        levels,
        outlineTypes,
        includeSummaries,
        includeChapters,
      }) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const payload = {
          ...(rootStableId !== undefined ? { rootStableId } : {}),
          ...(maxDepth !== undefined ? { maxDepth } : {}),
          ...(levels !== undefined ? { levels } : {}),
          ...(outlineTypes !== undefined ? { outlineTypes } : {}),
          ...(includeSummaries !== undefined ? { includeSummaries } : {}),
          ...(includeChapters !== undefined ? { includeChapters } : {}),
        };
        const result = await this.operations.run(user, {
          operation: 'getOutlineTree',
          projectId,
          payload,
        });
        return this.result(
          compactAuthorMcpResult(result, {
            toolName: 'getOutlineTree',
            readOnly: true,
            payload,
          }),
        );
      },
    );

    server.registerTool(
      'prepareChapterWrite',
      {
        title: 'Prepare NovelOS chapter writing in one call',
        description:
          'Run prepareStoryContext (taskType write_chapter) and getStoryProgress, then read the whole previous chapter from its CHAPTER owner: editor Active → current Public → highest-numbered RAW, page by page on one version. Returns the context, progress, qualityPlan and previousChapter { documentId, versionId, contentMd, complete }. If complete=false, continue with getStoryDocument from nextContentOffset. Pass knownPreviousVersionId when this conversation already read that chapter: an unchanged version is not re-sent. qualityMode=FAST is only for an author who chose fast drafting: it skips Scene Plan, Critic/Reviser and Writing Eval, but keeps Critic/Reviser when riskSignals are given. Pass the returned qualityPlan.authorDirection to createChapterDraft. Read-only.',
        inputSchema: {
          projectId: z.string().min(1),
          chapterId: z.string().min(1).max(120),
          authorDirection: authorCreativeDirectionSchema.optional(),
          outputLanguage: z.string().min(2).max(24).optional(),
          qualityMode: z.enum(['FULL', 'FAST']).optional(),
          riskSignals: z
            .array(
              z.enum([
                'COMBAT',
                'BREAKTHROUGH',
                'REVEAL',
                'MAJOR_DEATH',
                'POV_SHIFT',
                'TIME_JUMP',
              ]),
            )
            .max(6)
            .optional()
            .describe(
              'Risky scene types in the chapter card; in FAST mode any signal keeps Critic/Reviser.',
            ),
          knownPreviousVersionId: z.string().min(1).max(80).optional(),
        },
        outputSchema: genericOperationOutputSchema,
        annotations: {
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
          readOnlyHint: true,
        },
        _meta: { securitySchemes: authorMcpSecuritySchemes() },
      },
      async (
        {
          projectId,
          chapterId,
          authorDirection: requestedDirection,
          outputLanguage,
          qualityMode,
          riskSignals,
          knownPreviousVersionId,
        },
        extra: FocusedToolExtra,
      ) => {
        if (!user) return authorMcpAuthenticationRequiredResult(this.config);
        const session = resolveAuthorMcpChatSession({
          oauthClientId,
          hostSessionId: extra._meta?.['openai/session'],
          authenticatedTokenSessionId,
        });
        const qualityPlan = chapterQualityPlan(
          qualityMode ?? 'FULL',
          riskSignals ?? [],
          requestedDirection,
        );
        const authorDirection = qualityPlan.authorDirection;
        const [context, progress] = await Promise.all([
          this.operations.run(user, {
            operation: 'prepareStoryContext',
            projectId,
            ...(session ? { session } : {}),
            payload: {
              taskType: 'write_chapter',
              chapterId,
              ...(authorDirection !== undefined ? { authorDirection } : {}),
              ...(outputLanguage !== undefined ? { outputLanguage } : {}),
            },
          }),
          this.operations.run(user, {
            operation: 'getStoryProgress',
            projectId,
          }),
        ]);
        const source = record(record(context).previousChapterSource);
        const previousChapter =
          typeof source.documentId !== 'string'
            ? null
            : knownPreviousVersionId &&
                knownPreviousVersionId === source.versionId
              ? {
                  documentId: source.documentId,
                  versionId: source.versionId,
                  notModified: true,
                }
              : await this.readWholeChapter(user, projectId, source);
        return this.result({
          context: authorModelStoryContext(context),
          progress,
          qualityPlan,
          ...(previousChapter ? { previousChapter } : {}),
        });
      },
    );

    for (const descriptor of focusedOperationToolDescriptors) {
      server.registerTool(
        descriptor.name,
        {
          title: descriptor.title,
          description: descriptor.description,
          inputSchema:
            descriptor.name === 'updateIdea'
              ? updateIdeaInputSchema
              : descriptor.name === 'getStoryEntity'
                ? entityReadInputSchema
                : focusedToolInputSchema(
                    descriptor.name,
                    ACTIVITY_TRACKED_TOOL_NAMES.has(descriptor.name),
                  ),
          outputSchema:
            descriptor.name === 'prepareOutlineContext'
              ? genericOperationOutputSchema
              : compactOperationOutputSchema,
          annotations: {
            destructiveHint: descriptor.destructiveHint,
            idempotentHint: descriptor.readOnlyHint,
            openWorldHint: false,
            readOnlyHint: descriptor.readOnlyHint,
          },
          _meta: {
            securitySchemes: authorMcpSecuritySchemes(),
            ...(['getPendingReview', 'approveReview', 'rejectReview'].includes(
              descriptor.name,
            )
              ? { 'openai/widgetAccessible': true }
              : {}),
          },
        },
        async (
          {
            projectId,
            pathParams,
            query,
            payload,
            idempotencyKey,
            activityId,
          }: FocusedToolInput,
          extra: FocusedToolExtra,
        ) => {
          if (!user) return authorMcpAuthenticationRequiredResult(this.config);
          const session = resolveAuthorMcpChatSession({
            oauthClientId,
            hostSessionId: extra._meta?.['openai/session'],
            authenticatedTokenSessionId,
          });
          const operationPayload = descriptor.fixedPayload
            ? { ...(payload ?? {}), ...descriptor.fixedPayload }
            : payload;
          const execute = () =>
            this.operations.run(user, {
              operation: descriptor.operation,
              projectId,
              pathParams,
              query,
              payload: operationPayload,
              idempotencyKey,
              ...(session ? { session } : {}),
            });
          const result =
            activityId && ACTIVITY_TRACKED_TOOL_NAMES.has(descriptor.name)
              ? await this.runActivityTracked({
                  activityId,
                  projectId,
                  authorUserId: user.id,
                  operation: descriptor.name,
                  execute,
                })
              : await execute();
          return this.result(
            compactAuthorMcpResult(result, {
              toolName: descriptor.name,
              readOnly: descriptor.readOnlyHint,
              payload: operationPayload,
              query,
            }),
          );
        },
      );
    }

    tiers.finish(async (run) => {
      try {
        return await run();
      } catch (error) {
        const result = authorMcpToolErrorResult(error);
        if (result) return result;
        throw error;
      }
    });
    return server;
  }

  private async runActivityTracked(params: {
    activityId: string;
    projectId: string;
    authorUserId: string;
    operation: string;
    execute: () => Promise<unknown>;
  }) {
    try {
      const result = await params.execute();
      const row =
        result && typeof result === 'object'
          ? (result as Record<string, unknown>)
          : {};
      const resultId = [
        row.reviewId,
        row.documentId,
        row.versionId,
        row.id,
      ].find(
        (value): value is string => typeof value === 'string' && Boolean(value),
      );
      await this.activities
        .complete({
          id: params.activityId,
          projectId: params.projectId,
          authorUserId: params.authorUserId,
          resultType: params.operation,
          ...(resultId ? { resultId } : {}),
        })
        .catch(() => undefined);
      return result;
    } catch (error) {
      await this.activities
        .fail({
          id: params.activityId,
          projectId: params.projectId,
          authorUserId: params.authorUserId,
          errorCode: activityErrorCode(error),
        })
        .catch(() => undefined);
      throw error;
    }
  }

  // Reads one chapter source fully on the same version for prepareChapterWrite.
  private async readWholeChapter(
    user: AuthUser,
    projectId: string,
    source: Record<string, unknown>,
  ) {
    const documentId = String(source.documentId);
    const pages: string[] = [];
    let offset: number | null = 0;
    let versionId: unknown = source.versionId;
    for (let page = 0; offset !== null && page < 12; page += 1) {
      const response = record(
        await this.operations.run(user, {
          operation: 'getStoryDocument',
          projectId,
          pathParams: { documentId },
          query: {
            ...(typeof source.chapterBranch === 'string'
              ? { chapterBranch: source.chapterBranch }
              : {}),
            contentOffset: offset,
          },
        }),
      );
      if (versionId && response.baseVersionId !== versionId) {
        // The source changed mid-read; never stitch pages of two versions.
        return { documentId, versionId, complete: false, staleRead: true };
      }
      versionId = response.baseVersionId;
      pages.push(
        typeof response.contentMd === 'string' ? response.contentMd : '',
      );
      offset =
        typeof response.nextContentOffset === 'number'
          ? response.nextContentOffset
          : null;
    }
    return {
      documentId,
      versionId,
      sourceBranch: source.sourceBranch,
      contentMd: pages.join(''),
      complete: offset === null,
      ...(offset !== null ? { nextContentOffset: offset } : {}),
    };
  }

  private result(payload: unknown) {
    return withStructuredContentText({
      content: [
        {
          type: 'text' as const,
          text: 'NovelOS operation completed. Use the structured result only to complete the authorized task.',
        },
      ],
      structuredContent:
        payload && typeof payload === 'object'
          ? (payload as Record<string, unknown>)
          : { value: payload },
    });
  }
}

type ChapterRiskSignal =
  | 'COMBAT'
  | 'BREAKTHROUGH'
  | 'REVEAL'
  | 'MAJOR_DEATH'
  | 'POV_SHIFT'
  | 'TIME_JUMP';
type AuthorCreativeDirection = z.infer<typeof authorCreativeDirectionSchema>;

// FAST drafting is an author choice expressed through the existing
// authorDirection waiver, so skipped steps stay disclosed on the RAW.
export function chapterQualityPlan(
  mode: 'FULL' | 'FAST',
  riskSignals: readonly ChapterRiskSignal[],
  requested?: AuthorCreativeDirection,
) {
  const keptCritic = mode === 'FAST' && riskSignals.length > 0;
  const fastSkips: AuthorCreativeDirection['skippedSteps'] =
    mode === 'FAST'
      ? keptCritic
        ? ['SCENE_PLAN', 'WRITING_EVAL']
        : ['SCENE_PLAN', 'CRITIC_REVISER', 'WRITING_EVAL']
      : [];
  const skippedSteps = [
    ...new Set([...(requested?.skippedSteps ?? []), ...fastSkips]),
  ];
  const authorDirection: AuthorCreativeDirection | undefined =
    skippedSteps.length
      ? {
          mode: 'AUTHOR_DIRECTED',
          authorInstruction: [
            requested?.authorInstruction,
            mode === 'FAST'
              ? `Author chose FAST drafting${keptCritic ? `; Critic/Reviser kept for ${riskSignals.join(', ')}` : ''}.`
              : undefined,
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 1000),
          skippedSteps,
        }
      : undefined;
  return {
    mode,
    riskSignals: [...riskSignals],
    keptCritic,
    skippedSteps,
    ...(authorDirection ? { authorDirection } : {}),
  };
}

function activityErrorCode(error: unknown): string {
  if (!error || typeof error !== 'object')
    return 'AUTHOR_ACTIVITY_OPERATION_FAILED';
  const value = error as {
    code?: unknown;
    response?: { code?: unknown };
    cause?: { code?: unknown };
  };
  for (const code of [value.code, value.response?.code, value.cause?.code]) {
    if (typeof code === 'string' && /^[A-Z0-9_]{2,80}$/u.test(code))
      return code;
  }
  return 'AUTHOR_ACTIVITY_OPERATION_FAILED';
}

function authorModelStoryContext(payload: unknown): unknown {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return payload;
  }
  const result = { ...(payload as Record<string, unknown>) };
  delete result.workflowEnforcement;
  delete result.retrievalPolicy;
  return result;
}

export function assertAuthorMcpTokenClaims(
  token: string,
  expected: { audience: string; issuer: string | null },
): void {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) throw new Error('JWT payload missing');
    const claims = JSON.parse(
      Buffer.from(payloadPart, 'base64url').toString('utf8'),
    ) as Record<string, unknown>;
    const audiences = Array.isArray(claims.aud)
      ? claims.aud.filter((value): value is string => typeof value === 'string')
      : typeof claims.aud === 'string'
        ? [claims.aud]
        : [];
    if (typeof claims.client_id !== 'string' || !claims.client_id.trim()) {
      throw new Error('OAuth client_id missing');
    }
    if (expected.issuer && claims.iss !== expected.issuer) {
      throw new Error('OAuth issuer mismatch');
    }
    if (!audiences.includes(expected.audience)) {
      throw new Error('OAuth audience mismatch');
    }
    const now = Math.floor(Date.now() / 1000);
    if (typeof claims.exp === 'number' && claims.exp <= now) {
      throw new Error('OAuth access token expired');
    }
    if (typeof claims.nbf === 'number' && claims.nbf > now) {
      throw new Error('OAuth access token is not active');
    }
  } catch {
    throw new UnauthorizedException({
      code: 'MCP_OAUTH_TOKEN_REQUIRED',
      message: 'A valid NovelOS OAuth access token is required',
      details: {},
    });
  }
}

export function authorMcpOAuthClientId(token: string): string {
  try {
    const payloadPart = token.split('.')[1];
    if (!payloadPart) throw new Error('JWT payload missing');
    const claims = JSON.parse(
      Buffer.from(payloadPart, 'base64url').toString('utf8'),
    ) as Record<string, unknown>;
    if (typeof claims.client_id !== 'string' || !claims.client_id.trim()) {
      throw new Error('OAuth client_id missing');
    }
    return claims.client_id;
  } catch {
    throw new UnauthorizedException({
      code: 'MCP_OAUTH_TOKEN_REQUIRED',
      message: 'A valid NovelOS OAuth access token is required',
      details: {},
    });
  }
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
