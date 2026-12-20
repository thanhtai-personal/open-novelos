import { ImportStoryChaptersDto } from '@server/root/modules/story-workflow/dto/import-story-chapters.dto';
import { CreateChapterDraftDto } from '@server/root/modules/story-workflow/dto/create-chapter-draft.dto';
import { SettleChapterWorldStateDto } from '@server/root/modules/story-workflow/dto/settle-chapter-world-state.dto';
import { CreateOutlineProposalDto } from '@server/root/modules/story-workflow/dto/create-outline-proposal.dto';
import { CreateCanonProposalDto } from '@server/root/modules/story-workflow/dto/create-canon-proposal.dto';
import { CreateCanonDocumentProposalDto } from '@server/root/modules/story-workflow/dto/create-canon-document-proposal.dto';
import { CreateEntityProposalDto } from '@server/root/modules/story-workflow/dto/create-entity-proposal.dto';
import { UpdateIdeaDto } from '@server/root/modules/story-workflow/dto/update-idea.dto';
import { CreateIdeaDto } from '@server/root/modules/story-workflow/dto/create-idea.dto';
import { CreateMotifProposalDto } from '@server/root/modules/story-workflow/dto/create-motif-proposal.dto';
import { CreateRevisionDto } from '@server/root/modules/story-workflow/dto/create-revision.dto';
import { StoryChapterImportService } from '@server/root/modules/story-workflow/story-chapter-import.service';
import { StoryProposalsService } from '@server/root/modules/story-workflow/story-proposals.service';
import { projectTimelineProjectionNodes } from '@server/root/modules/story-workflow/story-world-state-projection.util';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { readSession } from '@server/root/modules/author-mcp/author-mcp-operation.helpers';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';
import type {
  AuthorMcpHandlerContext,
  AuthorMcpHandler,
} from '@server/root/modules/author-mcp/author-mcp-operation.types';
import type { AuthorMcpOperation } from '@server/root/modules/author-mcp/author-mcp-operation.policy';

export function createWriteHandlers(deps: {
  chapterImport: StoryChapterImportService;
  proposals: StoryProposalsService;
  worldState: StoryWorldStateService;
  workspaces: WorkspaceSyncService;
}) {
  return {
    importStoryChapters: async ({
      user,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return (await deps.chapterImport.import(
        projectId,
        user.id,
        await validateOperation(ImportStoryChaptersDto, payload),
      )) as unknown;
    },
    assignChapterNumber: async ({
      user,
      projectId,
      payload,
    }: AuthorMcpHandlerContext) => {
      const targetId =
        typeof payload.targetId === 'string' ? payload.targetId : '';
      const chapterNumber = Number(payload.chapterNumber);
      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(
          targetId,
        ) ||
        !Number.isInteger(chapterNumber) ||
        chapterNumber < 1 ||
        chapterNumber > 999999 ||
        (payload.dryRun !== undefined && typeof payload.dryRun !== 'boolean')
      ) {
        throw storyError(
          'VALIDATION_ERROR',
          'assignChapterNumber requires payload.targetId (UUID) and an integer payload.chapterNumber',
        );
      }
      return (await deps.chapterImport.assignChapterNumber(projectId, user.id, {
        targetId,
        chapterNumber,
        dryRun: payload.dryRun === true,
      })) as unknown;
    },
    createChapterDraft: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createChapter(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateChapterDraftDto, payload),
      );
    },
    settleChapterWorldState: async ({
      user,
      input,
      projectId,
      payload,
      principal,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      const settled = await deps.worldState.settle(
        projectId,
        principal,
        input.idempotencyKey ?? '',
        await validateOperation(SettleChapterWorldStateDto, payload),
      );
      // Settle writes the checkpoint; the projection nodes are derived from
      // the re-read point (same pattern as rebuild_character_projections in
      // AuthorMcpService). The settled chapter number comes from the settle
      // result; a replayed pre-change idempotent response without it keeps
      // the old shape instead of failing the settled response.
      const chapter =
        settled !== null &&
        typeof settled === 'object' &&
        !Array.isArray(settled)
          ? Number((settled as Record<string, unknown>).chapter)
          : NaN;
      if (!Number.isSafeInteger(chapter) || chapter < 1) return settled;
      const detail = await deps.workspaces.chapterTimelineDetailForUser(
        user.id,
        projectId,
        chapter,
      );
      const { nodes, edges } = projectTimelineProjectionNodes(
        detail.point
          ? [detail.point as unknown as Record<string, unknown>]
          : [],
        { profiles: detail.profiles },
      );
      return {
        ...(settled as Record<string, unknown>),
        nodes,
        edges,
        graphMaterialization: 'MATERIALIZED',
      };
    },
    createOutlineProposal: async ({
      user,
      input,
      projectId,
      payload,
      validateOperation,
      ruleGate,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createOutline(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateOutlineProposalDto, payload),
        readSession(input.session, user.id),
        ruleGate,
      );
    },
    validateOutlineCandidate: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.validateOutlineCandidate(
        projectId,
        await validateOperation(CreateOutlineProposalDto, payload),
        readSession(input.session),
      );
    },
    createCanonProposal: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createCanon(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateCanonProposalDto, payload),
      );
    },
    createCanonDocumentProposal: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createCanonDocument(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateCanonDocumentProposalDto, payload),
      );
    },
    createEntityProposal: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createEntity(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateEntityProposalDto, payload),
      );
    },
    createIdea: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createIdea(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateIdeaDto, payload),
      );
    },
    updateIdea: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.updateIdea(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(UpdateIdeaDto, payload),
      );
    },
    createMotifProposal: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createMotif(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateMotifProposalDto, payload),
      );
    },
    createProjectMotif: async ({
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createProjectMotif(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateMotifProposalDto, payload),
      );
    },
    createRevision: async ({
      user,
      input,
      projectId,
      payload,
      validateOperation,
    }: AuthorMcpHandlerContext) => {
      return deps.proposals.createRevision(
        projectId,
        input.idempotencyKey ?? '',
        await validateOperation(CreateRevisionDto, payload),
        readSession(input.session, user.id),
      );
    },
  } satisfies Partial<Record<AuthorMcpOperation, AuthorMcpHandler>>;
}
